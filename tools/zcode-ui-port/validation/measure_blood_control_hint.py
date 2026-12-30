#!/usr/bin/env python3
"""Measure a real Blood compact control-hint tooltip capture."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageFont

capture_path = Path(sys.argv[1])
browser_path = Path(sys.argv[2]) if len(sys.argv) > 2 else None
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
im = Image.open(capture_path).convert('RGB')
w, h = im.size
pix = im.load()
x0, y0 = 0, int(42 * scale)
x1, y1 = min(w, int(180 * scale)), min(h, int(95 * scale))
def points(target):
    return [(x, y) for y in range(y0, y1) for x in range(x0, x1) if pix[x, y] == target]
# Rasterized fractional edges are not reliably exact rgb(64,64,64), and the
# window/main border can share that color. Measure the opaque tooltip shape by
# scanning stable interior probes: x=20 for vertical extent and the vertical
# center row for the right edge. The right coordinate is exclusive raster
# coverage, so a fractional logical width can round up by one physical pixel.
probe_x = min(w - 1, int(20 * scale))
scan_top = int(38 * scale)
scan_bottom = min(h, int(95 * scale))
top = None
for yy in range(scan_top, scan_bottom):
    if pix[probe_x, yy] != (22, 22, 22):
        top = yy
        break
if top is None:
    print(json.dumps({'error': 'control hint tooltip shape not found'}, indent=2))
    sys.exit(2)
bottom_exclusive = None
for yy in range(top + int(4 * scale), scan_bottom):
    if pix[probe_x, yy] == (22, 22, 22) and pix[probe_x, min(yy + 1, h - 1)] == (22, 22, 22):
        bottom_exclusive = yy
        break
if bottom_exclusive is None:
    print(json.dumps({'error': 'control hint tooltip bottom not found'}, indent=2))
    sys.exit(2)
center_y = top + max(1, (bottom_exclusive - top) // 2)
left = 0
right_exclusive = None
for xx in range(int(4 * scale), min(w, int(180 * scale))):
    if pix[xx, center_y] == (22, 22, 22) and pix[min(xx + 1, w - 1), center_y] == (22, 22, 22):
        right_exclusive = xx
        break
if right_exclusive is None:
    print(json.dumps({'error': 'control hint tooltip right edge not found'}, indent=2))
    sys.exit(2)
outer_width = (right_exclusive - left) / scale
outer_height = (bottom_exclusive - top) / scale
fill = pix[min(right_exclusive - 2, int(8 * scale)), center_y]
light_text_pixels = 0
for yy in range(top + 2, bottom_exclusive - 1):
    for xx in range(left + 2, right_exclusive - 1):
        r, g, b = pix[xx, yy]
        if r > 210 and g > 210 and b > 210:
            light_text_pixels += 1
# Badge pixels are the exact opaque dark tooltip-tag color. Choose the largest
# connected component so antialiased outer-border pixels with the same value do
# not inflate the badge bounds.
badge_target = (54, 54, 54)
badge_set = set()
for yy in range(top + 2, bottom_exclusive - 1):
    for xx in range(left + 2, right_exclusive - 1):
        if pix[xx, yy] == badge_target:
            badge_set.add((xx, yy))
components = []
remaining = set(badge_set)
while remaining:
    seed = remaining.pop()
    comp = {seed}
    stack = [seed]
    while stack:
        cx, cy = stack.pop()
        for nb in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if nb in remaining:
                remaining.remove(nb)
                comp.add(nb)
                stack.append(nb)
    components.append(comp)
badge_pts = []
if components:
    badge_pts = sorted(max(components, key=len))
badge = None
if badge_pts:
    bx = [p[0] for p in badge_pts]
    by = [p[1] for p in badge_pts]
    badge = {
        'left': min(bx) / scale,
        'right': max(bx) / scale,
        'top': min(by) / scale,
        'bottom': max(by) / scale,
        'width': (max(bx) - min(bx) + 1) / scale,
        'height': (max(by) - min(by) + 1) / scale,
        'pixels': len(badge_pts),
    }
exact_border_pixels = len(points((64, 64, 64)))
browser = json.loads(browser_path.read_text()) if browser_path and browser_path.exists() else {}
try:
    title_w = float(ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', int(round(12 * scale))).getlength('New chat')) / scale
    badge_text_w = float(ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', int(round(10 * scale))).getlength('Ctrl+N')) / scale
    badge_expected_w = badge_text_w + 12.0
    native_expected_width = title_w + badge_expected_w + 8.0 + 10.0 + 4.0 + 2.0
except Exception:
    title_w = badge_text_w = badge_expected_w = native_expected_width = None
out = {
    'capture': str(capture_path),
    'scale': scale,
    'exact_border_pixels': exact_border_pixels,
    'outer_width_logical': outer_width,
    'outer_height_logical': outer_height,
    'top_logical': top / scale,
    'left_logical': left / scale,
    'fill_sample_rgb': fill,
    'light_text_pixels': light_text_pixels,
    'badge': badge,
    'browser_tooltip': browser.get('tooltip'),
    'browser_kbd': browser.get('kbd'),
    'native_title_width': title_w,
    'native_badge_text_width': badge_text_w,
    'native_badge_expected_width': badge_expected_w,
    'native_expected_width': native_expected_width,
}
if native_expected_width is not None:
    out['native_width_delta'] = outer_width - native_expected_width
if browser.get('tooltip'):
    out['browser_width_delta'] = outer_width - browser['tooltip']['width']
    out['browser_height_delta'] = outer_height - browser['tooltip']['height']
print(json.dumps(out, indent=2))
