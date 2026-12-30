#!/usr/bin/env python3
"""Measure grouped tool-row guide, indentation, pitch and collapse clipping in real Blood captures."""
import json
import re
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
BG = (22, 22, 22)
GUIDE = (45, 45, 45)

def spec_values():
    text = (ROOT / 'desktop/zcode_tool_summary_generated.blood').read_text()
    return {m.group(1): float(m.group(2)) for m in re.finditer(r'pub (\w+): f32 = ([0-9.]+)', text)}

def bright_bbox(px, x0, x1, y0, y1):
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b = px[x, y]
            if r > 180 and g > 180 and b > 180:
                pts.append((x, y))
    if not pts:
        return None
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return {'minx': min(xs), 'maxx': max(xs), 'miny': min(ys), 'maxy': max(ys), 'center_y': (min(ys) + max(ys) + 1) / 2.0}

def contiguous_guide(px, x, y0=220, y1=330, exact=False):
    ys = []
    for y in range(y0, y1):
        c = px[x, y]
        if exact:
            hit = c == GUIDE
        else:
            hit = c != BG and max(c) < 100
        if hit:
            ys.append(y)
        elif ys and y > ys[-1] + 2:
            break
    if not ys:
        return {'length': 0, 'top': None, 'bottom': None}
    return {'length': ys[-1] - ys[0] + 1, 'top': ys[0], 'bottom': ys[-1]}

def measure(expanded_path, closing_path, browser_json_path, out_path):
    spec = spec_values()
    browser = json.loads(Path(browser_json_path).read_text()) if browser_json_path else {'derived': {}}
    browser_derived = browser.get('derived', {})
    im = Image.open(expanded_path).convert('RGB'); px = im.load()
    best_x = None; best = {'length': 0}
    for x in range(286, 300):
        cur = contiguous_guide(px, x, exact=True)
        if cur['length'] > best['length']:
            best = cur; best_x = x
    if best_x is None or best['length'] == 0:
        raise AssertionError('group guide not found')
    guide_x = best_x
    guide_top = best['top']

    child_boxes = []
    row_pitch = spec['summary_line_height'] + spec['group_gap']
    for i in range(3):
        top = int(round(guide_top + row_pitch * i))
        box = bright_bbox(px, 300, 335, top, top + int(spec['summary_line_height']) + 1)
        if box is None:
            raise AssertionError(f'child icon {i + 1} not found')
        child_boxes.append(box)
    header_box = bright_bbox(px, 275, 306, int(guide_top - 45), int(guide_top - 8))
    if header_box is None:
        raise AssertionError('group header icon not found')

    # Lucide assets use two pixels of optical inset inside their 16px viewbox.
    header_layout_x = header_box['minx'] - 2
    child_layout_xs = [b['minx'] - 2 for b in child_boxes]
    expected_pitch = spec['summary_line_height'] + spec['group_gap']
    expected_content_h = 3 * spec['summary_line_height'] + 2 * spec['group_gap']
    checks = [
        {'name': 'guide is 8px right of group header row start', 'browser': browser_derived.get('guideMinusHeaderX'), 'expected': spec['group_margin_left'], 'actual': guide_x - header_layout_x, 'pass': guide_x - header_layout_x == int(spec['group_margin_left']) and abs(browser_derived.get('guideMinusHeaderX', spec['group_margin_left']) - spec['group_margin_left']) < 0.01},
        {'name': 'first child row starts 16px right of guide', 'browser': browser_derived.get('childMinusGuideX'), 'expected': spec['group_padding_left'], 'actual': child_layout_xs[0] - guide_x, 'pass': child_layout_xs[0] - guide_x == int(spec['group_padding_left']) and abs(browser_derived.get('childMinusGuideX', spec['group_padding_left']) - spec['group_padding_left']) < 0.01},
        {'name': 'all child rows share group indentation', 'actual': child_layout_xs, 'pass': all(x == child_layout_xs[0] for x in child_layout_xs)},
        {'name': 'header-to-first-child pitch is row height plus content margin', 'browser': browser_derived.get('headerToFirstChildY'), 'expected': expected_pitch, 'actual': child_boxes[0]['center_y'] - header_box['center_y'], 'pass': abs((child_boxes[0]['center_y'] - header_box['center_y']) - expected_pitch) <= 1.0 and abs(browser_derived.get('headerToFirstChildY', expected_pitch) - expected_pitch) < 0.01},
        {'name': 'first child pitch is row height plus gap', 'browser': browser_derived.get('firstChildPitch'), 'expected': expected_pitch, 'actual': child_boxes[1]['center_y'] - child_boxes[0]['center_y'], 'pass': abs((child_boxes[1]['center_y'] - child_boxes[0]['center_y']) - expected_pitch) <= 1.0 and abs(browser_derived.get('firstChildPitch', expected_pitch) - expected_pitch) < 0.01},
        {'name': 'second child pitch is row height plus gap', 'browser': browser_derived.get('secondChildPitch'), 'expected': expected_pitch, 'actual': child_boxes[2]['center_y'] - child_boxes[1]['center_y'], 'pass': abs((child_boxes[2]['center_y'] - child_boxes[1]['center_y']) - expected_pitch) <= 1.0 and abs(browser_derived.get('secondChildPitch', expected_pitch) - expected_pitch) < 0.01},
        {'name': 'guide length equals exact three-row content height', 'browser': browser_derived.get('innerContentHeight'), 'expected': expected_content_h, 'actual': best['length'], 'pass': abs(best['length'] - expected_content_h) <= 0.5 and abs(browser_derived.get('innerContentHeight', expected_content_h) - expected_content_h) < 0.01},
        {'name': 'guide color matches composited border color', 'expected': list(GUIDE), 'actual': list(px[guide_x, guide_top + 3]), 'pass': px[guide_x, guide_top + 3] == GUIDE},
    ]
    closing = None
    if closing_path and Path(closing_path).exists():
        cim = Image.open(closing_path).convert('RGB'); cpx = cim.load()
        closing = contiguous_guide(cpx, guide_x, exact=False)
        checks.extend([
            {'name': 'closing frame is partially clipped', 'actual': closing['length'], 'expanded': best['length'], 'pass': 4 < closing['length'] < best['length']},
            {'name': 'closing frame remains pinned at content top', 'expected': guide_top, 'actual': closing['top'], 'pass': closing['top'] == guide_top},
        ])
    failed = [c['name'] for c in checks if not c['pass']]
    result = {
        'checks': checks,
        'passed': len(checks) - len(failed),
        'total': len(checks),
        'failed': failed,
        'measurements': {
            'guide': {'x': guide_x, **best},
            'closingGuide': closing,
            'headerBox': header_box,
            'childBoxes': child_boxes,
            'spec': spec,
            'browserDerived': browser_derived,
        },
    }
    Path(out_path).write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))
    return 1 if failed else 0

if __name__ == '__main__':
    if len(sys.argv) != 5:
        print('usage: validate_group_rows.py EXPANDED.png CLOSING.png BROWSER.json OUT.json', file=sys.stderr)
        sys.exit(2)
    sys.exit(measure(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]))
