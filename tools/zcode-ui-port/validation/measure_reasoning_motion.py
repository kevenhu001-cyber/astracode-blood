#!/usr/bin/env python3
"""Measure the real Blood reasoning-detail guide through open/close motion."""
import json, sys
from collections import Counter
from PIL import Image

BG=(22,22,22)

def color_distance(a,b):
    return max(abs(a[0]-b[0]),abs(a[1]-b[1]),abs(a[2]-b[2]))

def measure_guide(im):
    # The reasoning guide is a one-pixel vertical rule with a uniform composited color.
    # Measuring uniform contiguous runs avoids mistaking assistant text glyphs for the guide.
    best={'height':0,'x':0,'top':0,'bottom':0,'runs':[]}
    for x in range(294,299):
        runs=[]
        run_start=None
        prev=None
        for y in range(185,430):
            px=im.getpixel((x,y))
            active=color_distance(px,BG) >= 3 and prev is not None and color_distance(px,prev) <= 1
            if active:
                if run_start is None:
                    run_start=y-1
            elif run_start is not None:
                runs.append((run_start,y))
                run_start=None
            prev=px
        if run_start is not None:
            runs.append((run_start,430))
        if runs:
            a,b=max(runs,key=lambda r:r[1]-r[0])
            if b-a>best['height']:
                best={'height':b-a,'x':x,'top':a,'bottom':b,'runs':runs[:4]}
    return best

def main():
    full_path,mid_paths,end_path,mode,expected_full=sys.argv[1:6]
    expected_full=float(expected_full)
    full=measure_guide(Image.open(full_path).convert('RGB'))
    mids=[]
    for mid_path in mid_paths.split(','):
        mids.append(measure_guide(Image.open(mid_path).convert('RGB')))
    end=measure_guide(Image.open(end_path).convert('RGB'))
    full_h=full['height']
    partials=[m for m in mids if 6 < m['height'] < full_h]
    mid=partials[0] if partials else max(mids,key=lambda m:m['height'])
    mid_h=mid['height']
    end_h=end['height']
    full_im=Image.open(full_path).convert('RGB')
    guide_color=full_im.getpixel((full['x'],full['top']+5)) if full_h>6 else (0,0,0)
    text_colors=Counter()
    if full_h>20:
        for yy in range(full['top'],min(full['top']+21,full_im.height)):
            for xx in range(311,min(700,full_im.width)):
                px=full_im.getpixel((xx,yy))
                if px not in [(22,22,22),(45,45,45),(92,92,92)]:
                    text_colors[px]+=1
    text_color=text_colors.most_common(1)[0][0] if text_colors else (0,0,0)
    first_ink_x=0
    if full_h>20:
        candidates=[]
        for yy in range(full['top'],min(full['top']+21,full_im.height)):
            for xx in range(300,min(700,full_im.width)):
                px=full_im.getpixel((xx,yy))
                if px[0]>45 and abs(px[0]-px[1])<2 and abs(px[1]-px[2])<2:
                    candidates.append(xx)
        first_ink_x=min(candidates) if candidates else 0
    checks=[
      {'name':'reference_guide_height','actual':full_h,'expected':expected_full,'diff':full_h-expected_full,'pass':abs(full_h-expected_full)<=1},
      {'name':'reference_guide_color','actual':guide_color,'expected':[45,45,45],'diff':[guide_color[i]-45 for i in range(3)],'pass':all(abs(guide_color[i]-45)<=1 for i in range(3))},
      {'name':'reference_text_core_color','actual':text_color,'expected':[79,79,79],'diff':[text_color[i]-79 for i in range(3)],'pass':all(abs(text_color[i]-79)<=1 for i in range(3))},
      {'name':'reference_text_first_ink_x','actual':first_ink_x,'expected':312,'diff':first_ink_x-312,'pass':first_ink_x==312},
      {'name':'reference_guide_x','actual':full['x'],'expected':296,'diff':full['x']-296,'pass':full['x']==296},
      {'name':'reference_guide_top','actual':full['top'],'expected':195,'diff':full['top']-195,'pass':full['top']==195},
      {'name':mode+'_sequence_has_partial_frame','actual':mid_h,'samples':[m['height'] for m in mids],'expected_range':[6,full_h-1],'pass':len(partials)>0},
    ]
    if mode=='opening':
        checks.append({'name':'opening_end_matches_reference','actual':end_h,'expected':full_h,'diff':end_h-full_h,'pass':end_h==full_h})
    else:
        checks.append({'name':'closing_end_is_unmounted','actual':end_h,'expected_max':2,'pass':end_h<=2})
    passed=sum(1 for c in checks if c['pass'])
    json.dump({'mode':mode,'full':full,'mid':mid,'mid_samples':mids,'end':end,'checks':checks,'passed':passed,'total':len(checks)},sys.stdout,indent=2)
    sys.stdout.write('\n')
    sys.exit(0 if passed==len(checks) else 1)
if __name__=='__main__': main()
