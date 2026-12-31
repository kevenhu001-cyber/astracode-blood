#!/usr/bin/env python3
"""Light-theme browser-vs-Blood validation for the generated ZCode Todo renderer."""
import json
import sys
from collections import Counter
from pathlib import Path
from PIL import Image

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/todo-light-probe')
BROWSER_JSON = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/browser-todo-light.json')
BROWSER_PNG = Path(sys.argv[3] if len(sys.argv) > 3 else '/tmp/browser-todo-light.png')
checks=[]

def check(name,ok,detail=''):
    checks.append((name,bool(ok),detail))

def crop_colors(im,region):
    x0,y0,x1,y1=region
    return Counter(im.crop(region).getdata())

def feature_points(im,region):
    colors=crop_colors(im,region)
    base=colors.most_common(1)[0][0][:3]
    x0,y0,x1,y1=region
    pts=[]
    for y in range(y0,min(y1,im.height)):
        for x in range(x0,min(x1,im.width)):
            c=im.getpixel((x,y))[:3]
            if sum(abs(c[i]-base[i]) for i in range(3))>28:
                pts.append((x,y,c))
    return base,pts

def first_feature(im,region):
    base,pts=feature_points(im,region)
    if not pts:return base,None
    return base,(min(p[0] for p in pts),min(p[1] for p in pts))

def shared_feature_colors(bim,br,im,rr,max_colors=30):
    def feats(img,region):
        colors=crop_colors(img,region)
        base=colors.most_common(1)[0][0][:3]
        return {c[:3] for c,n in colors.items() if c[:3]!=base and sum(abs(c[i]-base[i]) for i in range(3))>28 and n>0}
    return feats(bim,br)&feats(im,rr)

browser=json.loads(BROWSER_JSON.read_text())
check('browser probe is the light theme contract',browser.get('theme')=='light' and browser['computed']['text1']['color']=='rgb(23, 23, 23)',json.dumps({'theme':browser.get('theme'),'active':browser['computed']['text1']}))
check('browser light detail geometry exact',browser['content']['width']==968 and browser['content']['height']==119 and browser['panel']['width']==968 and browser['panel']['height']==111,json.dumps({'content':browser['content'],'panel':browser['panel']}))
check('browser light row rhythm exact',all(r['height']==29 for r in browser['rows']) and browser['gaps']['row0ToRow1']==4 and browser['gaps']['row1ToRow2']==4 and browser['gaps']['statusToText0']==8,json.dumps({'rows':browser['rows'],'gaps':browser['gaps']}))

bim=Image.open(BROWSER_PNG).convert('RGB')
im=Image.open(OUT/'open.png').convert('RGB')
panel_x,panel_y,panel_w,panel_h=288,191,968,111
cx,cy=panel_x+panel_w//2,panel_y+panel_h//2
browser_fill=bim.getpixel((950,56))[:3]
blood_fill=im.getpixel((1214,194))[:3]
check('light panel browser-composited fill exact',browser_fill==blood_fill and im.getpixel((cx,cy))[:3]==blood_fill,f'browser={browser_fill} blood={blood_fill} center={im.getpixel((cx,cy))[:3]}')
horizontal=[im.getpixel((x,cy))[:3] for x in (panel_x-1,panel_x,panel_x+panel_w-1,panel_x+panel_w)]
vertical=[im.getpixel((cx,y))[:3] for y in (panel_y-1,panel_y,panel_y+panel_h-1,panel_y+panel_h)]
check('light Blood panel dimensions exact',horizontal[1]==blood_fill and horizontal[2]==blood_fill and horizontal[0]!=blood_fill and horizontal[3]!=blood_fill and vertical[1]==blood_fill and vertical[2]==blood_fill and vertical[0]!=blood_fill and vertical[3]!=blood_fill,f'h={horizontal} v={vertical} fill={blood_fill}')

tx,ty=264,138
positions=[
 ('summary icon',(24,24,40,45),(288,162,304,183),1),
 ('kind label',(48,24,82,45),(312,162,346,183),2),
 ('active summary text',(89,24,297,45),(353,162,561,183),2),
 ('completed count',(305,24,330,45),(569,162,594,183),2),
 ('completed icon',(36,68,50,83),(300,206,314,221),1),
 ('active icon',(36,101,50,116),(300,239,314,254),1),
 ('pending icon',(36,134,50,149),(300,272,314,287),1),
 ('completed text',(58,65,178,86),(322,203,442,224),2),
 ('active text',(58,98,266,119),(322,236,530,257),2),
 ('pending text',(58,131,174,152),(322,269,438,290),2),
]
for name,br,rr,tol in positions:
    bb,bf=first_feature(bim,br); rb,rf=first_feature(im,rr)
    ok=bf is not None and rf is not None and abs((rf[0]-tx)-bf[0])<=tol and abs((rf[1]-ty)-bf[1])<=tol
    check(f'light {name} first-feature position matches within {tol}px',ok,f'browser={bf} blood={rf} translated={(rf[0]-tx,rf[1]-ty) if rf else None}')
for name,br,rr in [
    ('kind',(48,24,82,45),(312,162,346,183)),
    ('active summary',(89,24,297,45),(353,162,561,183)),
    ('completed text',(58,65,178,86),(322,203,442,224)),
    ('active text',(58,98,266,119),(322,236,530,257)),
    ('pending text',(58,131,174,152),(322,269,438,290)),
    ('pending icon',(36,134,50,149),(300,272,314,287)),
]:
    shared=shared_feature_colors(bim,br,im,rr)
    check(f'light {name} shares browser-composited feature colors',len(shared)>=2,f'shared={sorted(shared)[:8]} count={len(shared)}')
success_count=sum(1 for y in range(206,221) for x in range(300,314) if im.getpixel((x,y))[:3]==(30,138,62))
active_count=sum(1 for y in range(239,254) for x in range(300,314) if im.getpixel((x,y))[:3]==(23,23,23))
check('light status icons use exact success and foreground colors',success_count>0 and active_count>0,f'success={success_count} active={active_count}')
closed=Image.open(OUT/'closed.png').convert('RGB')
check('light second real click collapses panel',closed.getpixel((cx,cy))[:3]!=blood_fill,f'closed={closed.getpixel((cx,cy))[:3]} fill={blood_fill}')
passed=sum(1 for _,ok,_ in checks if ok)
for name,ok,detail in checks:
    print(('PASS' if ok else 'FAIL')+': '+name+(f' ({detail})' if detail else ''))
print(f'result {passed}/{len(checks)}')
sys.exit(0 if passed==len(checks) else 1)
