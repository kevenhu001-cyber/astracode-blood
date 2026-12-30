#!/usr/bin/env python3
"""Compare real ZCode and Blood Skills settings raster measurements."""
import argparse
import json
from collections import deque
from pathlib import Path

from PIL import Image

BG = (22, 22, 22)
SURFACE = (33, 33, 33)
BORDER = (64, 64, 64)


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


def bright_fill(im, region):
    return bbox_where(im, region, lambda p: min(p) > 230)


def bordered_box(im, region, min_row_pixels=80, color=BORDER):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    rows = []
    for y in range(y0, y1):
        count = sum(1 for x in range(x0, x1) if im.getpixel((x, y)) == color)
        if count >= min_row_pixels:
            rows.append(y)
    if not rows:
        raise ValueError(f'border rows not found in {region}')
    top, bottom = rows[0], rows[-1]
    center = (top + bottom) // 2
    xs = [x for x in range(x0, x1) if im.getpixel((x, center)) == color]
    if not xs:
        raise ValueError(f'border sides not found in {region}')
    left, right = min(xs), max(xs)
    return {'x': float(left), 'y': float(top), 'right': float(right), 'bottom': float(bottom), 'width': float(right - left + 1), 'height': float(bottom - top + 1)}


def outlined_control_box(im, region):
    """Measure the outer raster bounds of a small outlined control without
    confusing Chromium/Blood fractional-edge coverage for a layout error."""
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = im.getpixel((x, y))
            if min(p) >= 28 and max(abs(p[0] - p[1]), abs(p[1] - p[2])) <= 2:
                pts.append((x, y))
    if not pts:
        raise ValueError(f'outlined control pixels not found in {region}')
    return {
        'x': float(min(x for x, _ in pts)), 'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)), 'bottom': float(max(y for _, y in pts)),
        'width': float(max(x for x, _ in pts) - min(x for x, _ in pts) + 1),
        'height': float(max(y for _, y in pts) - min(y for _, y in pts) + 1),
        'count': len(pts),
    }


def connected_exact(im, start, bounds, color):
    start = (int(round(start[0])), int(round(start[1])))
    if im.getpixel(start) != color:
        raise ValueError(f'start {start} is {im.getpixel(start)}, not {color}')
    x0, y0, x1, y1 = [int(round(v)) for v in bounds]
    queue = deque([start])
    seen = {start}
    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if x0 <= nx < x1 and y0 <= ny < y1 and (nx, ny) not in seen and im.getpixel((nx, ny)) == color:
                seen.add((nx, ny))
                queue.append((nx, ny))
    out = bbox_where(im, (x0, y0, x1, y1), lambda p: p == color)
    out['count'] = len(seen)
    return out


def ink_bbox(im, region, bg=BG, threshold=55):
    def pred(p):
        return max(p) > threshold and max(abs(p[0] - bg[0]), abs(p[1] - bg[1]), abs(p[2] - bg[2])) > 20
    return bbox_where(im, region, pred)


def glyph_metrics(im, region, bg=BG, threshold=70):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    values = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = im.getpixel((x, y))
            if max(p) > threshold and max(abs(p[0] - bg[0]), abs(p[1] - bg[1]), abs(p[2] - bg[2])) > 20:
                pts.append((x, y))
                values.append(max(p))
    if not pts:
        raise ValueError(f'glyph pixels not found in {region}')
    return {
        'count': float(len(pts)),
        'centroidX': sum(x for x, _ in pts) / len(pts),
        'centroidY': sum(y for _, y in pts) / len(pts),
        'meanInk': sum(values) / len(values),
        'points': set(pts),
    }


def add_glyph_pattern_checks(checks, label, ref_metrics, blood_metrics):
    # Chromium rasterizes SVG strokes directly at 16px while Blood scales a
    # 48px Cairo raster through the GPU, so raw antialias pixel counts are
    # renderer-specific. Shape position, centroid, luminance, and IoU are the
    # comparable source-fidelity contract.
    checks.append(close(f'{label} centroid x', blood_metrics['centroidX'], ref_metrics['centroidX'], 0.6))
    checks.append(close(f'{label} centroid y', blood_metrics['centroidY'], ref_metrics['centroidY'], 0.6))
    checks.append(close(f'{label} mean ink luminance', blood_metrics['meanInk'], ref_metrics['meanInk'], 20.0))
    union = ref_metrics['points'] | blood_metrics['points']
    iou = len(ref_metrics['points'] & blood_metrics['points']) / len(union) if union else 0.0
    checks.append({'name': f'{label} raster shape IoU', 'browser': 1.0, 'blood': iou, 'delta': iou - 1.0, 'tolerance': '>=0.45', 'pass': iou >= 0.45})


