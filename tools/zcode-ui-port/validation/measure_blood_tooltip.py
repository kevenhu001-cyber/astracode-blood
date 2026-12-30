#!/usr/bin/env python3
"""Measure a real Blood tooltip capture against the browser-computed ZCode contract."""
import json
import sys
from collections import deque
from pathlib import Path
from PIL import Image

capture_path = Path(sys.argv[1])
browser_path = Path(sys.argv[2]) if len(sys.argv) > 2 else None
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
im = Image.open(capture_path).convert('RGB')
w, h = im.size
pix = im.load()
# The validation trigger is the top-left Close sidebar control. Scan a bounded
# region so unrelated borders cannot be confused with the tooltip outline.
x0, y0 = 0, int(20 * scale)
x1, y1 = min(w, int(150 * scale)), min(h, int(95 * scale))
target = (64, 64, 64)
pts = []
for yy in range(y0, y1):
    for xx in range(x0, x1):
        if pix[xx, yy] == target:
            pts.append((xx, yy))
if not pts:
    print(json.dumps({'error': 'tooltip border pixels not found'}, indent=2))
    sys.exit(2)
# Rounded corners are antialiased, so the rectangular outline is not one connected
# exact-color component. The bounded hover region contains no other exact-border
# geometry, making the collective exact-color bounding box the outer border box.
xs = [p[0] for p in pts]
ys = [p[1] for p in pts]
left, right = min(xs), max(xs)
top, bottom = min(ys), max(ys)
outer_width = (right - left + 1) / scale
outer_height = (bottom - top + 1) / scale
# Sample padding-only interior pixels away from both glyphs and rounded corners.
sample_x = min(right - 1, left + int(8 * scale))
sample_y = (top + bottom) // 2
fill = pix[sample_x, sample_y]
light_text_pixels = 0
for yy in range(top + 2, bottom - 1):
    for xx in range(left + 2, right - 1):
        r, g, b = pix[xx, yy]
        if r > 210 and g > 210 and b > 210:
            light_text_pixels += 1
browser = json.loads(browser_path.read_text()) if browser_path and browser_path.exists() else {}
native_text_width = None
native_expected_width = None
try:
    from PIL import ImageFont
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', int(round(12 * scale)))
    native_text_width = float(font.getlength('Close sidebar')) / scale
    native_expected_width = native_text_width + 26.0
except Exception:
    pass
expected_width = browser.get('tooltip', {}).get('width')
expected_height = browser.get('tooltip', {}).get('height', 32)
out = {
    'capture': str(capture_path),
    'scale': scale,
    'exact_border_pixels': len(pts),
    'outer_width_logical': outer_width,
    'outer_height_logical': outer_height,
    'top_logical': top / scale,
    'left_logical': left / scale,
    'fill_sample_rgb': fill,
    'light_text_pixels': light_text_pixels,
    'browser_expected_width': expected_width,
    'browser_expected_height': expected_height,
    'native_text_width': native_text_width,
    'native_expected_width': native_expected_width,
}
if native_expected_width is not None:
    out['native_width_delta'] = outer_width - native_expected_width
if expected_width is not None:
    out['browser_width_delta'] = outer_width - expected_width
out['height_delta'] = outer_height - expected_height
print(json.dumps(out, indent=2))
