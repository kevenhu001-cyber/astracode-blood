#!/usr/bin/env python3
"""Numeric browser-vs-Blood validation for the generated ZCode TaskStop renderer."""
import json
import sys
from pathlib import Path
from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/taskstop-probe')
BROWSER_JSON = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/browser-task-stop.json')
BROWSER_PNG = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/browser-task-stop.png')
checks = []


def check(name, ok, detail=''):
    checks.append((name, bool(ok), detail))


def scan_ink(im, region, threshold=100):
    x0, y0, x1, y1 = region
    pts = []
    for y in range(y0, min(y1, im.height)):
        for x in range(x0, min(x1, im.width)):
            c = im.getpixel((x, y))[:3]
            if sum(c) > threshold:
                pts.append((x, y, c))
    return pts


def first_ink(im, region, threshold=100):
    pts = scan_ink(im, region, threshold)
    if not pts:
        return None
    return min(p[0] for p in pts), min(p[1] for p in pts)


def count_exact(im, region, colors):
    x0, y0, x1, y1 = region
    return sum(1 for y in range(y0, y1) for x in range(x0, x1) if im.getpixel((x, y))[:3] in colors)


blood_text = (ROOT / 'desktop/zcode_task_stop_generated.blood').read_text()
report = json.loads((ROOT / 'tools/zcode-ui-port/reports/task-stop-report.json').read_text())
spec = report['extractedSpec']
check('generated AST/Tailwind extraction has no unsupported properties', len(report['unsupported']) == 0, f"unsupported={len(report['unsupported'])}")
check('generated TaskStop panel geometry exact', spec['iconSize'] == 16 and spec['panelRadius'] == 8 and spec['panelBorderWidth'] == 1 and spec['panelPaddingX'] == 16 and spec['panelPaddingY'] == 12, json.dumps(spec, sort_keys=True))
check('generated TaskStop spacing and line heights exact', spec['fieldGap'] == 4 and spec['groupGap'] == 12 and spec['lineHeight'] == 21 and spec['resultLineHeight'] == 20, json.dumps(spec, sort_keys=True))
check('generated TaskStop semantics exact', spec['hasDetailsToggle'] == 1 and spec['legacyInputFallback'] == 1 and spec['compactLegacyMessage'] == 1 and spec['monoPrimary'] == 1 and spec['monoTaskType'] == 1, json.dumps(spec, sort_keys=True))
check('generated labels preserve ZCode locale strings', 'zcode_task_stop_kind_label() -> str { "Stop task" }' in blood_text and 'zcode_task_stop_task_type_label() -> str { "Task type" }' in blood_text and 'zcode_task_stop_result_label() -> str { "Result" }' in blood_text)

browser = json.loads(BROWSER_JSON.read_text())
gaps = browser['gaps']
check('browser summary gaps are exactly 8px', gaps['iconToKind'] == 8 and gaps['kindToContent'] == 8, json.dumps(gaps))
check('browser detail field gaps exact', gaps['labelToTypeValue'] == 4 and gaps['typeToCommand'] == 12 and gaps['commandToResult'] == 12, json.dumps(gaps))
check('browser detail and panel geometry contract', browser['detail']['width'] == 968 and browser['detail']['height'] == 195 and browser['panel']['width'] == 968 and browser['panel']['height'] == 187 and browser['panel']['x'] - browser['detail']['x'] == 0 and browser['panel']['y'] - browser['detail']['y'] == 8, json.dumps({'detail': browser['detail'], 'panel': browser['panel']}))
check('browser group and field heights exact', browser['group']['width'] == 934 and browser['group']['height'] == 161 and browser['type']['height'] == 46 and browser['command']['height'] == 46 and browser['result']['height'] == 45, json.dumps({'group': browser['group'], 'type': browser['type'], 'command': browser['command'], 'result': browser['result']}))
check('browser result typography exact', browser['typeValue']['height'] == 21 and browser['commandValue']['height'] == 21 and browser['resultValue']['height'] == 20, json.dumps({'type': browser['typeValue'], 'command': browser['commandValue'], 'result': browser['resultValue']}))

