#!/usr/bin/env python3
"""Compare real ZCode and Blood Commands plugin-group raster measurements.

Coordinates are logical pixels in 1280x800 scale-1 captures. The browser app is
only a measurement oracle; the product UI remains native Blood.
"""
import argparse
import json
from collections import deque
from pathlib import Path

from PIL import Image

BG = (22, 22, 22)
SURFACE = (33, 33, 33)
SEPARATOR = (44, 44, 44)


def load(path):
    return Image.open(path).convert('RGB')


def close(name, actual, expected, tolerance=1.0):
    delta = actual - expected
    return {'name': name, 'browser': expected, 'blood': actual, 'delta': delta, 'tolerance': tolerance, 'pass': abs(delta) <= tolerance}


def exact_pixels(im, region, color):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    for y in range(max(0, y0), min(im.height, y1)):
        for x in range(max(0, x0), min(im.width, x1)):
            if im.getpixel((x, y)) == color:
                pts.append((x, y))
    if not pts:
        raise ValueError(f'color {color} not found in {region}')
    return pts


def bbox(pts):
    return {
        'x': float(min(x for x, _ in pts)),
        'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)),
        'bottom': float(max(y for _, y in pts)),
        'width': float(max(x for x, _ in pts) - min(x for x, _ in pts) + 1),
        'height': float(max(y for _, y in pts) - min(y for _, y in pts) + 1),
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
    out = bbox(seen)
    out['count'] = len(seen)
    return out


def ink_bbox(im, region, bg, threshold):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    for y in range(max(0, y0), min(im.height, y1)):
        for x in range(max(0, x0), min(im.width, x1)):
            p = im.getpixel((x, y))
            if max(p) > threshold and max(abs(p[0] - bg[0]), abs(p[1] - bg[1]), abs(p[2] - bg[2])) > 18:
                pts.append((x, y))
    if not pts:
        raise ValueError(f'ink not found in {region}')
    return bbox(pts)


def surface_extent(im, y, x_center=700):
    y = int(round(y))
    x_center = int(round(x_center))
    if im.getpixel((x_center, y)) != SURFACE:
        raise ValueError(f'center is {im.getpixel((x_center, y))}, not surface at y={y}')
    left = x_center
    while left > 0 and im.getpixel((left - 1, y)) == SURFACE:
        left -= 1
    right = x_center
    while right + 1 < im.width and im.getpixel((right + 1, y)) == SURFACE:
        right += 1
    return {'x': float(left), 'right': float(right), 'width': float(right - left + 1)}


def separator_rows(im, x, y0, y1):
    rows = []
    x = int(round(x))
    for y in range(int(round(y0)), min(im.height, int(round(y1)))):
        count = sum(1 for xx in range(max(0, x - 200), min(im.width, x + 200)) if im.getpixel((xx, y)) == SEPARATOR)
        if count >= 200:
            rows.append(float(y))
    return rows


def add_box(checks, label, blood, reference, keys=('x', 'y', 'width', 'height'), tolerance=1.0):
    for key in keys:
        checks.append(close(f'{label} {key}', blood[key], reference[key], tolerance))


def section(data):
    sections = data.get('sections') or []
    for item in sections:
        header = item.get('header') or {}
        if 'Installed' not in (header.get('text') or '') and item.get('rows'):
            return item
    raise ValueError('reference plugin section missing')


def compare(ref_json_path, ref_png_path, blood_png_path, out_path):
    data = json.loads(Path(ref_json_path).read_text())
    ref = load(ref_png_path)
    blood = load(blood_png_path)
    plugin = section(data)
    header = plugin['header']
    lst = plugin['list']
    rows = plugin['rows']
    checks = []
    raw = {'referenceSection': plugin}

    checks.append({'name': 'capture sizes match', 'browser': list(ref.size), 'blood': list(blood.size), 'delta': 0 if ref.size == blood.size else 'different', 'tolerance': 'exact', 'pass': ref.size == blood.size})
    checks.append({'name': 'reference has grouped plugin rows', 'browser': len(rows), 'blood': 'raster', 'delta': 0 if len(rows) >= 8 else 'missing', 'tolerance': '>=8 reference oracle', 'pass': len(rows) >= 8})

    # Raster-vs-DOM calibration proves that DOM coordinates and the captured browser raster are on the same scale.
    row0 = rows[0]
    ref_dom_list_x = float(lst['x'])
    ref_dom_list_y = float(lst['y'])
    ref_dom_list_w = float(lst['width'])
    ref_list_extent = surface_extent(ref, ref_dom_list_y + 52.0)
    blood_list_extent = surface_extent(blood, ref_dom_list_y + 52.0)
    checks.append(close('reference list DOM-to-raster x calibration', ref_list_extent['x'], ref_dom_list_x, 1.0))
    checks.append(close('reference list DOM-to-raster width calibration', ref_list_extent['width'], ref_dom_list_w, 1.0))
    checks.append(close('plugin list left x', blood_list_extent['x'], ref_list_extent['x'], 1.0))
    checks.append(close('plugin list width', blood_list_extent['width'], ref_list_extent['width'], 1.0))
    raw['listExtent'] = {'browser': ref_list_extent, 'blood': blood_list_extent}

    # Header ink position and exact vertical rhythm.
    header_region = (header['x'] - 2, header['y'] - 2, min(650, header['x'] + 180), header['bottom'] + 3)
    ref_header_ink = ink_bbox(ref, header_region, BG, 90)
    blood_header_ink = ink_bbox(blood, header_region, BG, 90)
    checks.append(close('plugin group header first ink x', blood_header_ink['x'], ref_header_ink['x'], 1.5))
    checks.append(close('plugin group header first ink y', blood_header_ink['y'], ref_header_ink['y'], 1.5))
    checks.append(close('plugin group header ink bottom', blood_header_ink['bottom'], ref_header_ink['bottom'], 1.5))
    raw['headerInk'] = {'browser': ref_header_ink, 'blood': blood_header_ink}

    # First row: source geometry is 65 px high, separated by one 1 px line.
    first_top = ref_dom_list_y
    ref_row_extent = surface_extent(ref, first_top + 52.0)
    blood_row_extent = surface_extent(blood, first_top + 52.0)
    checks.append(close('first plugin row left x', blood_row_extent['x'], ref_row_extent['x'], 1.0))
    checks.append(close('first plugin row width', blood_row_extent['width'], ref_row_extent['width'], 1.0))
    raw['firstRowExtent'] = {'browser': ref_row_extent, 'blood': blood_row_extent}

    icon = row0['iconBox']
    tile_bounds = (icon['x'] - 2, icon['y'] - 2, icon['right'] + 2, icon['bottom'] + 2)
    ref_tile = connected_exact(ref, (icon['x'] + 2, icon['y'] + icon['height'] / 2), tile_bounds, BG)
    blood_tile = connected_exact(blood, (icon['x'] + 2, icon['y'] + icon['height'] / 2), tile_bounds, BG)
    checks.append(close('reference icon tile DOM-to-raster x calibration', ref_tile['x'], float(icon['x']), 1.5))
    checks.append(close('reference icon tile DOM-to-raster width calibration', ref_tile['width'], float(icon['width']), 1.5))
    add_box(checks, 'plugin fallback icon tile', blood_tile, ref_tile, tolerance=1.5)
    raw['iconTile'] = {'browser': ref_tile, 'blood': blood_tile}

    # The inline-plugin reference has no marketplace listing, so both implementations use the upstream Terminal fallback.
    glyph_region = (icon['x'], icon['y'], icon['right'] + 1, icon['bottom'] + 1)
    ref_glyph = ink_bbox(ref, glyph_region, BG, 80)
    blood_glyph = ink_bbox(blood, glyph_region, BG, 80)
    checks.append(close('terminal fallback glyph first ink x', blood_glyph['x'], ref_glyph['x'], 1.5))
    checks.append(close('terminal fallback glyph first ink y', blood_glyph['y'], ref_glyph['y'], 1.5))
    raw['terminalGlyph'] = {'browser': ref_glyph, 'blood': blood_glyph}

    title = row0['title']
    title_region = (title['x'] - 2, title['y'] - 2, min(760, title['x'] + 320), title['bottom'] + 3)
    ref_title_ink = ink_bbox(ref, title_region, SURFACE, 80)
    blood_title_ink = ink_bbox(blood, title_region, SURFACE, 80)
    checks.append(close('plugin command title first ink x', blood_title_ink['x'], ref_title_ink['x'], 1.5))
    checks.append(close('plugin command title first ink y', blood_title_ink['y'], ref_title_ink['y'], 1.5))
    raw['titleInk'] = {'browser': ref_title_ink, 'blood': blood_title_ink}

    desc = row0['description']
    desc_region = (desc['x'] - 2, desc['y'] - 2, min(1000, desc['x'] + 520), desc['bottom'] + 3)
    ref_desc_ink = ink_bbox(ref, desc_region, SURFACE, 45)
    blood_desc_ink = ink_bbox(blood, desc_region, SURFACE, 45)
    checks.append(close('plugin command description first ink x', blood_desc_ink['x'], ref_desc_ink['x'], 1.5))
    checks.append(close('plugin command description first ink y', blood_desc_ink['y'], ref_desc_ink['y'], 1.5))
    raw['descriptionInk'] = {'browser': ref_desc_ink, 'blood': blood_desc_ink}

    # Separators encode both the 65 px row height and the 66 px row pitch.
    ref_seps = separator_rows(ref, 700, ref_dom_list_y, min(ref.height, lst['bottom']))
    blood_seps = separator_rows(blood, 700, ref_dom_list_y, min(blood.height, lst['bottom']))
    compare_count = min(len(ref_seps), len(blood_seps), 6)
    checks.append({'name': 'at least six visible plugin separators', 'browser': len(ref_seps), 'blood': len(blood_seps), 'delta': len(blood_seps) - len(ref_seps), 'tolerance': 'exact for visible rows', 'pass': compare_count >= 6 and len(ref_seps) == len(blood_seps)})
    for i in range(compare_count):
        checks.append(close(f'plugin separator {i + 1} y', blood_seps[i], ref_seps[i], 1.0))
    if compare_count >= 2:
        checks.append(close('plugin row pitch', blood_seps[1] - blood_seps[0], ref_seps[1] - ref_seps[0], 0.5))
    raw['separators'] = {'browser': ref_seps, 'blood': blood_seps}

    # Upstream plugin rows are read-only: no switch/edit hit target in the right action cell.
    action_y = int(round(first_top + 32))
    action_x = int(round(float(lst['right']) - 32))
    ref_action = ref.getpixel((action_x, action_y))
    blood_action = blood.getpixel((action_x, action_y))
    checks.append({'name': 'plugin row action cell is empty exact surface', 'browser': ref_action, 'blood': blood_action, 'delta': 0 if ref_action == blood_action == SURFACE else 'different', 'tolerance': 'exact', 'pass': ref_action == blood_action == SURFACE})

    passed = sum(1 for item in checks if item['pass'])
    result = {'passed': passed, 'total': len(checks), 'ok': passed == len(checks), 'checks': checks, 'raw': raw}
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    Path(out_path).write_text(json.dumps(result, indent=2) + '\n')
    print(f"plugin group compare: {passed}/{len(checks)} passed")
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
