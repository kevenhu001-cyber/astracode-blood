#!/usr/bin/env python3
"""Validate primitive-grid fallback input against the browser CSS contract."""
import json, sys
from pathlib import Path
from PIL import Image

PANEL=(26,26,26); BORDER=(49,49,49); BG=(22,22,22)

def panel_bbox(im, x_center=620, y0=175, y1=560):
    rows=[]; xs_all=[]
    for y in range(y0,y1):
        xs=[x for x in range(270,1275) if im.getpixel((x,y)) in (PANEL,BORDER)]
        if len(xs)>500:
            rows.append(y); xs_all.extend([min(xs),max(xs)])
    if not rows: return None
    return {'left':min(xs_all),'right':max(xs_all),'top':min(rows),'bottom':max(rows),'width':max(xs_all)-min(xs_all)+1,'height':max(rows)-min(rows)+1}

def ink_clusters(im,x0,x1,y0,y1):
    rows=[]
    for y in range(y0,y1):
        xs=[]
        for x in range(x0,x1):
            c=im.getpixel((x,y))
            if c not in (PANEL,BORDER,BG) and sum(c)>80: xs.append(x)
        if xs: rows.append((y,min(xs)))
    clusters=[]
    for row in rows:
        if not clusters or row[0]>clusters[-1][-1][0]+1: clusters.append([])
        clusters[-1].append(row)
    return [{'top':c[0][0], 'bottom':c[-1][0], 'left':min(i[1] for i in c)} for c in clusters]

def main():
    out=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/fallbackgrid-validation')
    browser=json.loads((out/'browser.json').read_text()) if (out/'browser.json').exists() else json.loads(Path('/tmp/fallback-grid-browser/browser.json').read_text())
    im=Image.open(out/'expanded.png').convert('RGB')
    p=panel_bbox(im)
    checks=[]
    def check(name,actual,expected,ok): checks.append({'name':name,'actual':actual,'expected':expected,'ok':bool(ok)})
    check('browser outer height',browser['outer']['height'],254,browser['outer']['height']==254)
    check('browser panel geometry',(browser['panel']['width'],browser['panel']['height']),(968,246),(browser['panel']['width'],browser['panel']['height'])==(968,246))
    check('browser parameter grid geometry',(browser['parameterGrid']['x'],browser['parameterGrid']['y'],browser['parameterGrid']['width'],browser['parameterGrid']['height']),(13,57,942,102),(browser['parameterGrid']['x'],browser['parameterGrid']['y'],browser['parameterGrid']['width'],browser['parameterGrid']['height'])==(13,57,942,102))
    check('browser grid columns exact',(browser['key0']['x'],browser['key0']['width'],browser['value0']['x'],browser['value0']['width']),(13,310,335,620),(browser['key0']['x'],browser['key0']['width'],browser['value0']['x'],browser['value0']['width'])==(13,310,335,620))
    check('browser grid row pitch exact',browser['key1']['y']-browser['key0']['y'],27,browser['key1']['y']-browser['key0']['y']==27)
    check('browser result section geometry',(browser['resultSection']['y'],browser['resultSection']['height'],browser['resultHeader']['y'],browser['resultContent']['y']),(171,70,184,220),(browser['resultSection']['y'],browser['resultSection']['height'],browser['resultHeader']['y'],browser['resultContent']['y'])==(171,70,184,220))
    check('blood panel detected',p is not None,True,p is not None)
    if p:
        check('blood panel width',p['width'],968,p['width']==968)
        check('blood panel height',p['height'],246,p['height']==246)
        check('blood translucent panel fill exact',im.getpixel((p['left']+200,p['top']+30)),PANEL,im.getpixel((p['left']+200,p['top']+30))==PANEL)
        check('blood composited panel border exact',im.getpixel((p['left'],(p['top']+p['bottom'])//2)),BORDER,im.getpixel((p['left'],(p['top']+p['bottom'])//2))==BORDER)
        sep=None
        for y in range(p['top']+2,p['bottom']-1):
            count=sum(1 for x in range(p['left']+20,p['right']-20) if im.getpixel((x,y))==BORDER)
            if count>500: sep=y; break
        check('blood section separator offset',None if sep is None else sep-p['top'],163,sep is not None and sep-p['top']==163)
        keys=ink_clusters(im,p['left']+13,p['left']+320,p['top']+10,p['top']+165)
        vals=ink_clusters(im,p['left']+335,p['left']+720,p['top']+10,p['top']+165)
        check('blood primitive grid row count', (len(keys),len(vals)), '>=4 keys and 4 values', len(keys)>=4 and len(vals)>=4)
        check('blood value column x exact', None if not vals else vals[0]['left']-p['left'], 335, bool(vals) and vals[0]['left']-p['left']==335)
        if len(keys)>=5:
            key_offsets=[c['top']-p['top'] for c in keys[:5]]
        else:
            key_offsets=[]
        check('blood primitive grid optical rows ordered', key_offsets, 'header plus four increasing rows', len(key_offsets)>=5 and key_offsets[0]<key_offsets[1]<key_offsets[2]<key_offsets[3]<key_offsets[4])
    clipboard=(out/'clipboard.txt').read_text() if (out/'clipboard.txt').exists() else ''
    expected_clip='{\n  "text": "hello",\n  "count": 2,\n  "flag": true,\n  "none": null\n}'
    check('primitive input copy writes real pretty clipboard',clipboard,expected_clip,clipboard==expected_clip)
    collapsed=Image.open(out/'recollapsed.png').convert('RGB') if (out/'recollapsed.png').exists() else None
    check('grid fallback click recollapses detail',panel_bbox(collapsed) if collapsed else 'missing',None,collapsed is not None and panel_bbox(collapsed) is None)
    passed=sum(1 for c in checks if c['ok'])
    result={'passed':passed,'total':len(checks),'checks':checks,'browser':browser,'bloodPanel':p}
    (out/'fallback-grid-validation.json').write_text(json.dumps(result,indent=2)+'\n')
    print(f'passed {passed}/{len(checks)}')
    for c in checks: print(('ok' if c['ok'] else 'FAIL'),c['name'],c['actual'],'expected',c['expected'])
    return 0 if passed==len(checks) else 1
if __name__=='__main__': raise SystemExit(main())
