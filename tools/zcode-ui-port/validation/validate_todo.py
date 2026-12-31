#!/usr/bin/env python3
"""Numeric browser-vs-Blood validation for the generated ZCode Todo renderer."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/todo-probe')
BROWSER_JSON = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/browser-todo.json')
BROWSER_PNG = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/browser-todo.png')
checks = []

def check(name, ok, detail=''):
    checks.append((name, bool(ok), detail))

def scan_ink(im, region, threshold=55):
    x0, y0, x1, y1 = region
    pts = []
    for y in range(y0, min(y1, im.height)):
        for x in range(x0, min(x1, im.width)):
            c = im.getpixel((x, y))[:3]
            if max(c) > threshold and c != (22,22,22) and c != (33,33,33):
                pts.append((x, y, c))
    return pts

def first_ink(im, region, threshold=55):
    pts = scan_ink(im, region, threshold)
    if not pts:
        return None
    return min(p[0] for p in pts), min(p[1] for p in pts)

def count_exact(im, region, colors):
    x0, y0, x1, y1 = region
    return sum(1 for y in range(y0, y1) for x in range(x0, x1) if im.getpixel((x, y))[:3] in colors)

blood_text = (ROOT / 'desktop/zcode_todo_generated.blood').read_text()
report = json.loads((ROOT / 'tools/zcode-ui-port/reports/todo-tool-report.json').read_text())
spec = report['extractedSpec']
check('generated AST/Tailwind extraction has no unsupported properties', len(report['unsupported']) == 0, f"unsupported={len(report['unsupported'])}")
check('generated Todo panel geometry exact', spec['iconSize'] == 16 and spec['panelRadius'] == 12 and spec['panelPaddingX'] == 12 and spec['panelPaddingY'] == 8 and spec['panelChildGap'] == 4, json.dumps(spec, sort_keys=True))
check('generated Todo row geometry and ToolLayout spacing exact', spec['rowGap'] == 8 and spec['rowPaddingY'] == 4 and spec['contentMarginTop'] == 8 and spec['statusIconSize'] == 14 and spec['lineHeight'] == 21, json.dumps(spec, sort_keys=True))
check('generated Todo semantics exact', spec['outputFirst'] == 1 and spec['activeThenFirst'] == 1 and spec['completedFraction'] == 1 and spec['alwaysCanToggle'] == 1 and spec['fallbackBody'] == 1 and spec['completedLineThrough'] == 1 and spec['summaryTruncate'] == 1, json.dumps(spec, sort_keys=True))
check('generated labels preserve ZCode locale strings', 'zcode_todo_kind_label() -> str { "Todo" }' in blood_text and 'zcode_todo_current_task_label() -> str { "Current task" }' in blood_text)
check('conversion report records explicit architecture boundaries', len(report.get('adapterBoundaries', [])) >= 4, f"boundaries={len(report.get('adapterBoundaries', []))}")

browser = json.loads(BROWSER_JSON.read_text())
gaps = browser['gaps']
check('browser summary gaps exact', gaps['iconToKind'] == 8 and gaps['kindToPrimary'] == 8 and gaps['primaryToSecondary'] == 8, json.dumps(gaps))
check('browser detail geometry exact', browser['content']['width'] == 968 and browser['content']['height'] == 119 and browser['panel']['width'] == 968 and browser['panel']['height'] == 111 and gaps['rowToPanel'] == 8, json.dumps({'content':browser['content'],'panel':browser['panel'],'gaps':gaps}))
check('browser todo row pitch exact', all(r['height'] == 29 for r in browser['rows']) and gaps['row0ToRow1'] == 4 and gaps['row1ToRow2'] == 4, json.dumps({'rows':browser['rows'],'gaps':gaps}))
check('browser todo inner gap exact', gaps['statusToText0'] == 8 and all(s['width'] == 14 and s['height'] == 14 for s in browser['statuses']), json.dumps({'statuses':browser['statuses'],'gap':gaps['statusToText0']}))
check('browser typography contract exact', browser['computed']['text0']['lineHeight'] == '21px' and browser['computed']['text1']['lineHeight'] == '21px' and 'line-through' in browser['computed']['text0']['textDecoration'], json.dumps(browser['computed']))

bim = Image.open(BROWSER_PNG).convert('RGB')
im = Image.open(OUT / 'open.png').convert('RGB')
panel_x, panel_y, panel_w, panel_h = 288, 191, 968, 111
cx, cy = panel_x + panel_w // 2, panel_y + panel_h // 2
check('collapsed frame has no Todo detail panel before click', Image.open(OUT / 'rest.png').convert('RGB').getpixel((cx, cy))[:3] != (33, 33, 33), f"rest-center={Image.open(OUT / 'rest.png').convert('RGB').getpixel((cx, cy))[:3]}")
check('Blood expanded Todo panel is present after real click', im.getpixel((cx, cy))[:3] == (33, 33, 33), f'center={im.getpixel((cx, cy))[:3]}')
horizontal = [im.getpixel((x, cy))[:3] for x in (panel_x - 1, panel_x, panel_x + panel_w - 1, panel_x + panel_w)]
vertical = [im.getpixel((cx, y))[:3] for y in (panel_y - 1, panel_y, panel_y + panel_h - 1, panel_y + panel_h)]
check('Blood panel borderless dimensions exact', horizontal[1] == (33,33,33) and horizontal[2] == (33,33,33) and horizontal[0] != (33,33,33) and horizontal[3] != (33,33,33) and vertical[1] == (33,33,33) and vertical[2] == (33,33,33) and vertical[0] != (33,33,33) and vertical[3] != (33,33,33), f'h={horizontal} v={vertical}')

tx, ty = panel_x - int(browser['panel']['x']), panel_y - int(browser['panel']['y'])
check('browser-to-Blood content translation stable', (tx, ty) == (264, 138), f'translation={(tx,ty)}')
positions = [
    ('summary icon', (24, 24, 40, 45), (288, 162, 304, 183), 1),
    ('kind label', (48, 24, 82, 45), (312, 162, 346, 183),2),
    ('active summary text', (89, 24, 297, 45), (353, 162, 561, 183),2),
    ('completed count', (305, 24, 330, 45), (569, 162, 594, 183),2),
    ('completed icon', (36, 68, 50, 83), (300, 206, 314, 221), 1),
    ('active icon', (36, 101, 50, 116), (300, 239, 314, 254), 1),
    ('pending icon', (36, 134, 50, 149), (300, 272, 314, 287), 1),
    ('completed text', (58, 65, 178, 86), (322, 203, 442, 224),2),
    ('active text', (58, 98, 266, 119), (322, 236, 530, 257),2),
    ('pending text', (58, 131, 174, 152), (322, 269, 438, 290),2),
]
for name, br, rr, tolerance in positions:
    bf = first_ink(bim, br)
    rf = first_ink(im, rr)
    ok = bf is not None and rf is not None and abs((rf[0] - tx) - bf[0]) <= tolerance and abs((rf[1] - ty) - bf[1]) <= tolerance
    check(f'{name} first-ink position matches browser within {tolerance}px', ok, f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')

for name, br, rr, colors in [
    ('kind', (48,24,82,45), (312,162,346,183), {(135,135,135),(136,136,136)}),
    ('active summary', (89,24,297,45), (353,162,561,183), {(79,79,79),(80,80,80)}),
    ('count', (305,24,330,45), (569,162,594,183), {(79,79,79),(80,80,80)}),
]:
    bc = count_exact(bim, br, colors); rc = count_exact(im, rr, colors)
    check(f'{name} browser-composited summary color appears in both renderers', bc > 0 and rc > 0, f'browser={bc} blood={rc}')
for name, br, rr, colors in [
    ('completed text', (58,65,178,86), (322,203,442,224), {(87,87,87),(88,88,88)}),
    ('active text', (58,98,266,119), (322,236,530,257), {(245,245,245)}),
    ('pending text', (58,131,174,152), (322,269,438,290), {(140,140,140),(139,139,139)}),
]:
    bc = count_exact(bim, br, colors); rc = count_exact(im, rr, colors)
    check(f'{name} browser-composited panel color appears in both renderers', bc > 0 and rc > 0, f'browser={bc} blood={rc}')
success_count = count_exact(im, (300,206,314,221), {(70,191,114)})
active_bright = count_exact(im, (300,239,314,254), {(245,245,245)})
browser_pending_exact = count_exact(bim, (36,134,50,149), {(87,87,87)})
blood_pending_exact = count_exact(im, (300,272,314,287), {(87,87,87)})
check('status icons use success foreground and browser-composited subtlest colors', success_count > 0 and active_bright > 0 and browser_pending_exact > 0 and blood_pending_exact > 0, f'success={success_count} active={active_bright} pending browser/blood={browser_pending_exact}/{blood_pending_exact}')
closed = Image.open(OUT / 'closed.png').convert('RGB')
check('second real click collapses generated Todo panel', closed.getpixel((cx, cy))[:3] != (33,33,33), f'closed-center={closed.getpixel((cx, cy))[:3]}')
def animation_frames(video_path):
    frames = []
    if not video_path.exists():
        return frames
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(video_path), '-start_number', '0', str(Path(tmp) / 'frame-%03d.png')], check=True)
        for frame_path in sorted(Path(tmp).glob('frame-*.png')):
            frame = Image.open(frame_path).convert('RGB')
            rows = []
            for y in range(panel_y, panel_y + panel_h):
                if frame.getpixel((cx, y))[:3] != (22,22,22):
                    rows.append(y)
            frame_height = (max(rows) - min(rows) + 1) if rows else 0
            translucent = False
            fill = (22,22,22)
            for y in rows:
                sample = frame.getpixel((cx, y))[:3]
                if sample not in {(22,22,22),(33,33,33)}:
                    translucent = True
                    fill = sample
                    break
            frames.append((frame_height, translucent, fill, frame_path.name))
    return frames

for label, video_name in [('expand', 'expand.mp4'), ('collapse', 'collapse.mp4')]:
    frames = animation_frames(OUT / video_name)
    intermediate = [(item[0], item[2], item[3]) for item in frames if item[1] and 20 < item[0] < panel_h]
    height = max((item[0] for item in intermediate), default=0)
    fill = intermediate[0][1] if intermediate else (22,22,22)
    check(f'{label} has a real intermediate height and opacity frame', len(intermediate) > 0, f'intermediate-height={height} fill={fill} frames={frames[:8]} total={len(frames)} video={video_name}')
storage = (OUT / 'storage.txt').read_text() if (OUT / 'storage.txt').exists() else ''
for needle in ['"content": "Inspect repository"', '"status": "completed"', '"content": "Implement native todo renderer"', '"status": "in_progress"', '"content": "Verify pixel parity"', '"priority": "low"']:
    check(f'persisted todo state contains {needle[:28]}', needle in storage, 'storage=' + storage[:180].replace('\n',' '))
passed = sum(1 for _, ok, _ in checks if ok)
for name, ok, detail in checks:
    print(('PASS' if ok else 'FAIL') + ': ' + name + (f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed == len(checks) else 1)
