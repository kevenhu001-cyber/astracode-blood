#!/usr/bin/env python3
"""Compare real ZCode and Blood Workspace File Search raster measurements.

Coordinates are logical CSS pixels in 1280x800 scale-1 captures. The browser
reference is only a measurement harness; AstraCode remains a native Blood app.
"""
import argparse
import json
from pathlib import Path

from PIL import Image

CARD = (43, 43, 43)
BG = (22, 22, 22)


def load(path):
    return Image.open(path).convert('RGB')


def longest_run_at(im, y, color):
    best = None
    start = None
    for x in range(im.width):
        match = im.getpixel((x, y)) == color
        if match and start is None:
            start = x
        if start is not None and (not match or x == im.width - 1):
            end = x if match and x == im.width - 1 else x - 1
            if best is None or end - start + 1 > best[1] - best[0] + 1:
                best = (start, end)
            start = None
    return best


def card_measurement(im):
    # A row safely inside the card but above the editor text. The exact fill is
    # the browser/Blood border-box interior; add one pixel of border per side.
    row = 190
    run = longest_run_at(im, row, CARD)
    if run is None or run[1] - run[0] + 1 < 700:
        raise ValueError('card fill run not found')
    top = None
    for y in range(150, 230):
        candidate = longest_run_at(im, y, CARD)
        if candidate and candidate[1] - candidate[0] + 1 >= 700:
            top = y
            break
    if top is None:
        raise ValueError('card top not found')
    return {
        'x': float(run[0] - 1),
        'y': float(top - 1),
        'width': float(run[1] - run[0] + 3),
        'interior_fill': '#%02x%02x%02x' % im.getpixel((500, 190)),
        'outside_fill': '#%02x%02x%02x' % im.getpixel((340, 190)),
    }


def ink_bbox(im, region, base):
    x0, y0, x1, y1 = region
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = im.getpixel((x, y))
            if max(abs(p[0] - base[0]), abs(p[1] - base[1]), abs(p[2] - base[2])) > 25 and max(p) > 70:
                pts.append((x, y))
    if not pts:
        raise ValueError(f'ink not found in {region}')
    return {
        'x': float(min(x for x, _ in pts)),
        'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)),
        'bottom': float(max(y for _, y in pts)),
    }


def ink_clusters(im, y0, y1, x0=368, x1=1166):
    clusters = []
    inside = False
    start = 0
    for y in range(y0, y1):
        n = 0
        for x in range(x0, x1):
            p = im.getpixel((x, y))
            if max(abs(p[0] - CARD[0]), abs(p[1] - CARD[1]), abs(p[2] - CARD[2])) > 25 and max(p) > 70:
                n += 1
        if n > 2 and not inside:
            start = y
            inside = True
        if inside and n <= 2:
            clusters.append((start, y - 1))
            inside = False
    if inside:
        clusters.append((start, y1 - 1))
    # Chromium and Blood break ink coverage differently at anti-aliased row
    # edges. Merge tiny coverage gaps inside one text line before measuring pitch.
    merged = []
    for cluster in clusters:
        if merged and cluster[0] - merged[-1][1] <= 4:
            merged[-1] = (merged[-1][0], cluster[1])
        else:
            merged.append(cluster)
    return merged


def white_button_bbox(im):
    # Center-row white pixels in the Save button. Restricted before the second
    # button so white foreground text in outline buttons cannot leak in.
    pts = []
    for y in range(700, 760):
        for x in range(350, 445):
            if min(im.getpixel((x, y))) > 230:
                pts.append((x, y))
    if not pts:
        raise ValueError('save button fill not found')
    return {
        'x': float(min(x for x, _ in pts)),
        'y': float(min(y for _, y in pts)),
        'right': float(max(x for x, _ in pts)),
        'bottom': float(max(y for _, y in pts)),
    }


def close(name, actual, expected, tolerance=1.0):
    delta = actual - expected
    return {'name': name, 'browser': expected, 'blood': actual, 'delta': delta, 'tolerance': tolerance, 'pass': abs(delta) <= tolerance}


