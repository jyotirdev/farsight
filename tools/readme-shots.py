#!/usr/bin/env python3
"""Turn the pictures taken by `node tests/smoke.js ok readme` into the files README.md shows.

    node tests/smoke.js ok readme              # writes tests/out/shot-readme-*.png
    python3 tools/readme-shots.py               # writes docs/screenshots/*.webp

    python3 tools/readme-shots.py --from DIR    # read the pictures from another folder

Needs Pillow (`pip install pillow`). Nothing here touches the app: it only resizes and saves.

The pictures come from the test suite, which answers every live feed with stand-in data, so the
counts and prices in them are made up. README.md says so under the pictures; keep that line.
"""
import argparse
import os
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit('readme-shots: Pillow is needed (pip install pillow)')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'screenshots')

# name of the README file, the harness picture it is made from, and the width it is saved at
WIDE = [('globe', 'desktop-globe', 2200), ('finance', 'desktop-finance', 1800), ('sky', 'desktop-sky', 1800), ('cinema', 'desktop-cinema', 1800)]
PHONE = ('phone', ['phone-globe', 'phone-finance'], 1800)          # two phone pictures side by side on black, the shape of a desktop one


def load(folder, name):
    path = os.path.join(folder, 'shot-readme-%s.png' % name)
    if not os.path.exists(path):
        sys.exit('readme-shots: %s is missing. Run: node tests/smoke.js ok readme' % path)
    return Image.open(path).convert('RGB')


def save(im, name, width):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    path = os.path.join(OUT, name + '.webp')
    im.save(path, 'WEBP', quality=82, method=6)
    print('  %-14s %4d x %-4d %4d KB' % (name + '.webp', im.width, im.height, os.path.getsize(path) // 1024))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='src', default=os.path.join(ROOT, 'tests', 'out'))
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    for name, shot, width in WIDE:
        save(load(args.src, shot), name, width)
    name, shots, width = PHONE
    ims = [load(args.src, s) for s in shots]
    h = max(im.height for im in ims)
    gap, edge = round(h * 0.07), round(h * 0.05)
    inner = sum(im.width for im in ims) + gap * (len(ims) - 1)
    w = max(inner + 2 * edge, round((h + 2 * edge) * 1.6))            # as wide as a desktop picture, so the two sit level in the README
    board = Image.new('RGB', (w, h + 2 * edge), (0, 0, 0))
    x = (w - inner) // 2
    for im in ims:
        board.paste(im, (x, edge + (h - im.height) // 2))
        x += im.width + gap
    save(board, name, width)


if __name__ == '__main__':
    main()
