#!/usr/bin/env python3
"""Validate fallback ToolSummaryRow semantics and font alignment against real browser layout."""
import json
import sys
from pathlib import Path
from PIL import Image

BG = (22, 22, 22)
DX = 264  # controlled browser row x=24; fixed Blood Linux capture row x=288


def ink(im, x, y, threshold=100):
    if x < 0 or y < 0 or x >= im.width or y >= im.height:
        return False
    c = im.getpixel((x, y))
    return c != BG and sum(c) > threshold


def first_ink_in_box(im, rect):
    x0 = int(rect['x'])
    x1 = int(rect['right'] + 4)
    y0 = int(rect['y'])
    y1 = int(rect['bottom'] + 4)
    for x in range(x0, x1):
        for y in range(y0, y1):
            if ink(im, x, y):
                return x
    raise AssertionError('no browser ink found')


def first_ink_near(im, expected_x, y0=198, y1=218, slack=4):
    hits = []
    for x in range(expected_x - slack, expected_x + slack + 1):
        for y in range(y0, y1):
            if ink(im, x, y):
                hits.append(x)
                break
    if not hits:
        return None
    return min(hits)


def main():
    if len(sys.argv) != 4:
        raise SystemExit('usage: validate_fallback_summary.py browser.png browser.json blood_collapsed.png')
    browser = Image.open(sys.argv[1]).convert('RGB')
    dom = json.loads(Path(sys.argv[2]).read_text())
    blood = Image.open(sys.argv[3]).convert('RGB')
    checks = []

    browser_starts = {}
    blood_starts = {}
    for name in ('kind', 'primary', 'secondary'):
        browser_starts[name] = first_ink_in_box(browser, dom[name])
        expected = browser_starts[name] + DX
        actual = first_ink_near(blood, expected)
        blood_starts[name] = actual
        checks.append((f'{name} first glyph x browser+{DX}: expected {expected}, Blood {actual}', actual == expected))

    checks.append((
        f"kind->primary ink delta browser {browser_starts['primary'] - browser_starts['kind']}, Blood {blood_starts['primary'] - blood_starts['kind']}",
        blood_starts['primary'] - blood_starts['kind'] == browser_starts['primary'] - browser_starts['kind'],
    ))
    checks.append((
        f"primary->secondary ink delta browser {browser_starts['secondary'] - browser_starts['primary']}, Blood {blood_starts['secondary'] - blood_starts['primary']}",
        blood_starts['secondary'] - blood_starts['primary'] == browser_starts['secondary'] - browser_starts['primary'],
    ))
    checks.append(('row font uses ZCode system-ui stack', 'system-ui' in dom['computed']['rowFont']))
    checks.append(('row horizontal gap is 8px', dom['computed']['rowGap'] == '8px'))
    checks.append(('summary content horizontal gap is 8px', dom['computed']['contentGap'] == '8px'))
    checks.append(('row height is 21px', abs(dom['row']['height'] - 21.0) < 0.01))
    checks.append(('icon is 16px', abs(dom['icon']['width'] - 16.0) < 0.01 and abs(dom['icon']['height'] - 16.0) < 0.01))

    # Bitmap correlation over the semantic text span. The browser fixture omits the icon,
    # so this compares glyph shape, metrics, ordering, and vertical placement rather than artwork.
    best = (0.0, 0, 0, None, None)
    for dy in range(5, 13):
        num = den = both = 0
        for y in range(195, 209):
            for x in range(48, 346):
                bv = ink(browser, x, y)
                av = ink(blood, x + DX, y + dy)
                if bv or av:
                    den += 1
                    num += bv == av
                    both += bv and av
        score = num / (den or 1)
        if score > best[0]:
            best = (score, both, den, DX, dy)
    checks.append((f'glyph bitmap agreement {best[0]:.3f} at dx={best[3]} dy={best[4]} ({best[1]}/{best[2]})', best[0] >= 0.80 and best[3] == DX))

    passed = sum(1 for _, ok in checks if ok)
    for label, ok in checks:
        print(('PASS' if ok else 'FAIL') + ' ' + label)
    print(f'result {passed}/{len(checks)}')
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    raise SystemExit(main())
