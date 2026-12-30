#!/usr/bin/env python3
"""Measure visible inline-diff detail raster height in captured interaction frames."""
import json
import sys
from pathlib import Path
from PIL import Image

BG=(22,22,22)

def visible_height(path):
    im=Image.open(path).convert('RGB')
    px=im.load()
    start=None; end=None
    # The deterministic fixture's detail starts below the tool summary row. Scan the
    # blank center-right column where text does not interfere with panel backgrounds.
    for y in range(222,301):
        c=px[400,y]
        if c != BG:
            if start is None: start=y
            end=y
        elif start is not None and y > end + 3:
            break
    if start is None or start > 232:
        return {"visibleHeight":0,"top":None,"bottom":None}
    return {"visibleHeight":end-start+1,"top":start,"bottom":end}

if __name__=='__main__':
    out={}
    for p in sys.argv[2:]:
        out[Path(p).stem]=visible_height(p)
    Path(sys.argv[1]).write_text(json.dumps(out,indent=2)+"\n")
    print(json.dumps(out,indent=2))
