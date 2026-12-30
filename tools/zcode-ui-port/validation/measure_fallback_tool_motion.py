#!/usr/bin/env python3
"""Measure intermediate open/close motion of the real Blood fallback-tool collapsible."""
import json, sys
from PIL import Image

PANEL=(26,26,26)
BORDER=(49,49,49)
BG=(22,22,22)

def bbox(im):
    rows=[]; xs_all=[]
    for y in range(150,500):
        xs=[x for x in range(270,1275) if im.getpixel((x,y)) in (PANEL,BORDER)]
        if len(xs)>500:
            rows.append(y); xs_all.extend([min(xs),max(xs)])
    if not rows: raise SystemExit('no fallback panel surface found')
    return {'left':min(xs_all),'right':max(xs_all),'top':min(rows),'bottom':max(rows),'width':max(xs_all)-min(xs_all)+1,'height':max(rows)-min(rows)+1}

def visible_height(im, geom):
    x=geom['right']-20
    rows=[]
    for y in range(max(0,geom['top']-2),min(im.height,geom['bottom']+80)):
        c=im.getpixel((x,y))
        if max(abs(c[i]-BG[i]) for i in range(3)) >= 1:
            rows.append(y)
    runs=[]
    for y in rows:
        if not runs or y>runs[-1][-1]+1: runs.append([])
        runs[-1].append(y)
    if not runs: return {'height':0,'runs':[],'probe_x':x}
    first=runs[0]
    return {'height':len(first),'runs':[(r[0],r[-1],len(r)) for r in runs[:4]],'probe_x':x}

def main():
    ref_path,mid_paths,end_path,mode=sys.argv[1:5]
    ref_im=Image.open(ref_path).convert('RGB')
    geom=bbox(ref_im)
    full=visible_height(ref_im,geom)
    mids=[visible_height(Image.open(p).convert('RGB'),geom) for p in mid_paths.split(',')]
    end=visible_height(Image.open(end_path).convert('RGB'),geom)
    full_h=full['height']
    partials=[m for m in mids if 8 < m['height'] < full_h]
    mid=partials[0] if partials else max(mids,key=lambda m:m['height'])
    end_h=end['height']
    checks=[
      {'name':'reference_panel_visible_height','actual':full_h,'expected':geom['height'],'diff':full_h-geom['height'],'pass':abs(full_h-geom['height'])<=2},
      {'name':mode+'_sequence_has_partial_frame','actual':mid['height'],'samples':[m['height'] for m in mids],'expected_range':[8,full_h-1],'pass':len(partials)>0},
    ]
    if mode=='opening':
        checks.append({'name':'opening_end_matches_reference','actual':end_h,'expected':full_h,'diff':end_h-full_h,'pass':end_h==full_h})
    else:
        checks.append({'name':'closing_end_is_unmounted','actual':end_h,'expected_max':2,'pass':end_h<=2})
    passed=sum(1 for c in checks if c['pass'])
    json.dump({'mode':mode,'full':full,'mid':mid,'mid_samples':mids,'end':end,'reference_panel':geom,'checks':checks,'passed':passed,'total':len(checks)},sys.stdout,indent=2)
    sys.stdout.write('\n')
    sys.exit(0 if passed==len(checks) else 1)
if __name__=='__main__': main()
