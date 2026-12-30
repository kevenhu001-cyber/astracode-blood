#!/usr/bin/env python3
"""Measure the real Blood execute-tool detail panel in a scale-1 X11 window capture."""
import json, sys
from PIL import Image

PANEL=(32,32,32)

def gray_text(r,g,b):
    return r > 100 and abs(r-g) < 4 and abs(g-b) < 4 and (r,g,b) != PANEL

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
    if best[0] < 300: raise SystemExit('no large exact ZCode panel surface found')
    return best

def panel_geometry(im):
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
    # Blood/CSS border-box outer geometry: exact fill is inside the 1px border.
    return {
      'left':left_inner-1,
      'top':top_inner-1,
      'width':right_inner_exclusive-left_inner+2,
      'height':bottom_inner_exclusive-top_inner+2,
      'inner_left':left_inner,
      'inner_top':top_inner,
      'inner_right_exclusive':right_inner_exclusive,
      'inner_bottom_exclusive':bottom_inner_exclusive,
      'sample_row':row,
    }

def weighted_groups(im, x0, x1, y0, y1):
    rows=[]
    for y in range(max(0,y0),min(im.height,y1)):
        n=0
        for x in range(max(0,x0),min(im.width,x1)):
            r,g,b=im.getpixel((x,y))
            if gray_text(r,g,b): n+=1
        rows.append((y,n))
    raw=[]; active=[]
    for y,n in rows:
        if n>2: active.append((y,n))
        elif active:
            raw.append(active); active=[]
    if active: raw.append(active)
    merged=[]
    for grp in raw:
        if merged and grp[0][0]-merged[-1][-1][0] <= 3:
            merged[-1].extend(grp)
        else:
            merged.append(list(grp))
    out=[]
    for grp in merged:
        den=sum(n for _,n in grp)
        center=sum(y*n for y,n in grp)/den if den else (grp[0][0]+grp[-1][0])/2
        out.append({'start':grp[0][0], 'end':grp[-1][0], 'center':center, 'pixels':den})
    return out

def main():
    im=Image.open(sys.argv[1]).convert('RGB')
    geom=panel_geometry(im)
    px=geom['left']; py=geom['top']
    groups=weighted_groups(im, px+17, min(im.width,px+250), py, min(im.height,geom['inner_bottom_exclusive']))
    groups=[g for g in groups if g['pixels'] >= 30]
    rel=[g['center']-py for g in groups]
    pts=[]
    for y in range(py+8,min(im.height,py+45)):
        for x in range(px,min(im.width,px+110)):
            r,g,b=im.getpixel((x,y))
            if gray_text(r,g,b): pts.append((x,y))
    border_samples={}
    cx=px+geom['width']//2
    for name,(x,y) in {
      'top_center':(cx,py),
      'bottom_center':(cx,py+geom['height']-1),
      'fill_center':(cx,py+geom['height']//2),
    }.items():
        if 0<=x<im.width and 0<=y<im.height: border_samples[name]=list(im.getpixel((x,y)))
    out={
      'capture':sys.argv[1],
      'panel':geom,
      'border_samples':border_samples,
      'relative_text_centers':rel,
      'group_count':len(groups),
      'groups':groups,
      'first_glyph_relative_left':(min(x for x,y in pts)-px) if pts else None,
      'command_pitches':[rel[i+1]-rel[i] for i in range(0,2)] if len(rel)>=3 else [],
      'output_pitches':[rel[i+1]-rel[i] for i in range(4,len(rel)-1)] if len(rel)>5 else [],
    }
    json.dump(out,sys.stdout,indent=2)
    sys.stdout.write('\n')
if __name__=='__main__': main()
