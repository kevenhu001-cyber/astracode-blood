#!/usr/bin/env python3
"""Compare real ZCode and Blood MCP form rasters in 1280x800 logical pixels."""
import argparse,json
from pathlib import Path
from PIL import Image
import compare_commands_captures as base
BORDER_INPUT=(64,64,64)
BORDER_PANEL=(45,45,45)

def colored_box(im,region,color,min_row_pixels=80):
 x0,y0,x1,y1=region; rows=[]
 for y in range(y0,y1):
  count=sum(1 for x in range(x0,x1) if im.getpixel((x,y))==color)
  if count>=min_row_pixels: rows.append(y)
 if not rows: raise ValueError(f'color {color} rows not found in {region}')
 top,bottom=rows[0],rows[-1]; center=(top+bottom)//2
 xs=[x for x in range(x0,x1) if im.getpixel((x,center))==color]
 if not xs: raise ValueError(f'color {color} sides not found in {region}')
 left,right=min(xs),max(xs)
 return {'x':float(left),'y':float(top),'right':float(right),'bottom':float(bottom),'width':float(right-left+1),'height':float(bottom-top+1)}

def scan_wide_inputs(im, y0=445, y1=650, x_probe=500, left=340, right=1190):
 rows=[]
 for y in range(y0,y1):
  if im.getpixel((x_probe,y))==BORDER_INPUT: rows.append(y)
 groups=[]
 for y in rows:
  if not groups or y>groups[-1][-1]+1: groups.append([y])
  else: groups[-1].append(y)
 boxes=[]
 i=0
 while i+1<len(groups):
  top,bottom=groups[i][0],groups[i+1][-1]
  mid=(top+bottom)//2
  xs=[x for x in range(left,right) if im.getpixel((x,mid))==BORDER_INPUT]
  if xs:
   boxes.append({'x':float(min(xs)),'y':float(top),'right':float(max(xs)),'bottom':float(bottom),'width':float(max(xs)-min(xs)+1),'height':float(bottom-top+1)})
  i+=2
 return boxes

