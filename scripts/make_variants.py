#!/usr/bin/env python3
"""
Pre-generate the resized copies of every photo that the site loads.

    python3 scripts/make_variants.py

Output goes to public/img/<width>/<original path>[.webp], e.g.
    /uploads/2026/08/a.jpg.webp  ->  /img/384/uploads/2026/08/a.jpg.webp
    /assets/img/portrait/portrait.jpg -> /img/1080/assets/img/portrait/portrait.jpg.webp

Widths must match VARIANT_WIDTHS in src/lib/photos.ts. Needs Pillow (pip install pillow).
Only files that are missing or older than their source are regenerated.
"""
import os
import sys
from PIL import Image

WIDTHS = [256, 384, 1080]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
SOURCES = ["uploads", os.path.join("assets", "img", "portrait")]
QUALITY = 78


def variant_path(width, rel):
    rel = rel if rel.endswith(".webp") else rel + ".webp"
    return os.path.join(ROOT, "img", str(width), rel)


def main():
    made = skipped = 0
    for base in SOURCES:
        for dirpath, _, files in os.walk(os.path.join(ROOT, base)):
            for name in files:
                if not name.lower().endswith((".webp", ".jpg", ".jpeg", ".png")):
                    continue
                src = os.path.join(dirpath, name)
                rel = os.path.relpath(src, ROOT)
                try:
                    im = Image.open(src)
                    im.load()
                except Exception as exc:  # broken download etc.
                    print("skip (unreadable):", rel, exc, file=sys.stderr)
                    continue
                if im.mode not in ("RGB", "RGBA"):
                    im = im.convert("RGB")
                for width in WIDTHS:
                    dst = variant_path(width, rel)
                    if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
                        skipped += 1
                        continue
                    os.makedirs(os.path.dirname(dst), exist_ok=True)
                    if im.width <= width:
                        out = im  # never upscale
                    else:
                        out = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
                    out.save(dst, "WEBP", quality=QUALITY, method=4)
                    made += 1
    print(f"variants written: {made}, up to date: {skipped}")


if __name__ == "__main__":
    main()
