#!/usr/bin/env python3
"""Measure the Blood personalization editor rectangle in a real X11 capture."""
import json
import sys
from pathlib import Path

from PIL import Image

DARK_INPUT = (43, 43, 43)


def longest_run(row, y, color):
    best = None
    start = None
    for x, px in enumerate(row):
        match = px[:3] == color and (len(px) < 4 or px[3] == 255)
        if match and start is None:
            start = x
        if start is not None and (not match or x == len(row) - 1):
            end = x if match and x == len(row) - 1 else x - 1
            if best is None or end - start + 1 > best[1] - best[0] + 1:
                best = (start, end)
            start = None
    return best


def measure(path):
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    pix = im.load()
    rows = []
    for y in range(h):
        row = [pix[x, y] for x in range(w)]
        run = longest_run(row, y, DARK_INPUT)
        if run and run[1] - run[0] + 1 >= 500:
            rows.append((y, run[0], run[1]))
    groups = []
    for item in rows:
        if not groups or item[0] > groups[-1][-1][0] + 1:
            groups.append([item])
        else:
            groups[-1].append(item)
    if not groups:
        raise SystemExit('personalization editor fill not found')
    group = max(groups, key=lambda g: (g[-1][0] - g[0][0] + 1, len(g)))
    interior_top = group[0][0]
    interior_bottom = group[-1][0]
    # Use the widest row; text/carets can split a few rows but the wide fill is stable.
    widest = max(group, key=lambda item: item[2] - item[1])
    interior_left = widest[1]
    interior_right = widest[2]
    return {
        'x': float(interior_left - 1),
        'y': float(interior_top - 1),
        'width': float(interior_right - interior_left + 3),
        'height': float(interior_bottom - interior_top + 3),
        'interiorX': float(interior_left),
        'interiorY': float(interior_top),
        'interiorWidth': float(interior_right - interior_left + 1),
        'interiorHeight': float(interior_bottom - interior_top + 1),
        'coverageRows': len(group),
        'image': {'width': w, 'height': h},
    }


def main():
    if len(sys.argv) < 3:
        raise SystemExit('usage: measure_blood_personalization.py CAPTURE.png OUT.json')
    data = measure(sys.argv[1])
    out = Path(sys.argv[2])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + '\n')
    print(str(out))


if __name__ == '__main__':
    main()
