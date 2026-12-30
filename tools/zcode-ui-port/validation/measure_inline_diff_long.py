#!/usr/bin/env python3
"""Measure long inline-diff panel height and visible line-number migration after scrolling."""
import json, sys
from pathlib import Path
from PIL import Image

BG=(22,22,22)

def panel_span(path):
    im=Image.open(path).convert('RGB'); px=im.load()
    top=None
    for y in range(210,280):
        if px[400,y] == (64,64,64) and px[400,y+1] != BG:
            top=y; break
    if top is None: raise AssertionError('panel top not found')
    bottom=None
    for y in range(top+180,min(top+270,im.height-1)):
        if px[400,y] == BG and px[400,y-1] != BG:
            bottom=y-1; break
    if bottom is None: raise AssertionError('panel bottom not found')
    return top,bottom,bottom-top+1

def digit_count(path):
    # Coarse visual evidence: count pixels in the gutter that use the deletion accent.
    im=Image.open(path).convert('RGB'); px=im.load()
    return sum(1 for y in range(220,540) for x in range(285,332) if abs(px[x,y][0]-255)<=8 and abs(px[x,y][1]-92)<=15 and abs(px[x,y][2]-92)<=15)

if __name__=='__main__':
    top_img, scrolled_img, out = sys.argv[1:4]
    result={'top':{},'scrolled':{},'checks':[]}
    for key,path in [('top',top_img),('scrolled',scrolled_img)]:
        t,b,h=panel_span(path); result[key]={'top':t,'bottom':b,'height':h,'deletedAccentPixels':digit_count(path)}
    result['checks']=[
      {'name':'long panel uses exact 240px max height','actual':result['top']['height'],'expected':240,'pass':result['top']['height'] in (240,241)},
      {'name':'scrolled panel height remains fixed','actual':result['scrolled']['height'],'expected':result['top']['height'],'pass':result['scrolled']['height']==result['top']['height']},
      {'name':'wheel changes visible gutter ink','topAccentPixels':result['top']['deletedAccentPixels'],'scrolledAccentPixels':result['scrolled']['deletedAccentPixels'],'pass':result['top']['deletedAccentPixels']!=result['scrolled']['deletedAccentPixels']},
    ]
    result['passed']=sum(1 for c in result['checks'] if c['pass']); result['total']=len(result['checks'])
    Path(out).write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result,indent=2))
    sys.exit(0 if result['passed']==result['total'] else 1)
