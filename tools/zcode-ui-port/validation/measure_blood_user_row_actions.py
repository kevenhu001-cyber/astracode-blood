#!/usr/bin/env python3
import json
import sys
from collections import deque
from PIL import Image

if len(sys.argv) < 3:
    raise SystemExit('usage: measure_blood_user_row_actions.py CAPTURE BUBBLE_MEASUREMENT_JSON [scale]')
capture = sys.argv[1]
bubble = json.load(open(sys.argv[2]))
scale = float(sys.argv[3]) if len(sys.argv) > 3 else float(bubble.get('scale', 1.0))
im = Image.open(capture).convert('RGB')
w, h = im.size
px = im.load()
# The user-message measurement reports the outer CSS border-box width as fill plus one
# border pixel on either side. The action row is right-aligned to that same row edge.
fill_right = bubble['fill_run']['right']
# fill_run.right is an inclusive physical pixel coordinate; adding one border pixel
# gives the exclusive CSS border-box right edge.
outer_right_logical = (fill_right + 2.0 * scale) / scale
bottom_logical = bubble['top_border']['y'] / scale + float(bubble['outer_height_logical'])
expected_size = 24.0
expected_margin = 4.0
expected_right = outer_right_logical
expected_left = expected_right - expected_size
expected_top = bottom_logical + expected_margin
cx = int(round((expected_left + expected_size / 2.0) * scale))
cy = int(round((expected_top + expected_size / 2.0) * scale))
rad = int(round(34 * scale))
x0 = max(0, cx - rad); x1 = min(w, cx + rad + 1)
y0 = max(0, cy - rad); y1 = min(h, cy + rad + 1)
target = (34, 34, 34)
seen = set()
components = []
for yy in range(y0, y1):
    for xx in range(x0, x1):
        if (xx, yy) in seen or px[xx, yy] != target:
            continue
        q = deque([(xx, yy)])
        seen.add((xx, yy))
        pts = []
        while q:
            x, y = q.popleft()
            pts.append((x, y))
            for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if nx < x0 or nx >= x1 or ny < y0 or ny >= y1 or (nx, ny) in seen or px[nx, ny] != target:
                    continue
                seen.add((nx, ny))
                q.append((nx, ny))
        components.append(pts)
if not components:
    print(json.dumps({'capture': capture, 'error': 'hover fill component not found', 'expected_center': [cx, cy]}, indent=2))
    raise SystemExit(2)
pts = max(components, key=len)
minx = min(x for x, _ in pts); maxx = max(x for x, _ in pts)
miny = min(y for _, y in pts); maxy = max(y for _, y in pts)
result = {
    'capture': capture,
    'scale': scale,
    'target_fill': list(target),
    'component_pixels': len(pts),
    'action_box': {
        'left_logical': minx / scale,
        'top_logical': miny / scale,
        'right_exclusive_logical': (maxx + 1) / scale,
        'bottom_exclusive_logical': (maxy + 1) / scale,
        'width_logical': (maxx - minx + 1) / scale,
        'height_logical': (maxy - miny + 1) / scale,
    },
    'bubble_bottom_logical': bottom_logical,
    'bubble_right_logical': outer_right_logical,
    'margin_top_logical': miny / scale - bottom_logical,
    'right_alignment_delta_logical': outer_right_logical - (maxx + 1) / scale,
    'expected_center_physical': [cx, cy],
}
print(json.dumps(result, indent=2))
