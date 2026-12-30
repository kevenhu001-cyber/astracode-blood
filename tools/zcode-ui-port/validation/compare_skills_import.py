#!/usr/bin/env python3
"""Compare real ZCode and Blood Skills external-import dialog rasters."""
import argparse
import json
from pathlib import Path
from PIL import Image

BORDER = (64, 64, 64)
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


def ink_bbox(im, region, bg=SURFACE, threshold=70):
    def pred(p):
        return max(p) > threshold and max(abs(p[0]-bg[0]), abs(p[1]-bg[1]), abs(p[2]-bg[2])) > 18
    return bbox_where(im, region, pred)


def close(name, actual, expected, tolerance=1.0):
    delta = actual - expected
    return {'name': name, 'browser': expected, 'blood': actual, 'delta': delta, 'tolerance': tolerance, 'pass': abs(delta) <= tolerance}


def add_exact_pixel(checks, name, ref, blood, xy, expected=BORDER):
    rp, bp = ref.getpixel(xy), blood.getpixel(xy)
    checks.append({'name': name, 'browser': rp, 'blood': bp, 'expected': expected, 'delta': 0 if rp == bp == expected else 'different', 'tolerance': 'exact', 'pass': rp == bp == expected})


def add_ink(checks, label, ref, blood, region, tolerance=1.5, threshold=70):
    rb = ink_bbox(ref, region, threshold=threshold)
    bb = ink_bbox(blood, region, threshold=threshold)
    for key in ('x', 'y'):
        checks.append(close(f'{label} first ink {key}', bb[key], rb[key], tolerance))
    checks.append(close(f'{label} ink bottom', bb['bottom'], rb['bottom'], tolerance))
    return {'browser': rb, 'blood': bb}


def compare(ref_json_path, ref_png_path, blood_png_path, out_path):
    ref_data = json.loads(Path(ref_json_path).read_text())
    ref, blood = load(ref_png_path), load(blood_png_path)
    checks = []
    raw = {'reference': ref_data}
    checks.append({'name': 'capture sizes match', 'browser': list(ref.size), 'blood': list(blood.size), 'delta': 0 if ref.size == blood.size else 'different', 'tolerance': 'exact', 'pass': ref.size == blood.size})

    # Border-box dialog and browser card positions come from the live Chromium
    # DOM oracle. These exact pixels verify the transferred border-box geometry.
    for name, xy in [
        ('dialog top border center', (640, 80)),
        ('dialog left border center', (304, 400)),
        ('dialog right border center', (975, 400)),
        ('dialog bottom border center', (640, 719)),
        ('browser left border center', (325, 400)),
        ('browser right border center', (954, 400)),
        ('browser top border center', (640, 139)),
        ('browser bottom border center', (640, 650)),
    ]:
        add_exact_pixel(checks, name, ref, blood, xy)

    center_ref, center_blood = ref.getpixel((640, 400)), blood.getpixel((640, 400))
    checks.append({'name': 'dialog/browser surface exact color', 'browser': center_ref, 'blood': center_blood, 'delta': 0 if center_ref == center_blood == SURFACE else 'different', 'tolerance': 'exact', 'pass': center_ref == center_blood == SURFACE})

    raw['titleInk'] = add_ink(checks, 'import title', ref, blood, (320, 88, 570, 126), 1.5)
    raw['selectAllInk'] = add_ink(checks, 'select all control', ref, blood, (342, 148, 455, 185), 1.5)
    raw['sourceInk'] = add_ink(checks, 'external source row text', ref, blood, (370, 190, 700, 225), 1.5)
    raw['summaryInk'] = add_ink(checks, 'import summary', ref, blood, (320, 665, 510, 700), 1.5)

    # Unchecked source checkbox: exact border color at the center of each edge.
    for name, xy in [
        ('source checkbox top border', (354, 202)),
        ('source checkbox left border', (348, 210)),
    ]:
        rp, bp = ref.getpixel(xy), blood.getpixel(xy)
        checks.append({'name': name, 'browser': rp, 'blood': bp, 'delta': 0 if rp == bp else 'different', 'tolerance': 'exact', 'pass': rp == bp})

    # With nothing selected, upstream disables the split import button at 50%
    # opacity over the popover, producing rgb(149,149,149) in the reference.
    rp, bp = ref.getpixel((850, 680)), blood.getpixel((850, 680))
    checks.append({'name': 'disabled import button exact composited fill', 'browser': rp, 'blood': bp, 'delta': 0 if rp == bp else 'different', 'tolerance': 'exact', 'pass': rp == bp})

    passed = sum(1 for item in checks if item['pass'])
    result = {'passed': passed, 'total': len(checks), 'ok': passed == len(checks), 'checks': checks, 'raw': raw}
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    Path(out_path).write_text(json.dumps(result, indent=2) + '\n')
    print(f'skills import compare: {passed}/{len(checks)} passed')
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
