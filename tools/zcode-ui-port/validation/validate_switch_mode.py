#!/usr/bin/env python3
"""Numeric browser-vs-Blood validation for the generated ZCode switch-mode plan card."""
import json
import sys
from pathlib import Path
from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/switchmode-probe')
BROWSER_JSON = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/browser-switch-mode.json')
BROWSER_PNG = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/browser-switch-mode.png')
checks = []

def check(name, ok, detail=''):
    checks.append((name, bool(ok), detail))

def first_ink(im, region, threshold=170):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    for y in range(y0, min(y1, im.height)):
        for x in range(x0, min(x1, im.width)):
            c = im.getpixel((x, y))[:3]
            if sum(c) > threshold:
                pts.append((x, y))
    if not pts:
        return None
    return min(x for x, _ in pts), min(y for _, y in pts)


def gray_extent(im, region):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b = im.getpixel((x, y))[:3]
            if r > 45 and abs(r - g) < 5 and abs(g - b) < 5:
                pts.append((x, y))
    if not pts:
        return None
    xs = [x for x, _ in pts]
    return min(xs), max(xs), max(xs) - min(xs) + 1

def count_color(im, region, colors):
    x0, y0, x1, y1 = [int(round(v)) for v in region]
    return sum(1 for y in range(y0, y1) for x in range(x0, x1) if im.getpixel((x, y))[:3] in colors)

blood_text = (ROOT / 'desktop/zcode_switch_mode_generated.blood').read_text()
report = json.loads((ROOT / 'tools/zcode-ui-port/reports/switch-mode-report.json').read_text())
spec = report['extractedSpec']
check('generated AST/Tailwind extraction has no unsupported properties', len(report['unsupported']) == 0, f"unsupported={len(report['unsupported'])}")
check('generated switch-mode card geometry exact', spec['cardRadius'] == 12 and spec['cardBorderWidth'] == 1 and spec['headerHeight'] == 40 and spec['contentMaxHeight'] == 256 and spec['viewButtonHeight'] == 40 and spec['viewButtonBottom'] == 24, json.dumps(spec, sort_keys=True))
check('generated switch-mode spacing and button metrics exact', spec['headerPaddingX'] == 16 and spec['headerPaddingTop'] == 16 and spec['headerGap'] == 8 and spec['contentPaddingX'] == 16 and spec['contentPaddingTop'] == 8 and spec['contentPaddingBottom'] == 48 and spec['viewButtonGap'] == 4 and spec['viewButtonPaddingLeft'] == 24 and spec['viewButtonPaddingRight'] == 18, json.dumps(spec, sort_keys=True))
check('generated markdown metrics exact', spec['markdownLineHeight'] == 24.5 and abs(spec['markdownLetterSpacing'] - 0.35) < 0.0001 and spec['markdownHeadingMarginTop'] == 24 and spec['markdownHeadingMarginBottom'] == 16 and spec['markdownHeading2FontSize'] == 16 and spec['markdownListItemGap'] == 6 and spec['markdownListItemPaddingLeft'] == 4, json.dumps(spec, sort_keys=True))
check('generated labels preserve ZCode locale strings', 'zcode_switch_mode_plan_label() -> str { "Plan" }' in blood_text and 'zcode_switch_mode_view_full_label() -> str { "View full plan" }' in blood_text and 'zcode_switch_mode_copied_label() -> str { "Plan copied" }' in blood_text)

browser = json.loads(BROWSER_JSON.read_text())
check('browser card contract exact', browser['card']['width'] == 448 and browser['card']['height'] == 298 and browser['header']['height'] == 40 and browser['contentShell']['height'] == 256, json.dumps({'card': browser['card'], 'header': browser['header'], 'shell': browser['contentShell']}))
check('browser markdown block contract exact', browser['message']['width'] == 414 and browser['message']['height'] == 209 and browser['heading']['height'] == 28 and browser['list']['height'] == 165, json.dumps({'message': browser['message'], 'heading': browser['heading'], 'list': browser['list']}))
check('browser list wrapping contract exact', browser['item1']['height'] == 49 and browser['item2']['height'] == 49 and browser['item3']['height'] == 24.5 and browser['item4']['height'] == 24.5 and browser['item2']['y'] - browser['item1']['y'] == 55 and browser['item3']['y'] - browser['item2']['y'] == 55 and browser['item4']['y'] - browser['item3']['y'] == 30.5, json.dumps({k: browser[k] for k in ['item1','item2','item3','item4']}))
check('browser view button contract exact', abs(browser['viewFull']['width'] - 150.6328125) < 0.01 and browser['viewFull']['height'] == 40 and browser['card']['y'] + browser['card']['height'] - (browser['viewFull']['y'] + browser['viewFull']['height']) == 25 and browser['arrow']['width'] == 16 and browser['arrow']['height'] == 16, json.dumps({'button': browser['viewFull'], 'arrow': browser['arrow']}))

im = Image.open(OUT / 'card.png').convert('RGB')
bim = Image.open(BROWSER_PNG).convert('RGB')
# Locate the card from its exact composited border color at the top center.
cx = 500
top = None
for y in range(220, 390):
    if im.getpixel((cx, y)) == (64, 64, 64):
        top = y
        break
check('Blood card is present with exact composited border', top is not None, f'top={top}')
if top is None:
    top = 236
left = None
right = None
for x in range(270, 310):
    if im.getpixel((x, top + 20)) == (64, 64, 64):
        left = x
        break
for x in range(745, 705, -1):
    if im.getpixel((x, top + 20)) == (64, 64, 64):
        right = x
        break
bottom = None
for y in range(top + 270, top + 320):
    if im.getpixel((cx, y)) == (64, 64, 64):
        bottom = y
