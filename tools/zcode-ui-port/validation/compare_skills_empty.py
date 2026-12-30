#!/usr/bin/env python3
"""Compare the ZCode and Blood Skills empty installed state raster geometry."""
import json
import sys
from pathlib import Path
from PIL import Image

BG = (22, 22, 22)


def load(path):
    return Image.open(path).convert('RGB')


def bbox_where(im, region, pred):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    for y in range(max(0, y0), min(im.height, y1)):
        for x in range(max(0, x0), min(im.width, x1)):
            if pred(im.getpixel((x, y))):
                pts.append((x, y))
    if not pts:
        return None
    return {
        'x': float(min(x for x, _ in pts)), 'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)), 'bottom': float(max(y for _, y in pts)),
        'width': float(max(x for x, _ in pts) - min(x for x, _ in pts) + 1),
        'height': float(max(y for _, y in pts) - min(y for _, y in pts) + 1),
    }


def ink_bbox(im, region, threshold=70):
    return bbox_where(im, region, lambda p: max(p) > threshold and max(abs(p[0] - BG[0]), abs(p[1] - BG[1]), abs(p[2] - BG[2])) > 20)


def bright_fill(im, region):
    return bbox_where(im, region, lambda p: min(p) > 230)


def border_box(im, region):
    return bbox_where(im, region, lambda p: p == (45, 45, 45) or p == (64, 64, 64))



def peak_luminance(im, region):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    peak = 0.0
    for y in range(max(0, y0), min(im.height, y1)):
        for x in range(max(0, x0), min(im.width, x1)):
            peak = max(peak, float(max(im.getpixel((x, y)))))
    return peak

def add_pos(checks, name, a, b, keys=('x', 'y', 'right', 'bottom'), tol=1.5):
    if a is None or b is None:
        checks.append({'name': name, 'browser': a, 'blood': b, 'pass': False, 'delta': 'missing'})
        return
    for key in keys:
        d = b[key] - a[key]
        checks.append({'name': f'{name} {key}', 'browser': a[key], 'blood': b[key], 'delta': d, 'tolerance': tol, 'pass': abs(d) <= tol})


def expanded(rect, pad=8):
    return (rect['x'] - pad, rect['y'] - pad, rect['right'] + pad, rect['bottom'] + pad)


def main():
    data = json.loads(Path(sys.argv[1]).read_text())
    ref = load(sys.argv[2])
    blood = load(sys.argv[3])
    checks = []
    raw = {}
    checks.append({'name': 'capture sizes match', 'browser': list(ref.size), 'blood': list(blood.size), 'delta': 0 if ref.size == blood.size else 'different', 'tolerance': 'exact', 'pass': ref.size == blood.size})

    panel_dom = data['panel']
    panel_region = (panel_dom['x'] - 4, panel_dom['y'] - 4, panel_dom['right'] + 4, panel_dom['bottom'] + 4)
    ref_panel = border_box(ref, panel_region)
    blood_panel = border_box(blood, panel_region)
    add_pos(checks, 'empty panel border box', ref_panel, blood_panel)
    raw['panel'] = {'browser': ref_panel, 'blood': blood_panel}

    for key, label, threshold in [('title', 'empty title ink', 80), ('description', 'empty description ink', 45)]:
        dom = data[key]
        region = (dom['x'] - 4, dom['y'] - 4, dom['right'] + 8, dom['bottom'] + 5)
        add_pos(checks, label, ink_bbox(ref, region, threshold), ink_bbox(blood, region, threshold), ('x', 'y', 'bottom'))
        rp = peak_luminance(ref, region)
        bp = peak_luminance(blood, region)
        d = bp - rp
        checks.append({'name': f'{label} peak luminance', 'browser': rp, 'blood': bp, 'delta': d, 'tolerance': 2.0, 'pass': abs(d) <= 2.0})

    new_dom = data['newButton']
    import_dom = data['importButton']
    ref_new = bright_fill(ref, expanded(new_dom, 5))
    blood_new = bright_fill(blood, expanded(new_dom, 5))
    add_pos(checks, 'empty New skill primary fill', ref_new, blood_new)
    raw['newButton'] = {'browser': ref_new, 'blood': blood_new}

    ref_import = border_box(ref, expanded(import_dom, 5))
    blood_import = border_box(blood, expanded(import_dom, 5))
    add_pos(checks, 'empty Import outline box', ref_import, blood_import)
    raw['importButton'] = {'browser': ref_import, 'blood': blood_import}

    if ref_new and blood_new and ref_import and blood_import:
        ref_gap = ref_import['x'] - ref_new['right']
        blood_gap = blood_import['x'] - blood_new['right']
        d = blood_gap - ref_gap
        checks.append({'name': 'empty action raster gap', 'browser': ref_gap, 'blood': blood_gap, 'delta': d, 'tolerance': 1.5, 'pass': abs(d) <= 1.5})

    for key, label in [('newIcon', 'empty New icon ink'), ('importIcon', 'empty Import icon ink')]:
        dom = data.get(key)
        if dom:
            region = (dom['x'] - 3, dom['y'] - 3, dom['right'] + 3, dom['bottom'] + 3)
            add_pos(checks, label, ink_bbox(ref, region, 55), ink_bbox(blood, region, 55), ('x', 'y', 'bottom'))

    passed = sum(1 for item in checks if item['pass'])
    result = {'passed': passed, 'total': len(checks), 'ok': passed == len(checks), 'checks': checks, 'raw': raw}
    Path(sys.argv[4]).parent.mkdir(parents=True, exist_ok=True)
    Path(sys.argv[4]).write_text(json.dumps(result, indent=2) + '\n')
    print(f'skills empty compare: {passed}/{len(checks)} passed')
    for item in checks:
        if not item['pass']:
            print('FAIL', item)
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    raise SystemExit(main())
