#!/usr/bin/env python3
"""Validate the real Linux skill-tool detail against the browser CSS contract."""
import json
import re
import sys
from pathlib import Path
from PIL import Image

BG = (22, 22, 22)
PANEL = (32, 32, 32)
BORDER = (54, 54, 54)
CHIP = (43, 43, 43)

SPEC_NAMES = [
    'icon_size', 'can_toggle', 'hide_secondary_when_open', 'content_top_padding',
    'panel_gap_y', 'panel_margin_bottom', 'panel_radius', 'panel_border_width',
    'panel_padding_x', 'panel_padding_y', 'header_gap_y', 'skill_row_gap',
    'chip_radius', 'chip_padding_x', 'chip_padding_y', 'args_gap', 'font_size',
    'line_height', 'output_max_height', 'output_pre_wrap', 'output_break_words',
    'output_scrollable', 'summary_primary_mono', 'summary_secondary_mono',
]
EXPECTED_SPEC = {
    'icon_size': 16.0, 'can_toggle': 1.0, 'hide_secondary_when_open': 1.0,
    'content_top_padding': 8.0, 'panel_gap_y': 12.0, 'panel_margin_bottom': 8.0,
    'panel_radius': 12.0, 'panel_border_width': 1.0, 'panel_padding_x': 16.0,
    'panel_padding_y': 12.0, 'header_gap_y': 4.0, 'skill_row_gap': 8.0,
    'chip_radius': 6.0, 'chip_padding_x': 8.0, 'chip_padding_y': 4.0,
    'args_gap': 8.0, 'font_size': 14.0, 'line_height': 21.0,
    'output_max_height': 100.0, 'output_pre_wrap': 1.0, 'output_break_words': 1.0,
    'output_scrollable': 1.0, 'summary_primary_mono': 1.0, 'summary_secondary_mono': 1.0,
}

def read_spec(path):
    text = Path(path).read_text()
    def number(name):
        m = re.search(rf"{name}: f32 = ([0-9.]+)", text)
        return float(m.group(1)) if m else None
    return {name: number(name) for name in SPEC_NAMES}, text

def panel_bbox(im, x_center=600, y0=190, y1=470):
    rows = []
    for y in range(y0, y1):
        if im.getpixel((x_center, y)) in (PANEL, BORDER):
            rows.append(y)
    if not rows:
        return None
    # Use the longest contiguous run, avoiding unrelated panel-like pixels.
    runs = []
    start = prev = rows[0]
    for y in rows[1:]:
        if y == prev + 1:
            prev = y
        else:
            runs.append((start, prev))
            start = prev = y
    runs.append((start, prev))
    top, bottom = max(runs, key=lambda r: r[1] - r[0])
    mid = (top + bottom) // 2
    xs = [x for x in range(260, 1270) if im.getpixel((x, mid)) in (PANEL, BORDER)]
    if not xs:
        return None
    return {'left': min(xs), 'right': max(xs), 'top': top, 'bottom': bottom,
            'width': max(xs) - min(xs) + 1, 'height': bottom - top + 1}

def chip_bbox(im, panel):
    # Text antialiasing can coincidentally hit the chip color. Use the long
    # contiguous fill run inside the rounded chip rather than every exact pixel.
    runs = []
    for y in range(panel['top'] + 4, min(panel['top'] + 48, panel['bottom'])):
        best = None
        start = None
        for x in range(panel['left'] + 4, min(panel['left'] + 280, panel['right'])):
            match = im.getpixel((x, y)) == CHIP
            if match and start is None:
                start = x
            if start is not None and (not match or x == min(panel['left'] + 280, panel['right']) - 1):
                end = x - 1 if not match else x
                if best is None or end - start > best[1] - best[0]:
                    best = (start, end)
                start = None
        if best and best[1] - best[0] + 1 >= 20:
            runs.append((y, best[0], best[1]))
    if not runs:
        return None
    return {'left': min(x for _, x, _ in runs), 'top': min(y for y, _, _ in runs),
            'right': max(x2 for _, _, x2 in runs), 'bottom': max(y for y, _, _ in runs),
            'width': max(x2 for _, _, x2 in runs) - min(x for _, x, _ in runs) + 1,
            'height': max(y for y, _, _ in runs) - min(y for y, _, _ in runs) + 1}

