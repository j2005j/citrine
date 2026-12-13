#!/usr/bin/env python3
"""Build the single-file editor from the sources in src/.

    python3 tools/build.py

Reads src/index.html, src/app.css and src/app.js, embeds the sample photos
from samples/ as data URIs, and writes citrine-editor.html next to src/.

Edit the files in src/, never the built citrine-editor.html: the next build
overwrites it. The built file is what gets served, tested and shipped.
"""
import base64
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")
OUT = os.path.join(ROOT, "citrine-editor.html")

# export name -> (file in samples/, label, credit markdown shown in the preview, mime)
SAMPLES = [
    ("banner.jpg", "ametrine-banner.jpg", "Ametrine crystal",
     "Photo: [The Colorful Charm of Ametrine](https://www.geologyin.com/2021/04/the-colorful-charm-of-ametrine.html)",
     "image/jpeg"),
]

# src/app.js holds this where the photo data belongs
MARKER = "/*SAMPLE_IMAGES*/"


def sample_images():
    parts = []
    for name, fname, label, credit, mime in SAMPLES:
        path = os.path.join(ROOT, "samples", fname)
        if not os.path.exists(path):
            sys.exit(f"missing sample photo: {path}")
        with open(path, "rb") as fh:
            b64 = base64.b64encode(fh.read()).decode("ascii")
        parts.append(
            f"{json.dumps(name, ensure_ascii=False)}:"
            f"{{label:{json.dumps(label, ensure_ascii=False)},"
            f"credit:{json.dumps(credit, ensure_ascii=False)},"
            f'data:"data:{mime};base64,{b64}"}}'
        )
    # no outer braces: src/app.js already has them around the marker
    return ",".join(parts)


def read(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as fh:
        return fh.read()


def main():
    html, css, js = read("index.html"), read("app.css"), read("app.js")

    for needle in ('<link rel="stylesheet" href="app.css">', '<script src="app.js"></script>', MARKER):
        count = html.count(needle) + css.count(needle) + js.count(needle)
        if count != 1:
            sys.exit(f"expected exactly one {needle!r} in the sources, found {count}")

    js = js.replace(MARKER, sample_images(), 1)
    # css and js already carry their leading and trailing newline
    html = html.replace('<link rel="stylesheet" href="app.css">',
                        "<style>" + css + "</style>", 1)
    html = html.replace('<script src="app.js"></script>',
                        "<script>" + js + "</script>", 1)

    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write(html)

    total = len(html.encode())
    sizes = ", ".join(f"{n} {len(read(n).encode())}" for n in ("index.html", "app.css", "app.js"))
    print(f"wrote {OUT} ({total} bytes, {html.count(chr(10)) + 1} lines)")
    print(f"  from src/{sizes}")


if __name__ == "__main__":
    main()
