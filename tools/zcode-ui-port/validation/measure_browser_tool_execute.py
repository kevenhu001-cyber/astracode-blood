#!/usr/bin/env python3
"""Measure text-line raster positions in the static browser execute-tool probe."""
import json, sys
from PIL import Image

def gray_text(r,g,b):
    return r > 100 and abs(r-g) < 4 and abs(g-b) < 4 and (r,g,b) != (32,32,32)

def weighted_groups(im, x0, x1, y0, y1):
    rows=[]
    for y in range(y0,y1):
        n=0
        for x in range(x0,x1):
            r,g,b=im.getpixel((x,y))
            if gray_text(r,g,b): n+=1
        rows.append((y,n))
    raw=[]
    active=[]
    for y,n in rows:
        if n>2: active.append((y,n))
        elif active:
            raw.append(active); active=[]
    if active: raw.append(active)
    # Merge tiny glyph-internal gaps without merging separate 20px lines.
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
    dom=json.load(open(sys.argv[2]))
    panel=dom['panel']
    px=int(round(panel['x'])); py=int(round(panel['y']))
    groups=weighted_groups(im, px+17, min(im.width,px+250), py, min(im.height,py+260))
    rel=[g['center']-py for g in groups]
    # First command-line light pixels; the glyph itself has a small font side bearing.
    pts=[]
    for y in range(py+12,py+45):
        for x in range(px,px+110):
            r,g,b=im.getpixel((x,y))
            if gray_text(r,g,b): pts.append((x,y))
    out={
      'panel': panel,
      'commandGrid': dom['commandGrid'],
      'commandViewport': dom['commandViewport'],
      'toggle': dom['toggle'],
      'outputViewport': dom['outputViewport'],
      'relative_text_centers': rel,
      'group_count': len(groups),
      'first_glyph_relative_left': (min(x for x,y in pts)-px) if pts else None,
      'command_pitches': [rel[i+1]-rel[i] for i in range(0,2)] if len(rel)>=3 else [],
      'output_pitches': [rel[i+1]-rel[i] for i in range(4,len(rel)-1)] if len(rel)>5 else [],
    }
    json.dump(out,sys.stdout,indent=2)
    sys.stdout.write('\n')
if __name__=='__main__': main()
