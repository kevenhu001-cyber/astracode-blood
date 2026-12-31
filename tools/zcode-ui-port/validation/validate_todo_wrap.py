#!/usr/bin/env python3
"""Numeric browser-vs-Blood validation for wrapped ZCode Todo rows."""
import json
import sys
from pathlib import Path
from PIL import Image

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/todo-wrap-probe')
BROWSER_JSON = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/browser-todo-wrap.json')
BROWSER_PNG = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/browser-todo-wrap.png')
checks = []

def check(name, ok, detail=''):
    checks.append((name, bool(ok), detail))

def scan(im, region, pred):
    x0, y0, x1, y1 = region
    pts=[]
    for y in range(y0, min(y1, im.height)):
        for x in range(x0, min(x1, im.width)):
            c=im.getpixel((x,y))[:3]
            if pred(c): pts.append((x,y,c))
    return pts

def ink_points(im, region, threshold=55):
    return scan(im, region, lambda c: max(c)>threshold and c not in {(22,22,22),(33,33,33)})

def first_ink(im, region, threshold=55):
    pts=ink_points(im, region, threshold)
    if not pts: return None
    return min(p[0] for p in pts),min(p[1] for p in pts)

def ink_extent(im, region, threshold=55):
    pts=ink_points(im, region, threshold)
    if not pts: return None
    return (min(p[0] for p in pts), max(p[0] for p in pts), min(p[1] for p in pts), max(p[1] for p in pts))

def bright_count(im, region):
    return len(scan(im, region, lambda c: max(c)>180))

browser=json.loads(BROWSER_JSON.read_text())
check('browser long todo wraps into exactly two lines', browser['row1']['height']==50 and len(browser['lines'])==2 and browser['text1']['width']==922, json.dumps({'row1':browser['row1'],'text1':browser['text1'],'lines':browser['lines']}))
check('browser wrapped panel geometry exact', browser['panel']['width']==968 and browser['panel']['height']==132 and browser['gaps']['row0ToRow1']==4 and browser['gaps']['row1ToRow2']==4 and browser['gaps']['statusToText1']==8, json.dumps({'panel':browser['panel'],'gaps':browser['gaps']}))
check('browser truncated summary geometry exact', browser['summary']['width']==968 and browser['summaryContent']['width']==878.6953125 and browser['summaryKind']['width']==33.3046875 and browser['summaryPrimary']['x']==89.3046875 and browser['summaryPrimary']['width']==845.40625 and browser['summaryCount']['x']==942.7109375 and browser['summaryCount']['width']==25.2890625 and browser['summaryChevron']['x']==976, json.dumps({'summary':browser['summary'],'content':browser['summaryContent'],'kind':browser['summaryKind'],'primary':browser['summaryPrimary'],'count':browser['summaryCount'],'chevron':browser['summaryChevron']}))

bim=Image.open(BROWSER_PNG).convert('RGB')
im=Image.open(OUT/'open.png').convert('RGB')
panel_x,panel_y,panel_w,panel_h=288,191,968,132
cx=panel_x+panel_w//2
vertical=[im.getpixel((cx,y))[:3] for y in (panel_y-1,panel_y,panel_y+panel_h-1,panel_y+panel_h)]
horizontal=[im.getpixel((x,panel_y+66))[:3] for x in (panel_x-1,panel_x,panel_x+panel_w-1,panel_x+panel_w)]
check('Blood wrapped panel dimensions exact', horizontal[1]==(33,33,33) and horizontal[2]==(33,33,33) and horizontal[0]!=(33,33,33) and horizontal[3]!=(33,33,33) and vertical[1]==(33,33,33) and vertical[2]==(33,33,33) and vertical[0]!=(33,33,33) and vertical[3]!=(33,33,33), f'h={horizontal} v={vertical}')

tx,ty=264,138
positions=[
 ('active icon vertically centered',(36,112,50,126),(300,250,314,264),1),
 ('active first line',(58,98,780,119),(322,236,1044,257),2),
 ('active second line',(58,119,640,140),(322,257,904,278),2),
 ('pending icon after wrapped row',(36,155,50,170),(300,293,314,308),1),
]
for name,br,rr,tol in positions:
    bf=first_ink(bim,br); rf=first_ink(im,rr)
    ok=bf is not None and rf is not None and abs((rf[0]-tx)-bf[0])<=tol and abs((rf[1]-ty)-bf[1])<=tol
    check(f'{name} matches browser within {tol}px',ok,f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')

for name,br,rr,tol in [
    ('truncated summary kind',(48,24,82,45),(312,162,346,183),2),
    ('truncated summary primary',(89,24,935,45),(353,162,1199,183),2),
    ('truncated summary count',(942,24,968,45),(1206,162,1232,183),2),
]:
    bf=first_ink(bim,br); rf=first_ink(im,rr)
    ok=bf is not None and rf is not None and abs((rf[0]-tx)-bf[0])<=tol and abs((rf[1]-ty)-bf[1])<=tol
    check(f'{name} matches browser within {tol}px',ok,f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')

for name,br,rr,tol in [
    ('truncated summary primary ink extent',(89,24,935,45),(353,162,1199,183),3),
    ('truncated summary count ink extent',(942,24,968,45),(1206,162,1232,183),3),
]:
    be=ink_extent(bim,br); re=ink_extent(im,rr)
    translated=(re[0]-tx,re[1]-tx,re[2]-ty,re[3]-ty) if re else None
    ok=be is not None and re is not None and abs(translated[0]-be[0])<=tol and abs(translated[1]-be[1])<=tol
    check(f'{name} matches browser within {tol}px',ok,f'browser={be} blood-translated={translated}')

for name,br,rr in [
    ('first wrapped line',(58,98,990,119),(322,236,1254,257)),
    ('second wrapped line',(58,119,990,141),(322,257,1254,279)),
]:
    be=ink_extent(bim,br); re=ink_extent(im,rr)
    translated=(re[0]-tx,re[1]-tx,re[2]-ty,re[3]-ty) if re else None
    ok=be is not None and re is not None and abs(translated[0]-be[0])<=2 and abs(translated[1]-be[1])<=3
    check(f'{name} horizontal extent matches browser within 3px',ok,f'browser={be} blood-translated={translated}')

first_line=bright_count(im,(322,236,1244,256))
second_line=bright_count(im,(322,256,1244,278))
browser_gap=bright_count(bim,(58,117,980,120))
gap=bright_count(im,(322,255,1244,258))
check('Blood renders active text on both wrapped visual lines', first_line>20 and second_line>20, f'first={first_line} second={second_line}')
check('Blood preserves the browser line-box whitespace rows between wrapped lines', browser_gap==0 and gap==0, f'browser-gap-bright={browser_gap} blood-gap-bright={gap}')
check('wrapped long text does not overflow the measured text column', len(scan(im,(1245,230,1256,285),lambda c:max(c)>180))==0, 'right-edge scan')
closed=Image.open(OUT/'closed.png').convert('RGB')
check('second real click collapses wrapped Todo panel', closed.getpixel((cx,panel_y+66))[:3]!=(33,33,33), f'closed={closed.getpixel((cx,panel_y+66))[:3]}')
storage=(OUT/'storage.txt').read_text() if (OUT/'storage.txt').exists() else ''
check('persisted state contains complete long wrapped todo', 'supercalifragilisticexpialidocioussupercalifragilisticexpialidocious' in storage, storage[:160].replace('\n',' '))
passed=sum(1 for _,ok,_ in checks if ok)
for name,ok,detail in checks:
    print(('PASS' if ok else 'FAIL')+': '+name+(f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed==len(checks) else 1)
