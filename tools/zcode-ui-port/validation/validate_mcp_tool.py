#!/usr/bin/env python3
"""Validate the real Linux MCP tool detail against the browser CSS contract."""
import json
import re
import sys
from pathlib import Path
from PIL import Image

BG = (22, 22, 22)
PANEL = (43, 43, 43)
BORDER = (64, 64, 64)

SPEC_NAMES = [
    'icon_size', 'compact_result_max_length', 'outer_margin_bottom', 'outer_gap_y',
    'outer_padding_y', 'result_radius', 'result_border_width', 'result_padding_x',
    'result_padding_y', 'result_max_height', 'details_gap_y', 'details_padding_top',
    'details_section_gap_y', 'detail_label_font_size', 'body_font_size', 'line_height',
    'call_details_chevron_size', 'call_details_margin_left', 'parameters_max_height',
    'compact_json_detection', 'compact_length_rule', 'lifecycle_summary_only',
    'repeated_prefix_removal', 'plugin_server_namespace', 'stopped_summary_status',
]
EXPECTED_SPEC = {
    'icon_size': 16.0, 'compact_result_max_length': 160.0, 'outer_margin_bottom': 8.0,
    'outer_gap_y': 12.0, 'outer_padding_y': 4.0, 'result_radius': 12.0,
    'result_border_width': 1.0, 'result_padding_x': 12.0, 'result_padding_y': 8.0,
    'result_max_height': 288.0, 'details_gap_y': 12.0, 'details_padding_top': 8.0,
    'details_section_gap_y': 6.0, 'detail_label_font_size': 12.0,
    'body_font_size': 14.0, 'line_height': 21.0, 'call_details_chevron_size': 14.0,
    'call_details_margin_left': -8.0, 'parameters_max_height': 288.0,
    'compact_json_detection': 1.0, 'compact_length_rule': 1.0,
    'lifecycle_summary_only': 1.0, 'repeated_prefix_removal': 1.0,
    'plugin_server_namespace': 1.0, 'stopped_summary_status': 1.0,
}

def read_spec(path):
    text = Path(path).read_text()
    def number(name):
        m = re.search(rf"    pub {name}: f32 = (-?[0-9.]+)", text)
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

def first_ink_in_range(im, x0, x1, y0=200, y1=218):
    for x in range(x0, x1):
        for y in range(y0, y1):
            c = im.getpixel((x, y))
            if sum(c) > 100 and c != BG:
                return x
    return None

def summary_measure(path):
    im = Image.open(path).convert('RGB')
    return {
        'iconFirstX': first_ink_in_range(im, 284, 308),
        'kindFirstX': first_ink_in_range(im, 306, 338),
        'serverFirstX': first_ink_in_range(im, 346, 452),
        'primaryFirstX': first_ink_in_range(im, 452, 530),
    }

def surface_rows(im, x_center=620, y0=175, y1=650):
    rows = []
    for y in range(y0, y1):
        if im.getpixel((x_center, y)) in (PANEL, BORDER):
            rows.append(y)
    runs = []
    for y in rows:
        if not runs or y > runs[-1][1] + 1:
            runs.append([y, y])
        else:
            runs[-1][1] = y
    surfaces = []
    for top, bottom in runs:
        if bottom - top + 1 < 8:
            continue
        mid = (top + bottom) // 2
        xs = [x for x in range(270, 1275) if im.getpixel((x, mid)) in (PANEL, BORDER)]
        if xs:
            surfaces.append({'left': min(xs), 'right': max(xs), 'top': top, 'bottom': bottom,
                             'width': max(xs) - min(xs) + 1, 'height': bottom - top + 1})
    return surfaces

def ink_rows(im, x0, x1, y0, y1):
    rows = []
    for y in range(y0, y1):
        xs = []
        for x in range(x0, x1):
            c = im.getpixel((x, y))
            if c not in (BG, PANEL, BORDER) and sum(c) > 50:
                xs.append(x)
        if len(xs) >= 2:
            rows.append((y, min(xs), max(xs), len(xs)))
    return rows

