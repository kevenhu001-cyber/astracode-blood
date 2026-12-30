#!/usr/bin/env python3
"""Validate the real Linux fallback-tool detail against the browser CSS contract."""
import json
import re
import sys
from pathlib import Path
from PIL import Image

BG = (22, 22, 22)
PANEL = (26, 26, 26)
BORDER = (49, 49, 49)

SPEC_NAMES = [
    'icon_size', 'copy_icon_size', 'can_toggle', 'content_top_padding', 'panel_gap_y',
    'panel_radius', 'panel_border_width', 'panel_padding', 'section_gap_y',
    'section_separator_border_width', 'section_separator_padding_top', 'header_min_height',
    'header_gap_x', 'header_font_size', 'header_line_height', 'copy_button_size',
    'copy_button_radius', 'content_max_height', 'font_size', 'line_height',
    'parameter_grid_gap_x', 'parameter_grid_gap_y', 'parameter_key_fraction',
    'parameter_value_fraction', 'surface_alpha_dark', 'surface_rgb_dark',
    'surface_alpha_light', 'surface_rgb_light', 'result_string_uses_sans',
    'parameter_primitive_grid',
]
EXPECTED_SPEC = {
    'icon_size': 16.0, 'copy_icon_size': 14.0, 'can_toggle': 1.0,
    'content_top_padding': 8.0, 'panel_gap_y': 12.0, 'panel_radius': 12.0,
    'panel_border_width': 1.0, 'panel_padding': 12.0, 'section_gap_y': 8.0,
    'section_separator_border_width': 1.0, 'section_separator_padding_top': 12.0,
    'header_min_height': 24.0, 'header_gap_x': 8.0, 'header_font_size': 12.0,
    'header_line_height': 18.0, 'copy_button_size': 28.0, 'copy_button_radius': 8.0,
    'content_max_height': 240.0, 'font_size': 14.0, 'line_height': 21.0,
    'parameter_grid_gap_x': 12.0, 'parameter_grid_gap_y': 6.0,
    'surface_alpha_dark': 0.02, 'surface_rgb_dark': 255.0,
    'surface_alpha_light': 0.012, 'surface_rgb_light': 13.0,
    'result_string_uses_sans': 1.0, 'parameter_primitive_grid': 1.0,
}

def read_spec(path):
    text = Path(path).read_text()
    def number(name):
        m = re.search(rf"    pub {name}: f32 = ([0-9.]+)", text)
        return float(m.group(1)) if m else None
    return {name: number(name) for name in SPEC_NAMES}, text

def panel_bbox(im, x_center=620, y0=175, y1=520):
    rows = []
    for y in range(y0, y1):
        if im.getpixel((x_center, y)) in (PANEL, BORDER):
            rows.append(y)
    if not rows:
        return None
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
    xs = [x for x in range(270, 1275) if im.getpixel((x, mid)) in (PANEL, BORDER)]
    if not xs:
        return None
    return {'left': min(xs), 'right': max(xs), 'top': top, 'bottom': bottom,
            'width': max(xs) - min(xs) + 1, 'height': bottom - top + 1}

def separator_rows(im, panel):
    rows = []
    for y in range(panel['top'] + 2, panel['bottom'] - 1):
        count = 0
        for x in range(panel['left'] + 20, panel['right'] - 20):
            if im.getpixel((x, y)) == BORDER:
                count += 1
        if count > 500:
            rows.append(y)
    return rows

def ink_clusters(im, x0, x1, y0, y1):
    rows = []
    for y in range(y0, y1):
        xs = []
        for x in range(x0, x1):
            c = im.getpixel((x, y))
            if c not in (PANEL, BORDER, BG) and sum(c) > 100:
                xs.append(x)
        if len(xs) >= 2:
            rows.append((y, min(xs), len(xs)))
    clusters = []
    for row in rows:
        if not clusters or row[0] > clusters[-1][-1][0] + 1:
            clusters.append([])
        clusters[-1].append(row)
    return [{'top': c[0][0], 'bottom': c[-1][0], 'left': min(i[1] for i in c), 'rows': len(c)} for c in clusters]

def measure(path):
    im = Image.open(path).convert('RGB')
    panel = panel_bbox(im)
    if not panel:
        return {'panel': None}
    sep = separator_rows(im, panel)
    clusters = ink_clusters(im, panel['left'] + 13, min(panel['left'] + 700, panel['right']), panel['top'] + 2, panel['bottom'] - 2)
    mid = (panel['top'] + panel['bottom']) // 2
    return {
        'panel': panel,
        'separatorRows': sep,
        'separatorOffset': sep[0] - panel['top'] if sep else None,
        'clusters': clusters,
        'panelFill': im.getpixel((panel['left'] + 200, panel['top'] + 30)),
        'panelBorder': im.getpixel((panel['left'], mid)),
    }

