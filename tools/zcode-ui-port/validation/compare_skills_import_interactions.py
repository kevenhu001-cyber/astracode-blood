#!/usr/bin/env python3
"""Compare rasterized import menu/expanded-row geometry against live ZCode captures."""
import json
import math
import sys
from pathlib import Path
from PIL import Image


def ink_bbox(im, box, bg=43):
    x0, y0, x1, y1 = box
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = im.getpixel((x, y))
            if max(p) > 95 and max(abs(p[0] - bg), abs(p[1] - bg), abs(p[2] - bg)) > 35:
                pts.append((x, y))
    if not pts:
        return None
    return {
        'x': float(min(x for x, _ in pts)),
        'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)),
        'bottom': float(max(y for _, y in pts)),
    }


def bright_bbox(im, box, threshold=45):
    x0, y0, x1, y1 = box
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            if max(im.getpixel((x, y))) > threshold:
                pts.append((x, y))
    if not pts:
        return None
    return {
        'x': float(min(x for x, _ in pts)),
        'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)),
        'bottom': float(max(y for _, y in pts)),
    }


def dark_bbox(im, box, threshold=100):
    x0, y0, x1, y1 = box
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            if max(im.getpixel((x, y))) < threshold:
                pts.append((x, y))
    if not pts:
        return None
    return {
        'x': float(min(x for x, _ in pts)),
        'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)),
        'bottom': float(max(y for _, y in pts)),
    }


def add_pos(checks, name, a, b, keys=('x', 'y', 'bottom'), tol=1.5):
    if a is None or b is None:
        checks.append({'name': name, 'browser': a, 'blood': b, 'pass': False, 'delta': 'missing'})
        return
    for key in keys:
        d = b[key] - a[key]
        checks.append({'name': f'{name} {key}', 'browser': a[key], 'blood': b[key], 'delta': d, 'tolerance': tol, 'pass': abs(d) <= tol})


def add_px(checks, name, ref, blood, xy):
    rp, bp = ref.getpixel(xy), blood.getpixel(xy)
    checks.append({'name': name, 'browser': rp, 'blood': bp, 'delta': 0 if rp == bp else 'different', 'tolerance': 'exact', 'pass': rp == bp})


def compare_expanded(ref, blood, checks):
    add_px(checks, 'expanded nested guide center', ref, blood, (374, 245))
    add_px(checks, 'expanded nested guide bottom', ref, blood, (374, 265))
    add_px(checks, 'expanded item checkbox left border', ref, blood, (395, 248))
    add_px(checks, 'expanded item checkbox top border', ref, blood, (403, 240))
    add_pos(checks, 'expanded item first ink', ink_bbox(ref, (410, 232, 700, 265)), ink_bbox(blood, (410, 232, 700, 265)), ('x', 'y', 'bottom'))
    add_pos(checks, 'expanded version badge box', bright_bbox(ref, (518, 235, 560, 261)), bright_bbox(blood, (518, 235, 560, 261)), ('x', 'y', 'right', 'bottom'))


def border_value(im, x, y):
    return im.getpixel((x, y))[0]


def add_border(checks, name, ref, blood, x, y):
    rv, bv = border_value(ref, x, y), border_value(blood, x, y)
    # Chromium and the Blood GPU rasterize fractional border coverage slightly
    # differently; the contract here is the same subpixel position and near-equal ink.
    checks.append({'name': name, 'browser': rv, 'blood': bv, 'delta': bv - rv, 'tolerance': 8, 'pass': abs(bv - rv) <= 8 and bv > 50})


def compare_menu(kind, ref, blood, data, checks):
    menu = data['menu']
    items = data['items']
    # Straight border runs at the horizontal center are exact border-box geometry.
    cx = int(round((menu['x'] + menu['right']) / 2))
    add_border(checks, f'{kind} menu top border center', ref, blood, cx, math.ceil(menu['y']))
    add_border(checks, f'{kind} menu bottom border center', ref, blood, cx, math.ceil(menu['bottom']) - 1)
    for idx, item in enumerate(items[:2]):
        box = (int(item['x']) + 8, int(item['y']) + 2, min(int(item['x']) + 92, int(item['right']) - 24), int(item['bottom']) - 2)
        add_pos(checks, f'{kind} item {idx + 1} ink', ink_bbox(ref, box), ink_bbox(blood, box), ('x', 'y', 'bottom'))
    if data.get('kind') == 'select':
        sx = int(items[0]['x'] + 4)
        sy = int((items[0]['y'] + items[0]['bottom']) / 2)
        add_px(checks, f'{kind} selected item exact fill', ref, blood, (sx, sy))
    if kind == 'target':
        add_pos(checks, 'target trigger chevron ink', dark_bbox(ref, (930, 673, 948, 693)), dark_bbox(blood, (930, 673, 948, 693)), ('x', 'y', 'right', 'bottom'))


def main():
    out = {'checks': []}
    checks = out['checks']
    ref_exp = Image.open(sys.argv[1]).convert('RGB')
    blood_exp = Image.open(sys.argv[2]).convert('RGB')
    compare_expanded(ref_exp, blood_exp, checks)
    pairs = [
        ('scope', Path(sys.argv[3]), Path(sys.argv[4])),
        ('mode', Path(sys.argv[5]), Path(sys.argv[6])),
        ('target', Path(sys.argv[7]), Path(sys.argv[8])),
    ]
    for kind, ref_path, blood_path in pairs:
        compare_menu(kind, Image.open(ref_path).convert('RGB'), Image.open(blood_path).convert('RGB'), json.loads(ref_path.with_suffix('.json').read_text()), checks)
    passed = sum(1 for c in checks if c['pass'])
    out['passed'] = passed
    out['total'] = len(checks)
    Path(sys.argv[9]).write_text(json.dumps(out, indent=2) + '\n')
    print(f'skills import interactions compare: {passed}/{len(checks)} passed')
    for c in checks:
        if not c['pass']:
            print('FAIL', c)
    return 0 if passed == len(checks) else 1

if __name__ == '__main__':
    raise SystemExit(main())
