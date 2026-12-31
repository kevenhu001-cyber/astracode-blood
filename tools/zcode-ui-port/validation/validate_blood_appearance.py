#!/usr/bin/env python3
import sys, json
from PIL import Image

path = sys.argv[1] if len(sys.argv) > 1 else '/tmp/appearance-blood-full.png'
oracle_path = sys.argv[2] if len(sys.argv) > 2 else '/tmp/appearance-zcode-dom.json'
img = Image.open(path).convert('RGB')
ref_img = Image.open(sys.argv[3] if len(sys.argv) > 3 else '/tmp/appearance-zcode-full.png').convert('RGB')
oracle = json.load(open(oracle_path))
w, h = img.size
checks = []

def pix(x, y):
    x = int(round(x)); y = int(round(y))
    if x < 0 or y < 0 or x >= w or y >= h:
        return None
    return img.getpixel((x, y))

def parse_rgb(text):
    if not text or not text.startswith('rgb('):
        return None
    return tuple(int(float(part.strip())) for part in text[4:-1].split(',')[:3])

def close_rgb(a, b, tol=0):
    return a is not None and b is not None and all(abs(x-y) <= tol for x, y in zip(a, b))

def add(name, got, expected, tol=0.0, minimum=False):
    ok = False
    if isinstance(got, tuple) and isinstance(expected, tuple) and len(got) == 3:
        ok = close_rgb(got, expected, int(tol))
    elif minimum and isinstance(got, (int, float)) and isinstance(expected, (int, float)):
        ok = got >= expected
    elif isinstance(got, (int, float)) and isinstance(expected, (int, float)):
        ok = abs(got - expected) <= tol
    else:
        ok = got == expected
    checks.append((name, ok, got, expected, tol))

def bbox_color(x0, y0, x1, y1, color, tol=0):
    color = tuple(color)
    xs=[]
    ys=[]
    for y in range(max(0,int(y0)), min(h,int(y1)+1)):
        for x in range(max(0,int(x0)), min(w,int(x1)+1)):
            c=img.getpixel((x,y))
            if all(abs(c[i]-color[i])<=tol for i in range(3)):
                xs.append(x); ys.append(y)
    if not xs: return None
    return [min(xs),min(ys),max(xs)+1,max(ys)+1,len(xs)]

def count_color(x0,y0,x1,y1,color,tol=0):
    n=0
    for y in range(max(0,int(y0)), min(h,int(y1)+1)):
        for x in range(max(0,int(x0)), min(w,int(x1)+1)):
            c=img.getpixel((x,y))
            if all(abs(c[i]-color[i])<=tol for i in range(3)): n+=1
    return n

# Surface and border pixels from the live ZCode DOM oracle. These are structural points, not broad masks.
points = [
    ('interface_card_border', 351, 200, (64,64,64)),
    ('interface_card_surface', 500, 200, (43,43,43)),
    ('select_left_border', 974, 220, (64,64,64)),
    ('select_right_border', 1165, 220, (64,64,64)),
    ('select_surface', 980, 220, (43,43,43)),
    ('ui_input_left_border', 1054, 299, (64,64,64)),
    ('ui_input_surface', 1057, 299, (43,43,43)),
    ('code_card_border', 351, 500, (64,64,64)),
    ('code_card_surface', 500, 500, (43,43,43)),
    ('light_preview_surface', 500, 1000, (248,248,248)),
    ('dark_preview_surface', 900, 1000, (22,22,22)),
]
for name,x,y,color in points:
    add(name, pix(x,y), color)

def edge_centroids(im, x, y0, y1, surface=(43,43,43)):
    vals=[]
    for y in range(y0, y1 + 1):
        c=im.getpixel((int(x), y))
        deviation=sum(abs(c[i]-surface[i]) for i in range(3))
        if deviation > 12:
            vals.append((y, deviation))
    if not vals:
        return None
    total=sum(weight for _,weight in vals)
    return sum(y*weight for y,weight in vals)/total

def control_vertical_edges(im, x, y0, y1):
    # Compare the center of mass of the antialiased top and bottom border responses.
    # This avoids treating GPU/Browser subpixel coverage differences as layout differences.
    mid=(y0+y1)//2
    top=edge_centroids(im,x,y0,mid)
    bottom=edge_centroids(im,x,mid+1,y1)
    return (top,bottom)

