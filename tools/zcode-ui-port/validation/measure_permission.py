#!/usr/bin/env python3
"""Measure the live-Blood permission dialog raster against the real ZCode DOM contract."""
import json
import sys
from pathlib import Path
from PIL import Image

BORDER = (64, 64, 64)
CARD = (43, 43, 43)
SELECTED = (64, 64, 64)
PANEL = (32, 32, 32)
PANEL_BORDER = (54, 54, 54)
DIFF_GREEN = (70, 191, 114)
FALLBACK_PANEL = (47, 47, 47)
FALLBACK_PANEL_BORDER = (67, 67, 67)


def close(a, b, tol):
    return abs(float(a) - float(b)) <= tol


def is_rootish(c):
    return c[0] < 30 and c[1] < 30 and c[2] < 30


def grayish(c):
    return abs(c[0] - c[1]) <= 1 and abs(c[1] - c[2]) <= 1


def inside_card_pixel(c):
    return c in (CARD, SELECTED, PANEL, PANEL_BORDER, FALLBACK_PANEL, FALLBACK_PANEL_BORDER, BORDER) or (grayish(c) and 34 <= c[0] <= 64)


def first_selected_row(im, cx):
    runs = []
    start = None
    for y in range(260, im.height - 40):
        hit = im.getpixel((cx, y)) == SELECTED
        if hit and start is None:
            start = y
        if start is not None and (not hit or y == im.height - 41):
            end = y - 1 if not hit else y
            if end - start + 1 >= 25:
                runs.append((start, end))
            start = None
    if not runs:
        raise SystemExit('selected permission row not found')
    return runs[0]


