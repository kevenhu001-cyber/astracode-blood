import json, sys
from pathlib import Path
from PIL import Image

BORDER=(45,45,45); INPUT_BORDER=(64,64,64); HEADER=(33,33,33); CARD=(22,22,22); KBD=(54,54,54); INPUT_FILL=(43,43,43)

def load(p): return Image.open(p).convert('RGB')

def row_count(im,y,color,x0=300,x1=1220):
    return sum(1 for x in range(x0,min(x1,im.width)) if im.getpixel((x,y))==color)

def longest_run(xs):
    xs=sorted(xs)
    if not xs: return None
    runs=[]; st=pr=xs[0]
    for x in xs[1:]:
        if x==pr+1: pr=x
        else: runs.append((st,pr)); st=pr=x
    runs.append((st,pr))
    return max(runs,key=lambda r:r[1]-r[0])

def detect_input(im):
    rows=[]
    for y in range(90,180):
        if row_count(im,y,INPUT_BORDER)>180: rows.append(y)
    if len(rows)<2: raise RuntimeError(f'input border rows not found {rows}')
    top,bottom=rows[0],rows[-1]
    mid=(top+bottom)//2
    xs=[x for x in range(850,1230) if im.getpixel((x,mid))==INPUT_BORDER]
    if not xs: raise RuntimeError('input vertical borders not found')
    return {'top':top,'bottom':bottom,'left':min(xs),'right':max(xs),'width':max(xs)-min(xs)+1,'height_span':bottom-top,'mid':mid}

def detect_table(im):
    rows=[]
    for y in range(160,390):
        if row_count(im,y,BORDER)>700: rows.append(y)
    groups=[]
    for y in rows:
        if not groups or y>groups[-1][-1]+1: groups.append([y])
        else: groups[-1].append(y)
    flat=[g[0] for g in groups]
    if len(flat)<4: raise RuntimeError(f'table horizontal border rows not found {flat}')
    top=flat[0]; header_sep=flat[1]; first_sep=flat[2]; second_sep=flat[3]
    y=(first_sep+second_sep)//2
    xs=[x for x in range(300,1230) if im.getpixel((x,y))==BORDER]
    if not xs: raise RuntimeError('table vertical borders not found')
    return {'top':top,'header_sep':header_sep,'first_sep':first_sep,'second_sep':second_sep,'left':min(xs),'right':max(xs),'width':max(xs)-min(xs)+1,'row1_span':first_sep-header_sep,'row2_span':second_sep-first_sep}

def components(im,color,x0,y0,x1,y1):
    w=x1-x0; h=y1-y0
    seen=set(); out=[]
    for yy in range(y0,y1):
        for xx in range(x0,x1):
            if (xx,yy) in seen or im.getpixel((xx,yy))!=color: continue
            stack=[(xx,yy)]; seen.add((xx,yy)); pts=[]
            while stack:
                x,y=stack.pop(); pts.append((x,y))
                for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                    if nx<x0 or nx>=x1 or ny<y0 or ny>=y1 or (nx,ny) in seen: continue
                    if im.getpixel((nx,ny))==color:
                        seen.add((nx,ny)); stack.append((nx,ny))
            out.append({'x0':min(x for x,y in pts),'y0':min(y for x,y in pts),'x1':max(x for x,y in pts),'y1':max(y for x,y in pts),'area':len(pts)})
    return out

def detect_kbdboxes(im):
    comps=components(im,KBD,690,228,830,305)
    chips=[]
    for c in comps:
        w=c['x1']-c['x0']+1; h=c['y1']-c['y0']+1
        if 10<=w<=50 and 14<=h<=17 and c['area']>80:
            chips.append({**c,'width':w,'height':h})
    chips.sort(key=lambda c:(c['y0'],c['x0']))
    return chips[:5]

def detect_reset(im):
    rows=[]
    for y in range(115,160):
        n=sum(1 for x in range(340,535) if im.getpixel((x,y))==(33,33,33))
        if n>100: rows.append(y)
    if len(rows)<2: raise RuntimeError(f'reset horizontal border rows not found {rows}')
    mid=(rows[0]+rows[-1])//2
    xs=[x for x in range(340,535) if im.getpixel((x,mid))==(33,33,33)]
    if not xs: raise RuntimeError('reset vertical borders not found')
    return {'top':rows[0],'bottom':rows[-1],'left':min(xs),'right':max(xs),'width':max(xs)-min(xs)+1,'mid':mid}

def bright_ink_bbox(im,x0,y0,x1,y1,threshold=90):
    pts=[]
    for y in range(y0,y1):
        for x in range(x0,x1):
            p=im.getpixel((x,y))
            if max(p)>threshold and p!=(64,64,64): pts.append((x,y))
    if not pts: return None
    return {'x0':min(x for x,y in pts),'y0':min(y for x,y in pts),'x1':max(x for x,y in pts),'y1':max(y for x,y in pts)}

