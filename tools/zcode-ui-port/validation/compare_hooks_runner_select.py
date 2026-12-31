import json,sys
from PIL import Image
ref_open=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-runner-select.png').convert('RGB')
ref_trigger=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-select-trigger.png').convert('RGB')
blood_open=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/hooks-blood-runner-select.png').convert('RGB')
blood_trigger=Image.open(sys.argv[2] if len(sys.argv)>2 else '/tmp/hooks-blood-runner-select-trigger.png').convert('RGB')
def near(a,b,t=0):return all(abs(a[i]-b[i])<=t for i in range(3))
def lum(c):return sum(c)/3
def menu_geom(im):
 def px(x,y):return im.getpixel((x,y))
 y=205
 xs=[x for x in range(560,775) if near(px(x,y),(64,64,64),0)]
 left=next((x for x in xs if 568<=x<=576),None)
 right=next((x+1 for x in xs if 760<=x<=768),None)
 x=650
 top=next((yy for yy in range(148,162) if lum(px(x,yy))>30),None)
 bottom=next((yy for yy in range(228,218,-1) if lum(px(x,yy))>30),None)
 if bottom is not None:bottom+=1
 if left is None or right is None or top is None or bottom is None:return None
 return {'x':left,'y':top,'right':right,'bottom':bottom,'width':right-left,'height':bottom-top}
def color_bbox(im,region,color):
 x0,y0,x1,y1=region;xs=[];ys=[]
 for y in range(y0,y1):
  for x in range(x0,x1):
   if near(im.getpixel((x,y)),color,0):xs.append(x);ys.append(y)
 if not xs:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def centered_color_bbox(im,color,cx,cy):
 xs=[];ys=[]
 x=cx
 while x>=0 and near(im.getpixel((x,cy)),color,0):xs.append(x);x-=1
 x=cx+1
 while x<im.width and near(im.getpixel((x,cy)),color,0):xs.append(x);x+=1
 y=cy
 while y>=0 and near(im.getpixel((cx,y)),color,0):ys.append(y);y-=1
 y=cy+1
 while y<im.height and near(im.getpixel((cx,y)),color,0):ys.append(y);y+=1
 if not xs or not ys:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def area_color_bbox(im,region,color):
 x0,y0,x1,y1=region
 xs=[]
 for x in range(x0,x1):
  count=0
  for y in range(y0,y1):
   if near(im.getpixel((x,y)),color,0):count+=1
  if count>=15:xs.append(x)
 ys=[]
 for y in range(y0,y1):
  count=0
  for x in range(x0,x1):
   if near(im.getpixel((x,y)),color,0):count+=1
  if count>=100:ys.append(y)
 if not xs or not ys:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def inkbox(im,region):
 x0,y0,x1,y1=region;xs=[];ys=[]
 for y in range(y0,y1):
  for x in range(x0,x1):
   c=im.getpixel((x,y))
   if min(c)>65 and max(c)-min(c)<10:xs.append(x);ys.append(y)
 if not xs:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def extract_open(im):
 return {
  'menu':menu_geom(im),
  'item1':area_color_bbox(im,(570,180,770,230),(54,54,54)),
  'labelInk':inkbox(im,(580,193,705,218)),
  'checkInk':inkbox(im,(732,193,755,218)),
 }
def extract_trigger(im):
 return {
  'chevronInk':inkbox(im,(736,194,759,216)),
  'labelInk':inkbox(im,(580,195,725,216)),
 }
R=extract_open(ref_open);B=extract_open(blood_open);RT=extract_trigger(ref_trigger);BT=extract_trigger(blood_trigger)
checks=[]
def add(n,a,b,tol=1.2):
 checks.append({'name':n,'pass':a is not None and b is not None and abs(b-a)<=tol,'reference':a,'blood':b,'diff':None if a is None or b is None else b-a})
def cmp(n,r,b,tol=1.2,keys=('x','y','width','height')):
 if not r or not b:
  add(n+' present',1 if r else 0,1 if b else 0,0);return
 for k in keys:add(f'{n} {k}',r[k],b[k],tol)
cmp('menu',R['menu'],B['menu'],1.4)
cmp('item1',R['item1'],B['item1'],1.4)
cmp('item label ink',R['labelInk'],B['labelInk'],5.5)
cmp('check ink',R['checkInk'],B['checkInk'],2.4)
cmp('trigger label ink',RT['labelInk'],BT['labelInk'],2.2)
cmp('trigger chevron ink',RT['chevronInk'],BT['chevronInk'],2.4)
for n,x,y,exp in [
 ('menu fill',574,160,(43,43,43)),
 ('highlight fill',700,205,(54,54,54)),
 ('item gap',650,189,(43,43,43)),
 ('trigger fill',650,200,(43,43,43)),
]:
 im=blood_trigger if n=='trigger fill' else blood_open
 got=im.getpixel((x,y));checks.append({'name':n,'pass':near(got,exp,0),'reference':exp,'blood':got})
for y in (188,189,190):
 tol=8 if y==190 else 1
 checks.append({'name':f'gap raster parity y{y}','pass':near(ref_open.getpixel((650,y)),blood_open.getpixel((650,y)),tol),'reference':ref_open.getpixel((650,y)),'blood':blood_open.getpixel((650,y))})
passed=sum(c['pass'] for c in checks)
print(json.dumps({'passed':passed,'total':len(checks),'checks':checks,'referenceFeatures':R,'bloodFeatures':B,'referenceTrigger':RT,'bloodTrigger':BT},indent=2))
print(f'PASS {passed}/{len(checks)}',file=sys.stderr)
sys.exit(0 if passed==len(checks) else 1)