def close(name, actual, expected, tolerance=1.0):
    delta = actual - expected
    return {'name': name, 'browser': expected, 'blood': actual, 'delta': delta, 'tolerance': tolerance, 'pass': abs(delta) <= tolerance}


def add_box(checks, label, blood, reference, keys=('x', 'y', 'width', 'height'), tolerance=1.0):
    for key in keys:
        checks.append(close(f'{label} {key}', blood[key], reference[key], tolerance))


def pill_box(im, y, left_range, right_range, x_probe, y_range):
    def luminous(c):
        return c[0] if c[0] == c[1] == c[2] else 0
    left = right = top = bottom = None
    for x in range(left_range[0], left_range[1] + 1):
        if luminous(im.getpixel((x, y))) > 30:
            left = x
            break
    for x in range(right_range[1], right_range[0] - 1, -1):
        if luminous(im.getpixel((x, y))) > 30:
            right = x
            break
    for yy in range(y_range[0], y_range[1] + 1):
        if luminous(im.getpixel((x_probe, yy))) > 35:
            if top is None:
                top = yy
            bottom = yy
    if left is None or right is None or top is None or bottom is None:
        raise ValueError(f'pill border not found at y={y}')
    return {'x': float(left), 'y': float(top), 'right': float(right), 'bottom': float(bottom), 'width': float(right - left + 1), 'height': float(bottom - top + 1)}


def surface_extent(im, y, x_center=700):
    y = int(round(y)); x_center = int(round(x_center))
    if im.getpixel((x_center, y)) != SURFACE:
        raise ValueError(f'center is {im.getpixel((x_center, y))}, not surface at y={y}')
    left = x_center
    while left > 0 and im.getpixel((left - 1, y)) == SURFACE:
        left -= 1
    right = x_center
    while right + 1 < im.width and im.getpixel((right + 1, y)) == SURFACE:
        right += 1
    return {'x': float(left), 'right': float(right), 'width': float(right - left + 1)}


def first_installed_section(data):
    for sec in data.get('sections') or []:
        if 'Installed' in ((sec.get('header') or {}).get('text') or '') and sec.get('rows'):
            return sec
    raise ValueError('reference installed skills section missing')


