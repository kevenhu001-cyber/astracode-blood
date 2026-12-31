import json,sys
from PIL import Image
REFDOM=json.load(open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-form-advanced-dom.json'))
ref=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-form-advanced.png').convert('RGB')
blood=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/hooks-blood-form-advanced.png').convert('RGB')
def pix(im,x,y):return im.getpixel((int(x),int(y)))
def near(a,b,t=1):return all(abs(a[i]-b[i])<=t for i in range(3))
def bbox(im,region,pred):
 x0,y0,x1,y1=region;xs=[];ys=[]
 for y in range(y0,y1):
  for x in range(x0,x1):
   if pred(im.getpixel((x,y))):xs.append(x);ys.append(y)
 if not xs:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def fillbox(im,region,color=(43,43,43),expand=0):
 x0,y0,x1,y1=region
 cy=(y0+y1)//2
 xs=[x for x in range(x0,x1) if near(pix(im,x,cy),color,1)]
 if not xs:return None
 xl,xr=min(xs),max(xs)
 cx=(xl+xr)//2
 ys=[y for y in range(y0,y1) if near(pix(im,cx,y),color,1)]
 if not ys:return None
 yt,yb=min(ys),max(ys)
 return {'x':xl,'y':yt,'right':xr+1,'bottom':yb+1,'width':xr+1-xl,'height':yb+1-yt}
def bright(c,t=150):return c[0]>=t and c[1]>=t and c[2]>=t
def dimink(c):return 55<=c[0]<=160 and abs(c[0]-c[1])<=2 and abs(c[1]-c[2])<=2
def ink(im,region,kind='bright'):return bbox(im,region,(lambda c:bright(c,170)) if kind=='bright' else dimink)
def extract(im):
 return {
  'panel':bbox(im,(340,145,1195,790),lambda c:near(c,(45,45,45),1)),
  'event':fillbox(im,(360,185,565,228)),
  'runner':fillbox(im,(565,185,770,228)),
  'matcher':fillbox(im,(360,248,765,292)),
  'command':fillbox(im,(765,248,1175,292)),
  'args':fillbox(im,(360,338,1175,415)),
  'titleInk':ink(im,(345,85,700,115),'bright'),
  'breadcrumbParentInk':ink(im,(275,10,338,48),'dim'),
  'breadcrumbCurrentInk':ink(im,(348,10,455,48),'bright'),
  'eventLabelInk':ink(im,(365,165,565,188),'dim'),
  'runnerLabelInk':ink(im,(568,165,770,188),'dim'),
  'argsLabelInk':ink(im,(365,318,700,344),'dim'),
  'argsPlaceholderInk':ink(im,(372,350,650,375),'dim'),
  'advancedInk':ink(im,(365,455,600,485),'dim'),
  'timeout':fillbox(im,(360,505,490,552)),
  'status':fillbox(im,(765,505,1175,552)),
  'custom':fillbox(im,(360,598,1175,700)),
  'customPlaceholderInk':ink(im,(372,608,650,690),'dim'),
  'timeoutHintInk':ink(im,(365,548,560,575),'dim'),
  'scopeInk':ink(im,(905,165,1170,202),'bright'),
  'save':bbox(im,(1025,700,1095,745),lambda c:c[0]>=104 and abs(c[0]-c[1])<=2 and abs(c[1]-c[2])<=2),
 }
R=extract(ref);B=extract(blood)
checks=[]
def add(n,a,b,tol=1):
 if a is None or b is None:checks.append({'name':n,'pass':False,'reference':a,'blood':b,'missing':True});return
 d=b-a;checks.append({'name':n,'pass':abs(d)<=tol,'reference':a,'blood':b,'diff':d})
def cmp(n,a,b,tol=1.5):
 if not a or not b:checks.append({'name':n,'pass':False,'missing':True,'reference':a,'blood':b});return
 for k in ['x','y','width','height']:add(f'{n} {k}',a[k],b[k],tol)
def domcmp(n,g,t): 
 if not g:checks.append({'name':n,'pass':False,'missing':True});return
 for k in ['x','y','width','height']:add(f'{n} {k}',t[k],g[k],1.2)
def innerrect(r):return {'x':r['x']+1,'y':r['y']+1,'width':r['width']-2,'height':r['height']-2}
# DOM exact layout
domcmp('panel',B['panel'],REFDOM['panel'])
domcmp('event select',B['event'],innerrect({'x':368,'y':190,'width':192,'height':32}))
domcmp('runner select',B['runner'],innerrect({'x':572,'y':190,'width':192,'height':32}))
domcmp('matcher input',B['matcher'],innerrect({'x':368,'y':254,'width':393,'height':32}))
domcmp('command input',B['command'],innerrect({'x':773,'y':254,'width':393,'height':32}))
domcmp('args textarea',B['args'],innerrect({'x':368,'y':345,'width':798,'height':64}))
domcmp('timeout input',B.get('timeout'),innerrect(REFDOM['timeout']))
domcmp('status input',B.get('status'),innerrect(REFDOM['status']))
domcmp('custom textarea',B.get('custom'),innerrect(REFDOM['custom']))
# raster ink shape/position comparison
for key in ['titleInk','breadcrumbParentInk','breadcrumbCurrentInk','eventLabelInk','runnerLabelInk','argsLabelInk','argsPlaceholderInk','advancedInk','customPlaceholderInk','timeoutHintInk','scopeInk']:
 cmp(key,R[key],B[key],1.8)
if B['save']:
 for k in ['x','y','width','height']:
  add(f'save {k}', {'x':1033,'y':708,'width':55,'height':30}[k], B['save'][k], 1.8)
else:
 checks.append({'name':'save geometry','pass':False,'missing':True})
checks.append({'name':'save disabled fill','pass':near(pix(blood,1060,723),(139,139,139),0),'reference':(139,139,139),'blood':pix(blood,1060,723)})
# exact fill colors in stable centers
for n,xy,exp in [('event fill',(400,200),(43,43,43)),('matcher fill',(400,260),(43,43,43)),('args fill',(500,350),(43,43,43)),('panel top border',(500,153),(45,45,45)),('advanced border',(500,448),(45,45,45)),('custom fill',(500,610),(43,43,43))]:
 got=pix(blood,*xy);checks.append({'name':n,'pass':near(got,exp,0),'reference':exp,'blood':got,'diff':tuple(got[i]-exp[i] for i in range(3))})
passed=sum(x['pass'] for x in checks)
print(json.dumps({'passed':passed,'total':len(checks),'checks':checks,'referenceFeatures':R,'bloodFeatures':B},indent=2))
print(f'PASS {passed}/{len(checks)}',file=sys.stderr)
sys.exit(0 if passed==len(checks) else 1)
