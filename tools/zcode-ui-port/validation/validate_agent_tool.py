#!/usr/bin/env python3
import json, sys
from pathlib import Path
from PIL import Image

BG=(22,22,22)
FACE=(91,198,122)  # plan hashes to ZCode palette index 7 (#5bc67a)
BADGE=(70,191,114) # Zai dark --color-success #46bf72
PRIMARY=(79,79,79)

def load(path): return Image.open(path).convert('RGB')
def bbox_pts(pts):
    return (min(x for x,y in pts),min(y for x,y in pts),max(x for x,y in pts),max(y for x,y in pts),len(pts)) if pts else None
def exact_component(im,color,left_half=False):
    w,h=im.size;seen=set();best=[]
    xmax=w//2 if left_half else w
    for y in range(h):
      for x in range(xmax):
        if (x,y) in seen or im.getpixel((x,y))!=color:continue
        stack=[(x,y)];seen.add((x,y));pts=[]
        while stack:
          px,py=stack.pop();pts.append((px,py))
          for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
            q=(px+dx,py+dy)
            if 0<=q[0]<xmax and 0<=q[1]<h and q not in seen and im.getpixel(q)==color:
              seen.add(q);stack.append(q)
        if len(pts)>len(best):best=pts
    return best
def scan_exact(im,color,region):
    x0,y0,x1,y1=region;pts=[]
    for y in range(y0,min(y1,im.height)):
      for x in range(x0,min(x1,im.width)):
        if im.getpixel((x,y))==color:pts.append((x,y))
    return pts
def first_green_text(im,region):
    x0,y0,x1,y1=region;pts=[]
    for y in range(y0,min(y1,im.height)):
      for x in range(x0,min(x1,im.width)):
        p=im.getpixel((x,y))
        if p[1]>100 and p[1]>p[0]*1.25 and p[1]>p[2]*1.15:pts.append((x,y))
    return pts
def first_nonbg(im,region):
    x0,y0,x1,y1=region;pts=[]
    for y in range(y0,min(y1,im.height)):
      for x in range(x0,min(x1,im.width)):
        if max(im.getpixel((x,y)))>=30:pts.append((x,y))
    return pts