def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/fallbacktool-validation')
    repo = Path(sys.argv[2] if len(sys.argv) > 2 else '/home/ubuntu/repos/astracode-blood')
    browser = json.loads((out / 'browser.json').read_text()) if (out / 'browser.json').exists() else {}
    blood = measure(out / 'expanded.png')
    collapsed_panel = measure(out / 'recollapsed.png')['panel'] if (out / 'recollapsed.png').exists() else None
    spec, blood_source = read_spec(repo / 'desktop/zcode_fallback_tool_generated.blood')
    checks = []
    def check(name, actual, expected, ok):
        checks.append({'name': name, 'actual': actual, 'expected': expected, 'ok': bool(ok)})
    mismatches = {k: spec.get(k) for k, v in EXPECTED_SPEC.items() if spec.get(k) != v}
    check('generated fallback contract exact', mismatches, {}, mismatches == {})
    labels = ['Parameters', 'Result', 'No parameters', 'Waiting for result', 'No result available']
    check('generated labels exact', [x in blood_source for x in labels], [True] * len(labels), all(x in blood_source for x in labels))
    check('generated parameter fractions exact', (spec.get('parameter_key_fraction'), spec.get('parameter_value_fraction')), ('1/3', '2/3'), abs(spec.get('parameter_key_fraction') - 1/3) < 0.00001 and abs(spec.get('parameter_value_fraction') - 2/3) < 0.00001)
    if browser:
        check('browser outer height', browser.get('outer', {}).get('height'), 173, browser.get('outer', {}).get('height') == 173)
        check('browser panel geometry', (browser.get('panel', {}).get('width'), browser.get('panel', {}).get('height')), (968, 165), browser.get('panel', {}).get('width') == 968 and browser.get('panel', {}).get('height') == 165)
        check('browser parameters section geometry', (browser.get('parametersSection', {}).get('x'), browser.get('parametersSection', {}).get('y'), browser.get('parametersSection', {}).get('width'), browser.get('parametersSection', {}).get('height')), (13, 21, 942, 57), (browser.get('parametersSection', {}).get('x'), browser.get('parametersSection', {}).get('y'), browser.get('parametersSection', {}).get('width'), browser.get('parametersSection', {}).get('height')) == (13, 21, 942, 57))
        check('browser copy button geometry', (browser.get('parametersCopy', {}).get('x'), browser.get('parametersCopy', {}).get('width'), browser.get('parametersCopy', {}).get('height')), (927, 28, 28), (browser.get('parametersCopy', {}).get('x'), browser.get('parametersCopy', {}).get('width'), browser.get('parametersCopy', {}).get('height')) == (927, 28, 28))
        check('browser result section geometry', (browser.get('resultSection', {}).get('y'), browser.get('resultSection', {}).get('height'), browser.get('resultHeader', {}).get('y'), browser.get('resultContent', {}).get('y')), (90, 70, 103, 139), (browser.get('resultSection', {}).get('y'), browser.get('resultSection', {}).get('height'), browser.get('resultHeader', {}).get('y'), browser.get('resultContent', {}).get('y')) == (90, 70, 103, 139))
    p = blood.get('panel')
    check('blood panel detected', p is not None, True, p is not None)
    if p:
        check('blood panel width', p['width'], 968, p['width'] == 968)
        check('blood panel height', p['height'], 165, p['height'] == 165)
        check('blood translucent panel fill exact', blood['panelFill'], PANEL, blood['panelFill'] == PANEL)
        check('blood composited panel border exact', blood['panelBorder'], BORDER, blood['panelBorder'] == BORDER)
        check('blood section separator offset', blood.get('separatorOffset'), 82, blood.get('separatorOffset') == 82)
        # Browser optical ink appears at panel offsets 22 (header), 54 (No parameters), 135 (result).
        offsets = [c['top'] - p['top'] for c in blood.get('clusters', [])]
        check('blood detail has four optical text groups', len(blood.get('clusters', [])), '>=4', len(blood.get('clusters', [])) >= 4)
        check('blood optical content positions match browser contract', offsets[:4], '[22±2,54±2,105±2,135±2]', len(offsets) >= 4 and abs(offsets[0] - 22) <= 2 and abs(offsets[1] - 54) <= 2 and abs(offsets[2] - 105) <= 2 and abs(offsets[3] - 135) <= 2)
    if (out / 'after-copy.png').exists() and p:
        before_im = Image.open(out / 'expanded.png').convert('RGB')
        after_im = Image.open(out / 'after-copy.png').convert('RGB')
        x0 = p['left'] + 927
        y0 = p['top'] + 21
        box = (x0, y0, x0 + 28, y0 + 28)
        before_bytes = before_im.crop(box).tobytes()
        after_bytes = after_im.crop(box).tobytes()
        copy_delta = sum(1 for index in range(0, len(before_bytes), 3) if before_bytes[index:index + 3] != after_bytes[index:index + 3])
        check('copy button switches to persistent copied feedback icon', copy_delta, '>10 pixels', copy_delta > 10)
    clipboard = (out / 'clipboard.txt').read_text() if (out / 'clipboard.txt').exists() else None
    if clipboard is not None:
        check('parameters copy button writes real clipboard', clipboard, '{}', clipboard == '{}')
    check('fallback click recollapses detail', collapsed_panel, None, collapsed_panel is None)
    passed = sum(1 for item in checks if item['ok'])
    result = {'passed': passed, 'total': len(checks), 'checks': checks, 'browser': browser, 'blood': blood}
    (out / 'fallback-tool-validation.json').write_text(json.dumps(result, indent=2) + '\n')
    print(f'passed {passed}/{len(checks)}')
    for item in checks:
        print(('ok' if item['ok'] else 'FAIL'), item['name'], item['actual'], 'expected', item['expected'])
    return 0 if passed == len(checks) else 1

if __name__ == '__main__':
    raise SystemExit(main())
