#!/usr/bin/env python3
"""Compare the ZCode and Blood Skills overflow Import menu raster geometry."""
import json
import sys
from pathlib import Path
from PIL import Image


def load(path):
    return Image.open(path).convert('RGB')


def run_bounds(values):
    return {'x': float(min(values)), 'right': float(max(values)), 'width': float(max(values) - min(values) + 1)} if values else None


def surface_metrics(im):
    x = 1000
    ys = [y for y in range(200, 260) if im.getpixel((x, y)) == (43, 43, 43)]
    y = 230
    xs = [xx for xx in range(900, 1100) if im.getpixel((xx, y)) == (43, 43, 43)]
    if not ys or not xs:
        return None
    return {
        'top': float(min(ys)), 'bottom': float(max(ys)), 'height': float(max(ys) - min(ys) + 1),
        'left': float(min(xs)), 'right': float(max(xs)), 'width': float(max(xs) - min(xs) + 1),
    }


def ink_bbox(im, region, threshold=80):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    for yy in range(max(0, y0), min(im.height, y1)):
        for xx in range(max(0, x0), min(im.width, x1)):
            if max(im.getpixel((xx, yy))) > threshold:
                pts.append((xx, yy))
    if not pts:
        return None
    return {
        'x': float(min(x for x, _ in pts)), 'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)), 'bottom': float(max(y for _, y in pts)),
    }


def add(checks, name, browser, blood, tol=1.5):
    if browser is None or blood is None:
        checks.append({'name': name, 'browser': browser, 'blood': blood, 'pass': False, 'delta': 'missing'})
        return
    d = blood - browser
    checks.append({'name': name, 'browser': browser, 'blood': blood, 'delta': d, 'tolerance': tol, 'pass': abs(d) <= tol})


def main():
    data = json.loads(Path(sys.argv[1]).read_text())
    ref = load(sys.argv[2])
    blood = load(sys.argv[3])
    checks = []
    raw = {}
    checks.append({'name': 'capture sizes match', 'browser': list(ref.size), 'blood': list(blood.size), 'delta': 0 if ref.size == blood.size else 'different', 'tolerance': 'exact', 'pass': ref.size == blood.size})

    ref_surface = surface_metrics(ref)
    blood_surface = surface_metrics(blood)
    raw['surface'] = {'browser': ref_surface, 'blood': blood_surface}
    for key in ['top', 'bottom', 'height', 'left', 'right', 'width']:
        add(checks, f'actions menu surface {key}', None if ref_surface is None else ref_surface[key], None if blood_surface is None else blood_surface[key])

    icon = data.get('icon')
    if icon:
        region = (icon['x'] - 3, icon['y'] - 3, icon['right'] + 3, icon['bottom'] + 3)
        ri = ink_bbox(ref, region)
        bi = ink_bbox(blood, region)
        raw['iconInk'] = {'browser': ri, 'blood': bi}
        for key in ['x', 'y', 'right', 'bottom']:
            add(checks, f'actions menu Import icon ink {key}', None if ri is None else ri[key], None if bi is None else bi[key])

    # The item label is the only bright text inside the right half of the item.
    item = data.get('item')
    if item:
        region = (item['x'] + 28, item['y'] + 2, item['right'] - 4, item['bottom'] - 2)
        rt = ink_bbox(ref, region)
        bt = ink_bbox(blood, region)
        raw['labelInk'] = {'browser': rt, 'blood': bt}
        for key in ['x', 'y', 'bottom']:
            add(checks, f'actions menu Import label ink {key}', None if rt is None else rt[key], None if bt is None else bt[key])

    passed = sum(1 for item in checks if item['pass'])
    result = {'passed': passed, 'total': len(checks), 'ok': passed == len(checks), 'checks': checks, 'raw': raw}
    Path(sys.argv[4]).parent.mkdir(parents=True, exist_ok=True)
    Path(sys.argv[4]).write_text(json.dumps(result, indent=2) + '\n')
    print(f'skills actions menu compare: {passed}/{len(checks)} passed')
    for item in checks:
        if not item['pass']:
            print('FAIL', item)
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    raise SystemExit(main())
