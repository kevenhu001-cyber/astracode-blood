#!/usr/bin/env python3
"""Numeric browser-vs-Blood validation for the generated ZCode TaskOutput renderer."""
import json
import re
import sys
from pathlib import Path
from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/taskoutput-probe')
BROWSER_JSON = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/browser-task-output.json')
BROWSER_PNG = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/browser-task-output.png')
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


def count_exact(im, region, color):
    x0, y0, x1, y1 = region
    return sum(1 for y in range(y0, y1) for x in range(x0, x1) if im.getpixel((x, y))[:3] == color)


blood_text = (ROOT / 'desktop/zcode_task_output_generated.blood').read_text()
report = json.loads((ROOT / 'tools/zcode-ui-port/reports/task-output-report.json').read_text())
spec = report['extractedSpec']
check('generated AST/Tailwind extraction has no unsupported properties', len(report['unsupported']) == 0, f"unsupported={len(report['unsupported'])}")
check('generated TaskOutput geometry exact', spec['iconSize'] == 16 and spec['panelRadius'] == 8 and spec['panelPaddingX'] == 16 and spec['panelPaddingY'] == 12, json.dumps(spec, sort_keys=True))
check('generated output cap and mono semantics exact', spec['outputMaxHeight'] == 100 and spec['monoOutput'] == 1 and spec['monoPrimary'] == 1 and spec['hasOutputToggle'] == 1, json.dumps(spec, sort_keys=True))
check('generated labels preserve ZCode locale strings', 'zcode_task_output_kind_label() -> str { "Task output" }' in blood_text and 'zcode_task_output_running_label() -> str { "Task running" }' in blood_text)

browser = json.loads(BROWSER_JSON.read_text())
gaps = browser['gaps']
check('browser summary gaps are exactly 8px', gaps['iconToKind'] == 8 and gaps['kindToContent'] == 8 and gaps['primaryToStatus'] == 8, json.dumps(gaps))
check('browser detail and panel geometry contract', browser['detail']['width'] == 968 and browser['panel']['width'] == 968 and browser['panel']['height'] == 47 and browser['panel']['x'] - browser['detail']['x'] == 0 and browser['panel']['y'] - browser['detail']['y'] == 8, json.dumps({'detail': browser['detail'], 'panel': browser['panel']}))
check('browser output padding geometry exact', browser['output']['x'] - browser['panel']['x'] == 17 and browser['output']['y'] - browser['panel']['y'] == 13 and browser['output']['height'] == 21, json.dumps({'output': browser['output'], 'panel': browser['panel']}))

bim = Image.open(BROWSER_PNG).convert('RGB')
im = Image.open(OUT / 'open.png').convert('RGB')
# The real Linux transcript has a 264px sidebar; detail translation is measured from the expanded panel.
panel_x, panel_y, panel_w, panel_h = 288, 302, 968, 47
center = (panel_x + panel_w // 2, panel_y + panel_h // 2)
check('Blood expanded output panel is present after real click', im.getpixel(center)[:3] == (32, 32, 32), f'center={im.getpixel(center)[:3]}')
check('Blood panel border-box dimensions exact', im.getpixel((panel_x, panel_y + panel_h // 2))[:3] == (54, 54, 54) and im.getpixel((panel_x + panel_w - 1, panel_y + panel_h // 2))[:3] == (54, 54, 54) and im.getpixel((center[0], panel_y))[:3] == (54, 54, 54) and im.getpixel((center[0], panel_y + panel_h - 1))[:3] == (54, 54, 54), 'border edges rgb(54,54,54) at 968x47')
check('Blood panel fill and border colors exact', im.getpixel((panel_x + 312, panel_y + 38))[:3] == (32, 32, 32) and im.getpixel((panel_x, panel_y + 20))[:3] == (54, 54, 54), f"fill={im.getpixel((panel_x + 312, panel_y + 38))[:3]} border={im.getpixel((panel_x, panel_y + 20))[:3]}")

tx, ty = panel_x - int(browser['panel']['x']), panel_y - int(browser['panel']['y'])
expected_translation = (264, 249)
check('browser-to-Blood content translation stable', (tx, ty) == expected_translation, f'translation={(tx,ty)} expected={expected_translation}')

# First-ink positions prove icon, kind, mono id, status and output alignment independently of font width.
positions = [
    ('icon', (24, 24, 40, 45), (288, 273, 304, 294), 1),
    ('kind', (48, 24, 126, 45), (312, 273, 390, 294), 0),
    ('primary', (133, 24, 235, 45), (398, 273, 500, 294), 0),
    ('status', (242, 24, 330, 45), (507, 273, 590, 294), 0),
    ('output', (41, 66, 300, 87), (305, 315, 600, 336), 0),
]
for name, br, rr, tolerance in positions:
    bf = first_ink(bim, br)
    rf = first_ink(im, rr)
    ok = bf is not None and rf is not None and abs((rf[0] - tx) - bf[0]) <= tolerance and abs((rf[1] - ty) - bf[1]) <= tolerance
    check(f'{name} first-ink position matches browser within {tolerance}px', ok, f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')

# Opaque browser-composited summary text is rgb(135/136 after font raster); the icon approximation must not remain bright white.
for name, br, rr in [
    ('kind', (48, 24, 126, 45), (312, 273, 390, 294)),
    ('primary', (133, 24, 235, 45), (398, 273, 500, 294)),
    ('status', (242, 24, 330, 45), (507, 273, 590, 294)),
]:
    b135 = count_exact(bim, br, (135, 135, 135)) + count_exact(bim, br, (136, 136, 136))
    r135 = count_exact(im, rr, (135, 135, 135)) + count_exact(im, rr, (136, 136, 136))
    check(f'{name} browser-composited summary color appears in both renderers', b135 > 0 and r135 > 0, f'browser={b135} blood={r135}')
icon_region = (288, 273, 304, 294)
bright = sum(1 for y in range(icon_region[1], icon_region[3]) for x in range(icon_region[0], icon_region[2]) if im.getpixel((x, y))[0] > 200)
muted = count_exact(im, icon_region, (133, 133, 133)) + count_exact(im, icon_region, (135, 135, 135)) + count_exact(im, icon_region, (136, 136, 136))
check('TaskOutput icon is muted rather than full-brightness foreground', bright == 0 and muted > 0, f'bright={bright} muted={muted}')

output_exact_b = count_exact(bim, (41, 66, 300, 87), (139, 139, 139)) + count_exact(bim, (41, 66, 300, 87), (140, 140, 140))
output_exact_r = count_exact(im, (305, 315, 600, 336), (139, 139, 139)) + count_exact(im, (305, 315, 600, 336), (140, 140, 140))
check('mono output browser-composited color appears in both renderers', output_exact_b > 0 and output_exact_r > 0, f'browser={output_exact_b} blood={output_exact_r}')

passed = sum(1 for _, ok, _ in checks if ok)
for name, ok, detail in checks:
    print(('PASS' if ok else 'FAIL') + ': ' + name + (f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed == len(checks) else 1)
