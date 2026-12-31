import json, sys
from pathlib import Path
from PIL import Image

BORDER=(64,64,64); BORDERISH={(64,64,64),(55,55,55),(48,48,48)}; CARD=(43,43,43); WHITE=(255,255,255); SAVE_DISABLED=(149,149,149)

def load(p): return Image.open(p).convert('RGB')

def longest_runs(xs):
    xs=sorted(xs)
    if not xs: return []
    out=[]; st=pr=xs[0]
    for x in xs[1:]:
        if x==pr+1: pr=x
        else: out.append((st,pr)); st=pr=x
    out.append((st,pr))
    return out

def color_count_row(im,y,color,x0=300,x1=1220):
    return sum(1 for x in range(x0,min(x1,im.width)) if im.getpixel((x,y))==color)

def borderish_count_row(im,y,x0=300,x1=1220):
    colors={(64,64,64),(55,55,55),(48,48,48)}
    return sum(1 for x in range(x0,min(x1,im.width)) if im.getpixel((x,y)) in colors)

def detect_card(im):
    candidates=[]
    for y in range(80,im.height-20):
        if borderish_count_row(im,y)>700: candidates.append(y)
    groups=[]
    for y in candidates:
        if not groups or y>groups[-1][-1]+1: groups.append([y])
        else: groups[-1].append(y)
    rows=[g[0] for g in groups]
    for top in rows:
        seps=[y for y in rows if 96<=y-top<=104]
        bots=[y for y in rows if 240<=y-top<=248]
        if seps and bots:
            sep=seps[0]; bot=bots[0]
            xs=[x for x in range(300,min(1220,im.width)) if im.getpixel((x,sep))==BORDER]
            runs=longest_runs(xs)
            if runs:
                x0,x1=max(runs,key=lambda r:r[1]-r[0])
                return {'top':top,'separator':sep,'bottom':bot,'x0':x0,'x1':x1,'width':x1-x0+1}
    raise RuntimeError('terminal card border rows not detected')

def detect_input(im,card):
    rows=[]
    for y in range(card['top']+175,card['top']+245):
        xs=[x for x in range(card['x0'],card['x1']+1) if im.getpixel((x,y)) in BORDERISH]
        runs=longest_runs(xs)
        long=max((r for r in runs),key=lambda r:r[1]-r[0],default=None)
        if long and 490<=long[1]-long[0]+1<=515:
            rows.append((y,long))
    if len(rows)<2: raise RuntimeError(f'input horizontal borders not detected: {rows}')
    top,toprun=rows[0]; bottom,botrun=rows[-1]
    mid=(top+bottom)//2
    xs=[x for x in range(card['x0']+10,min(card['x1']+1,card['x0']+560)) if im.getpixel((x,mid))==BORDER]
    left=min(xs); right=max(xs)
    return {'top':top,'bottom':bottom,'left':left,'right':right,'width':right-left+1,'height':bottom-top+1,'mid':mid}

def bbox_color(im,color,x0,y0,x1,y1):
    pts=[]
    for y in range(max(0,y0),min(im.height,y1)):
        for x in range(max(0,x0),min(im.width,x1)):
            if im.getpixel((x,y))==color: pts.append((x,y))
    if not pts: return None
    return (min(x for x,y in pts),min(y for x,y in pts),max(x for x,y in pts),max(y for x,y in pts))

def sample_near(im,x,y,color,r=1):
    x=int(round(x)); y=int(round(y))
    colors=color if isinstance(color,set) else {color}
    for yy in range(y-r,y+r+1):
        for xx in range(x-r,x+r+1):
            if 0<=xx<im.width and 0<=yy<im.height and im.getpixel((xx,yy)) in colors: return True
    return False

def sample_pred_near(im,x,y,pred,r=1):
    x=int(round(x)); y=int(round(y))
    for yy in range(y-r,y+r+1):
        for xx in range(x-r,x+r+1):
            if 0<=xx<im.width and 0<=yy<im.height and pred(im.getpixel((xx,yy))): return True
    return False

def text_ink_bands(im,card):
    x0=card['x0']+17; x1=card['x0']+607
    rows=[]
    for y in range(card['top']+5,card['bottom']-2):
        n=0
        for x in range(x0,min(x1,im.width)):
            p=im.getpixel((x,y))
            if max(abs(p[i]-CARD[i]) for i in range(3))>8: n+=1
        rows.append((y,n))
    ys=[y for y,n in rows if n>=3]
    raw=[]
    for y in ys:
        if not raw or y>raw[-1][1]+1: raw.append([y,y])
        else: raw[-1][1]=y
    groups=[]
    counts=dict(rows)
    for a,b in raw:
        if max(counts[y] for y in range(a,b+1))<400: groups.append([a,b])
    return [{'dy0':a-card['top'],'dy1':b-card['top']} for a,b in groups[:6]]

