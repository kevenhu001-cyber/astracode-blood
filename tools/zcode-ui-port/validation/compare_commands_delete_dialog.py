#!/usr/bin/env python3
"""Compare the real ZCode delete-confirmation reference with a Blood X11 capture."""
import argparse
import json
from pathlib import Path

from PIL import Image

SURFACE = (42, 42, 42)
SECONDARY = (54, 54, 54)
DESTRUCTIVE = (255, 92, 92)


def run_lengths(img, color, y, x0=0, x1=None):
    x1 = img.width if x1 is None else x1
    runs = []
    start = None
    last = None
    for x in range(x0, x1):
        if img.getpixel((x, y)) == color:
            if start is None:
                start = x
            last = x
        elif start is not None:
            runs.append((start, last))
            start = None
    if start is not None:
        runs.append((start, last))
    return runs


def longest_run(img, color, y, x0=0, x1=None):
    runs = run_lengths(img, color, y, x0, x1)
    if not runs:
        return None
    return max(runs, key=lambda item: item[1] - item[0])


def vertical_extent(img, color, x, y0=0, y1=None):
    y1 = img.height if y1 is None else y1
    ys = [y for y in range(y0, y1) if img.getpixel((x, y)) == color]
    return (min(ys), max(ys), len(ys)) if ys else None


def ink_bbox(img, box, predicate):
    x0, y0, x1, y1 = box
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b = img.getpixel((x, y))
            if predicate(r, g, b):
                pts.append((x, y))
    if not pts:
        return None
    return (min(x for x, _ in pts), min(y for _, y in pts), max(x for x, _ in pts), max(y for _, y in pts), len(pts))


def backdrop_detail_count(img):
    count = 0
    for y in range(img.height):
        for x in list(range(0, 410)) + list(range(870, img.width)):
            if abs(x - 390) < 25 and abs(y - 542) < 25:
                continue
            r, g, b = img.getpixel((x, y))
            if (r + g + b) / 3.0 > 30.0:
                count += 1
    return count


def desc_bands(img):
    rows = []
    for y in range(360, 415):
        xs = []
        for x in range(436, 844):
            r, g, b = img.getpixel((x, y))
            if 80 < r < 190 and abs(r - g) < 4 and abs(g - b) < 4:
                xs.append(x)
        if xs:
            rows.append((y, min(xs), max(xs), len(xs)))
    bands = []
    for row in rows:
        if not bands or row[0] > bands[-1][-1][0] + 1:
            bands.append([row])
        else:
            bands[-1].append(row)
    return [
        (band[0][0], band[-1][0], min(row[1] for row in band), max(row[2] for row in band), len(band))
        for band in bands
    ]


def close(a, b, tol=0):
    return abs(float(a) - float(b)) <= tol


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('reference_json')
    parser.add_argument('reference_png')
    parser.add_argument('blood_png')
    parser.add_argument('--out')
    args = parser.parse_args()

    ref = json.loads(Path(args.reference_json).read_text())
    ref_img = Image.open(args.reference_png).convert('RGB')
    blood_img = Image.open(args.blood_png).convert('RGB')
    checks = []

    def check(name, condition, detail=''):
        checks.append({'name': name, 'pass': bool(condition), 'detail': detail})

    content = ref['content']
    cx = int(round(content['x'] + content['width'] / 2.0))
    scan_y = int(round(content['y'] + 40.0))
    ref_h = longest_run(ref_img, SURFACE, scan_y)
    blood_h = longest_run(blood_img, SURFACE, scan_y)
    check('dialog surface color exact', ref_img.getpixel((cx, scan_y)) == blood_img.getpixel((cx, scan_y)) == SURFACE, f"ref={ref_img.getpixel((cx, scan_y))} blood={blood_img.getpixel((cx, scan_y))}")
    check('dialog x matches', ref_h and blood_h and close(ref_h[0], blood_h[0], 0), f'ref={ref_h} blood={blood_h}')
    check('dialog width matches DOM', blood_h and close(blood_h[1] - blood_h[0] + 1, content['width'], 0), f"blood={blood_h} dom={content['width']}")
    ref_v = vertical_extent(ref_img, SURFACE, cx)
    blood_v = vertical_extent(blood_img, SURFACE, cx)
    check('dialog y matches', ref_v and blood_v and close(ref_v[0], blood_v[0], 0), f'ref={ref_v} blood={blood_v}')
    check('dialog height matches DOM', blood_v and close(blood_v[1] - blood_v[0] + 1, content['height'], 0), f"blood={blood_v} dom={content['height']}")

    for name, xy in [('overlay main pixel', (640, 200)), ('overlay sidebar pixel', (100, 100))]:
        check(name, ref_img.getpixel(xy) == blood_img.getpixel(xy), f'ref={ref_img.getpixel(xy)} blood={blood_img.getpixel(xy)}')
    ref_detail = backdrop_detail_count(ref_img)
    blood_detail = backdrop_detail_count(blood_img)
    detail_ratio = blood_detail / max(ref_detail, 1)
    check('backdrop remains visible rather than opaque', 0.8 <= detail_ratio <= 1.2, f'ref_detail={ref_detail} blood_detail={blood_detail} ratio={detail_ratio:.3f}')

    button_y = int(round(ref['cancel']['y'] + 11.0))
    for name, color in [('cancel', SECONDARY), ('confirm', DESTRUCTIVE)]:
        rr = longest_run(ref_img, color, button_y)
        br = longest_run(blood_img, color, button_y)
        check(f'{name} horizontal position', rr and br and close(rr[0], br[0], 1) and close(rr[1], br[1], 1), f'ref={rr} blood={br}')
        x = 600 if name == 'cancel' else 820
        rv = vertical_extent(ref_img, color, x)
        bv = vertical_extent(blood_img, color, x)
        check(f'{name} vertical geometry', rv and bv and close(rv[0], bv[0], 0) and close(rv[1], bv[1], 0), f'ref={rv} blood={bv}')

    light = lambda r, g, b: r > 180 and g > 180 and b > 180
    red = lambda r, g, b: r > 240 and g > 180 and b > 180
    for name, box, pred in [
        ('title ink', (436, 330, 570, 356), light),
        ('cancel ink', (580, 434, 710, 470), light),
        ('confirm ink', (716, 434, 844, 470), red),
    ]:
        rb = ink_bbox(ref_img, box, pred)
        bb = ink_bbox(blood_img, box, pred)
        check(f'{name} position', rb and bb and all(close(rb[i], bb[i], 1) for i in range(4)), f'ref={rb} blood={bb}')

    rbands = desc_bands(ref_img)
    bbands = desc_bands(blood_img)
    check('description wraps to two lines', len(rbands) == len(bbands) == 2, f'ref={rbands} blood={bbands}')
    if len(rbands) == len(bbands) == 2:
        for ix, (rb, bb) in enumerate(zip(rbands, bbands)):
            check(f'description line {ix + 1} horizontal wrap', close(rb[2], bb[2], 1) and close(rb[3], bb[3], 2), f'ref={rb} blood={bb}')
            check(f'description line {ix + 1} vertical rhythm', close(rb[0], bb[0], 1) and close(rb[1], bb[1], 1), f'ref={rb} blood={bb}')

    passed = sum(1 for item in checks if item['pass'])
    result = {'passed': passed, 'total': len(checks), 'checks': checks}
    text = json.dumps(result, indent=2)
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(text + '\n')
    print(text)
    raise SystemExit(0 if passed == len(checks) else 1)


if __name__ == '__main__':
    main()
