#!/usr/bin/env python3
"""Validate real Linux web-fetch/search summary rows against the browser CSS contract."""
import json
import re
import sys
from pathlib import Path
from PIL import Image

BG = (22, 22, 22)
GUIDE = (45, 45, 45)
CARD = (43, 43, 43)


def read_spec(path):
    text = Path(path).read_text()
    def number(name):
        m = re.search(rf"{name}: f32 = ([0-9.]+)", text)
        return float(m.group(1)) if m else None
    return {name: number(name) for name in [
        'web_fetch_icon_size', 'web_fetch_can_toggle', 'web_fetch_detail_enabled',
        'web_fetch_explore_group', 'web_fetch_primary_uses_url',
        'search_icon_size', 'search_can_toggle', 'search_detail_enabled',
        'search_explore_group', 'search_primary_uses_query',
    ]}, text


def guide_run(im):
    best = {'x': 0, 'top': None, 'bottom': None, 'length': 0}
    for x in range(286, 302):
        ys = []
        for y in range(180, 330):
            if im.getpixel((x, y)) == GUIDE:
                ys.append(y)
            elif ys and y > ys[-1] + 2:
                break
        if ys and ys[-1] - ys[0] + 1 > best['length']:
            best = {'x': x, 'top': ys[0], 'bottom': ys[-1], 'length': ys[-1] - ys[0] + 1}
    return best


def ink_bbox(im, x0, x1, y0, y1):
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            c = im.getpixel((x, y))
            if c != BG and c != GUIDE:
                pts.append((x, y))
    if not pts:
        return None
    return {
        'left': min(x for x, _ in pts),
        'top': min(y for _, y in pts),
        'right': max(x for x, _ in pts),
        'bottom': max(y for _, y in pts),
        'width': max(x for x, _ in pts) - min(x for x, _ in pts) + 1,
        'height': max(y for _, y in pts) - min(y for _, y in pts) + 1,
    }