def ink_bbox(im,x0,y0,x1,y1,bg,threshold=12):
    pts=[]
    for y in range(y0,y1):
        for x in range(x0,x1):
            p=im.getpixel((x,y))
            if max(abs(p[i]-bg[i]) for i in range(3))>threshold and p!=(45,45,45): pts.append((x,y))
    if not pts: return None
    return {'x0':min(x for x,y in pts),'y0':min(y for x,y in pts),'x1':max(x for x,y in pts),'y1':max(y for x,y in pts)}

def sample(im,x,y,color,r=1):
    colors=color if isinstance(color,set) else {color}
    for yy in range(y-r,y+r+1):
        for xx in range(x-r,x+r+1):
            if 0<=xx<im.width and 0<=yy<im.height and im.getpixel((xx,yy)) in colors: return True
    return False

def features(path):
    im=load(path)
    inp=detect_input(im); table=detect_table(im); kbd=detect_kbdboxes(im)
    label=ink_bbox(im,360,table['header_sep']+20,700,table['first_sep']-5,CARD,18)
    header_label=ink_bbox(im,360,table['top']+5,700,table['header_sep']-3,HEADER,18)
    scope=ink_bbox(im,1040,table['header_sep']+20,1125,table['first_sep']-5,CARD,12)
    reset=detect_reset(im)
    keyboard=bright_ink_bbox(im,1150,127,1180,151,90)
    return {
        'input':inp,
        'table':table,
        'kbd':kbd,
        'reset':reset,
        'keyboard':keyboard,
        'label':label,
        'header_label':header_label,
        'scope':scope,
        'input_fill':sample(im,(inp['left']+inp['right'])//2,inp['mid'],INPUT_FILL),
        'input_border':sample(im,inp['left'],inp['mid'],INPUT_BORDER),
        'table_border':sample(im,(table['left']+table['right'])//2,table['top'],BORDER),
        'header_fill':sample(im,(table['left']+table['right'])//2,table['top']+1,HEADER),
        'row_fill':sample(im,(table['left']+table['right'])//2,table['header_sep']+20,CARD),
        'kbd_fill':sample(im,707,250,KBD),
    }

def close(a,b,tol=1): return abs(a-b)<=tol

def compare(z,b):
    checks=[]
    def add(name,ok,za,ba): checks.append({'name':name,'ok':bool(ok),'zcode':za,'blood':ba})
    for key in ['left','right','width','top','bottom','height_span']:
        add('input_'+key,close(z['input'][key],b['input'][key],1),z['input'][key],b['input'][key])
    for key in ['left','right','width','top','header_sep','first_sep','second_sep','row1_span','row2_span']:
        add('table_'+key,close(z['table'][key],b['table'][key],1),z['table'][key],b['table'][key])
    for key in ['left','right','width','top','bottom']:
        add('reset_'+key,close(z['reset'][key],b['reset'][key],1),z['reset'][key],b['reset'][key])
    if z['keyboard'] and b['keyboard']:
        for key in ['x0','y0','x1','y1']:
            add('keyboard_'+key,close(z['keyboard'][key],b['keyboard'][key],1),z['keyboard'][key],b['keyboard'][key])
    else:
        add('keyboard_bbox',False,z['keyboard'],b['keyboard'])
    for key in ['input_fill','input_border','table_border','header_fill','row_fill','kbd_fill']:
        add(key,b[key],z[key],b[key])
    add('kbd_chip_count',len(z['kbd'])==len(b['kbd']) and len(z['kbd'])>=5,{'count':len(z['kbd']),'boxes':z['kbd']},{'count':len(b['kbd']),'boxes':b['kbd']})
    for i in range(min(5,len(z['kbd']),len(b['kbd']))):
        for key in ['x0','y0','x1','y1','width','height']:
            add(f'kbd_{i}_{key}',close(z['kbd'][i][key],b['kbd'][i][key],1),z['kbd'][i][key],b['kbd'][i][key])
    for part,roi in [('label','label'),('header_label','header_label'),('scope','scope')]:
        if not z[roi] or not b[roi]: add(part,False,z[roi],b[roi])
        else:
            ok=close(z[roi]['x0'],b[roi]['x0'],1) and close(z[roi]['y0'],b[roi]['y0'],2)
            add(part+'_origin',ok,z[roi],b[roi])
    return checks

if __name__=='__main__':
    zpath=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/shortcuts-zcode-full.png')
    bpath=Path(sys.argv[2] if len(sys.argv)>2 else '/tmp/shortcuts-blood-full.png')
    z=features(zpath); b=features(bpath); checks=compare(z,b)
    passed=sum(1 for c in checks if c['ok'])
    result={'passed':passed,'total':len(checks),'zcode':z,'blood':b,'checks':checks}
    Path('/tmp/shortcuts-static-result.json').write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
    if passed!=len(checks): sys.exit(1)
