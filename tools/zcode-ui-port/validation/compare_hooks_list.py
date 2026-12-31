import json,sys,math,os
from PIL import Image
REFDOM=json.load(open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/upstream-conversion-evidence.json'))
ref=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hooks-list.png').convert('RGB')
blood=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/hooks-blood-list.png').convert('RGB')

def pix(im,x,y): return im.getpixel((int(x),int(y)))
def near(a,b,t=2): return all(abs(a[i]-b[i])<=t for i in range(3))
def bbox_mask(im,region,pred):
 x0,y0,x1,y1=region; xs=[];ys=[]
 for y in range(y0,y1):
  for x in range(x0,x1):
   if pred(im.getpixel((x,y))): xs.append(x);ys.append(y)
 if not xs:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def bright(c,t=150):return c[0]>=t and c[1]>=t and c[2]>=t
def subtle_ink(c):return 55<=c[0]<=140 and abs(c[0]-c[1])<=2 and abs(c[1]-c[2])<=2

def list_geom(im):
 # center row scan exact surface at y280; vertical scan x500
 rowy=280
 xs=[x for x in range(340,1195) if near(pix(im,x,rowy),(33,33,33),1)]
 ys=[y for y in range(210,375) if near(pix(im,500,y),(33,33,33),1)]
 if not xs or not ys:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys),'color':pix(im,500,280)}
def icon_geom(im,y0):
 return bbox_mask(im,(355,y0+10,410,y0+60),lambda c:near(c,(22,22,22),1))
def ink_geom(im,y0,kind):
 if kind=='title': return bbox_mask(im,(410,y0+5,750,y0+35),lambda c:bright(c,180))
 return bbox_mask(im,(410,y0+32,1000,y0+62),subtle_ink)
def switch_geom(im,y0):
 return bbox_mask(im,(1120,y0+12,1175,y0+56),lambda c:not near(c,(33,33,33),4))
def primary_geom(im):
 b=bbox_mask(im,(1112,170,1190,215),lambda c:bright(c,180))
 if not b:return None
 return {'x':b['x']-1,'y':b['y']-1,'right':b['right']+1,'bottom':b['bottom']+1,'width':b['width']+2,'height':b['height']+2}
def search_geom(im):
 b=bbox_mask(im,(900,100,1210,175),lambda c:near(c,(43,43,43),1))
 if not b:return None
 return {'x':b['x']-1,'y':b['y']-1,'right':b['right']+1,'bottom':b['bottom']+1,'width':b['width']+2,'height':b['height']+2,'color':pix(im,1000,130)}
def scope_ink(im):return bbox_mask(im,(350,118,560,160),lambda c:bright(c,140))
def installed_ink(im):return bbox_mask(im,(348,170,500,214),lambda c:bright(c,150))
def sep_geom(im):
 return bbox_mask(im,(340,285,1195,300),lambda c:near(c,(44,44,44),1))

def extract(im):
 lg=list_geom(im); rowy1=225 if not lg else lg['y']; rowy2=293 if not lg else lg['y']+68
 return {
  'scopeInk':scope_ink(im),'search':search_geom(im),'installedInk':installed_ink(im),'newButton':primary_geom(im),
  'list':lg,'separator':sep_geom(im),
  'rows':[{'icon':icon_geom(im,rowy1),'titleInk':ink_geom(im,rowy1,'title'),'commandInk':ink_geom(im,rowy1,'command'),'switch':switch_geom(im,rowy1)}, {'icon':icon_geom(im,rowy2),'titleInk':ink_geom(im,rowy2,'title'),'commandInk':ink_geom(im,rowy2,'command'),'switch':switch_geom(im,rowy2)}]
 }
R=extract(ref); B=extract(blood)
checks=[]
def add(name,a,b,tol=1.0):
 if a is None or b is None:
  checks.append({'name':name,'pass':False,'reference':a,'blood':b,'diff':'missing'});return
 d=b-a if isinstance(a,(int,float)) else None
 checks.append({'name':name,'pass':abs(d)<=tol,'reference':a,'blood':b,'diff':d})
def geomcheck(name,g,t):
 if not g:checks.append({'name':name,'pass':False,'missing':True});return
 for k in ['x','y','width','height']: add(f'{name} {k}',t[k],g[k],1.0)
def featurecmp(name,a,b):
 if not a or not b:checks.append({'name':name,'pass':False,'missing':True,'ref':a,'blood':b});return
 for k in ['x','y','width','height']: add(f'{name} {k}',a[k],b[k],1.5)
# DOM solid geometry
geomcheck('search',B['search'],REFDOM['search']['rect'])
geomcheck('list',B['list'],REFDOM['list']['rect'])
geomcheck('newButton',B['newButton'],REFDOM['newButton']['rect'])
geomcheck('separator',B['separator'],REFDOM['separator']['rect'])
# raster-native alignment comparisons (font/anti-alias shapes should match)
featurecmp('scopeInk',R['scopeInk'],B['scopeInk'])
featurecmp('installedInk',R['installedInk'],B['installedInk'])
for i,rd in enumerate(REFDOM['rows']):
 rowbase=rd['row']['rect']['y']
 for key in ['icon','switch']:
  # raster coverage is shifted half a pixel versus fractional DOM; compare feature against reference raster instead
  featurecmp(f'row{i+1} {key}',R['rows'][i][key],B['rows'][i][key])
 featurecmp(f'row{i+1} titleInk',R['rows'][i]['titleInk'],B['rows'][i]['titleInk'])
 featurecmp(f'row{i+1} commandInk',R['rows'][i]['commandInk'],B['rows'][i]['commandInk'])
# colors exact pixels
for name,im,xy,exp in [
 ('search fill',blood,(1000,130),(43,43,43)),('list fill',blood,(500,280),(33,33,33)),('separator fill',blood,(500,292),(44,44,44)),('icon fill',blood,(380,250),(22,22,22))]:
 got=pix(im,*xy); checks.append({'name':name,'pass':near(got,exp,0),'reference':exp,'blood':got,'diff':tuple(got[i]-exp[i] for i in range(3))})
passed=sum(1 for c in checks if c['pass']); out={'passed':passed,'total':len(checks),'checks':checks,'bloodFeatures':B,'referenceFeatures':R}
print(json.dumps(out,indent=2))
print(f"PASS {passed}/{len(checks)}",file=sys.stderr)
sys.exit(0 if passed==len(checks) else 1)
