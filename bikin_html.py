"""Gabungkan folder docs/ jadi satu berkas HTML yang bisa dibuka tanpa server (cuma mode berita)."""
import re
from pathlib import Path
A = Path(__file__).parent; W = A / "docs"
js = "\n".join(re.sub(r"^import .*?;\n|^export ", "", (W / f).read_text(), flags=re.M) for f in ("model.js", "sumber.js", "ringkas.js", "aplikasi.js"))
tanam = "".join(f'<script type="application/json" id="model-{n}">{(W / f"model-{n}.json").read_text().replace("<", chr(92) + "u003c")}</script>\n' for n in ("berita", "komentar"))
h = (W / "index.html").read_text()
h = h.replace('<link rel="stylesheet" href="gaya.css">', f"<style>{(W / 'gaya.css').read_text()}</style>")
h = h.replace('<script type="module" src="aplikasi.js"></script>', tanam + f'<script type="module">{js}</script>')
(A / "sentimen-topik.html").write_text(h); print(len(h) // 1024, "KB")
