"""Jalankan aplikasi di laptop: python server.py, lalu buka http://localhost:8000
Opsional: isi variabel lingkungan YT_API_KEY supaya komentar YouTube ikut aktif."""
import os, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / "api"))
import youtube

class Server(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}
    def do_GET(s):
        if s.path.split("?")[0] == "/api/youtube":
            return youtube.handler.do_GET(s)
        super().do_GET()
    def log_message(s, *a): pass

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    print(f"Buka http://localhost:{port}  (komentar YouTube {'aktif' if os.environ.get('YT_API_KEY') else 'belum aktif'})")
    ThreadingHTTPServer(("127.0.0.1", port), partial(Server, directory=str(Path(__file__).parent / "docs"))).serve_forever()