def ink_clusters(im, x0, x1, y0, y1, bg):
    rows = []
    for y in range(y0, y1):
        count = 0
        xs = []
        for x in range(x0, x1):
            c = im.getpixel((x, y))
            if c != bg and c != BORDER and c != CHIP and sum(c) > 90:
                count += 1
                xs.append(x)
        if count >= 3:
            rows.append((y, min(xs), count))
    clusters = []
    for y, x, count in rows:
        if not clusters or y > clusters[-1][-1][0] + 1:
            clusters.append([])
        clusters[-1].append((y, x, count))
    return [{'top': c[0][0], 'bottom': c[-1][0], 'left': min(i[1] for i in c), 'rows': len(c)} for c in clusters]

def measure_browser_raster(path):
    im = Image.open(path).convert('RGB')
    # Browser fixture panel starts at x=0/y=8; avoid its one-pixel border.
    clusters = ink_clusters(im, 20, 260, 55, 110, PANEL)
    return {'clusters': clusters,
            'firstInkOffset': clusters[0]['top'] - 8 if clusters else None,
            'pitch': clusters[1]['top'] - clusters[0]['top'] if len(clusters) > 1 else None}

def measure_blood(path):
    im = Image.open(path).convert('RGB')
    panel = panel_bbox(im)
    if not panel:
        return {'panel': None}
    chip = chip_bbox(im, panel)
    content_x = panel['left'] + 17
    clusters = ink_clusters(im, content_x, panel['left'] + 650, panel['top'] + 45, panel['bottom'] - 2, PANEL)
    return {'panel': panel, 'chip': chip, 'clusters': clusters,
            'firstInkOffset': clusters[0]['top'] - panel['top'] if clusters else None,
            'pitch': clusters[1]['top'] - clusters[0]['top'] if len(clusters) > 1 else None,
            'firstInkX': clusters[0]['left'] if clusters else None,
            'panelFill': im.getpixel((panel['left'] + 200, panel['top'] + 50)),
            'panelBorder': im.getpixel((panel['left'], (panel['top'] + panel['bottom']) // 2))}

def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/skilltool-validation')
    repo = Path(sys.argv[2] if len(sys.argv) > 2 else '/home/ubuntu/repos/astracode-blood')
    browser = json.loads((out / 'browser.json').read_text()) if (out / 'browser.json').exists() else {}
    browser_raster = measure_browser_raster(out / 'browser.png') if (out / 'browser.png').exists() else {}
    blood = measure_blood(out / 'expanded.png')
    collapsed_panel = measure_blood(out / 'recollapsed.png')['panel'] if (out / 'recollapsed.png').exists() else None
    scrolled = measure_blood(out / 'scrolled.png') if (out / 'scrolled.png').exists() else None
    mode = sys.argv[3] if len(sys.argv) > 3 else 'short'
    expected_panel_h = 167.0 if mode == 'long' else 109.0
    expected_outer_h = 183.0 if mode == 'long' else 125.0
    expected_output_h = 100.0 if mode == 'long' else 42.0
    spec, blood_source = read_spec(repo / 'desktop/zcode_skill_tool_generated.blood')
    checks = []
    def check(name, actual, expected, ok):
        checks.append({'name': name, 'actual': actual, 'expected': expected, 'ok': bool(ok)})
    mismatches = {k: spec.get(k) for k, v in EXPECTED_SPEC.items() if spec.get(k) != v}
    check('generated skill contract exact', mismatches, {}, mismatches == {})
    check('generated labels exact', [x in blood_source for x in ['Running skill', 'Unknown skill', 'No output.', 'Args']], [True] * 4, all(x in blood_source for x in ['Running skill', 'Unknown skill', 'No output.', 'Args']))
    if browser:
        check('browser panel width', browser.get('panel', {}).get('width'), 968, browser.get('panel', {}).get('width') == 968)
        check('browser panel height', browser.get('panel', {}).get('height'), expected_panel_h, browser.get('panel', {}).get('height') == expected_panel_h)
        check('browser outer height', browser.get('outer', {}).get('height'), expected_outer_h, browser.get('outer', {}).get('height') == expected_outer_h)
        check('browser chip height', browser.get('skillChip', {}).get('height'), 29, browser.get('skillChip', {}).get('height') == 29)
        check('browser output measured height', browser.get('output', {}).get('height'), expected_output_h, browser.get('output', {}).get('height') == expected_output_h)
    if browser_raster:
        check('browser optical output offset', browser_raster.get('firstInkOffset'), 58, browser_raster.get('firstInkOffset') == 58)
        check('browser optical output pitch', browser_raster.get('pitch'), 21, browser_raster.get('pitch') == 21)
    p = blood.get('panel')
    check('blood panel detected', p is not None, True, p is not None)
    if p:
        check('blood panel width', p['width'], 968, p['width'] == 968)
        check('blood panel height', p['height'], expected_panel_h, p['height'] == expected_panel_h)
        check('blood panel fill exact', blood['panelFill'], PANEL, blood['panelFill'] == PANEL)
        check('blood panel border exact', blood['panelBorder'], BORDER, blood['panelBorder'] == BORDER)
    c = blood.get('chip')
    check('blood chip detected', c is not None, True, c is not None)
    if c and p:
        check('blood chip height', c['height'], 29, c['height'] == 29)
        check('blood chip content-top offset', c['top'] - p['top'], 13, c['top'] - p['top'] == 13)
        check('blood chip optical left offset', c['left'] - p['left'], '51±1px glyph geometry', abs((c['left'] - p['left']) - 51) <= 1)
    if browser_raster:
        check('blood optical output offset', blood.get('firstInkOffset'), browser_raster.get('firstInkOffset'), blood.get('firstInkOffset') == browser_raster.get('firstInkOffset'))
        check('blood optical output pitch', blood.get('pitch'), browser_raster.get('pitch'), blood.get('pitch') == browser_raster.get('pitch'))
    check('blood output content left offset', None if not p or blood.get('firstInkX') is None else blood['firstInkX'] - p['left'], '17±1px glyph side bearing', p is not None and blood.get('firstInkX') is not None and abs((blood['firstInkX'] - p['left']) - 17) <= 1)
    if scrolled:
        expanded_panel = p
        scrolled_panel = scrolled.get('panel')
        check('scroll keeps long output viewport geometry', scrolled_panel, expanded_panel, scrolled_panel == expanded_panel)
        shift = None if blood.get('firstInkOffset') is None or scrolled.get('firstInkOffset') is None else blood['firstInkOffset'] - scrolled['firstInkOffset']
        check('nested output wheel scroll moves content upward', shift, '>=3px', shift is not None and shift >= 3)
        if expanded_panel and scrolled_panel and (out / 'scrolled.png').exists():
            from PIL import Image as ScrollImage
            before_im = ScrollImage.open(out / 'expanded.png').convert('RGB')
            after_im = ScrollImage.open(out / 'scrolled.png').convert('RGB')
            x0 = expanded_panel['left'] + 17
            y0 = expanded_panel['top'] + 52
            box = (x0, y0, min(x0 + 500, expanded_panel['right'] - 1), expanded_panel['bottom'] - 4)
            before_bytes = before_im.crop(box).tobytes()
            after_bytes = after_im.crop(box).tobytes()
            crop_delta = sum(1 for index in range(0, len(before_bytes), 3) if before_bytes[index:index + 3] != after_bytes[index:index + 3])
        else:
            crop_delta = 0
        check('nested output wheel scroll changes visible lines', crop_delta, '>1000 pixels', crop_delta > 1000)
    check('skill click recollapses detail', collapsed_panel, None, collapsed_panel is None)
    passed = sum(1 for item in checks if item['ok'])
    result = {'passed': passed, 'total': len(checks), 'checks': checks, 'browser': browser, 'browserRaster': browser_raster, 'blood': blood}
    (out / 'skill-tool-validation.json').write_text(json.dumps(result, indent=2) + '\n')
    print(f'passed {passed}/{len(checks)}')
    for item in checks:
        print(('ok' if item['ok'] else 'FAIL'), item['name'], item['actual'], 'expected', item['expected'])
    return 0 if passed == len(checks) else 1

if __name__ == '__main__':
    raise SystemExit(main())