def measure(path):
    im = Image.open(path).convert('RGB')
    panel = panel_bbox(im)
    if not panel:
        return {'panel': None}
    mid = (panel['top'] + panel['bottom']) // 2
    outer_top = panel['top'] - 4
    rows = ink_rows(im, panel['left'], panel['left'] + 180, panel['bottom'] + 1, panel['bottom'] + 45)
    text_rows = [r for r in rows if r[1] >= panel['left'] + 17]
    chevron_rows = [r for r in rows if r[1] < panel['left'] + 17]
    return {
        'panel': panel,
        'fill': im.getpixel((panel['left'] + 100, panel['top'] + 20)),
        'border': im.getpixel((panel['left'], mid)),
        'textFirst': {'xOffset': text_rows[0][1] - panel['left'], 'yOffset': text_rows[0][0] - outer_top} if text_rows else None,
        'chevronFirst': {'xOffset': chevron_rows[0][1] - panel['left'], 'yOffset': chevron_rows[0][0] - outer_top} if chevron_rows else None,
    }

def motion_surface_span(path, x=620, y0=210, y1=560):
    if not path.exists():
        return None
    im = Image.open(path).convert('RGB')
    rows = []
    for y in range(y0, y1):
        c = im.getpixel((x, y))
        if c != BG and max(c) > 24:
            rows.append(y)
    if not rows:
        return None
    return {'top': rows[0], 'bottom': rows[-1], 'height': rows[-1] - rows[0] + 1}

def motion_sequence_spans(out, prefix):
    spans = []
    for ms in (120, 180, 240):
        span = motion_surface_span(out / f'{prefix}-{ms}.png')
        if span is not None:
            spans.append((ms, span['height'], span))
    return spans

def bright_motion_rows(path):
    if not path.exists():
        return []
    im = Image.open(path).convert('RGB')
    rows = []
    for y in range(150, 700):
        count = 0
        for x in range(288, 360):
            c = im.getpixel((x, y))
            if c != BG and sum(c) > 520:
                count += 1
        if count >= 1:
            rows.append(y)
    clusters = []
    for y in rows:
        if not clusters or y > clusters[-1][-1] + 1:
            clusters.append([])
        clusters[-1].append(y)
    return [cluster[0] for cluster in clusters]

def bright_motion_position(path):
    rows = bright_motion_rows(path)
    return rows[-1] if rows else None

def motion_positions(out, prefix):
    positions = []
    for ms in (120, 180, 240):
        pos = bright_motion_position(out / f'{prefix}-{ms}.png')
        if pos is not None:
            positions.append((ms, pos))
    return positions