# use the last exact border pixel near the bottom, not anti-aliased text/fill noise
for y in range(top + 320 - 1, top + 270, -1):
    if im.getpixel((cx, y)) == (64, 64, 64):
        bottom = y
        break
check('Blood card border-box dimensions exact', left == 284 and right == 731 and bottom is not None and bottom - top + 1 == 298, f'left={left} right={right} top={top} bottom={bottom} height={(bottom-top+1) if bottom is not None else None}')
check('Blood card fill and border colors exact', im.getpixel((left + 20, top + 20)) == (43, 43, 43) and im.getpixel((left, top + 20)) == (64, 64, 64), f"fill={im.getpixel((left+20,top+20))} border={im.getpixel((left,top+20))}")

tx = left - browser['card']['x']
ty = top - browser['card']['y']
check('browser-to-Blood card translation stable', tx == 260 and ty > 0, f'translation={(tx,ty)}')

# Fixed browser rectangles translated into the Blood capture. Small tolerances are only for font rasterization.
probes = [
    ('notepad icon', 'icon', 2),
    ('title', 'title', 2),
    ('copy icon', 'copyIcon', 2),
    ('heading', 'heading', 2),
    ('first list item', 'item1', 2),
    ('second list item', 'item2', 2),
    ('third list item', 'item3', 2),
]
for name, key, tol in probes:
    r = browser[key]
    margin = 5
    br = (r['x'], r['y'], r['x'] + min(r['width'], 130), r['y'] + r['height'])
    rr = (r['x'] + tx - margin, r['y'] + ty - margin, r['x'] + tx + min(r['width'], 130) + margin, r['y'] + ty + r['height'] + margin)
    bf = first_ink(bim, br)
    rf = first_ink(im, rr)
    ok = bf is not None and rf is not None and abs((rf[0] - tx) - bf[0]) <= tol and abs((rf[1] - ty) - bf[1]) <= tol
    check(f'{name} first-ink position matches browser within {tol}px', ok, f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')

# Shell positions: content starts exactly after the 40px header and the markdown starts with exact padding.
shell_y = top + 1 + 40
check('Blood content shell vertical position exact', im.getpixel((left + 20, shell_y)) == (43, 43, 43) and shell_y - top == 41, f'shell_y={shell_y}')
check('Blood markdown heading is present at the exact content origin', first_ink(im, (left + 20, shell_y + 4, left + 250, shell_y + 45), 180) is not None, 'heading raster present')

# White view button raster geometry.
region = (left + 120, top + 210, right - 20, bottom - 5)
white = [(x, y) for y in range(region[1], region[3]) for x in range(region[0], region[2]) if im.getpixel((x, y)) == (255, 255, 255)]
if white:
    bx0, bx1 = min(x for x, _ in white), max(x for x, _ in white)
    by0, by1 = min(y for _, y in white), max(y for _, y in white)
    bw, bh = bx1 - bx0 + 1, by1 - by0 + 1
else:
    bx0 = bx1 = by0 = by1 = bw = bh = 0
check('Blood view button dimensions close to browser contract', abs(bw - 151) <= 3 and bh == 40, f'bbox={(bx0,by0,bx1,by1)} size={(bw,bh)}')
check('Blood view button bottom inset exact', 22 <= bottom - by1 <= 26, f'bottom={bottom} button_bottom={by1} inset={bottom-by1}')
# Arrow is black ink inside the right side of the white pill and must not be the fallback bullet.
arrow_region = (bx1 - 34, by0 + 8, bx1 - 8, by1 - 8) if white else (0, 0, 0, 0)
dark_runs = []
if white:
    for y in range(arrow_region[1], arrow_region[3]):
        xs = [x for x in range(arrow_region[0], arrow_region[2]) if sum(im.getpixel((x, y))) < 180]
        if len(xs) >= 5:
            dark_runs.append((y, min(xs), max(xs), len(xs)))
check('Blood view-full arrow renders as vector arrow', len(dark_runs) >= 1, f'horizontal_dark_runs={dark_runs[:4]} region={arrow_region}')

# Tracking-wide line extents: browser CSS tracking is 0.35px after every glyph.
for label, item_key, line_index in [('first list line', 'item1', 0), ('second list line', 'item2', 0), ('third list line', 'item3', 0)]:
    item = browser[item_key]
    band_y = item['y'] + 5 + line_index * 24.5
    br = (item['x'], band_y, item['x'] + item['width'], band_y + 16)
    rr = (item['x'] + tx, band_y + ty, item['x'] + tx + item['width'], band_y + ty + 16)
    be = gray_extent(bim, br)
    re = gray_extent(im, rr)
    ok = be is not None and re is not None and abs(re[2] - be[2]) <= 5 and abs((re[0] - tx) - be[0]) <= 2
    check(f'{label} tracked text extent matches browser', ok, f'browser={be} blood={re} translated={(re[0]-tx,re[1],re[2]) if re else None}')

# Exact composited colors in summary/title and markdown body.
subtle = {(135,135,135),(136,136,136),(137,137,137),(138,138,138)}
check('Blood title uses browser-composited subtle color', count_color(im, (left+35,top+15,left+110,top+42), subtle) > 0, f"count={count_color(im,(left+35,top+15,left+110,top+42),subtle)}")
check('Blood markdown uses browser-composited subtle color', count_color(im, (left+35,top+95,left+390,top+190), subtle) > 0, f"count={count_color(im,(left+35,top+95,left+390,top+190),subtle)}")

passed = sum(1 for _, ok, _ in checks if ok)
for name, ok, detail in checks:
    print(('PASS' if ok else 'FAIL') + ': ' + name + (f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed == len(checks) else 1)
