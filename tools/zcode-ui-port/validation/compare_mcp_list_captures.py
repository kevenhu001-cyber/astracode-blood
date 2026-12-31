#!/usr/bin/env python3
"""Compare real ZCode and Blood MCP list rasters in 1280x800 logical pixels."""
import argparse,json
from pathlib import Path
import compare_commands_captures as base

GREEN=(34,197,94)

def contiguous_x(im,y,seed_x,color,x0,x1):
 xs=[]
 for x in range(x0,x1):
  if im.getpixel((x,y))==color: xs.append(x)
 if seed_x not in xs: raise ValueError('seed color missing')
 left=seed_x
 while left-1 in xs: left-=1
 right=seed_x
 while right+1 in xs: right+=1
 return left,right

def contiguous_y(im,x,seed_y,color,y0,y1):
 ys=[]
 for y in range(y0,y1):
  if im.getpixel((x,y))==color: ys.append(y)
 if seed_y not in ys: raise ValueError('seed color missing')
 top=seed_y
 while top-1 in ys: top-=1
 bottom=seed_y
 while bottom+1 in ys: bottom+=1
 return top,bottom

def icon_tile_box(im):
 # Measure the rounded tile by its dark fill extents inside the row surface.
 # A middle row gives the 36px width even where the cable glyph makes holes;
 # a central column gives the height while staying left of the status badge.
 def dark(px): return max(px) <= 27
 y=250
 xs=[x for x in range(360,410) if dark(im.getpixel((x,y)))]
 x=384
 ys=[yy for yy in range(225,285) if dark(im.getpixel((x,yy)))]
 if not xs or not ys: raise ValueError('icon tile fill not found')
 left,right=min(xs),max(xs); top,bottom=min(ys),max(ys)
 return {'x':float(left),'y':float(top),'right':float(right),'bottom':float(bottom),'width':float(right-left+1),'height':float(bottom-top+1)}

def green_dot_box(im):
 x0,y0,x1,y1=(385,255,412,286)
 counts={}
 for y in range(y0,y1):
  for x in range(x0,x1):
   px=im.getpixel((x,y))
   if px[1] > 100 and px[1] > px[0] * 2 and px[1] > px[2] * 1.5:
    counts[px]=counts.get(px,0)+1
 if not counts: raise ValueError('green status pixels not found')
 color=max(counts,key=counts.get)
 box=base.bbox_where(im,(x0,y0,x1,y1),lambda px: px==color)
 box['color']=color
 return box

def compare_list(ref_im,blood_im):
 checks=[]; raw={}
 ref_card=base.exact_fill(ref_im,(320,220,1200,305),base.SURFACE)
 blood_card=base.exact_fill(blood_im,(320,220,1200,305),base.SURFACE)
 base.add_box_checks(checks,'MCP server row surface',blood_card,ref_card)
 raw['card']={'browser':ref_card,'blood':blood_card}

 ref_search=base.bordered_box(ref_im,(900,105,1200,175),150)
 blood_search=base.bordered_box(blood_im,(900,105,1200,175),150)
 base.add_box_checks(checks,'search border box',blood_search,ref_search)
 raw['search']={'browser':ref_search,'blood':blood_search}

 ref_tile=icon_tile_box(ref_im); blood_tile=icon_tile_box(blood_im)
 base.add_box_checks(checks,'MCP icon tile',blood_tile,ref_tile,keys=('x','y','width','height'),tolerance=1.5)
 raw['tile']={'browser':ref_tile,'blood':blood_tile}

 ref_dot=green_dot_box(ref_im); blood_dot=green_dot_box(blood_im)
 base.add_box_checks(checks,'connected status dot',blood_dot,ref_dot,keys=('x','y','right','bottom'),tolerance=1.5)
 checks.append({'name':'connected status dot exact color','browser':ref_dot['color'],'blood':blood_dot['color'],'delta':0 if ref_dot['color']==blood_dot['color'] else 'different','tolerance':'exact','pass':ref_dot['color']==blood_dot['color']})
 raw['dot']={'browser':ref_dot,'blood':blood_dot}

 ref_switch=base.bright_fill(ref_im,(1120,238,1180,280))
 blood_switch=base.bright_fill(blood_im,(1120,238,1180,280))
 base.add_box_checks(checks,'enabled switch bright bbox',blood_switch,ref_switch,keys=('x','y','right','bottom'),tolerance=1.5)
 raw['switch']={'browser':ref_switch,'blood':blood_switch}

 ref_new=base.bright_fill(ref_im,(1112,170,1200,215))
 blood_new=base.bright_fill(blood_im,(1112,170,1200,215))
 base.add_box_checks(checks,'new button bright bbox',blood_new,ref_new,keys=('x','y','right','bottom'),tolerance=1.5)
 raw['new']={'browser':ref_new,'blood':blood_new}

 ref_title_ink=base.ink_bbox(ref_im,(410,232,620,260),base.SURFACE)
 blood_title_ink=base.ink_bbox(blood_im,(410,232,620,260),base.SURFACE)
 checks.append(base.close('MCP title first ink x',blood_title_ink['x'],ref_title_ink['x'],1.5))
 checks.append(base.close('MCP title first ink y',blood_title_ink['y'],ref_title_ink['y'],1.5))
 raw['titleInk']={'browser':ref_title_ink,'blood':blood_title_ink}
 ref_desc_ink=base.ink_bbox(ref_im,(410,257,720,284),base.SURFACE,45)
 blood_desc_ink=base.ink_bbox(blood_im,(410,257,720,284),base.SURFACE,45)
 checks.append(base.close('MCP description first ink x',blood_desc_ink['x'],ref_desc_ink['x'],1.5))
 checks.append(base.close('MCP description first ink y',blood_desc_ink['y'],ref_desc_ink['y'],1.5))
 raw['descriptionInk']={'browser':ref_desc_ink,'blood':blood_desc_ink}

 ref_scope=base.pill_box(ref_im,139,(345,360),(545,560),450,(118,158))
 blood_scope=base.pill_box(blood_im,139,(345,360),(545,560),450,(118,158))
 base.add_box_checks(checks,'scope trigger',blood_scope,ref_scope)
 raw['scope']={'browser':ref_scope,'blood':blood_scope}

 color_pass=ref_im.getpixel((500,228))==blood_im.getpixel((500,228)) and ref_im.getpixel((300,228))==blood_im.getpixel((300,228))
 checks.append({'name':'row surface and page background exact colors','browser':[ref_im.getpixel((500,228)),ref_im.getpixel((300,228))],'blood':[blood_im.getpixel((500,228)),blood_im.getpixel((300,228))],'delta':0 if color_pass else 'different','tolerance':'exact','pass':color_pass})
 return checks,raw

def main():
 p=argparse.ArgumentParser(); p.add_argument('reference'); p.add_argument('blood'); p.add_argument('out_json'); a=p.parse_args()
 checks,raw=compare_list(base.load(a.reference),base.load(a.blood))
 result={'status':'pass' if all(c['pass'] for c in checks) else 'fail','passed':sum(1 for c in checks if c['pass']),'total':len(checks),'checks':checks,'raw':raw}
 Path(a.out_json).parent.mkdir(parents=True,exist_ok=True); Path(a.out_json).write_text(json.dumps(result,indent=2)+'\n')
 print(json.dumps({k:result[k] for k in ('status','passed','total')}))
 for c in checks:
  if not c['pass']: print('FAIL',c)
 if result['status']!='pass': raise SystemExit(1)
if __name__=='__main__': main()