def features(path):
    im=load(path); card=detect_card(im); inp=detect_input(im,card)
    swroi=(card['x1']-130,card['top']+28,card['x1']-5,card['top']+66)
    saveroi=(card['x1']-130,card['top']+120,card['x1']-5,card['top']+166)
    sw=bbox_color(im,WHITE,*swroi)
    sv=bbox_color(im,SAVE_DISABLED,*saveroi)
    def nb(b):
        if not b: return None
        return {'dx0':b[0]-card['x0'],'dy0':b[1]-card['top'],'dx1':b[2]-card['x0'],'dy1':b[3]-card['top']}
    return {
      'card_x':card['x0'], 'card_top':card['top'], 'card_dx_width':card['width'], 'separator_dy':card['separator']-card['top'], 'card_height_span':card['bottom']-card['top'],
      'input_left_dx':inp['left']-card['x0'], 'input_right_dx':inp['right']-card['x0'], 'input_width':inp['width'],
      'input_top_dy':inp['top']-card['top'], 'input_bottom_dy':inp['bottom']-card['top'], 'input_height_span':inp['bottom']-inp['top'],
      'card_fill':sample_near(im,card['x0']+416,card['top']+1,CARD),
      'separator_fill':sample_near(im,card['x0']+416,card['separator'],BORDER),
      'input_top_border':sample_near(im,card['x0']+276,card['top']+200,BORDERISH),
      'input_fill':sample_near(im,card['x0']+277,card['top']+216,CARD),
      'input_left_border':sample_near(im,card['x0']+17,card['top']+215,BORDER),
      'input_right_border':sample_near(im,card['x0']+536,card['top']+215,BORDER),
      'switch_center':sample_near(im,card['x0']+789,card['top']+50,WHITE),
      'switch_thumb_center':sample_pred_near(im,card['x0']+806,card['top']+50,lambda px: px[0]<30),
      'switch_outside_right':sample_near(im,card['x0']+815,card['top']+50,CARD),
      'save_center':sample_near(im,card['x0']+787,card['top']+150,SAVE_DISABLED),
      'text_ink_bands':text_ink_bands(im,card),
      'switch_bbox':nb(sw), 'save_bbox':nb(sv),
    }

def close(a,b,tol=1): return abs(a-b)<=tol

def compare(z,b):
    checks=[]
    def add(name,ok,za,ba): checks.append({'name':name,'ok':bool(ok),'zcode':za,'blood':ba})
    for k in ['card_dx_width','separator_dy','card_height_span','input_left_dx','input_right_dx','input_width','input_top_dy','input_bottom_dy','input_height_span']:
        add(k,close(z[k],b[k],1),z[k],b[k])
    for k in ['card_fill','separator_fill','input_top_border','input_fill','input_left_border','input_right_border','switch_center','switch_thumb_center','switch_outside_right','save_center']:
        add(k,b[k],z[k],b[k])
    for ix in range(min(6,len(z['text_ink_bands']),len(b['text_ink_bands']))):
        zband=z['text_ink_bands'][ix]; bband=b['text_ink_bands'][ix]
        ok=close(zband['dy0'],bband['dy0'],1) and close(zband['dy1'],bband['dy1'],1)
        add(f'text_ink_band_{ix}',ok,zband,bband)
    for part in ['save_bbox']:
        if not z[part] or not b[part]: add(part,False,z[part],b[part])
        else:
            ok=all(close(z[part][k],b[part][k],1) for k in ['dx0','dy0','dx1','dy1'])
            add(part,ok,z[part],b[part])
    return checks

if __name__ == '__main__':
    zpath=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/terminal-zcode-full.png')
    bpath=Path(sys.argv[2] if len(sys.argv)>2 else '/tmp/terminal-blood-full.png')
    z=features(zpath); b=features(bpath); checks=compare(z,b)
    passed=sum(1 for c in checks if c['ok'])
    result={'passed':passed,'total':len(checks),'zcode':z,'blood':b,'checks':checks}
    Path('/tmp/terminal-static-result.json').write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
    if passed!=len(checks): sys.exit(1)