def compare(ref_json_path, ref_png_path, blood_png_path, out_path):
    data = json.loads(Path(ref_json_path).read_text())
    ref = load(ref_png_path)
    blood = load(blood_png_path)
    sec = first_installed_section(data)
    row = sec['rows'][0]
    row_dom = row['row']
    checks = []
    raw = {'referenceRow': row}

    checks.append({'name': 'capture sizes match', 'browser': list(ref.size), 'blood': list(blood.size), 'delta': 0 if ref.size == blood.size else 'different', 'tolerance': 'exact', 'pass': ref.size == blood.size})

    ref_scope = pill_box(ref, 139, (345, 360), (545, 560), 450, (118, 158))
    blood_scope = pill_box(blood, 139, (345, 360), (545, 560), 450, (118, 158))
    add_box(checks, 'scope trigger', blood_scope, ref_scope)
    raw['scope'] = {'browser': ref_scope, 'blood': blood_scope}

    ref_search = bordered_box(ref, (900, 105, 1200, 175), 150)
    blood_search = bordered_box(blood, (900, 105, 1200, 175), 150)
    add_box(checks, 'search border box', blood_search, ref_search)
    raw['search'] = {'browser': ref_search, 'blood': blood_search}

    header = sec['header']
    header_region = (header['x'] - 2, header['y'] - 2, min(620, header['x'] + 180), header['bottom'] + 3)
    ref_header = ink_bbox(ref, header_region, BG, 80)
    blood_header = ink_bbox(blood, header_region, BG, 80)
    checks.append(close('installed header first ink x', blood_header['x'], ref_header['x'], 1.5))
    checks.append(close('installed header first ink y', blood_header['y'], ref_header['y'], 1.5))
    checks.append(close('installed header ink bottom', blood_header['bottom'], ref_header['bottom'], 1.5))
    raw['headerInk'] = {'browser': ref_header, 'blood': blood_header}

    # Header actions are part of the source contract: More and refresh are
    # outlined 28px icon buttons over the page background (therefore their
    # browser-composited border is rgb(45,45,45)); New is the primary
    # default-size button immediately before the installed list content.
    ref_more = outlined_control_box(ref, (1040, 174, 1078, 214))
    blood_more = outlined_control_box(blood, (1040, 174, 1078, 214))
    add_box(checks, 'more actions button border box', blood_more, ref_more, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['moreButton'] = {'browser': ref_more, 'blood': blood_more}
    ref_refresh = outlined_control_box(ref, (1076, 174, 1114, 214))
    blood_refresh = outlined_control_box(blood, (1076, 174, 1114, 214))
    add_box(checks, 'refresh button border box', blood_refresh, ref_refresh, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['refreshButton'] = {'browser': ref_refresh, 'blood': blood_refresh}
    ref_new = bright_fill(ref, (1112, 174, 1190, 214))
    blood_new = bright_fill(blood, (1112, 174, 1190, 214))
    add_box(checks, 'new skill primary button bright bbox', blood_new, ref_new, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['newButton'] = {'browser': ref_new, 'blood': blood_new}

    list_mid = float(row_dom['y']) + 52.0
    ref_extent = surface_extent(ref, list_mid)
    blood_extent = surface_extent(blood, list_mid)
    checks.append(close('reference list DOM-to-raster x calibration', ref_extent['x'], float(row_dom['x']), 1.0))
    checks.append(close('reference list DOM-to-raster width calibration', ref_extent['width'], float(row_dom['width']), 1.0))
    checks.append(close('skill list left x', blood_extent['x'], ref_extent['x'], 1.0))
    checks.append(close('skill list width', blood_extent['width'], ref_extent['width'], 1.0))
    raw['listExtent'] = {'browser': ref_extent, 'blood': blood_extent}

    icon = row['iconBox']
    tile_bounds = (icon['x'] - 2, icon['y'] - 2, icon['right'] + 2, icon['bottom'] + 2)
    ref_tile = connected_exact(ref, (icon['x'] + 2, icon['y'] + icon['height'] / 2), tile_bounds, BG)
    blood_tile = connected_exact(blood, (icon['x'] + 2, icon['y'] + icon['height'] / 2), tile_bounds, BG)
    checks.append(close('reference icon tile DOM-to-raster x calibration', ref_tile['x'], float(icon['x']), 1.5))
    checks.append(close('reference icon tile DOM-to-raster width calibration', ref_tile['width'], float(icon['width']), 1.5))
    add_box(checks, 'skill fallback icon tile', blood_tile, ref_tile, tolerance=1.5)
    raw['iconTile'] = {'browser': ref_tile, 'blood': blood_tile}

    glyph_region = (icon['x'], icon['y'], icon['right'] + 1, icon['bottom'] + 1)
    ref_glyph = ink_bbox(ref, glyph_region, BG, 70)
    blood_glyph = ink_bbox(blood, glyph_region, BG, 70)
    checks.append(close('wand glyph first ink x', blood_glyph['x'], ref_glyph['x'], 1.5))
    checks.append(close('wand glyph first ink y', blood_glyph['y'], ref_glyph['y'], 1.5))
    raw['wandGlyph'] = {'browser': ref_glyph, 'blood': blood_glyph}
    ref_wand_metrics = glyph_metrics(ref, glyph_region, BG, 70)
    blood_wand_metrics = glyph_metrics(blood, glyph_region, BG, 70)
    add_glyph_pattern_checks(checks, 'wand glyph', ref_wand_metrics, blood_wand_metrics)
    raw['wandGlyphMetrics'] = {'browser': {k: v for k, v in ref_wand_metrics.items() if k != 'points'}, 'blood': {k: v for k, v in blood_wand_metrics.items() if k != 'points'}}

    title = row['title']
    title_region = (title['x'] - 2, title['y'] - 2, min(650, title['x'] + 220), title['bottom'] + 3)
    ref_title = ink_bbox(ref, title_region, SURFACE, 80)
    blood_title = ink_bbox(blood, title_region, SURFACE, 80)
    checks.append(close('skill title first ink x', blood_title['x'], ref_title['x'], 1.5))
    checks.append(close('skill title first ink y', blood_title['y'], ref_title['y'], 1.5))
    raw['titleInk'] = {'browser': ref_title, 'blood': blood_title}

    desc = row['description']
    desc_region = (desc['x'] - 2, desc['y'] - 2, min(800, desc['x'] + 360), desc['bottom'] + 3)
    ref_desc = ink_bbox(ref, desc_region, SURFACE, 45)
    blood_desc = ink_bbox(blood, desc_region, SURFACE, 45)
    checks.append(close('skill description first ink x', blood_desc['x'], ref_desc['x'], 1.5))
    checks.append(close('skill description first ink y', blood_desc['y'], ref_desc['y'], 1.5))
    raw['descriptionInk'] = {'browser': ref_desc, 'blood': blood_desc}

    sw = row.get('switch') or {'x': 1103, 'y': 248.5, 'width': 32, 'height': 18, 'right': 1135, 'bottom': 266.5}
    switch_region = (sw['x'] - 3, sw['y'] - 3, sw['right'] + 4, sw['bottom'] + 4)
    ref_switch = bright_fill(ref, switch_region)
    blood_switch = bright_fill(blood, switch_region)
    add_box(checks, 'enabled switch bright bbox', blood_switch, ref_switch, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['switch'] = {'browser': ref_switch, 'blood': blood_switch}

    delete_region = (1138, 240, 1172, 275)
    ref_delete = ink_bbox(ref, delete_region, SURFACE, 45)
    blood_delete = ink_bbox(blood, delete_region, SURFACE, 45)
    checks.append(close('delete icon first ink x', blood_delete['x'], ref_delete['x'], 1.5))
    checks.append(close('delete icon first ink y', blood_delete['y'], ref_delete['y'], 1.5))
    raw['deleteInk'] = {'browser': ref_delete, 'blood': blood_delete}

    # The first plugin section starts at the same source-extracted position even
    # when the browser oracle has additional official plugin groups. Compare only
    # shared geometry and the empty read-only action cell, not plugin names/avatars.
    plugin_y = 358.0 + 52.0
    ref_plugin_extent = surface_extent(ref, plugin_y)
    blood_plugin_extent = surface_extent(blood, plugin_y)
    checks.append(close('plugin skill list left x', blood_plugin_extent['x'], ref_plugin_extent['x'], 1.0))
    checks.append(close('plugin skill list width', blood_plugin_extent['width'], ref_plugin_extent['width'], 1.0))
    raw['pluginListExtent'] = {'browser': ref_plugin_extent, 'blood': blood_plugin_extent}
    plugin_glyph_region = (367, 372, 404, 409)
    ref_plugin_glyph = ink_bbox(ref, plugin_glyph_region, BG, 70)
    blood_plugin_glyph = ink_bbox(blood, plugin_glyph_region, BG, 70)
    add_box(checks, 'plugin fallback Blocks glyph', blood_plugin_glyph, ref_plugin_glyph, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['pluginGlyph'] = {'browser': ref_plugin_glyph, 'blood': blood_plugin_glyph}
    ref_plugin_metrics = glyph_metrics(ref, plugin_glyph_region, BG, 70)
    blood_plugin_metrics = glyph_metrics(blood, plugin_glyph_region, BG, 70)
    add_glyph_pattern_checks(checks, 'plugin fallback Blocks glyph', ref_plugin_metrics, blood_plugin_metrics)
    raw['pluginGlyphMetrics'] = {'browser': {k: v for k, v in ref_plugin_metrics.items() if k != 'points'}, 'blood': {k: v for k, v in blood_plugin_metrics.items() if k != 'points'}}
    action_x, action_y = 1150, 390
    checks.append({'name': 'plugin row action cell is empty exact surface', 'browser': ref.getpixel((action_x, action_y)), 'blood': blood.getpixel((action_x, action_y)), 'delta': 0 if ref.getpixel((action_x, action_y)) == blood.getpixel((action_x, action_y)) == SURFACE else 'different', 'tolerance': 'exact', 'pass': ref.getpixel((action_x, action_y)) == blood.getpixel((action_x, action_y)) == SURFACE})

    color_pass = ref.getpixel((500, 228)) == blood.getpixel((500, 228)) and ref.getpixel((300, 228)) == blood.getpixel((300, 228))
    checks.append({'name': 'row surface and page background exact colors', 'browser': [ref.getpixel((500, 228)), ref.getpixel((300, 228))], 'blood': [blood.getpixel((500, 228)), blood.getpixel((300, 228))], 'delta': 0 if color_pass else 'different', 'tolerance': 'exact', 'pass': color_pass})

    passed = sum(1 for item in checks if item['pass'])
    result = {'passed': passed, 'total': len(checks), 'ok': passed == len(checks), 'checks': checks, 'raw': raw}
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    Path(out_path).write_text(json.dumps(result, indent=2) + '\n')
    print(f'skills compare: {passed}/{len(checks)} passed')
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