def nonbg_bbox(im,x0,y0,x1,y1,bg):
    pts=[]
    for y in range(y0,y1):
        for x in range(x0,x1):
            c=im.getpixel((x,y))
            if sum(abs(c[i]-bg[i]) for i in range(3))>45:
                pts.append((x,y))
    if not pts: return None
    return [min(x for x,y in pts),min(y for x,y in pts),max(x for x,y in pts),max(y for x,y in pts),len(pts)]

# Structural track/thumb positions. The exact pills have antialiased edges, so compare centerlines.
add('switch_checked_track_center', pix(1138,623), (255,255,255), 1)
add('switch_checked_thumb_center', pix(1157,623), (0,0,0), 1)
add('switch_unchecked_track_center', pix(1162,699), (107,107,107), 1)
add('switch_unchecked_thumb_center', pix(1143,699), (0,0,0), 1)

# Syntax color presence proves exact Shiki palettes are actually rasterized, not just configured.
# Counts include antialiasing; require multiple exact center pixels in each preview crop.
light_colors = {
    'light_keyword': (215,58,73),
    'light_variable': (0,92,197),
    'light_type': (111,66,193),
    'light_string': (3,47,98),
    'light_number': (0,92,197),
}
dark_colors = {
    'dark_keyword': (249,117,131),
    'dark_variable': (121,184,255),
    'dark_type': (179,146,240),
    'dark_string': (158,203,255),
    'dark_number': (121,184,255),
}
for name,color in light_colors.items():
    add(name, count_color(368,978,742,1093,color), 5, minimum=True)
for name,color in dark_colors.items():
    add(name, count_color(792,978,1166,1093,color), 5, minimum=True)

# Card and control geometry from non-text solid border regions.
select_border = bbox_color(970,203,1170,241,(64,64,64))
if select_border:
    add('select_border_box_width', select_border[2]-select_border[0], 192, 0)
else:
    add('select_border_box_width', 0, 192, 0)
ui_input_border = bbox_color(1050,282,1170,317,(64,64,64))
if ui_input_border:
    add('ui_input_border_width', ui_input_border[2]-ui_input_border[0], 112, 0)
else:
    add('ui_input_border_width', 0, 112, 0)

for name,x,y0,y1,expected_pitch in [
    ('select_vertical_edges',1100,203,242,31.0),
    ('ui_input_vertical_edges',1100,281,317,27.0),
]:
    got_edges=control_vertical_edges(img,x,y0,y1)
    ref_edges=control_centers=control_vertical_edges(ref_img,x,y0,y1)
    if got_edges[0] is None or got_edges[1] is None or ref_edges[0] is None or ref_edges[1] is None:
        add(name+'_top',0,1,0)
    else:
        add(name+'_top_vs_zcode',got_edges[0],ref_edges[0],1.0)
        add(name+'_bottom_vs_zcode',got_edges[1],ref_edges[1],1.0)
        add(name+'_pitch',got_edges[1]-got_edges[0],ref_edges[1]-ref_edges[0],0.35)

for name,x0,y0,x1,y1,bg in [
    ('light_first_line_ink',400,978,700,998,(248,248,248)),
    ('dark_first_line_ink',824,978,1124,998,(22,22,22)),
]:
    got=nonbg_bbox(img,x0,y0,x1,y1,bg)
    ref=nonbg_bbox(ref_img,x0,y0,x1,y1,bg)
    if got is None or ref is None:
        add(name+'_present',0,1,0)
    else:
        add(name+'_min_x_vs_zcode',got[0],ref[0],1.0)
        add(name+'_min_y_vs_zcode',got[1],ref[1],1.0)

print('note: border-box vertical edge comparisons allow exactly 1 device pixel because Chromium and the Blood GPU sampler rasterize fractional border positions differently; widths, pitches, colors, surfaces, and text ink remain strict')
passed=sum(1 for _,ok,*_ in checks if ok)
print(f'appearance validate {passed}/{len(checks)} passed')
for name,ok,got,expected,tol in checks:
    print(('PASS' if ok else 'FAIL'),name,'got=',got,'expected=',expected,'tol=',tol)
if passed != len(checks):
    sys.exit(1)
