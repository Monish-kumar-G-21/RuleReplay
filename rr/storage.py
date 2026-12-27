"""Private, append-only archive. Timestamps and source text never enter the public demo."""
import hashlib
import io
import sqlite3
import json
from contextlib import contextmanager
from pathlib import Path
from datetime import datetime, timezone

LIMIT = 3_000_000
MAX_CHARS = 24000
SCHEMA = """
CREATE TABLE IF NOT EXISTS tracks(
 id INTEGER PRIMARY KEY, title TEXT NOT NULL, org TEXT NOT NULL, category TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS revisions(
 id INTEGER PRIMARY KEY, track INTEGER NOT NULL REFERENCES tracks(id),
 label TEXT NOT NULL, body TEXT NOT NULL, patch INTEGER NOT NULL, created TEXT NOT NULL,
 origin TEXT NOT NULL, digest TEXT NOT NULL, UNIQUE(track,origin,digest));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS imports(
 path TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, issue TEXT NOT NULL);
"""
NUMERIC = dict(cgpa=(0,10),batch=(1900,2200),active=(0,999),history=(0,999),
               tenth=(0,100),twelfth=(0,100))


def clean(value, max_len=100):
    if not isinstance(value,str) or not value.strip() or len(value)>max_len or "\0" in value:
        raise ValueError(f"Enter text between 1 and {max_len:,} characters.")
    return value.strip()


def checked_profile(data):
    if not isinstance(data,dict):
        raise ValueError("Invalid profile.")
    p={}
    for k,v in data.items():
        if v is None or v=="":
            continue
        if k in NUMERIC:
            lo,hi=NUMERIC[k]
            if isinstance(v,bool) or not lo<=float(v)<=hi or (k in {"batch","active","history"} and not float(v).is_integer()):
                raise ValueError(f"Check {k} in your profile.")
            p[k]=float(v)
        elif k in {"degree","branch"}:
            p[k]=clean(v,80)
        else:
            raise ValueError("Unknown profile field.")
    return p


def extract(blob, filename):
    if len(blob)>LIMIT:
        raise ValueError("File exceeds 3 MB.")
    if filename.lower().endswith(".pdf"):
        try:
            from pypdf import PdfReader
        except ImportError:
            raise ValueError("PDF support needs pypdf. Paste the notice text instead.") from None
        try:
            doc=PdfReader(io.BytesIO(blob))
            if doc.is_encrypted or len(doc.pages)>20:
                raise ValueError
            text="\n".join(page.extract_text() or "" for page in doc.pages)
        except Exception:
            raise ValueError("Use an unlocked text PDF of up to 20 pages.") from None
        if not text.strip():
            raise ValueError("No selectable text. Transcribe scanned notices before importing.")
    else:
        text=blob.decode("utf-8-sig")
    return clean(text.replace("\r\n","\n"),MAX_CHARS)


class Archive:
    def __init__(self, base):
        self.base=Path(base).resolve()
        self.inbox=self.base/"inbox"
        self.inbox.mkdir(parents=True,exist_ok=True)
        with self.db() as db:
            db.executescript(SCHEMA)

    @contextmanager
    def db(self):
        db=sqlite3.connect(self.base/"replay.sqlite3",timeout=5)
        db.row_factory=sqlite3.Row
        try:
            with db:
                db.execute("PRAGMA foreign_keys=ON")
                db.execute("BEGIN IMMEDIATE")
                yield db
        finally:
            db.close()

    def state(self):
        with self.db() as db:
            profile=db.execute("SELECT value FROM settings WHERE key='profile'").fetchone()
            tracks={r["id"]:{**dict(r),"id":str(r["id"]),"versions":[]} for r in db.execute("SELECT * FROM tracks ORDER BY id DESC")}
            for r in db.execute("SELECT * FROM revisions ORDER BY id"):
                tracks[r["track"]]["versions"].append(dict(label=r["label"],text=r["body"],
                    patch=bool(r["patch"]),time=r["created"],origin=r["origin"],event=r["id"],digest=r["digest"]))
            issues=[dict(r) for r in db.execute("SELECT path,issue FROM imports WHERE issue<>''")]
            return dict(profile=json.loads(profile[0]) if profile else {},tracks=list(tracks.values()),
                        issues=issues,inbox=str(self.inbox))

    def profile(self, data):
        p=checked_profile(data)
        with self.db() as db:
            db.execute("INSERT OR REPLACE INTO settings VALUES ('profile',?)",(json.dumps(p),))

    def add(self, data, origin="manual"):
        text=clean(data["text"],MAX_CHARS)
        label=clean(data["label"],160)
        if not isinstance(data.get("patch",False),bool):
            raise ValueError("Invalid update type.")
        patch=data.get("patch",False)
        with self.db() as db:
            if not data.get("id"):
                title,org=clean(data["title"]),clean(data["org"])
                cat=clean(data.get("category","Placement"),40)
                if patch:
                    raise ValueError("The first notice must contain the full rules.")
                track=db.execute("INSERT INTO tracks(title,org,category) VALUES (?,?,?)",(title,org,cat)).lastrowid
            else:
                track=int(data["id"])
                last=db.execute("SELECT body,id FROM revisions WHERE track=? ORDER BY id DESC LIMIT 1",(track,)).fetchone()
                if not last:
                    raise ValueError("Unknown notice. Create it in the workspace first.")
                if origin=="manual" and data.get("base")!=last["id"]:
                    raise ValueError("A new revision has arrived. Reload before editing.")
                if last["body"]==text and origin=="manual":
                    raise ValueError("This revision is identical to the current notice.")
            digest=hashlib.sha256(text.encode()).hexdigest()
            stamp=datetime.now(timezone.utc).isoformat(timespec="seconds")
            # Use the parent's sequence number to allow intentional reverts.
            source=origin if origin!="manual" else f"manual:{data.get('base',0)}"
            db.execute("""INSERT OR IGNORE INTO revisions
             (track,label,body,patch,created,origin,digest) VALUES (?,?,?,?,?,?,?)""",
             (track,label,text,patch,stamp,source,digest))
        (self.inbox/str(track)).mkdir(exist_ok=True)
        return str(track)

    def scan(self):
        """Read new files in filename order. A file is a full replacement unless marked .patch."""
        for folder in sorted(self.inbox.iterdir()):
            if not folder.name.isdecimal() or not folder.is_dir() or folder.resolve().parent!=self.inbox:
                continue
            for f in sorted(folder.iterdir()):
                if not f.is_file() or f.resolve().parent!=folder or f.suffix.lower() not in (".txt",".pdf"):
                    continue
                key=f"{folder.name}/{f.name}"
                stat=f.stat()
                fp=f"{stat.st_mtime_ns}:{stat.st_size}"
                with self.db() as db:
                    if db.execute("SELECT 1 FROM imports WHERE path=? AND fingerprint=?",(key,fp)).fetchone():
                        continue
                issue=""
                try:
                    with f.open("rb") as stream:
                        text=extract(stream.read(LIMIT+1),f.name)
                    self.add(dict(id=folder.name,label=f.name,text=text,patch=f.stem.lower().endswith(".patch")),origin=key)
                except (ValueError,OverflowError,OSError) as e:
                    issue=str(e)[:180]
                with self.db() as db:
                    db.execute("INSERT OR REPLACE INTO imports VALUES (?,?,?)",(key,fp,issue))