def compare_form(ref_im,blood_im):
 checks=[]; raw={}
 fields=[
  ('name input',((340,175,590,235),100)),
  ('type select',((340,250,590,305),100)),
  ('timeout input',((340,315,590,370),100)),
  ('protocol select',((340,385,590,440),100)),
 ]
 for label,(region,min_count) in fields:
  try:
   ref=colored_box(ref_im,region,BORDER_INPUT,min_count); blood=colored_box(blood_im,region,BORDER_INPUT,min_count)
   base.add_box_checks(checks,label,blood,ref)
   raw[label]={'browser':ref,'blood':blood}
  except ValueError as e:
   checks.append({'name':label+' detectable','browser':True,'blood':False,'delta':'missing','tolerance':'present','pass':False})
 if 'type select' in raw:
  def bright_tail_count(im, box, start_offset, end_offset):
   x0=int(round(box['x']))+start_offset; x1=int(round(box['x']))+end_offset
   y0=int(round(box['y']))+3; y1=int(round(box['bottom']))-1
   count=0
   for y in range(y0,y1):
    for x in range(x0,x1):
     r,g,b=im.getpixel((x,y))
     if r>150 and g>150 and b>150: count+=1
   return count
  for label,start,end,tolerance in (
   ('type select clipped glyph tail',152,167,6.0),
   ('type select final glyph pixels',157,167,6.0),
  ):
   ref_count=bright_tail_count(ref_im,raw['type select']['browser'],start,end)
   blood_count=bright_tail_count(blood_im,raw['type select']['blood'],start,end)
   delta=float(blood_count-ref_count)
   checks.append({'name':label,'browser':float(ref_count),'blood':float(blood_count),'delta':delta,'tolerance':tolerance,'pass':abs(delta)<=tolerance})
   raw[label]={'browser':ref_count,'blood':blood_count,'method':'bright RGB>150 pixels in the clipped SelectValue tail; distinguishes CSS pixel clipping from ellipsis truncation'}
 for label,color,min_count,region in (
  ('share switch visible track',(92,92,92),10,(385,453,399,460)),
  ('share switch thumb',(0,0,0),5,(360,440,410,470)),
 ):
  try:
   ref=colored_box(ref_im,region,color,min_count); blood=colored_box(blood_im,region,color,min_count)
   if label=='share switch thumb':
    # Chromium circle rasterization has one partially covered pixel on each
    # edge, so its exact-black core is 14px for a geometric 16px thumb. The
    # Blood GPU rasterizer currently fills the full covered core. Compare
    # position/center strictly and keep that documented two-pixel rasterizer
    # transform on exact-core width/height.
    for key in ('x','y'):
     checks.append(base.close(f'{label} {key}',blood[key],ref[key],1.0))
    checks.append(base.close(f'{label} center x',blood['x']+blood['width']/2.0,ref['x']+ref['width']/2.0,1.0))
    checks.append(base.close(f'{label} center y',blood['y']+blood['height']/2.0,ref['y']+ref['height']/2.0,1.0))
    checks.append(base.close(f'{label} exact-core width',blood['width'],ref['width'],2.0))
    checks.append(base.close(f'{label} exact-core height',blood['height'],ref['height'],2.0))
   else:
    base.add_box_checks(checks,label,blood,ref)
   raw[label]={'browser':ref,'blood':blood,'method':'exact pixels inside the unchecked switch core; for the visible track the scan is restricted to central rows fully unobscured by the thumb, so edge rasterization does not masquerade as layout'}
  except ValueError as e:
   checks.append({'name':label+' detectable','browser':True,'blood':False,'delta':'missing','tolerance':'present','pass':False})
 for label,index in (('command input',0),('arguments input',1)):
  ref_boxes=scan_wide_inputs(ref_im); blood_boxes=scan_wide_inputs(blood_im)
  if len(ref_boxes)>index and len(blood_boxes)>index:
   ref=ref_boxes[index]; blood=blood_boxes[index]
   base.add_box_checks(checks,label,blood,ref)
   raw[label]={'browser':ref,'blood':blood}
  else:
   checks.append({'name':label+' detectable','browser':len(ref_boxes)>index,'blood':len(blood_boxes)>index,'delta':'missing','tolerance':'present','pass':False})
 # transparent rounded form border composited over page background
 try:
  ref=colored_box(ref_im,(340,145,1195,735),BORDER_PANEL,500)
  blood=colored_box(blood_im,(340,145,1195,735),BORDER_PANEL,500)
  base.add_box_checks(checks,'form border box',blood,ref)
  raw['form border box']={'browser':ref,'blood':blood}
 except ValueError:
  checks.append({'name':'form border box detectable','browser':True,'blood':False,'delta':'missing','tolerance':'present','pass':False})
 try:
  ref=base.pill_box(ref_im,184,(955,970),(1155,1175),1050,(165,202))
  blood=base.pill_box(blood_im,184,(955,970),(1155,1175),1050,(165,202))
  base.add_box_checks(checks,'form scope trigger',blood,ref)
  raw['form scope trigger']={'browser':ref,'blood':blood}
 except ValueError:
  checks.append({'name':'form scope trigger detectable','browser':True,'blood':False,'delta':'missing','tolerance':'present','pass':False})
 return checks,raw

def main():
 p=argparse.ArgumentParser(); p.add_argument('reference'); p.add_argument('blood'); p.add_argument('out_json'); a=p.parse_args()
 checks,raw=compare_form(base.load(a.reference),base.load(a.blood))
 result={'status':'pass' if all(c['pass'] for c in checks) else 'fail','passed':sum(1 for c in checks if c['pass']),'total':len(checks),'checks':checks,'raw':raw}
 Path(a.out_json).parent.mkdir(parents=True,exist_ok=True); Path(a.out_json).write_text(json.dumps(result,indent=2)+'\n')
 print(json.dumps({k:result[k] for k in ('status','passed','total')}))
 for c in checks:
  if not c['pass']: print('FAIL',c)
 if result['status']!='pass': raise SystemExit(1)
if __name__=='__main__': main()
