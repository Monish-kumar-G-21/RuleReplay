"""Run with Python 3.11+ on a personal computer. Private by default."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import argparse
import json
import logging
import os
from pathlib import Path
import sqlite3
from threading import Thread,Event,Lock
import webbrowser
from rr.storage import Archive,extract,LIMIT
from rr.assistant import answer

ROOT=Path(__file__).resolve().parent
ASSETS={"index.html":"text/html","style.css":"text/css","engine.js":"text/javascript",
        "app.js":"text/javascript","demo.js":"text/javascript","mark.svg":"image/svg+xml"}
SCAN=Lock()


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def send(self,data,status=200,kind="application/json"):
        if not isinstance(data,bytes):
            data=json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type",kind+"; charset=utf-8")
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(data)

    def allowed(self):
        host=self.headers.get("Host","")
        origin=self.headers.get("Origin")
        return (host in {f"{h}:{self.server.server_port}" for h in ["localhost","127.0.0.1"]}
                and origin in (None,"http://"+host) and self.headers.get("Sec-Fetch-Site") not in {"cross-site","same-site"})

    def do_GET(self):
        if not self.allowed():return self.send({},403)
        if self.path=="/api/state":
            return self.send(self.server.archive.state())
        key=self.path.split("?")[0][1:] or "index.html"
        if key not in ASSETS:return self.send({},404)
        body=(ROOT/"docs"/key).read_bytes()
        if key=="index.html":body=body.replace(b'data-build="public"',b'data-build="local"')
        self.send(body,kind=ASSETS[key])

    def do_POST(self):
        if not self.allowed() or self.headers.get("X-RuleReplay")!="1":
            return self.send({},403)
        archive=self.server.archive
        try:
            size=int(self.headers.get("Content-Length","0"))
            if not 0<=size<=LIMIT:
                return self.send({"error":"File exceeds 3 MB."},413)
            raw=self.rfile.read(size)
            if self.path=="/api/pdf":
                return self.send({"text":extract(raw,"notice.pdf")})
            data=json.loads(raw)
            if not isinstance(data,dict):raise ValueError("Expected a JSON object.")
            if self.path=="/api/profile":archive.profile(data)
            elif self.path=="/api/revision":return self.send({"id":archive.add(data)})
            elif self.path=="/api/scan":
                with SCAN:archive.scan()
            elif self.path=="/api/ask":
                try:return self.send({"answer":answer(data)})
                except (OSError,RuntimeError,KeyError,ValueError):
                    return self.send({"error":"No verified local model response. Use the source lines below."},503)
            else:return self.send({},404)
            return self.send({"ok":True})
        except (ValueError,TypeError,KeyError,OverflowError,AttributeError) as e:
            self.send({"error":str(e)[:200]},400)
        except (sqlite3.Error,OSError):
            self.send({"error":"Archive unavailable. Check the data folder."},500)


def serve(base,port,open_browser=False):
    server=ThreadingHTTPServer(("0.0.0.0" if os.getenv("RR_CONTAINER")=="1" else "127.0.0.1",port),Handler)
    server.archive=Archive(base)
    stop=Event()
    def monitor():
        while not stop.is_set():
            try:
                with SCAN:server.archive.scan()
            except (OSError,sqlite3.Error):logging.exception("Cannot read local inbox")
            stop.wait(15)
    Thread(target=monitor,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/"
    print(f"RuleReplay running at {url}  |  Ctrl+C to stop",flush=True)
    if open_browser:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:
        stop.set()
        server.server_close()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--data",default=os.getenv("RR_DATA",str(Path.home()/".rulereplay")))
    parser.add_argument("--port",type=int,default=8765)
    parser.add_argument("--open",action="store_true")
    args=parser.parse_args()
    serve(args.data,args.port,args.open)
