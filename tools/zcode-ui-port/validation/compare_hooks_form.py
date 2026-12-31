import json,sys
from PIL import Image
REFDOM=json.load(open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-form-dom.json'))
ref=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-form.png').convert('RGB')
blood=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/hooks-blood-form.png').convert('RGB')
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
  'panel':bbox(im,(340,145,1195,560),lambda c:near(c,(45,45,45),1)),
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
  'scopeInk':ink(im,(905,165,1170,202),'bright'),
  'save':bbox(im,(1025,492,1095,535),lambda c:c[0]>=104 and abs(c[0]-c[1])<=2 and abs(c[1]-c[2])<=2),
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
domcmp('panel',B['panel'],REFDOM['panel']['rect'])
inputs={x['id']:x['rect'] for x in REFDOM['inputs']}
textareas={x['id']:x['rect'] for x in REFDOM['textareas']}
selects={x['id']:x['rect'] for x in REFDOM['selects']}
domcmp('event select',B['event'],innerrect(selects['hook-event']))
domcmp('runner select',B['runner'],innerrect(selects['hook-runner']))
domcmp('matcher input',B['matcher'],innerrect(inputs['matcher']))
domcmp('command input',B['command'],innerrect(inputs['command']))
domcmp('args textarea',B['args'],innerrect(textareas['args']))
# raster ink shape/position comparison
for key in ['titleInk','breadcrumbParentInk','breadcrumbCurrentInk','eventLabelInk','runnerLabelInk','argsLabelInk','argsPlaceholderInk','advancedInk','scopeInk']:
 cmp(key,R[key],B[key],1.8)
# Disabled Save uses browser-style group opacity: white at 50% over the rgb22 panel becomes rgb139.
if B['save']:
 for k in ['x','y','width','height']:
  add(f'save {k}', {'x':1033,'y':499,'width':55,'height':30}[k], B['save'][k], 1.8)
else:
 checks.append({'name':'save geometry','pass':False,'missing':True})
checks.append({'name':'save disabled fill','pass':near(pix(blood,1060,514),(139,139,139),0),'reference':(139,139,139),'blood':pix(blood,1060,514)})
# exact fill colors in stable centers
for n,xy,exp in [('event fill',(400,200),(43,43,43)),('matcher fill',(400,260),(43,43,43)),('args fill',(500,350),(43,43,43)),('panel top border',(500,153),(45,45,45)),('advanced border',(500,448),(45,45,45))]:
 got=pix(blood,*xy);checks.append({'name':n,'pass':near(got,exp,0),'reference':exp,'blood':got,'diff':tuple(got[i]-exp[i] for i in range(3))})
passed=sum(x['pass'] for x in checks)
print(json.dumps({'passed':passed,'total':len(checks),'checks':checks,'referenceFeatures':R,'bloodFeatures':B},indent=2))
print(f'PASS {passed}/{len(checks)}',file=sys.stderr)
sys.exit(0 if passed==len(checks) else 1)