def compare(ref_top, blood_top, ref_bottom, blood_bottom):
    rt, bt, rb, bb = map(load, [ref_top, blood_top, ref_bottom, blood_bottom])
    ref_card, blood_card = card_measurement(rt), card_measurement(bt)
    ref_desc = ink_bbox(rt, (351, 110, 1183, 170), BG)
    blood_desc = ink_bbox(bt, (351, 110, 1183, 170), BG)
    ref_hint = ink_bbox(rt, (360, 180, 1170, 245), CARD)
    blood_hint = ink_bbox(bt, (360, 180, 1170, 245), CARD)
    ref_editor = ink_bbox(rt, (360, 245, 1170, 280), CARD)
    blood_editor = ink_bbox(bt, (360, 245, 1170, 280), CARD)
    ref_clusters = ink_clusters(rt, 245, 330)
    blood_clusters = ink_clusters(bt, 245, 330)
    ref_pitch = ref_clusters[1][0] - ref_clusters[0][0] if len(ref_clusters) >= 2 else -1.0
    blood_pitch = blood_clusters[1][0] - blood_clusters[0][0] if len(blood_clusters) >= 2 else -1.0

    # Mouse-wheel scrolling is quantized independently in the two runtimes.
    # Normalize bottom captures by the first common visible editor glyph row.
    ref_rows = ink_clusters(rb, 450, 650, 360, 700)
    blood_rows = ink_clusters(bb, 450, 650, 360, 700)
    scroll_delta = (blood_rows[0][0] - ref_rows[0][0]) if ref_rows and blood_rows else 0.0
    ref_save = white_button_bbox(rb)
    blood_save = white_button_bbox(bb)
    blood_save_norm = dict(blood_save)

    checks = [
        close('card x', blood_card['x'], ref_card['x']),
        close('card y', blood_card['y'], ref_card['y']),
        close('card width', blood_card['width'], ref_card['width']),
        close('description first ink x', blood_desc['x'], ref_desc['x']),
        close('description first ink y', blood_desc['y'], ref_desc['y']),
        close('template hint first ink x', blood_hint['x'], ref_hint['x']),
        close('template hint first ink y', blood_hint['y'], ref_hint['y']),
        close('editor first ink x', blood_editor['x'], ref_editor['x']),
        close('editor first ink y', blood_editor['y'], ref_editor['y']),
        close('editor line pitch', float(blood_pitch), float(ref_pitch)),
        close('save fill left normalized', blood_save_norm['x'], ref_save['x']),
        close('save fill top normalized', blood_save_norm['y'], ref_save['y']),
        close('save fill right normalized', blood_save_norm['right'], ref_save['right'], 2.0),
        close('save fill bottom normalized', blood_save_norm['bottom'], ref_save['bottom'], 2.0),
    ]
    color_pass = ref_card['interior_fill'] == blood_card['interior_fill'] and ref_card['outside_fill'] == blood_card['outside_fill']
    checks.append({'name': 'card and background exact fill colors', 'browser': [ref_card['interior_fill'], ref_card['outside_fill']], 'blood': [blood_card['interior_fill'], blood_card['outside_fill']], 'delta': 0 if color_pass else 'different', 'tolerance': 'exact', 'pass': color_pass})
    return {
        'status': 'pass' if all(c['pass'] for c in checks) else 'fail',
        'passed': sum(1 for c in checks if c['pass']),
        'total': len(checks),
        'scrollDeltaPx': scroll_delta,
        'checks': checks,
        'raw': {
            'browserCard': ref_card, 'bloodCard': blood_card,
            'browserDescription': ref_desc, 'bloodDescription': blood_desc,
            'browserHint': ref_hint, 'bloodHint': blood_hint,
            'browserEditorInk': ref_editor, 'bloodEditorInk': blood_editor,
            'browserSaveInk': ref_save, 'bloodSaveInk': blood_save,
        },
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('reference_top')
    parser.add_argument('blood_top')
    parser.add_argument('reference_bottom')
    parser.add_argument('blood_bottom')
    parser.add_argument('out_json')
    args = parser.parse_args()
    result = compare(args.reference_top, args.blood_top, args.reference_bottom, args.blood_bottom)
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps({'status': result['status'], 'passed': result['passed'], 'total': result['total']}, indent=2))
    if result['status'] != 'pass':
        raise SystemExit(1)


if __name__ == '__main__':
    main()
