import json,sys
from PIL import Image
ref=Image.open('/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-delete-dialog.png').convert('RGB')
blood=Image.open(sys.argv[1] if len(sys.argv)>1 else '/tmp/hooks-blood-delete-dialog.png').convert('RGB')
def pix(im,x,y):return im.getpixel((int(x),int(y)))
def near(a,b,t=0):return all(abs(a[i]-b[i])<=t for i in range(3))
def bbox(im,region,pred):
 x0,y0,x1,y1=region;xs=[];ys=[]
 for y in range(y0,y1):
  for x in range(x0,x1):
   if pred(im.getpixel((x,y))):xs.append(x);ys.append(y)
 if not xs:return None
 return {'x':min(xs),'y':min(ys),'right':max(xs)+1,'bottom':max(ys)+1,'width':max(xs)+1-min(xs),'height':max(ys)+1-min(ys)}
def fillbox(im,region,color):
 x0,y0,x1,y1=region;cy=(y0+y1)//2
 xs=[x for x in range(x0,x1) if near(pix(im,x,cy),color,1)]
 if not xs:return None
 xl,xr=min(xs),max(xs);cx=(xl+xr)//2
 ys=[y for y in range(y0,y1) if near(pix(im,cx,y),color,1)]
 if not ys:return None
 yt,yb=min(ys),max(ys)
 return {'x':xl,'y':yt,'right':xr+1,'bottom':yb+1,'width':xr+1-xl,'height':yb+1-yt}
def bright(c):return c[0]>=170 and c[1]>=170 and c[2]>=170
def dim(c):return 100<=c[0]<=190 and abs(c[0]-c[1])<=2 and abs(c[1]-c[2])<=2
def ink(im,region,pred):return bbox(im,region,pred)
def extract(im):
 return {
  'dialog':fillbox(im,(400,300,880,500),(42,42,42)),
  'cancel':fillbox(im,(580,415,715,465),(54,54,54)),
  'confirm':fillbox(im,(710,415,850,465),(255,92,92)),
  'titleInk':ink(im,(430,335,700,370),bright),
  'descriptionInk':ink(im,(430,370,760,405),dim),
  'cancelInk':ink(im,(595,425,705,455),bright),
  'confirmInk':ink(im,(725,425,840,455),bright),
 }
R=extract(ref);B=extract(blood);checks=[]
def add(n,a,b,tol=1.5):
 if a is None or b is None:checks.append({'name':n,'pass':False,'reference':a,'blood':b,'missing':True});return
 d=b-a;checks.append({'name':n,'pass':abs(d)<=tol,'reference':a,'blood':b,'diff':d})
def cmp(n,a,b,tol=1.8):
 if not a or not b:checks.append({'name':n,'pass':False,'missing':True,'reference':a,'blood':b});return
 for k in ['x','y','width','height']:add(f'{n} {k}',a[k],b[k],tol)
for k in ['dialog','cancel','confirm','titleInk','descriptionInk','cancelInk','confirmInk']:cmp(k,R[k],B[k])
for n,xy,exp in [('dialog surface',(500,400),(42,42,42)),('cancel fill',(650,440),(54,54,54)),('confirm fill',(780,440),(255,92,92)),('main overlay',(1000,650),(8,8,8)),('sidebar overlay',(30,150),(17,17,17))]:
 got=pix(blood,*xy);checks.append({'name':n,'pass':near(got,exp,0),'reference':exp,'blood':got,'diff':tuple(got[i]-exp[i] for i in range(3))})
passed=sum(x['pass'] for x in checks)
print(json.dumps({'passed':passed,'total':len(checks),'checks':checks,'referenceFeatures':R,'bloodFeatures':B},indent=2))
print(f'PASS {passed}/{len(checks)}',file=sys.stderr)
sys.exit(0 if passed==len(checks) else 1)