def measure_details(path):
    im = Image.open(path).convert('RGB')
    surfaces = surface_rows(im)
    result = {'surfaces': surfaces}
    if len(surfaces) >= 2:
        first, second = surfaces[0], surfaces[1]
        outer_top = first['top'] - 4
        rows = ink_rows(im, first['left'], first['left'] + 90, outer_top + 84, second['top'])
        result.update({
            'first': first,
            'second': second,
            'secondTopOffset': second['top'] - outer_top,
            'secondFill': im.getpixel((second['left'] + 100, second['top'] + 20)),
            'secondBorder': im.getpixel((second['left'], (second['top'] + second['bottom']) // 2)),
            'labelFirst': {'xOffset': rows[0][1] - first['left'], 'yOffset': rows[0][0] - outer_top} if rows else None,
        })
    return result

def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/mcptool-validation')
    repo = Path(sys.argv[2] if len(sys.argv) > 2 else '/home/ubuntu/repos/astracode-blood')
    browser = json.loads((out / 'browser.json').read_text()) if (out / 'browser.json').exists() else {}
    blood = measure(out / 'expanded.png')
    browser_details = json.loads((out / 'browser-details.json').read_text()) if (out / 'browser-details.json').exists() else {}
    blood_details = measure_details(out / 'details-expanded.png') if (out / 'details-expanded.png').exists() else {'surfaces': []}
    browser_summary = json.loads((out / 'browser-summary.json').read_text()) if (out / 'browser-summary.json').exists() else {}
    blood_summary = summary_measure(out / 'collapsed.png') if (out / 'collapsed.png').exists() else {}
    collapsed_panel = measure(out / 'recollapsed.png')['panel'] if (out / 'recollapsed.png').exists() else None
    spec, blood_source = read_spec(repo / 'desktop/zcode_mcp_tool_generated.blood')
    checks = []
    def check(name, actual, expected, ok):
        checks.append({'name': name, 'actual': actual, 'expected': expected, 'ok': bool(ok)})
    mismatches = {k: spec.get(k) for k, v in EXPECTED_SPEC.items() if spec.get(k) != v}
    check('generated MCP contract exact', mismatches, {}, mismatches == {})
    labels = ['View call details', 'Result', 'Copy result', 'Toggle line wrapping', 'Description', 'Parameters']
    check('generated labels exact', [x in blood_source for x in labels], [True] * len(labels), all(x in blood_source for x in labels))
    if browser:
        check('browser outer geometry', (browser.get('outer', {}).get('width'), browser.get('outer', {}).get('height')), (968, 83), (browser.get('outer', {}).get('width'), browser.get('outer', {}).get('height')) == (968, 83))
        check('browser compact result geometry', (browser.get('result', {}).get('x'), browser.get('result', {}).get('y'), browser.get('result', {}).get('width'), browser.get('result', {}).get('height')), (0, 4, 968, 39), (browser.get('result', {}).get('x'), browser.get('result', {}).get('y'), browser.get('result', {}).get('width'), browser.get('result', {}).get('height')) == (0, 4, 968, 39))
        check('browser details trigger geometry', (browser.get('details', {}).get('x'), browser.get('details', {}).get('y'), browser.get('details', {}).get('width'), browser.get('details', {}).get('height')), (-8, 55, 144, 24), (browser.get('details', {}).get('x'), browser.get('details', {}).get('y'), browser.get('details', {}).get('width'), browser.get('details', {}).get('height')) == (-8, 55, 144, 24))
        check('browser optical trigger positions', (browser.get('chevron', {}).get('x'), browser.get('chevron', {}).get('y'), browser.get('detailsLabel', {}).get('x')), (1, 60, 19), (browser.get('chevron', {}).get('x'), browser.get('chevron', {}).get('y'), browser.get('detailsLabel', {}).get('x')) == (1, 60, 19))
    p = blood.get('panel')
    check('blood compact result detected', p is not None, True, p is not None)
    if p:
        check('blood compact result width', p['width'], 968, p['width'] == 968)
        check('blood compact result height', p['height'], 39, p['height'] == 39)
        check('blood result fill exact', blood['fill'], PANEL, blood['fill'] == PANEL)
        check('blood composited result border exact', blood['border'], BORDER, blood['border'] == BORDER)
        tf = blood.get('textFirst')
        cf = blood.get('chevronFirst')
        check('blood details text optical position matches browser', tf, {'xOffset': 19, 'yOffset': 61}, tf is not None and abs(tf['xOffset'] - 19) <= 1 and abs(tf['yOffset'] - 61) <= 1)
        check('blood details chevron optical position matches browser', cf, {'xOffset': 5, 'yOffset': 63}, cf is not None and abs(cf['xOffset'] - 5) <= 1 and abs(cf['yOffset'] - 63) <= 1)
    if browser_summary:
        check('browser summary row geometry', (browser_summary.get('row', {}).get('height'), browser_summary.get('icon', {}).get('width'), browser_summary.get('chevron', {}).get('width')), (21, 16, 16), (browser_summary.get('row', {}).get('height'), browser_summary.get('icon', {}).get('width'), browser_summary.get('chevron', {}).get('width')) == (21, 16, 16))
        gaps = browser_summary.get('gaps', {})
        check('browser summary gaps exact', (gaps.get('iconToKind'), gaps.get('kindToServer'), gaps.get('serverToContent')), (8, 8, 8), (gaps.get('iconToKind'), gaps.get('kindToServer'), gaps.get('serverToContent')) == (8, 8, 8))
        # DOM x is the element box; raster first ink differs by glyph bearings. These
        # expected values are anchored to the measured browser raster, translated by
        # the fixed 264px browser-row to Linux-conversation origin delta.
        expected_x = {'iconFirstX': 291, 'kindFirstX': 313, 'serverFirstX': 352, 'primaryFirstX': 458}
        for key, expected in expected_x.items():
            actual = blood_summary.get(key)
            check('blood summary ' + key + ' matches browser raster', actual, expected, actual == expected)
    if browser_details:
        check('browser expanded outer geometry', (browser_details.get('outer', {}).get('width'), browser_details.get('outer', {}).get('height')), (968, 205), (browser_details.get('outer', {}).get('width'), browser_details.get('outer', {}).get('height')) == (968, 205))
        check('browser parameters surface geometry', (browser_details.get('parametersSurface', {}).get('y'), browser_details.get('parametersSurface', {}).get('width'), browser_details.get('parametersSurface', {}).get('height')), (111, 968, 90), (browser_details.get('parametersSurface', {}).get('y'), browser_details.get('parametersSurface', {}).get('width'), browser_details.get('parametersSurface', {}).get('height')) == (111, 968, 90))
        check('browser parameters section geometry', (browser_details.get('parametersSection', {}).get('y'), browser_details.get('parametersSection', {}).get('height'), browser_details.get('parametersLabel', {}).get('height')), (87, 114, 18), (browser_details.get('parametersSection', {}).get('y'), browser_details.get('parametersSection', {}).get('height'), browser_details.get('parametersLabel', {}).get('height')) == (87, 114, 18))
    surfaces = blood_details.get('surfaces', [])
    check('blood expanded details surfaces detected', len(surfaces), '>=2', len(surfaces) >= 2)
    if len(surfaces) >= 2:
        second = blood_details['second']
        check('blood parameters surface width', second['width'], 968, second['width'] == 968)
        check('blood parameters surface height', second['height'], 90, second['height'] == 90)
        check('blood parameters surface vertical offset', blood_details.get('secondTopOffset'), 111, blood_details.get('secondTopOffset') == 111)
        check('blood parameters fill exact', blood_details.get('secondFill'), PANEL, blood_details.get('secondFill') == PANEL)
        check('blood parameters border exact', blood_details.get('secondBorder'), BORDER, blood_details.get('secondBorder') == BORDER)
        lf = blood_details.get('labelFirst')
        check('blood parameters label optical position', lf, {'xOffset': 0, 'yOffset': 91}, lf is not None and abs(lf['xOffset']) <= 1 and abs(lf['yOffset'] - 91) <= 1)
    opening = motion_positions(out, 'opening')
    closing = motion_positions(out, 'closing')
    collapsed_pos = bright_motion_position(out / 'collapsed.png')
    expanded_pos = bright_motion_position(out / 'expanded.png')
    opening_positions = [pos for _, pos in opening]
    closing_positions = [pos for _, pos in closing]
    opening_intermediate = collapsed_pos is not None and expanded_pos is not None and any(collapsed_pos < pos < expanded_pos for pos in opening_positions)
    closing_intermediate = collapsed_pos is not None and expanded_pos is not None and any(collapsed_pos < pos < expanded_pos for pos in closing_positions)
    opening_monotonic = all(opening_positions[i] <= opening_positions[i + 1] + 2 for i in range(len(opening_positions) - 1))
    closing_monotonic = all(closing_positions[i] >= closing_positions[i + 1] - 2 for i in range(len(closing_positions) - 1))
    check('MCP opening motion translates following content', {'collapsed': collapsed_pos, 'expanded': expanded_pos, 'sequence': opening}, 'strictly intermediate monotonic positions', opening_intermediate and opening_monotonic)
    check('MCP closing motion translates following content', {'collapsed': collapsed_pos, 'expanded': expanded_pos, 'sequence': closing}, 'strictly intermediate monotonic positions', closing_intermediate and closing_monotonic)
    check('MCP click recollapses detail', collapsed_panel, None, collapsed_panel is None)
    passed = sum(1 for item in checks if item['ok'])
    result = {'passed': passed, 'total': len(checks), 'checks': checks, 'browser': browser, 'blood': blood, 'browserDetails': browser_details, 'bloodDetails': blood_details, 'browserSummary': browser_summary, 'bloodSummary': blood_summary}
    (out / 'mcp-tool-validation.json').write_text(json.dumps(result, indent=2) + '\n')
    print(f'passed {passed}/{len(checks)}')
    for item in checks:
        print(('ok' if item['ok'] else 'FAIL'), item['name'], item['actual'], 'expected', item['expected'])
    return 0 if passed == len(checks) else 1

if __name__ == '__main__':
    raise SystemExit(main())
