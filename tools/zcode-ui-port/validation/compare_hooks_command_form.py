import json,sys
from PIL import Image
ref=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-command-form.png').convert('RGB')
blood=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/hooks-blood-command-form.png').convert('RGB')
def pix(im,x,y):return im.getpixel((int(x),int(y)))
def near(a,b,t=1):return all(abs(a[i]-b[i])<=t for i in range(3))
def bbox(im,region,pred):
 x0,y0,x1,y1=region;xs=[];ys=[]
 for y in range(y0,y1):
  for x in range(x0,x1):
   if pred(im.getpixel((x,y))):xs.append(x);ys.append(y)
 if not xs:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def fillbox(im,region,color=(43,43,43)):
 x0,y0,x1,y1=region;cy=(y0+y1)//2
 xs=[x for x in range(x0,x1) if near(pix(im,x,cy),color,1)]
 if not xs:return None
 xl,xr=min(xs),max(xs);cx=(xl+xr)//2
 ys=[y for y in range(y0,y1) if near(pix(im,cx,y),color,1)]
 if not ys:return None
 yt,yb=min(ys),max(ys)
 return {'x':xl,'y':yt,'right':xr+1,'bottom':yb+1,'width':xr+1-xl,'height':yb+1-yt}
def bright(c,t=150):return c[0]>=t and c[1]>=t and c[2]>=t
def dimink(c):return 55<=c[0]<=160 and abs(c[0]-c[1])<=2 and abs(c[1]-c[2])<=2
def redink(c):return c[0]>120 and c[0]>c[1]*1.5 and c[0]>c[2]*1.2
def ink(im,region,kind='bright'):
 if kind=='red':return bbox(im,region,redink)
 return bbox(im,region,(lambda c:bright(c,170)) if kind=='bright' else dimink)
def extract(im):
 return {
  'panel':bbox(im,(340,145,1195,510),lambda c:near(c,(45,45,45),1)),
  'event':fillbox(im,(360,185,565,228)),
  'runner':fillbox(im,(565,185,770,228)),
  'matcher':fillbox(im,(360,248,765,292)),
  'command':fillbox(im,(765,248,1175,292)),
  'shell':fillbox(im,(360,338,765,383)),
  'switch':bbox(im,(1128,348,1170,380),lambda c:c!=(22,22,22)),
  'save':bbox(im,(1025,432,1095,475),lambda c:c[0]>=191 and abs(c[0]-c[1])<=2 and abs(c[1]-c[2])<=2),
  'deleteInk':ink(im,(360,435,445,478),'red'),
  'titleInk':ink(im,(345,85,700,115),'bright'),
  'breadcrumbParentInk':ink(im,(275,10,338,48),'dim'),
  'breadcrumbCurrentInk':ink(im,(348,10,455,48),'bright'),
  'eventLabelInk':ink(im,(365,165,565,188),'dim'),
  'runnerLabelInk':ink(im,(568,165,770,188),'dim'),
  'shellLabelInk':ink(im,(365,318,700,344),'dim'),
  'asyncLabelInk':ink(im,(770,350,930,380),'bright'),
  'advancedInk':ink(im,(365,395,600,430),'dim'),
  'scopeInk':ink(im,(905,165,1170,202),'dim'),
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
def inner(x,y,w,h):return {'x':x+1,'y':y+1,'width':w-2,'height':h-2}
# Browser DOM layout; panel extraction uses exact border pixels on both renderers.
domcmp('panel',B['panel'],{'x':351,'y':153,'width':832,'height':335})
domcmp('event select',B['event'],inner(368,190,192,32))
domcmp('runner select',B['runner'],inner(572,190,192,32))
domcmp('matcher input',B['matcher'],inner(368,254,393,32))
domcmp('command input',B['command'],inner(773,254,393,32))
domcmp('shell input',B['shell'],inner(368,345,389,32))
# Raster-only controls and text.
for key in ['switch','save','deleteInk','titleInk','breadcrumbParentInk','breadcrumbCurrentInk','eventLabelInk','runnerLabelInk','shellLabelInk','asyncLabelInk','advancedInk','scopeInk']:
 cmp(key,R[key],B[key],1.8)
for n,xy,exp in [('event fill',(400,200),(43,43,43)),('matcher fill',(400,260),(43,43,43)),('shell fill',(700,360),(43,43,43)),('panel top border',(500,153),(45,45,45)),('advanced border',(500,389),(45,45,45)),('save enabled fill',(1060,455),(255,255,255))]:
 got=pix(blood,*xy);checks.append({'name':n,'pass':near(got,exp,0),'reference':exp,'blood':got,'diff':tuple(got[i]-exp[i] for i in range(3))})
passed=sum(x['pass'] for x in checks)
print(json.dumps({'passed':passed,'total':len(checks),'checks':checks,'referenceFeatures':R,'bloodFeatures':B},indent=2))
print(f'PASS {passed}/{len(checks)}',file=sys.stderr)
sys.exit(0 if passed==len(checks) else 1)
