#!/usr/bin/env python3
"""Measure the live-Blood permission dialog raster against the real ZCode DOM contract."""
import json
import sys
from pathlib import Path
from PIL import Image

BORDER = (64, 64, 64)
CARD = (43, 43, 43)
SELECTED = (64, 64, 64)
ROOT_DARK = (22, 22, 22)


def close(a, b, tol):
    return abs(float(a) - float(b)) <= tol


def is_rootish(c):
    return c[0] < 30 and c[1] < 30 and c[2] < 30


def measure_blood(path):
    im = Image.open(path).convert('RGB')
    cx = im.width // 2 + 360  # 1000 in the standard 1280px fixture; safely inside the wide card.
    cx = min(cx, im.width - 40)
    top = None
    for y in range(250, im.height - 100):
        if im.getpixel((cx, y)) == BORDER and im.getpixel((cx, y + 1)) == CARD:
            top = y
            break
    if top is None:
        raise SystemExit('permission outer top border not found')
    edge_y = top + 20
    xs = range(180, im.width - 20)
    left = next((x for x in xs if im.getpixel((x, edge_y)) == BORDER and im.getpixel((x + 1, edge_y)) == CARD), None)
    right = next((x for x in range(im.width - 21, 180, -1) if im.getpixel((x, edge_y)) == BORDER and im.getpixel((x - 1, edge_y)) == CARD), None)
    if left is None or right is None:
        raise SystemExit('permission outer side borders not found')

    # The center column is text-free for the deterministic fixture. A selected row has
    # antialiased half-pixel edges and a solid 36px core, producing a 37px CSS-equivalent box.
    runs = []
    in_run = False
    start = None
    for y in range(top + 45, min(top + 170, im.height)):
        hit = im.getpixel((cx, y)) == SELECTED
        if hit and not in_run:
            start = y
            in_run = True
        if in_run and (not hit or y == min(top + 169, im.height - 1)):
            end = y - 1 if not hit else y
            if end - start + 1 >= 25:
                runs.append((start, end))
            in_run = False
    if not runs:
        raise SystemExit('selected permission row not found')
    r0, r1 = runs[0]
    row_top = r0 - 0.5
    row_bottom = r1 + 1.5
    row_mid = (r0 + r1) // 2
    row_left = next((x for x in range(left + 1, right) if im.getpixel((x, row_mid)) == SELECTED), None)
    row_right = next((x for x in range(right - 1, left, -1) if im.getpixel((x, row_mid)) == SELECTED), None)
    if row_left is None or row_right is None:
        raise SystemExit('selected permission row horizontal bounds not found')

    first_dark = None
    for y in range(r1 + 20, min(top + 310, im.height - 4)):
        if all(is_rootish(im.getpixel((cx, yy))) for yy in range(y, y + 4)):
            first_dark = y
            break
    outer_height = None
    if first_dark is not None:
        outer_height = (first_dark - 0.5) - top

    # White Confirm button raster component in the lower-right quadrant of the card.
    pts = []
    for y in range(max(0, top + 180), min(im.height, top + 270)):
        for x in range(max(0, right - 130), min(im.width, right + 5)):
            p = im.getpixel((x, y))
            if p[0] > 240 and p[1] > 240 and p[2] > 240:
                pts.append((x, y))
    confirm = None
    if pts:
        xs2 = [p[0] for p in pts]
        ys2 = [p[1] for p in pts]
        confirm = {
            'x': min(xs2), 'y': min(ys2), 'right': max(xs2), 'bottom': max(ys2),
            'width': max(xs2) - min(xs2) + 1, 'height': max(ys2) - min(ys2) + 1,
        }

    return {
        'outer': {'x': left, 'right': right, 'width': right - left + 1, 'top': top, 'height': outer_height},
        'row': {'left': row_left, 'right': row_right, 'width': row_right - row_left + 1, 'top': row_top, 'bottom': row_bottom, 'height': row_bottom - row_top},
        'relative': {'rowTop': row_top - top},
        'colors': {
            'outerFill': list(im.getpixel((cx, top + 20))),
            'outerBorder': list(im.getpixel((cx, top))),
            'selectedFill': list(im.getpixel((cx, row_mid))),
        },
        'confirm': confirm,
    }


def measure_browser_raster(path):
    # The real-browser capture uses the same raster semantics. This is only a sanity measurement;
    # authoritative browser geometry comes from the DOM JSON below.
    return measure_blood(path)


def main():
    if len(sys.argv) != 4:
        raise SystemExit('usage: measure_permission.py browser.json blood.png out.json')
    browser = json.loads(Path(sys.argv[1]).read_text())
    blood = measure_blood(sys.argv[2])
    checks = []
    def check(name, actual, expected, tol=0.0):
        ok = close(actual, expected, tol)
        checks.append({'name': name, 'actual': actual, 'expected': expected, 'tolerance': tol, 'pass': ok})

    bouter = browser['outer']['rect']
    brow = browser['rows'][0]['rect']
    check('browser outer width dom', bouter['width'], 968.0)
    check('browser outer height dom', bouter['height'], 254.5)
    check('browser content inset dom', browser['derived']['innerContentInset'], 12.0)
    check('browser outer border inset dom', browser['derived']['outerInnerInset'], 1.0)
    check('browser content-options gap dom', browser['derived']['contentOptionsGap'], 12.0)
    check('browser row width dom', brow['width'], 942.0)
    check('browser row height dom', brow['height'], 37.0)
    check('browser row gap dom', browser['derived']['rowGap'], 4.0)
    check('browser options-footer gap dom', browser['derived']['optionsFooterGap'], 12.0)
    check('browser row top relative dom', brow['top'] - bouter['top'], 78.5)

    check('blood outer width raster', blood['outer']['width'], bouter['width'])
    check('blood outer height raster', blood['outer']['height'], bouter['height'], 1.0)
    check('blood selected row width raster', blood['row']['width'], brow['width'])
    check('blood selected row height raster', blood['row']['height'], brow['height'])
    check('blood selected row relative top raster', blood['relative']['rowTop'], brow['top'] - bouter['top'], 0.6)
    check('blood outer fill exact', blood['colors']['outerFill'] == [43, 43, 43], True)
    check('blood outer border exact', blood['colors']['outerBorder'] == [64, 64, 64], True)
    check('blood selected fill exact', blood['colors']['selectedFill'] == [64, 64, 64], True)
    if blood['confirm']:
        browser_confirm = browser['confirm']['rect']
        check('blood confirm raster width', blood['confirm']['width'], browser_confirm['width'], 4.0)
        check('blood confirm raster height', blood['confirm']['height'], browser_confirm['height'], 4.0)
    else:
        checks.append({'name': 'blood confirm raster present', 'actual': False, 'expected': True, 'tolerance': 0, 'pass': False})

    passed = sum(1 for c in checks if c['pass'])
    out = {'passed': passed, 'total': len(checks), 'checks': checks, 'blood': blood}
    Path(sys.argv[3]).write_text(json.dumps(out, indent=2) + '\n')
    print(f'permission measurement: {passed}/{len(checks)} checks passed')
    for c in checks:
        if not c['pass']:
            print('FAIL', c)
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    raise SystemExit(main())
