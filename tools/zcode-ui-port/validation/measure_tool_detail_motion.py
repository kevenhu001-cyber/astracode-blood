#!/usr/bin/env python3
"""Measure intermediate open/close motion of the real Blood tool-detail collapsible."""
import json, sys
from PIL import Image

PANEL=(32,32,32)

def longest_panel_run(im):
    best=(0,0,0,0)
    for y in range(im.height):
        x=0
        while x<im.width:
            if im.getpixel((x,y))==PANEL:
                st=x
                while x<im.width and im.getpixel((x,y))==PANEL: x+=1
                if x-st>best[0]: best=(x-st,st,x,y)
            else: x+=1
    if best[0] < 300: raise SystemExit('no large exact ZCode panel surface found in reference capture')
    return best

def reference_geometry(im):
    runlen,xs,xe,row=longest_panel_run(im)
    cx=(xs+xe)//2
    y=row
    while y>=0 and im.getpixel((cx,y))==PANEL: y-=1
    top_inner=y+1
    y=row
    while y<im.height and im.getpixel((cx,y))==PANEL: y+=1
    bottom_inner_exclusive=y
    cy=(top_inner+bottom_inner_exclusive)//2
    x=cx
    while x>=0 and im.getpixel((x,cy))==PANEL: x-=1
    left_inner=x+1
    x=cx
    while x<im.width and im.getpixel((x,cy))==PANEL: x+=1
    right_inner_exclusive=x
    return {
      'left':left_inner-1,
      'top':top_inner-1,
      'width':right_inner_exclusive-left_inner+2,
      'height':bottom_inner_exclusive-top_inner+2,
      'inner_right_exclusive':right_inner_exclusive,
    }

def color_distance(a,b):
    return max(abs(a[0]-b[0]),abs(a[1]-b[1]),abs(a[2]-b[2]))

def adaptive_visible_panel_height(im, geom):
    x=min(im.width-2, geom['inner_right_exclusive']-20)
    # A few pixels above the panel is the transparent detail-spacing/root background.
    bg_y=max(0,geom['top']-8)
    bg=im.getpixel((x,bg_y))
    y_start=max(0,geom['top']-1)
    y_end=min(im.height,geom['top']+260)
    inside=[]
    for y in range(y_start,y_end):
        hits=0
        for xx in range(max(0,x-2),min(im.width,x+3)):
            if color_distance(im.getpixel((xx,y)),bg) >= 4: hits+=1
        inside.append(hits>=3)
    first=None
    for i,flag in enumerate(inside[:8]):
        if flag:
            first=i
            break
    if first is None: return {'height':0,'background':list(bg),'probe_x':x,'runs':[]}
    runs=[]
    in_run=False
    run_start=0
    for i,flag in enumerate(inside):
        if flag and not in_run:
            run_start=i
            in_run=True
        elif not flag and in_run:
            runs.append((run_start+y_start,i+y_start))
            in_run=False
    if in_run: runs.append((run_start+y_start,len(inside)+y_start))
    # The first run is the clipped panel surface; later runs can be unrelated lower chrome.
    height=0
    if runs:
        a,b=runs[0]
        height=max(0,b-a)
    return {'height':height,'background':list(bg),'probe_x':x,'runs':runs[:4]}

def main():
    ref_path,mid_paths,end_path,mode=sys.argv[1:5]
    ref_im=Image.open(ref_path).convert('RGB')
    geom=reference_geometry(ref_im)
    full=adaptive_visible_panel_height(ref_im,geom)
    mids=[]
    for mid_path in mid_paths.split(','):
        mids.append(adaptive_visible_panel_height(Image.open(mid_path).convert('RGB'),geom))
    end=adaptive_visible_panel_height(Image.open(end_path).convert('RGB'),geom)
    full_h=full['height']
    partials=[m for m in mids if 8 < m['height'] < full_h-8]
    mid=partials[0] if partials else max(mids,key=lambda m:m['height'])
    mid_h=mid['height']
    end_h=end['height']
    if mode=='opening':
        moving_pass=len(partials)>0 and end_h==full_h
    else:
        moving_pass=len(partials)>0 and end_h<=2
    checks=[
      {'name':'reference_panel_visible_height','actual':full_h,'expected':geom['height'],'diff':full_h-geom['height'],'pass':abs(full_h-geom['height'])<=2},
      {'name':mode+'_sequence_has_partial_frame','actual':mid_h,'samples':[m['height'] for m in mids],'expected_range':[8,full_h-8],'pass':len(partials)>0},
    ]
    if mode=='opening':
        checks.append({'name':'opening_end_matches_reference','actual':end_h,'expected':full_h,'diff':end_h-full_h,'pass':end_h==full_h})
    else:
        checks.append({'name':'closing_end_is_unmounted','actual':end_h,'expected_max':2,'pass':end_h<=2})
    passed=sum(1 for c in checks if c['pass'])
    json.dump({'mode':mode,'full':full,'mid':mid,'mid_samples':mids,'end':end,'reference_panel':geom,'checks':checks,'passed':passed,'total':len(checks)},sys.stdout,indent=2)
    sys.stdout.write('\n')
    sys.exit(0 if passed==len(checks) and moving_pass else 1)
if __name__=='__main__': main()
