#!/usr/bin/env python3
"""Compare real ZCode and Blood Commands raster measurements.

The browser/Electron reference is only a measurement oracle. Coordinates are
logical pixels in 1280x800 scale-1 captures.
"""
import argparse
import json
from collections import deque
from pathlib import Path

from PIL import Image

BG = (22, 22, 22)
SURFACE = (33, 33, 33)
INPUT = (43, 43, 43)
BORDER = (64, 64, 64)


def load(path):
    return Image.open(path).convert('RGB')


def bbox_where(im, region, pred):
    x0, y0, x1, y1 = region
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            if pred(im.getpixel((x, y))):
                pts.append((x, y))
    if not pts:
        raise ValueError(f'pixels not found in {region}')
    return {
        'x': float(min(x for x, _ in pts)),
        'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)),
        'bottom': float(max(y for _, y in pts)),
        'width': float(max(x for x, _ in pts) - min(x for x, _ in pts) + 1),
        'height': float(max(y for _, y in pts) - min(y for _, y in pts) + 1),
        'count': len(pts),
    }


def exact_fill(im, region, color):
    return bbox_where(im, region, lambda p: p == color)


def bright_fill(im, region):
    return bbox_where(im, region, lambda p: min(p) > 230)


def bordered_box(im, region, min_row_pixels=80):
    x0, y0, x1, y1 = region
    rows = []
    for y in range(y0, y1):
        count = sum(1 for x in range(x0, x1) if im.getpixel((x, y)) == BORDER)
        if count >= min_row_pixels:
            rows.append(y)
    if not rows:
        raise ValueError(f'border rows not found in {region}')
    top, bottom = rows[0], rows[-1]
    center = (top + bottom) // 2
    xs = [x for x in range(x0, x1) if im.getpixel((x, center)) == BORDER]
    if not xs:
        raise ValueError(f'border sides not found in {region}')
    left, right = min(xs), max(xs)
    return {
        'x': float(left), 'y': float(top), 'right': float(right), 'bottom': float(bottom),
        'width': float(right - left + 1), 'height': float(bottom - top + 1),
    }


def connected_exact(im, start, bounds, color):
    if im.getpixel(start) != color:
        raise ValueError(f'start {start} is {im.getpixel(start)}, not {color}')
    x0, y0, x1, y1 = bounds
    queue = deque([start])
    seen = {start}
    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if x0 <= nx < x1 and y0 <= ny < y1 and (nx, ny) not in seen and im.getpixel((nx, ny)) == color:
                seen.add((nx, ny))
                queue.append((nx, ny))
    return {
        'x': float(min(x for x, _ in seen)),
        'y': float(min(y for _, y in seen)),
        'right': float(max(x for x, _ in seen)),
        'bottom': float(max(y for _, y in seen)),
        'width': float(max(x for x, _ in seen) - min(x for x, _ in seen) + 1),
        'height': float(max(y for _, y in seen) - min(y for _, y in seen) + 1),
        'count': len(seen),
    }


def ink_bbox(im, region, bg=BG, threshold=55):
    def pred(p):
        return max(p) > threshold and max(abs(p[0] - bg[0]), abs(p[1] - bg[1]), abs(p[2] - bg[2])) > 20
    return bbox_where(im, region, pred)


def close(name, actual, expected, tolerance=1.0):
    delta = actual - expected
    return {'name': name, 'browser': expected, 'blood': actual, 'delta': delta, 'tolerance': tolerance, 'pass': abs(delta) <= tolerance}


def add_box_checks(checks, label, blood, reference, keys=('x', 'y', 'width', 'height'), tolerance=1.0):
    for key in keys:
        checks.append(close(f'{label} {key}', blood[key], reference[key], tolerance))


def pill_box(im, y, left_range, right_range, x_probe, y_range):
    def luminous(c):
        return c[0] if c[0] == c[1] == c[2] else 0
    left = None
    for x in range(left_range[0], left_range[1] + 1):
        if luminous(im.getpixel((x, y))) > 30:
            left = x
            break
    right = None
    for x in range(right_range[1], right_range[0] - 1, -1):
        if luminous(im.getpixel((x, y))) > 30:
            right = x
            break
    top = None
    bottom = None
    for yy in range(y_range[0], y_range[1] + 1):
        if luminous(im.getpixel((x_probe, yy))) > 35:
            if top is None:
                top = yy
            bottom = yy
    if left is None or right is None or top is None or bottom is None:
        raise ValueError(f'pill border not found at y={y}')
    return {'x': float(left), 'y': float(top), 'right': float(right), 'bottom': float(bottom), 'width': float(right - left + 1), 'height': float(bottom - top + 1)}