def measure(path):
    im = Image.open(path).convert('RGB')
    guide = guide_run(im)
    top = guide['top'] if guide['top'] is not None else 228
    header_icon = ink_bbox(im, 286, 306, top - 30, top - 7)
    header_label = ink_bbox(im, 306, 500, top - 30, top - 7)
    first_icon = ink_bbox(im, 308, 330, top, top + 22)
    first_label = ink_bbox(im, 330, 700, top, top + 22)
    second_icon = ink_bbox(im, 308, 330, top + 27, top + 52)
    second_label = ink_bbox(im, 330, 700, top + 27, top + 52)
    third_icon = ink_bbox(im, 308, 330, top + 56, top + 81)
    third_label = ink_bbox(im, 330, 700, top + 56, top + 81)
    card_pixels = sum(1 for y in range(top, top + 58) for x in range(300, 1000) if im.getpixel((x, y)) == CARD)
    return {
        'guide': guide,
        'header_icon': header_icon,
        'header_label': header_label,
        'first_icon': first_icon,
        'first_label': first_label,
        'second_icon': second_icon,
        'second_label': second_label,
        'third_icon': third_icon,
        'third_label': third_label,
        'card_pixels': card_pixels,
    }


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/webtool-validation')
    repo = Path(sys.argv[2] if len(sys.argv) > 2 else '/home/ubuntu/repos/astracode-blood')
    browser_path = out / 'browser.json'
    browser = json.loads(browser_path.read_text()) if browser_path.exists() else {}
    spec, blood = read_spec(repo / 'desktop/zcode_web_tools_generated.blood')
    expanded = measure(out / 'expanded.png')
    clicked = measure(out / 'after-web-click.png')
    derived = browser.get('derived', {})
    checks = []
    def check(name, actual, expected, ok):
        checks.append({'name': name, 'actual': actual, 'expected': expected, 'ok': bool(ok)})

    check('generated web fetch icon size', spec['web_fetch_icon_size'], 16.0, spec['web_fetch_icon_size'] == 16.0)
    check('generated web fetch non toggle', spec['web_fetch_can_toggle'], 0.0, spec['web_fetch_can_toggle'] == 0.0)
    check('generated web fetch empty detail', spec['web_fetch_detail_enabled'], 0.0, spec['web_fetch_detail_enabled'] == 0.0)
    check('generated explore grouping', [spec['web_fetch_explore_group'], spec['search_explore_group']], [1.0, 1.0], spec['web_fetch_explore_group'] == 1.0 and spec['search_explore_group'] == 1.0)
    check('generated labels', ('Fetching' in blood, 'Fetch' in blood, 'Searching' in blood, 'Searched' in blood), [True] * 4, all(x in blood for x in ['Fetching', 'Fetch', 'Searching', 'Searched']))
    if browser:
        check('browser group guide offset', derived.get('guideMinusHeaderX'), 8, derived.get('guideMinusHeaderX') == 8)
        check('browser child offset', derived.get('childMinusGuideX'), 16, derived.get('childMinusGuideX') == 16)
        check('browser label indent', derived.get('headerLabelToChildLabelX'), 24, derived.get('headerLabelToChildLabelX') == 24)
        check('browser child pitch', derived.get('firstChildPitch'), 29, derived.get('firstChildPitch') == 29)
        check('browser three row guide height', derived.get('guideHeight'), 79, derived.get('guideHeight') == 79)
        check('browser second child pitch', derived.get('secondChildPitch'), 29, derived.get('secondChildPitch') == 29)
    g = expanded['guide']
    check('blood exact guide color x run', [g['x'], g['length']], [296, 79], g['x'] == 296 and g['length'] == 79)
    hi, fi = expanded['header_icon'], expanded['first_icon']
    blood_guide_offset = None if not hi else g['x'] - (hi['left'] - 2)
    check('blood optical guide offset', blood_guide_offset, 8, blood_guide_offset == 8)
    hl, fl, sl, tl = expanded['header_label'], expanded['first_label'], expanded['second_label'], expanded['third_label']
    label_indent = None if not (hl and fl) else fl['left'] - hl['left']
    check('blood label indent', label_indent, 24, label_indent == 24)
    label_alignment = None if not (fl and sl and tl) else [sl['left'] - fl['left'], tl['left'] - fl['left']]
    check('blood child label optical alignment', label_alignment, '0±1px per glyph side bearing', label_alignment is not None and max(abs(x) for x in label_alignment) <= 1)
    widths = None if not (fl and sl and tl) else [fl['width'], sl['width'], tl['width']]
    check('blood web/search/read row order widths', widths, 'first > second > third', widths is not None and widths[0] > widths[1] > widths[2])
    icon_shape_delta = None if not (fi and expanded['second_icon']) else (fi['left'], fi['width'], fi['height']) != (expanded['second_icon']['left'], expanded['second_icon']['width'], expanded['second_icon']['height'])
    check('blood web and read icons differ', icon_shape_delta, True, icon_shape_delta is True)
    same_guide = expanded['guide'] == clicked['guide']
    same_labels = [expanded[k] for k in ['first_label', 'second_label', 'third_label']] == [clicked[k] for k in ['first_label', 'second_label', 'third_label']]
    no_detail = clicked['card_pixels'] <= 8
    check('web row click stays non expandable', [same_guide, same_labels, no_detail], [True, True, True], same_guide and same_labels and no_detail)

    passed = sum(1 for c in checks if c['ok'])
    result = {'passed': passed, 'total': len(checks), 'checks': checks, 'bloodExpanded': expanded, 'bloodAfterClick': clicked, 'browser': browser}
    (out / 'web-tools-validation.json').write_text(json.dumps(result, indent=2) + '\n')
    print(f'passed {passed}/{len(checks)}')
    for c in checks:
        print(('ok' if c['ok'] else 'FAIL'), c['name'], c['actual'], 'expected', c['expected'])
    return 0 if passed == len(checks) else 1

if __name__ == '__main__':
    raise SystemExit(main())