bim = Image.open(BROWSER_PNG).convert('RGB')
im = Image.open(OUT / 'open.png').convert('RGB')
panel_x, panel_y, panel_w, panel_h = 288, 302, 968, 187
center = (panel_x + panel_w // 2, panel_y + panel_h // 2)
check('Blood expanded TaskStop panel is present after real click', im.getpixel(center)[:3] == (32, 32, 32), f'center={im.getpixel(center)[:3]}')
edge_ok = (
    im.getpixel((panel_x, panel_y + panel_h // 2))[:3] == (54, 54, 54)
    and im.getpixel((panel_x + panel_w - 1, panel_y + panel_h // 2))[:3] == (54, 54, 54)
    and im.getpixel((center[0], panel_y))[:3] == (54, 54, 54)
    and im.getpixel((center[0], panel_y + panel_h - 1))[:3] == (54, 54, 54)
)
check('Blood panel border-box dimensions exact', edge_ok, 'border edges rgb(54,54,54) at 968x187')
check('Blood panel fill and border colors exact', im.getpixel((panel_x + 900, panel_y + 160))[:3] == (32, 32, 32) and im.getpixel((panel_x, panel_y + 90))[:3] == (54, 54, 54), f"fill={im.getpixel((panel_x + 900, panel_y + 160))[:3]} border={im.getpixel((panel_x, panel_y + 90))[:3]}")
check('Blood panel ends exactly at measured bottom', im.getpixel((center[0], panel_y + panel_h))[:3] != (54, 54, 54), f"below={im.getpixel((center[0], panel_y + panel_h))[:3]}")

tx, ty = panel_x - int(browser['panel']['x']), panel_y - int(browser['panel']['y'])
check('browser-to-Blood content translation stable', (tx, ty) == (264, 249), f'translation={(tx,ty)}')

positions = [
    ('icon', (24, 24, 40, 45), (288, 273, 304, 294), 1),
    ('kind', (48, 24, 116, 45), (312, 273, 380, 294), 1),
    ('primary', (117, 24, 220, 45), (381, 273, 484, 294), 1),
    ('chevron', (227, 24, 244, 45), (491, 273, 508, 294), 1),
    ('type label', (41, 66, 180, 87), (305, 315, 444, 336), 0),
    ('type value', (41, 91, 220, 112), (305, 340, 484, 361), 0),
    ('command label', (41, 124, 180, 145), (305, 373, 444, 394), 0),
    ('command value', (41, 149, 420, 170), (305, 398, 684, 419), 0),
    ('result label', (41, 182, 180, 203), (305, 431, 444, 452), 0),
    ('result value', (41, 207, 430, 227), (305, 456, 694, 476), 0),
]
for name, br, rr, tolerance in positions:
    bf = first_ink(bim, br)
    rf = first_ink(im, rr)
    ok = bf is not None and rf is not None and abs((rf[0] - tx) - bf[0]) <= tolerance and abs((rf[1] - ty) - bf[1]) <= tolerance
    check(f'{name} first-ink position matches browser within {tolerance}px', ok, f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')

for name, br, rr in [
    ('kind', (48, 24, 116, 45), (312, 273, 380, 294)),
    ('primary', (117, 24, 220, 45), (381, 273, 484, 294)),
]:
    bc = count_exact(bim, br, {(135, 135, 135), (136, 136, 136)})
    rc = count_exact(im, rr, {(135, 135, 135), (136, 136, 136)})
    check(f'{name} browser-composited summary color appears in both renderers', bc > 0 and rc > 0, f'browser={bc} blood={rc}')

label_colors = {(139, 139, 139), (140, 140, 140)}
for name, br, rr in [
    ('type label', (41, 66, 180, 87), (305, 315, 444, 336)),
    ('command label', (41, 124, 180, 145), (305, 373, 444, 394)),
    ('result label', (41, 182, 180, 203), (305, 431, 444, 452)),
]:
    bc = count_exact(bim, br, label_colors)
    rc = count_exact(im, rr, label_colors)
    check(f'{name} panel-composited subtle color appears in both renderers', bc > 0 and rc > 0, f'browser={bc} blood={rc}')

fg = {(245, 245, 245)}
for name, br, rr in [
    ('type value', (41, 91, 220, 112), (305, 340, 484, 361)),
    ('command value', (41, 149, 420, 170), (305, 398, 684, 419)),
    ('result value', (41, 207, 430, 227), (305, 456, 694, 476)),
]:
    bc = count_exact(bim, br, fg)
    rc = count_exact(im, rr, fg)
    check(f'{name} foreground color appears in both renderers', bc > 0 and rc > 0, f'browser={bc} blood={rc}')

icon_region = (288, 273, 304, 294)
bright = sum(1 for y in range(icon_region[1], icon_region[3]) for x in range(icon_region[0], icon_region[2]) if im.getpixel((x, y))[0] > 200)
muted = count_exact(im, icon_region, {(133, 133, 133), (135, 135, 135), (136, 136, 136)})
check('TaskStop icon is muted rather than full-brightness foreground', bright == 0 and muted > 0, f'bright={bright} muted={muted}')

passed = sum(1 for _, ok, _ in checks if ok)
for name, ok, detail in checks:
    print(('PASS' if ok else 'FAIL') + ': ' + name + (f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed == len(checks) else 1)
