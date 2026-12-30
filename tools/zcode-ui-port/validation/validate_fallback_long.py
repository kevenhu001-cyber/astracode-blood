#!/usr/bin/env python3
"""Validate long fallback result max-height and real nested wheel scrolling."""
import json, sys
from pathlib import Path
from PIL import Image

PANEL=(26,26,26); BORDER=(49,49,49); BG=(22,22,22)

def panel_bbox(im, x_center=620, y0=175, y1=700):
    rows=[]; xs_all=[]
    for y in range(y0,min(y1,im.height)):
        xs=[x for x in range(270,1275) if im.getpixel((x,y)) in (PANEL,BORDER)]
        if len(xs)>500:
            rows.append(y); xs_all.extend([min(xs),max(xs)])
    if not rows: return None
    return {'left':min(xs_all),'right':max(xs_all),'top':min(rows),'bottom':max(rows),'width':max(xs_all)-min(xs_all)+1,'height':max(rows)-min(rows)+1}

def ink_rows(im,x0,x1,y0,y1):
    rows=[]
    for y in range(y0,y1):
        count=0; left=None
        for x in range(x0,x1):
            c=im.getpixel((x,y))
            if c not in (PANEL,BORDER,BG) and sum(c)>100:
                count+=1; left=x if left is None else min(left,x)
        if count>=2: rows.append((y,left,count))
    clusters=[]
    for row in rows:
        if not clusters or row[0]>clusters[-1][-1][0]+1: clusters.append([])
        clusters[-1].append(row)
    return [{'top':c[0][0], 'bottom':c[-1][0], 'left':min(i[1] for i in c), 'rows':len(c)} for c in clusters]

def ink_mask(path, box):
    im=Image.open(path).convert('RGB')
    x0,y0,x1,y1=box
    return [[1 if (im.getpixel((x,y)) not in (PANEL,BORDER,BG) and sum(im.getpixel((x,y)))>100) else 0 for x in range(x0,x1)] for y in range(y0,y1)]

def upward_scroll_shift(before_path, after_path, box):
    before=ink_mask(before_path, box)
    after=ink_mask(after_path, box)
    height=len(before); width=len(before[0]) if height else 0
    best=(0.0,0)
    for dy in range(1,100):
        num=den=0
        for y in range(0,height-dy):
            for x in range(width):
                if before[y+dy][x] or after[y][x]:
                    den+=1
                    if before[y+dy][x]==after[y][x]: num+=1
        score=num/(den or 1)
        if score>best[0]: best=(score,dy)
    return best

def measure(path):
    im=Image.open(path).convert('RGB')
    p=panel_bbox(im)
    if not p: return {'panel':None}
    content_top=p['top']+139
    content_bottom=content_top+240
    clusters=ink_rows(im,p['left']+13,p['left']+760,content_top,content_bottom)
    return {'panel':p,'clusters':clusters,'firstInkOffset':clusters[0]['top']-content_top if clusters else None,
            'fill':im.getpixel((p['left']+200,p['top']+30)),'border':im.getpixel((p['left'],(p['top']+p['bottom'])//2))}

def main():
    out=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/fallbacklong-validation')
    browser=json.loads((out/'browser.json').read_text()) if (out/'browser.json').exists() else json.loads(Path('/tmp/fallback-long-browser/browser.json').read_text())
    blood=measure(out/'expanded.png')
    scrolled=measure(out/'scrolled.png') if (out/'scrolled.png').exists() else None
    checks=[]
    def check(name,actual,expected,ok): checks.append({'name':name,'actual':actual,'expected':expected,'ok':bool(ok)})
    check('browser outer height',browser['outer']['height'],392,browser['outer']['height']==392)
    check('browser panel geometry',(browser['panel']['width'],browser['panel']['height']),(968,384),(browser['panel']['width'],browser['panel']['height'])==(968,384))
    check('browser result content cap exact',browser['resultContent']['height'],240,browser['resultContent']['height']==240)
    check('browser long unclipped result height exceeds cap',browser['resultValue']['height'],672,browser['resultValue']['height']==672)
    p=blood.get('panel')
    check('blood long panel detected',p is not None,True,p is not None)
    if p:
        check('blood long panel width',p['width'],968,p['width']==968)
        check('blood long panel height',p['height'],384,p['height']==384)
        check('blood long panel fill exact',blood['fill'],PANEL,blood['fill']==PANEL)
        check('blood long panel border exact',blood['border'],BORDER,blood['border']==BORDER)
        check('blood long output has visible text',len(blood.get('clusters',[])),'>4 line clusters',len(blood.get('clusters',[]))>4)
    if scrolled and p:
        check('nested result wheel keeps viewport geometry',scrolled.get('panel'),p,scrolled.get('panel')==p)
        score,shift=upward_scroll_shift(out/'expanded.png',out/'scrolled.png',(p['left']+13,p['top']+139,min(p['left']+753,p['right']-1),p['top']+379))
        check('nested result wheel scrolls content upward',(shift,round(score,3)),'shift>=3px with strong raster match',shift>=3 and score>0.5)
        before_im=Image.open(out/'expanded.png').convert('RGB')
        after_im=Image.open(out/'scrolled.png').convert('RGB')
        x0=p['left']+13; y0=p['top']+139
        box=(x0,y0,min(x0+700,p['right']-1),y0+240)
        before_bytes=before_im.crop(box).tobytes(); after_bytes=after_im.crop(box).tobytes()
        delta=sum(1 for index in range(0,len(before_bytes),3) if before_bytes[index:index+3]!=after_bytes[index:index+3])
        check('nested result wheel changes visible lines',delta,'>1000 pixels',delta>1000)
    passed=sum(1 for c in checks if c['ok'])
    result={'passed':passed,'total':len(checks),'checks':checks,'browser':browser,'blood':blood,'scrolled':scrolled}
    (out/'fallback-long-validation.json').write_text(json.dumps(result,indent=2)+'\n')
    print(f'passed {passed}/{len(checks)}')
    for c in checks: print(('ok' if c['ok'] else 'FAIL'),c['name'],c['actual'],'expected',c['expected'])
    return 0 if passed==len(checks) else 1
if __name__=='__main__': raise SystemExit(main())