def compare_list(ref_im, blood_im):
    checks = []
    ref_card = exact_fill(ref_im, (320, 218, 1200, 305), SURFACE)
    blood_card = exact_fill(blood_im, (320, 218, 1200, 305), SURFACE)
    add_box_checks(checks, 'command row surface', blood_card, ref_card)

    ref_search = bordered_box(ref_im, (900, 105, 1200, 175), 150)
    blood_search = bordered_box(blood_im, (900, 105, 1200, 175), 150)
    add_box_checks(checks, 'search border box', blood_search, ref_search)

    ref_tile = connected_exact(ref_im, (370, 257), (350, 230, 420, 285), BG)
    blood_tile = connected_exact(blood_im, (370, 257), (350, 230, 420, 285), BG)
    add_box_checks(checks, 'command icon tile', blood_tile, ref_tile, keys=('x', 'y', 'width', 'height'), tolerance=1.5)

    ref_switch = bright_fill(ref_im, (1120, 238, 1180, 280))
    blood_switch = bright_fill(blood_im, (1120, 238, 1180, 280))
    add_box_checks(checks, 'enabled switch bright bbox', blood_switch, ref_switch, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)

    ref_new = bright_fill(ref_im, (1112, 170, 1200, 215))
    blood_new = bright_fill(blood_im, (1112, 170, 1200, 215))
    add_box_checks(checks, 'new button bright bbox', blood_new, ref_new, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)

    ref_title_ink = ink_bbox(ref_im, (410, 232, 620, 260), SURFACE)
    blood_title_ink = ink_bbox(blood_im, (410, 232, 620, 260), SURFACE)
    checks.append(close('command title first ink x', blood_title_ink['x'], ref_title_ink['x'], 1.5))
    checks.append(close('command title first ink y', blood_title_ink['y'], ref_title_ink['y'], 1.5))
    ref_desc_ink = ink_bbox(ref_im, (410, 257, 720, 284), SURFACE, 45)
    blood_desc_ink = ink_bbox(blood_im, (410, 257, 720, 284), SURFACE, 45)
    checks.append(close('command description first ink x', blood_desc_ink['x'], ref_desc_ink['x'], 1.5))
    checks.append(close('command description first ink y', blood_desc_ink['y'], ref_desc_ink['y'], 1.5))

    ref_scope = pill_box(ref_im, 139, (345, 360), (545, 560), 450, (118, 158))
    blood_scope = pill_box(blood_im, 139, (345, 360), (545, 560), 450, (118, 158))
    add_box_checks(checks, 'scope trigger', blood_scope, ref_scope)

    exact_colors = ref_card and blood_card and exact_fill
    color_pass = ref_im.getpixel((500, 228)) == blood_im.getpixel((500, 228)) and ref_im.getpixel((300, 228)) == blood_im.getpixel((300, 228))
    checks.append({'name': 'row surface and page background exact colors', 'browser': [ref_im.getpixel((500, 228)), ref_im.getpixel((300, 228))], 'blood': [blood_im.getpixel((500, 228)), blood_im.getpixel((300, 228))], 'delta': 0 if color_pass else 'different', 'tolerance': 'exact', 'pass': color_pass})
    return checks, {
        'browserCard': ref_card, 'bloodCard': blood_card,
        'browserSearch': ref_search, 'bloodSearch': blood_search,
        'browserTile': ref_tile, 'bloodTile': blood_tile,
        'browserSwitch': ref_switch, 'bloodSwitch': blood_switch,
        'browserNew': ref_new, 'bloodNew': blood_new,
        'browserTitleInk': ref_title_ink, 'bloodTitleInk': blood_title_ink,
        'browserDescriptionInk': ref_desc_ink, 'bloodDescriptionInk': blood_desc_ink,
        'browserScope': ref_scope, 'bloodScope': blood_scope,
    }