def measure_blood(path, browser):
    im = Image.open(path).convert('RGB')
    cx = min(im.width // 2 + 103, im.width - 40)  # 743 in the 1280px fixture: text-free center column.
    r0, r1 = first_selected_row(im, cx)
    brow = browser['rows'][0]['rect']
    bouter = browser['outer']['rect']
    expected_row_rel = brow['top'] - bouter['top']

    # Find the top edge independently, but use the DOM row relationship to reject unrelated UI.
    predicted_top = r0 - 0.5 - expected_row_rel
    candidates = []
    for y in range(max(0, int(predicted_top) - 8), min(im.height - 8, int(predicted_top) + 9)):
        if is_rootish(im.getpixel((cx, y - 1))) and not is_rootish(im.getpixel((cx, y))):
            if sum(inside_card_pixel(im.getpixel((cx, yy))) for yy in range(y + 1, min(y + 9, im.height))) >= 4:
                candidates.append(y)
    if not candidates:
        raise SystemExit('permission outer top edge not found')
    first = min(candidates, key=lambda y: abs(y - predicted_top))
    top = float(first) if im.getpixel((cx, first)) == BORDER else first + 0.5

    # Bottom edge: exact integer raster is 43 -> 64 -> root; half-pixel raster is 43 -> 55 -> 48 -> root.
    bottom = None
    for y in range(r1 + 35, min(im.height - 3, r1 + 180)):
        c = im.getpixel((cx, y))
        n = im.getpixel((cx, y + 1))
        if im.getpixel((cx, y - 1)) == CARD and c == BORDER and is_rootish(n):
            bottom = float(y + 1)
            break
        if im.getpixel((cx, y - 1)) == CARD and c == (55, 55, 55) and n == (48, 48, 48) and is_rootish(im.getpixel((cx, y + 2))):
            bottom = y + 1.5
            break
    if bottom is None:
        raise SystemExit('permission outer bottom edge not found')

    # Horizontal bounds at a text-free line near the top of the card. Account for half-pixel rasterization.
    edge_y = int(top) + 30
    x = cx
    while x > 20 and not is_rootish(im.getpixel((x, edge_y))):
        x -= 1
    left_root = x
    left_first = left_root + 1
    left = float(left_first) if im.getpixel((left_first, edge_y)) == BORDER else left_first + 0.5
    x = cx
    while x < im.width - 5 and not is_rootish(im.getpixel((x, edge_y))):
        x += 1
    right = float(x)  # exclusive outer boundary; half-pixel AA is inside the final coverage pixel
    outer_width = right - left

    row_mid = (r0 + r1) // 2
    xs = [x for x in range(int(left) + 8, int(right) - 8) if im.getpixel((x, row_mid)) == SELECTED]
    if not xs:
        raise SystemExit('selected permission row horizontal bounds not found')
    row_left, row_right = min(xs), max(xs)
    row_top = r0 - 0.5 if im.getpixel((cx, r0 - 1)) == (55, 55, 55) else float(r0)
    row_bottom = r1 + 1.5 if im.getpixel((cx, r1 + 1)) == (55, 55, 55) else float(r1 + 1)

    # Confirm button white raster component in the lower-right quadrant.
    pts = []
    for y in range(max(0, int(top) + 150), min(im.height, int(bottom))):
        for x in range(max(0, int(right) - 130), min(im.width, int(right) + 5)):
            p = im.getpixel((x, y))
            if p[0] > 240 and p[1] > 240 and p[2] > 240:
                pts.append((x, y))
    confirm = None
    if pts:
        xs2 = [p[0] for p in pts]
        ys2 = [p[1] for p in pts]
        confirm = {'x': min(xs2), 'y': min(ys2), 'right': max(xs2), 'bottom': max(ys2), 'width': max(xs2) - min(xs2) + 1, 'height': max(ys2) - min(ys2) + 1}

    # Edit preview diff-count exact-green ink. Restrict to this dialog so status chips do not pollute it.
    diff = None
    if browser.get('mode') == 'edit':
        green = []
        for y in range(int(top), int(bottom)):
            for x in range(int(left), int(right)):
                if im.getpixel((x, y)) == DIFF_GREEN:
                    green.append((x, y))
        if green:
            diff = {
                'count': len(green),
                'cxRel': sum(p[0] for p in green) / len(green) - left,
                'cyRel': sum(p[1] for p in green) / len(green) - top,
            }

    # Force-open preview detail raster. Execute/skill use bg-panel; fallback uses bg-surface/40.
    detail = None
    mode = browser.get('mode')
    if mode in ('execute', 'skill', 'fallback'):
        panel = FALLBACK_PANEL if mode == 'fallback' else PANEL
        panel_border = FALLBACK_PANEL_BORDER if mode == 'fallback' else PANEL_BORDER
        py = None
        for y in range(int(top) + 40, r0 - 5):
            if im.getpixel((cx, y)) == panel_border and im.getpixel((cx, y + 1)) == panel:
                py = y
                break
        if py is not None:
            pend = None
            for y in range(py + 2, r0):
                if im.getpixel((cx, y)) == panel_border and im.getpixel((cx, y - 1)) == panel:
                    pend = y
                    break
            pmid = (py + (pend or py + 45)) // 2
            pxs = [x for x in range(int(left), int(right)) if im.getpixel((x, pmid)) == panel_border]
            if pend is not None and len(pxs) >= 2:
                detail = {'top': float(py), 'height': float(pend - py + 1), 'width': float(max(pxs) - min(pxs) + 1), 'relTop': float(py) - top, 'fill': list(im.getpixel((cx, py + 2))), 'border': list(im.getpixel((cx, py)))}

    return {
        'outer': {'x': left, 'right': right, 'width': outer_width, 'top': top, 'height': bottom - top},
        'row': {'left': row_left, 'right': row_right, 'width': row_right - row_left + 1, 'top': row_top, 'bottom': row_bottom, 'height': row_bottom - row_top},
        'relative': {'rowTop': row_top - top},
        'colors': {'outerFill': list(im.getpixel((cx, int(top) + 30))), 'selectedFill': list(im.getpixel((cx, row_mid))), 'topEdge': list(im.getpixel((cx, int(top))))},
        'confirm': confirm,
        'diff': diff,
        'detail': detail,
    }


def browser_diff_centroid(browser, browser_png):
    if browser.get('mode') != 'edit':
        return None
    im = Image.open(browser_png).convert('RGB')
    outer = browser['outer']['rect']
    pts = []
    for y in range(int(outer['top']), int(outer['bottom'])):
        for x in range(int(outer['left']), int(outer['right'])):
            if im.getpixel((x, y)) == DIFF_GREEN:
                pts.append((x, y))
    if not pts:
        return None
    return {'count': len(pts), 'cxRel': sum(p[0] for p in pts) / len(pts) - outer['left'], 'cyRel': sum(p[1] for p in pts) / len(pts) - outer['top']}


def main():
    if len(sys.argv) != 5:
        raise SystemExit('usage: measure_permission.py browser.json browser.png blood.png out.json')
    browser = json.loads(Path(sys.argv[1]).read_text())
    blood = measure_blood(sys.argv[3], browser)
    checks = []
    def check(name, actual, expected, tol=0.0):
        ok = close(actual, expected, tol)
        checks.append({'name': name, 'actual': actual, 'expected': expected, 'tolerance': tol, 'pass': ok})

    mode = browser.get('mode', 'edit')
    expected_height = {'edit': 255.5, 'webfetch': 255.5, 'search': 255.5, 'mcp': 255.5, 'execute': 317.5, 'skill': 359.5, 'fallback': 342.5}[mode]
    expected_row_rel = {'edit': 79.5, 'webfetch': 79.5, 'search': 79.5, 'mcp': 79.5, 'execute': 141.5, 'skill': 183.5, 'fallback': 166.5}[mode]
    bouter = browser['outer']['rect']
    brow = browser['rows'][0]['rect']
    check('browser outer width dom', bouter['width'], 968.0)
    check('browser outer height dom', bouter['height'], expected_height)
    check('browser content inset dom', browser['derived']['innerContentInset'], 12.0)
    check('browser outer border inset dom', browser['derived']['outerInnerInset'], 1.0)
    check('browser preview row height dom', browser['previewRow']['rect']['height'], 21.0)
    check('browser preview row relative top dom', browser['derived']['previewRowTopInContent'], 33.5)
    check('browser content-options gap dom', browser['derived']['contentOptionsGap'], 12.0)
    check('browser row width dom', brow['width'], 942.0)
    check('browser row height dom', brow['height'], 37.0)
    check('browser row gap dom', browser['derived']['rowGap'], 4.0)
    check('browser options-footer gap dom', browser['derived']['optionsFooterGap'], 12.0)
    check('browser row top relative dom', brow['top'] - bouter['top'], expected_row_rel)
    if mode in ('execute', 'skill', 'fallback'):
        detail_key = {'execute': 'executeDetail', 'skill': 'skillDetail', 'fallback': 'fallbackDetail'}[mode]
        expected_detail_height = {'execute': 46.0, 'skill': 88.0, 'fallback': 79.0}[mode]
        bd = browser[detail_key]['rect']
        check(f'browser {mode} detail width dom', bd['width'], 942.0)
        check(f'browser {mode} detail height dom', bd['height'], expected_detail_height)
        check(f'browser {mode} detail relative top dom', bd['top'] - bouter['top'], 75.5)
        derived_key = {'execute': 'executeDetailTopInPreview', 'skill': 'skillDetailTopInPreview', 'fallback': 'fallbackDetailTopInPreview'}[mode]
        check(f'browser {mode} detail top in preview dom', browser['derived'][derived_key], 29.0)

    check('blood outer width raster', blood['outer']['width'], bouter['width'], 1.0)
    check('blood outer height raster', blood['outer']['height'], bouter['height'], 0.6)
    check('blood selected row width raster', blood['row']['width'], brow['width'], 1.0)
    check('blood selected row height raster', blood['row']['height'], brow['height'])
    check('blood selected row relative top raster', blood['relative']['rowTop'], brow['top'] - bouter['top'], 0.6)
    check('blood outer fill exact', blood['colors']['outerFill'] == [43, 43, 43], True)
    check('blood outer top edge raster plausible', blood['colors']['topEdge'][0] in (48, 55, 64), True)
    check('blood selected fill exact', blood['colors']['selectedFill'] == [64, 64, 64], True)
    if blood['confirm']:
        browser_confirm = browser['confirm']['rect']
        check('blood confirm raster width', blood['confirm']['width'], browser_confirm['width'], 4.0)
        check('blood confirm raster height', blood['confirm']['height'], browser_confirm['height'], 4.0)
    else:
        checks.append({'name': 'blood confirm raster present', 'actual': False, 'expected': True, 'tolerance': 0, 'pass': False})

    if mode == 'edit':
        bdiff = browser_diff_centroid(browser, sys.argv[2])
        if bdiff and blood['diff']:
            check('blood edit diff green count', blood['diff']['count'] >= 3, True)
            check('blood edit diff x relative raster', blood['diff']['cxRel'], bdiff['cxRel'], 2.5)
            check('blood edit diff y relative raster', blood['diff']['cyRel'], bdiff['cyRel'], 1.0)
        else:
            checks.append({'name': 'blood edit diff green present', 'actual': False, 'expected': True, 'tolerance': 0, 'pass': False})
    if mode in ('execute', 'skill', 'fallback'):
        detail_key = {'execute': 'executeDetail', 'skill': 'skillDetail', 'fallback': 'fallbackDetail'}[mode]
        if blood['detail']:
            bd = browser[detail_key]['rect']
            check(f'blood {mode} detail width raster', blood['detail']['width'], bd['width'])
            check(f'blood {mode} detail height raster', blood['detail']['height'], bd['height'])
            check(f'blood {mode} detail relative top raster', blood['detail']['relTop'], bd['top'] - bouter['top'], 0.6)
            expected_fill = [47, 47, 47] if mode == 'fallback' else [32, 32, 32]
            expected_border = [67, 67, 67] if mode == 'fallback' else [54, 54, 54]
            check(f'blood {mode} detail fill exact', blood['detail']['fill'] == expected_fill, True)
            check(f'blood {mode} detail border exact', blood['detail']['border'] == expected_border, True)
        else:
            checks.append({'name': f'blood {mode} detail present', 'actual': False, 'expected': True, 'tolerance': 0, 'pass': False})

    passed = sum(1 for c in checks if c['pass'])
    out = {'passed': passed, 'total': len(checks), 'checks': checks, 'blood': blood}
    Path(sys.argv[4]).write_text(json.dumps(out, indent=2) + '\n')
    print(f'permission measurement: {passed}/{len(checks)} checks passed')
    for c in checks:
        if not c['pass']:
            print('FAIL', c)
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    raise SystemExit(main())
