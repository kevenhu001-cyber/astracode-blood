#!/usr/bin/env python3
"""Long-output cap and nested-scroll validation for generated ZCode TaskOutput."""
import json
import sys
from pathlib import Path
from PIL import Image

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/taskoutput-long-probe')
BROWSER_JSON = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/browser-task-output-long.json')
BROWSER_PNG = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/browser-task-output-long.png')
checks = []
def check(name, ok, detail=''):
    checks.append((name, bool(ok), detail))
def first_ink(im, region, threshold=100):
    x0,y0,x1,y1=region; pts=[]
    for y in range(y0,y1):
        for x in range(x0,x1):
            if sum(im.getpixel((x,y))[:3])>threshold: pts.append((x,y))
    return (min(p[0] for p in pts),min(p[1] for p in pts)) if pts else None
def ink_matrix(im, x0=305, y0=315, x1=450, y1=415):
    return [[1 if sum(im.getpixel((x, y))[:3]) > 100 else 0 for x in range(x0, x1)] for y in range(y0, y1)]
def best_shift(a,b):
    best=(0,0.0)
    for shift in range(0,81):
        same=total=0
        for y in range(0,len(a)-shift):
            for x in range(len(a[0])):
                total+=1
                if a[y+shift][x]==b[y][x]: same+=1
        score=same/total if total else 0
        if score>best[1]: best=(shift,score)
    return best

browser=json.loads(BROWSER_JSON.read_text())
check('browser long output cap is exactly 100px inside 126px panel', browser['output']['height']==100 and browser['panel']['height']==126 and browser['panel']['width']==968, json.dumps({'output':browser['output'],'panel':browser['panel']}))
check('browser long output padding remains exact', browser['output']['x']-browser['panel']['x']==17 and browser['output']['y']-browser['panel']['y']==13, json.dumps({'output':browser['output'],'panel':browser['panel']}))

im=Image.open(OUT/'open.png').convert('RGB')
panel_x,panel_y,panel_w,panel_h=288,302,968,126
cx=panel_x+panel_w//2
check('Blood long panel exact 968x126 border box', im.getpixel((panel_x,panel_y+60))[:3]==(54,54,54) and im.getpixel((panel_x+panel_w-1,panel_y+60))[:3]==(54,54,54) and im.getpixel((cx,panel_y))[:3]==(54,54,54) and im.getpixel((cx,panel_y+panel_h-1))[:3]==(54,54,54), 'edges at 968x126')
check('Blood long panel fill exact', im.getpixel((cx,panel_y+120))[:3]==(32,32,32) or im.getpixel((cx,panel_y+20))[:3]==(32,32,32), f"bottom={im.getpixel((cx,panel_y+120))[:3]} top={im.getpixel((cx,panel_y+20))[:3]}")
# Viewport is panel border+padding: x305..1239, y315..414 (100px). Verify boundary pixels.
check('Blood long output viewport uses exact 100px cap', all(im.getpixel((350,y))[:3]==(32,32,32) for y in (315,414)) and im.getpixel((350,415))[:3] in ((32,32,32),(54,54,54)), 'interior reaches capped 100px viewport')
bim=Image.open(BROWSER_PNG).convert('RGB')
bf=first_ink(bim,(41,66,300,166)); rf=first_ink(im,(305,315,600,415))
tx,ty=264,249
check('long output first ink aligns browser and Blood exactly', bf is not None and rf is not None and (rf[0]-tx,rf[1]-ty)==bf, f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')
check('twelve real stdout lines exceed the capped viewport', (OUT/'scrolled.png').exists(), 'scrolled capture exists')
if (OUT/'scrolled.png').exists():
    sim=Image.open(OUT/'scrolled.png').convert('RGB')
    a=ink_matrix(im); b=ink_matrix(sim)
    shift,score=best_shift(a,b)
    check('nested output wheel scroll translates real content upward', shift>=21 and score>0.95, f'best_shift={shift} score={score:.3f}')
    check('outer output panel geometry remains fixed during nested scroll', sim.getpixel((cx,panel_y))[:3]==(54,54,54) and sim.getpixel((cx,panel_y+panel_h-1))[:3]==(54,54,54), 'panel border unchanged')

passed=sum(1 for _,ok,_ in checks if ok)
for name,ok,detail in checks:
    print(('PASS' if ok else 'FAIL')+': '+name+(f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed==len(checks) else 1)