def compare_form(ref_im, blood_im):
    checks = []
    regions = {
        'name input': (340, 180, 590, 240, 100),
        'description input': (340, 245, 1190, 310, 500),
        'argument-hint input': (340, 315, 1190, 380, 500),
        'prompt textarea': (340, 390, 1190, 530, 500),
    }
    raw = {}
    for label, (x0, y0, x1, y1, min_count) in regions.items():
        ref = bordered_box(ref_im, (x0, y0, x1, y1), min_count)
        blood = bordered_box(blood_im, (x0, y0, x1, y1), min_count)
        add_box_checks(checks, label, blood, ref)
        raw[label] = {'browser': ref, 'blood': blood}

    label_regions = {
        'name label ink': ((360, 165, 570, 195), BG, 80),
        'description label ink': ((360, 232, 700, 265), BG, 80),
        'prompt label ink': ((360, 370, 570, 405), BG, 80),
    }
    for label, (region, bg, threshold) in label_regions.items():
        ref = ink_bbox(ref_im, region, bg, threshold)
        blood = ink_bbox(blood_im, region, bg, threshold)
        checks.append(close(f'{label} x', blood['x'], ref['x'], 1.5))
        checks.append(close(f'{label} y', blood['y'], ref['y'], 1.5))
        raw[label] = {'browser': ref, 'blood': blood}

    ref_scope = pill_box(ref_im, 184, (955, 970), (1155, 1175), 1050, (165, 202))
    blood_scope = pill_box(blood_im, 184, (955, 970), (1155, 1175), 1050, (165, 202))
    add_box_checks(checks, 'form scope trigger', blood_scope, ref_scope)
    raw['form scope trigger'] = {'browser': ref_scope, 'blood': blood_scope}

    breadcrumb_regions = {
        'breadcrumb parent ink': ((279, 14, 376, 43), 55),
        'breadcrumb chevron ink': ((376, 17, 390, 38), 18),
        'breadcrumb current ink': ((390, 14, 512, 43), 55),
    }
    for label, (region, threshold) in breadcrumb_regions.items():
        ref = ink_bbox(ref_im, region, BG, threshold)
        blood = ink_bbox(blood_im, region, BG, threshold)
        checks.append(close(f'{label} x', blood['x'], ref['x'], 1.5))
        checks.append(close(f'{label} y', blood['y'], ref['y'], 1.5))
        raw[label] = {'browser': ref, 'blood': blood}
    exact_header_surface = ref_im.getpixel((280, 20)) == blood_im.getpixel((280, 20)) and ref_im.getpixel((500, 20)) == blood_im.getpixel((500, 20))
    checks.append({'name': 'breadcrumb exact header surface colors', 'browser': [ref_im.getpixel((280, 20)), ref_im.getpixel((500, 20))], 'blood': [blood_im.getpixel((280, 20)), blood_im.getpixel((500, 20))], 'delta': 0 if exact_header_surface else 'different', 'tolerance': 'exact', 'pass': exact_header_surface})

    # The disabled Save button is translucent in both runtimes. Compare the
    # exact input fill instead of depending on alpha-specific disabled raster.
    color_pass = ref_im.getpixel((500, 210)) == blood_im.getpixel((500, 210)) and ref_im.getpixel((500, 450)) == blood_im.getpixel((500, 450))
    checks.append({'name': 'form input exact fill colors', 'browser': [ref_im.getpixel((500, 210)), ref_im.getpixel((500, 450))], 'blood': [blood_im.getpixel((500, 210)), blood_im.getpixel((500, 450))], 'delta': 0 if color_pass else 'different', 'tolerance': 'exact', 'pass': color_pass})
    return checks, raw


def compare(ref_list, blood_list, ref_form, blood_form):
    rl, bl, rf, bf = map(load, [ref_list, blood_list, ref_form, blood_form])
    list_checks, list_raw = compare_list(rl, bl)
    form_checks, form_raw = compare_form(rf, bf)
    checks = list_checks + form_checks
    return {
        'status': 'pass' if all(c['pass'] for c in checks) else 'fail',
        'passed': sum(1 for c in checks if c['pass']),
        'total': len(checks),
        'checks': checks,
        'raw': {'list': list_raw, 'form': form_raw},
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('reference_list')
    parser.add_argument('blood_list')
    parser.add_argument('reference_form')
    parser.add_argument('blood_form')
    parser.add_argument('out_json')
    args = parser.parse_args()
    result = compare(args.reference_list, args.blood_list, args.reference_form, args.blood_form)
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({'status': result['status'], 'passed': result['passed'], 'total': result['total']}, indent=2))
    if result['status'] != 'pass':
        for check in result['checks']:
            if not check['pass']:
                print('FAIL', check)
        raise SystemExit(1)


if __name__ == '__main__':
    main()
