#!/usr/bin/env python3
"""Compare real ZCode and Blood skill detail dialog raster measurements."""
import argparse
import json
from pathlib import Path
from PIL import Image

SURFACE = (43, 43, 43)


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
        raise ValueError(f'pixels not found in {region}')
    return {
        'x': float(min(x for x, _ in pts)), 'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)), 'bottom': float(max(y for _, y in pts)),
        'width': float(max(x for x, _ in pts) - min(x for x, _ in pts) + 1),
        'height': float(max(y for _, y in pts) - min(y for _, y in pts) + 1),
        'count': len(pts),
    }


def exact_fill(im, region, color):
    return bbox_where(im, region, lambda p: p == color)


def ink_bbox(im, region, bg=SURFACE, threshold=55):
    return bbox_where(im, region, lambda p: max(p) > threshold and max(abs(p[0] - bg[0]), abs(p[1] - bg[1]), abs(p[2] - bg[2])) > 20)


def close(name, actual, expected, tolerance=1.0):
    delta = actual - expected
    return {'name': name, 'browser': expected, 'blood': actual, 'delta': delta, 'tolerance': tolerance, 'pass': abs(delta) <= tolerance}


def add_box(checks, label, blood, reference, keys=('x', 'y', 'width', 'height'), tolerance=1.0):
    for key in keys:
        checks.append(close(f'{label} {key}', blood[key], reference[key], tolerance))


def centerline_surface_box(im, region, color):
    """Measure the visible exact-fill interior without letting fractional border
    antialiasing create sparse outlier pixels. Fractional CSS edges are measured
    separately by DOM geometry; this raster check intentionally uses the vertical
    and horizontal center lines of the uninterrupted surface."""
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    cx = (x0 + x1) // 2
    cy = (y0 + y1) // 2
    vertical = [(x, y) for y in range(y0, y1) for x in [cx] if im.getpixel((x, y)) == color]
    horizontal = [(x, y) for x in range(x0, x1) for y in [cy] if im.getpixel((x, y)) == color]
    if not vertical or not horizontal:
        raise ValueError('centerline surface pixels not found')
    return {
        'x': float(min(x for x, _ in horizontal)),
        'y': float(min(y for _, y in vertical)),
        'right': float(max(x for x, _ in horizontal)),
        'bottom': float(max(y for _, y in vertical)),
        'width': float(max(x for x, _ in horizontal) - min(x for x, _ in horizontal) + 1),
        'height': float(max(y for _, y in vertical) - min(y for _, y in vertical) + 1),
        'count': len(vertical) + len(horizontal),
    }


def compare(ref_json_path, ref_png_path, blood_png_path, out_path):
    data = json.loads(Path(ref_json_path).read_text())
    ref = load(ref_png_path)
    blood = load(blood_png_path)
    checks = []
    raw = {}
    checks.append({'name': 'capture sizes match', 'browser': list(ref.size), 'blood': list(blood.size), 'delta': 0 if ref.size == blood.size else 'different', 'tolerance': 'exact', 'pass': ref.size == blood.size})

    region = (340, 245, 940, 555)
    ref_panel = centerline_surface_box(ref, region, SURFACE)
    blood_panel = centerline_surface_box(blood, region, SURFACE)
    add_box(checks, 'detail dialog exact surface', blood_panel, ref_panel, tolerance=1.0)
    raw['panel'] = {'browser': ref_panel, 'blood': blood_panel}

    ink_specs = [
        ('detail title ink', (360, 270, 620, 310), 80),
        ('description label ink', (360, 330, 560, 365), 80),
        ('scope label ink', (360, 397, 510, 432), 80),
        ('status label ink', (640, 397, 790, 432), 80),
        ('file path label ink', (360, 458, 520, 494), 80),
        ('path value ink', (360, 490, 830, 526), 42),
        ('close icon ink', (884, 274, 914, 306), 70),
    ]
    for label, ink_region, threshold in ink_specs:
        r = ink_bbox(ref, ink_region, SURFACE, threshold)
        b = ink_bbox(blood, ink_region, SURFACE, threshold)
        checks.append(close(f'{label} first ink x', b['x'], r['x'], 1.5))
        checks.append(close(f'{label} first ink y', b['y'], r['y'], 1.5))
        raw[label] = {'browser': r, 'blood': b}

    color_pass = ref.getpixel((640, 400)) == blood.getpixel((640, 400)) == SURFACE
    checks.append({'name': 'detail center exact surface color', 'browser': ref.getpixel((640, 400)), 'blood': blood.getpixel((640, 400)), 'delta': 0 if color_pass else 'different', 'tolerance': 'exact', 'pass': color_pass})

    passed = sum(1 for item in checks if item['pass'])
    result = {'passed': passed, 'total': len(checks), 'ok': passed == len(checks), 'checks': checks, 'raw': raw}
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    Path(out_path).write_text(json.dumps(result, indent=2) + '\n')
    print(f'skills detail compare: {passed}/{len(checks)} passed')
    if passed != len(checks):
        for item in checks:
            if not item['pass']:
                print('FAIL', item)
    return 0 if passed == len(checks) else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('reference_json')
    parser.add_argument('reference_png')
    parser.add_argument('blood_png')
    parser.add_argument('out_json')
    args = parser.parse_args()
    raise SystemExit(compare(args.reference_json, args.reference_png, args.blood_png, args.out_json))


if __name__ == '__main__':
    main()