def main():
    root=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/agent-validation')
    browser_png=Path(sys.argv[2] if len(sys.argv)>2 else '/tmp/browser-agent-summary.png')
    browser_json=Path(sys.argv[3] if len(sys.argv)>3 else '/tmp/browser-agent-summary.json')
    report_path=Path('/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/reports/agent-tool-report.json')
    rest=load(root/'rest.png'); opened=load(root/'open.png'); ref=load(browser_png)
    dom=json.loads(browser_json.read_text()); report=json.loads(report_path.read_text())
    checks=[]
    def check(name,ok,detail=''): checks.append((name,bool(ok),detail))
    spec=report['extractedSpec']
    check('generated spec has no unsupported extraction',len(report.get('unsupported',[]))==0,str(report.get('unsupported',[])))
    check('generated AST/Tailwind geometry exact',spec.get('iconSize')==16 and spec.get('faceRadius')==7 and spec.get('detailGap')==8 and spec.get('nameMaxWidth')==144 and spec.get('statusIconSize')==14 and spec.get('lineHeight')==21,json.dumps(spec,sort_keys=True))
    check('generated semantics preserve single-row side-pane boundary',spec.get('singleRowNoToggle')==1 and spec.get('parentRowBoundary')==1 and spec.get('primarySubtlest')==1 and spec.get('completionFace')==1,'')
    check('browser summary row/avatar geometry contract',round(dom['row']['height'],3)==21 and round(dom['face']['width'],3)==16 and round(dom['face']['height'],3)==16 and round(dom['gaps']['faceToName'],3)==8 and round(dom['gaps']['nameToPrimary'],3)==8,json.dumps(dom))
    # Browser exact raster facts inside the SVG face element.
    fx,fy=round(dom['face']['x']),round(dom['face']['y']-0.5)  # conceptual body raster top is floor(26.5)+1 in this fixture; use measured exact body below
    ref_body=scan_exact(ref,FACE,(round(dom['face']['x']),24,round(dom['face']['x'])+17,44))
    rb=bbox_pts(ref_body)
    blood_body=exact_component(rest,FACE,left_half=True)
    bb=bbox_pts(blood_body)
    check('browser face exact-color bbox is 16x15',rb and rb[2]-rb[0]+1==16 and rb[3]-rb[1]+1==15,str(rb))
    check('Blood face exact-color bbox matches browser',bb and rb and (bb[2]-bb[0]+1,bb[3]-bb[1]+1)==(rb[2]-rb[0]+1,rb[3]-rb[1]+1),f'browser={rb} blood={bb}')
    if rb and bb:
      rx,ry=rb[0],rb[1]; bx,by=bb[0],bb[1]
      # Exact-white interior positions on the first fully covered eye row; edge coverage is renderer-antialiasing dependent.
      def whites(im,ox,oy,dy):
        return [dx for dx in range(16) if im.getpixel((ox+dx,oy+dy))==(255,255,255)]
      wr=whites(ref,rx,ry,5); wb=whites(rest,bx,by,5)
      check('happy-eye first core row positions match',wr==wb==[6,7,11,12],f'browser={wr} blood={wb}')
      # Badge position/color, allowing one-pixel antialias differences at the SVG/GPU edge.
      br=scan_exact(ref,BADGE,(rx-3,ry+8,rx+9,ry+20))
      bl=scan_exact(rest,BADGE,(bx-3,by+8,bx+9,by+20))
      brb=bbox_pts([(x-rx,y-ry) for x,y in br]); blb=bbox_pts([(x-bx,y-by) for x,y in bl])
      check('completion badge color and position match',brb and blb and abs(brb[0]-blb[0])<=1 and abs(brb[1]-blb[1])<=1 and abs(brb[2]-blb[2])<=1 and abs(brb[3]-blb[3])<=1,f'browser={brb} blood={blb}')
      # Text ink positions: thresholded first ink is stable across font antialiasing.
      ref_name=first_green_text(ref,(rx+16,ry-4,rx+95,ry+24)); blood_name=first_green_text(rest,(bx+16,by-4,bx+95,by+24))
      rnb=bbox_pts(ref_name); bnb=bbox_pts(blood_name)
      check('agent name first-ink horizontal offset matches',rnb and bnb and abs((rnb[0]-rx)-(bnb[0]-bx))<=1,f'browser_offset={rnb and rnb[0]-rx} blood_offset={bnb and bnb[0]-bx}')
      # Primary begins after the measured name and one 8px summary gap. Compare first visible ink offsets.
      ref_primary=first_nonbg(ref,(rnb[2]+2 if rnb else 80,ry-4,190,ry+24))
      blood_primary=first_nonbg(rest,(bnb[2]+2 if bnb else bx+50,by-4,bx+240,by+24))
      rpb=bbox_pts(ref_primary); bpb=bbox_pts(blood_primary)
      check('primary first-ink cadence matches within one pixel',rnb and bnb and rpb and bpb and abs((rpb[0]-rnb[0])-(bpb[0]-bnb[0]))<=1,f'browser_delta={rpb and rnb and rpb[0]-rnb[0]} blood_delta={bpb and bnb and bpb[0]-bnb[0]}')
      rp=scan_exact(ref,PRIMARY,(80,20,190,50)); bp=scan_exact(rest,PRIMARY,(bx+45,by-5,bx+240,by+25))
      rpb2=bbox_pts(rp); bpb2=bbox_pts(bp)
      check('primary exact composite color appears in browser and Blood',rpb2 and bpb2 and rpb2[4]>=25 and bpb2[4]>=25,f'browser={rpb2} blood={bpb2}')
      if rpb2 and bpb2:
        rcenter=((rpb2[1]+rpb2[3])/2)-ry; bcenter=((bpb2[1]+bpb2[3])/2)-by
        check('primary vertical center aligns to avatar within half pixel',abs(rcenter-bcenter)<=0.5,f'browser={rcenter} blood={bcenter}')
    # The row click must open the real persisted transcript in the side pane.
    bright=0
    for y in range(120,180):
      for x in range(760,1100):
        p=opened.getpixel((x,y))
        if sum(p)>300:bright+=1
    check('clicking row opens real agent transcript side pane',bright>80,f'bright transcript pixels={bright}')
    passed=sum(1 for _,ok,_ in checks if ok)
    lines=[f'{"PASS" if ok else "FAIL"}: {name}{(" — "+detail) if detail and not ok else ""}' for name,ok,detail in checks]
    lines.append(f'result {passed}/{len(checks)}')
    out='\n'.join(lines)+'\n'
    print(out,end='')
    (root/'validation.txt').write_text(out)
    sys.exit(0 if passed==len(checks) else 1)
if __name__=='__main__':main()
