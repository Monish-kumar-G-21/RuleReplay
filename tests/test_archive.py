from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from tempfile import TemporaryDirectory
from threading import Thread
import io
import json
import unittest
from unittest.mock import patch
from rr.storage import Archive,checked_profile,extract
from rr.assistant import answer
from app import ThreadingHTTPServer,Handler


def make_pdf():
    """Construct a tiny text PDF fixture with a known content stream."""
    from pypdf import PdfWriter
    from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
    out=io.BytesIO()
    w=PdfWriter()
    page=w.add_blank_page(width=500,height=200)
    font=DictionaryObject({NameObject("/Type"):NameObject("/Font"),
                           NameObject("/Subtype"):NameObject("/Type1"),
                           NameObject("/BaseFont"):NameObject("/Helvetica")})
    page[NameObject("/Resources")]=DictionaryObject({NameObject("/Font"):DictionaryObject(
          {NameObject("/F1"):w._add_object(font)})})
    stream=DecodedStreamObject()
    stream.set_data(b"BT /F1 12 Tf 40 40 Td (CGPA: 7.5) Tj ET")
    page[NameObject("/Contents")]=w._add_object(stream)
    w.write(out)
    return out.getvalue()


class StoreTests(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db=Archive(tmp.name)
        self.id=self.db.add(dict(title="Role",org="Lab",text="CGPA: 8",label="Initial"))
        self.dir=self.db.inbox/self.id

    def versions(self):
        return self.db.state()["tracks"][0]["versions"]

    def test_reopen(self):
        self.db.profile({"active":0,"cgpa":7.5})
        self.assertEqual(self.db.state(),Archive(self.db.base).state())

    def test_profile_boundaries(self):
        for p in [{"cgpa":11},{"batch":2027.5},{"cgpa":"nan"},{"active":-1},{"history":True},{"other":3}]:
            with self.assertRaises(ValueError):checked_profile(p)

    def test_concurrent_edit(self):
        def add(n):
            try:
                self.db.add(dict(id=self.id,label="Updated",text=f"CGPA: {n}",base=1))
                return True
            except ValueError:return False
        with ThreadPoolExecutor(max_workers=3) as pool:
            self.assertEqual(sum(pool.map(add,[6,7,9])),1)
        self.assertEqual(len(self.versions()),2)

    def test_identical_text(self):
        with self.assertRaises(ValueError):
            self.db.add(dict(id=self.id,label="Updated",text="CGPA: 8",base=1))

    def test_ordered_import(self):
        for name in ["02.patch.txt","01.txt"]:
            (self.dir/name).write_text(name)
        self.db.scan()
        self.db.scan()
        self.assertEqual([v["label"] for v in self.versions()],["Initial","01.txt","02.patch.txt"])
        self.assertTrue(self.versions()[-1]["patch"])

    def test_pdf_import(self):
        (self.dir/"01.patch.pdf").write_bytes(make_pdf())
        self.db.scan()
        self.assertEqual(self.versions()[1]["text"],"CGPA: 7.5")

    def test_bad_file_does_not_block_good_file(self):
        (self.dir/"01.txt").write_bytes(b"\xff")
        (self.dir/"02.txt").write_text("Batch: 2028")
        self.db.scan()
        self.assertEqual(len(self.versions()),2)
        self.assertEqual(len(self.db.state()["issues"]),1)

    def test_file_limits(self):
        for blob in [b" ",b"x"*24001,b"X"*3000001]:
            with self.assertRaises(ValueError):extract(blob,"x.txt")

    def test_duplicate_renamed_issue(self):
        (self.dir/"001.patch.txt").write_text("CGPA: 7")
        self.db.scan()
        (self.dir/"001.patch.txt").write_text("CGPA: 7\n")
        self.db.scan()
        self.assertEqual(len(self.versions()),2)

    def test_ignored_extensions(self):
        (self.dir/"x.jpg").write_bytes(b"none")
        self.db.scan()
        self.assertEqual(len(self.versions()),1)

    def test_static_assets_and_origin(self):
        server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        server.archive=self.db
        self.addCleanup(server.server_close)
        t=Thread(target=server.serve_forever,daemon=True)
        t.start()
        self.addCleanup(server.shutdown)
        def request(path,headers=None,verb="GET"):
            c=HTTPConnection("127.0.0.1",server.server_port,timeout=3)
            c.request(verb,path,headers=headers or {})
            resp=c.getresponse()
            body=resp.read()
            c.close()
            return resp.status,body
        self.assertIn(b'data-build="local"',request("/")[1])
        self.assertEqual(request("/api/state")[0],200)
        self.assertEqual(request("/api/state",{"Origin":"https://example.org"})[0],403)
        self.assertEqual(request("/api/profile",verb="POST")[0],403)
        self.assertEqual(request("/../app.py")[0],404)

    @patch("rr.assistant.HTTPConnection")
    def test_citation_guard(self,conn):
        data=dict(question="Score?",sources=[dict(ref="V1 L2",text="CGPA: 7.5")])
        for ref in ("V2 L5","V1 L2"):
            msg=json.dumps(dict(answer="7.5",refs=[ref]))
            resp=conn.return_value.getresponse.return_value
            resp.status=200
            resp.read.return_value=json.dumps(dict(message=dict(content=msg))).encode()
            if ref=="V2 L5":
                with self.assertRaises(RuntimeError):answer(data)
            else:self.assertEqual(answer(data),"7.5 [V1 L2]")


if __name__=="__main__":
    unittest.main()
