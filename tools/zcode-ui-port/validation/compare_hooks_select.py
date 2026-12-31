import json,sys
from PIL import Image
ref_open=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-event-select.png').convert('RGB')
ref_trigger=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-select-trigger.png').convert('RGB')
blood_open=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/hooks-blood-select.png').convert('RGB')
blood_trigger=Image.open(sys.argv[2] if len(sys.argv)>2 else '/tmp/hooks-blood-select-trigger.png').convert('RGB')
def near(a,b,t=0):return all(abs(a[i]-b[i])<=t for i in range(3))
def lum(c):return sum(c)/3
def menu_geom(im):
 def px(x,y):return im.getpixel((x,y))
 y=300
 xs=[x for x in range(350,580) if near(px(x,y),(64,64,64),0)]
 left=next((x for x in xs if x<400),None)
 right=next((x+1 for x in xs if x>500),None)
 x=400
 top=next((yy for yy in range(183,196) if lum(px(x,yy))>30),None)
 bottom=next((yy for yy in range(424,415,-1) if lum(px(x,yy))>30),None)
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
  'item0':color_bbox(im,(370,185,570,230),(54,54,54)),
  'labelInk':inkbox(im,(376,193,500,218)),
  'checkInk':inkbox(im,(528,193,550,218)),
 }
def extract_trigger(im):
 return {
  'chevronInk':inkbox(im,(532,194,555,216)),
  'labelInk':inkbox(im,(376,195,500,216)),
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
cmp('item0',R['item0'],B['item0'],1.4)
cmp('item label ink',R['labelInk'],B['labelInk'],3.2)
cmp('check ink',R['checkInk'],B['checkInk'],2.4)
cmp('trigger label ink',RT['labelInk'],BT['labelInk'],2.2)
cmp('trigger chevron ink',RT['chevronInk'],BT['chevronInk'],2.4)
for n,x,y,exp in [
 ('menu fill',370,300,(43,43,43)),
 ('highlight fill',520,205,(54,54,54)),
 ('item gap first',400,222,(43,43,43)),
 ('item gap second',400,254,(43,43,43)),
 ('trigger fill',400,200,(43,43,43)),
]:
 im=blood_trigger if n=='trigger fill' else blood_open
 got=im.getpixel((x,y));checks.append({'name':n,'pass':near(got,exp,0),'reference':exp,'blood':got})
# The upstream/Blood center items must have the same rasterized 2px rhythm even when antialiasing differs at fractional edges.
for y in (222,223,254,255):
 checks.append({'name':f'gap raster parity y{y}','pass':near(ref_open.getpixel((400,y)),blood_open.getpixel((400,y)),1),'reference':ref_open.getpixel((400,y)),'blood':blood_open.getpixel((400,y))})
passed=sum(c['pass'] for c in checks)
print(json.dumps({'passed':passed,'total':len(checks),'checks':checks,'referenceFeatures':R,'bloodFeatures':B,'referenceTrigger':RT,'bloodTrigger':BT},indent=2))
print(f'PASS {passed}/{len(checks)}',file=sys.stderr)
sys.exit(0 if passed==len(checks) else 1)
