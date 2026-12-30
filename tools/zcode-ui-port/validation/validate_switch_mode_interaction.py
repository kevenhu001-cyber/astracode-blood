#!/usr/bin/env python3
"""Interaction validation for the generated ZCode switch-mode plan card."""
import sys
from pathlib import Path
from PIL import Image

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/switchmode-probe8')
checks = []

def check(name, ok, detail=''):
    checks.append((name, bool(ok), detail))

expected = '## Implementation plan\n\n1. Inspect the current workspace and identify the smallest safe change.\n2. Patch the implementation behind the existing architecture.\n3. Run focused tests, then broader regression checks.\n4. Review the diff before committing.'
clipboard = (OUT / 'clipboard.txt').read_text() if (OUT / 'clipboard.txt').exists() else ''
check('copy button writes exact markdown to real X11 clipboard', clipboard == expected, f'len={len(clipboard)} expected={len(expected)}')


def first_bright_ink(im, region):
    x0, y0, x1, y1 = region
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b = im.getpixel((x, y))[:3]
            if r > 120 and abs(r - g) < 8 and abs(g - b) < 8:
                pts.append((x, y))
    if not pts:
        return None
    return min(y for _, y in pts), min(x for x, y in pts if y == min(yy for _, yy in pts)), len(pts)

if (OUT / 'after-card-scroll.png').exists():
    before_scroll = Image.open(OUT / 'card.png').convert('RGB')
    after_scroll = Image.open(OUT / 'after-card-scroll.png').convert('RGB')
    before_ink = first_bright_ink(before_scroll, (295, 355, 450, 390))
    after_ink = first_bright_ink(after_scroll, (295, 355, 450, 390))
    scroll_delta = before_ink[0] - after_ink[0] if before_ink and after_ink else 0
    check('nested plan content scrolls inside the fixed card viewport', before_ink is not None and after_ink is not None and before_ink[1] == after_ink[1] and 4 <= scroll_delta <= 12, f'before={before_ink} after={after_ink} delta={scroll_delta}')

copy_im = Image.open(OUT / 'after-copy.png').convert('RGB')
# Green success check in the copy control after the click.
green = sum(1 for y in range(320, 355) for x in range(685, 720) if copy_im.getpixel((x, y))[1] > 140 and copy_im.getpixel((x, y))[0] < 130)
check('copy control shows real copied feedback', green > 10, f'green_pixels={green}')

closed = Image.open(OUT / 'after-close-pane.png').convert('RGB')
opened = Image.open(OUT / 'after-open.png').convert('RGB')

def bright_count(im, region, threshold=250):
    x0, y0, x1, y1 = region
    return sum(1 for y in range(y0, y1) for x in range(x0, x1) if sum(im.getpixel((x, y))) > threshold)

closed_list = bright_count(closed, (775, 100, 1200, 220))
opened_list = bright_count(opened, (775, 100, 1200, 220))
check('closing the side pane removes the plan transcript surface', closed_list < 200, f'closed_list_pixels={closed_list}')
check('clicking the card reopens the populated plan pane', opened_list > 1500 and opened_list > closed_list * 5, f'opened={opened_list} closed={closed_list}')


def vertical_border_extent(im, colors):
    candidates = []
    for x in range(270, 1265):
        count = sum(1 for y in range(320, 600) if im.getpixel((x, y))[:3] in colors)
        if count > 100:
            candidates.append(x)
    if len(candidates) < 2:
        return None
    return min(candidates), max(candidates), max(candidates) - min(candidates) + 1

border_colors = {(64, 64, 64), (75, 75, 75)}
closed_extent = vertical_border_extent(closed, border_colors)
opened_extent = vertical_border_extent(opened, border_colors)
check('closing the side pane expands the card to the full 968px transcript width', closed_extent is not None and closed_extent[2] == 968, f'closed_extent={closed_extent}')
check('reopening the side pane restores the 448px ZCode reference width', opened_extent is not None and opened_extent[2] == 448, f'opened_extent={opened_extent}')

# The populated pane has no empty-state icon in the central right-hand area.
empty_pixels = bright_count(opened, (980, 360, 1040, 500), 200)
check('reopened plan pane is populated rather than the empty state', empty_pixels < 20, f'empty_region_pixels={empty_pixels}')

passed = sum(1 for _, ok, _ in checks if ok)
for name, ok, detail in checks:
    print(('PASS' if ok else 'FAIL') + ': ' + name + (f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed == len(checks) else 1)
