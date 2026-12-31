#!/usr/bin/env python3
import json,sys
from pathlib import Path
from PIL import Image

checks=[]
def check(name,ok,detail=''):
    checks.append((name,bool(ok),detail))

def ink_groups(path,x0=350,x1=965,thr=80):
    im=Image.open(path).convert('RGB')
    rows=[]
    for y in range(im.height):
        pts=[]
        for x in range(x0,min(x1,im.width)):
            c=im.getpixel((x,y)); lum=sum(c)/3
            if lum>thr: pts.append(x)
        if pts: rows.append((y,min(pts),max(pts),len(pts)))
    groups=[]
    for r in rows:
        if not groups or r[0]>groups[-1][-1][0]+1: groups.append([])
        groups[-1].append(r)
    return [{
        'y0':g[0][0],'y1':g[-1][0],
        'x0':min(r[1] for r in g),'x1':max(r[2] for r in g),
        'count':sum(r[3] for r in g),
    } for g in groups]

def find_seq(groups,sig,tol=2):
    for i in range(0,len(groups)-len(sig)+1):
        seq=groups[i:i+len(sig)]
        if all(abs(seq[j]['x1']-sig[j])<=tol for j in range(len(sig))):
            return seq
    return None

def compare_text_rows(name,blood_path,zcode_path,sig):
    b=find_seq(ink_groups(blood_path),sig)
    z=find_seq(ink_groups(zcode_path),sig)
    check(f'{name}: reference row text sequence found',z is not None,str(sig))
    check(f'{name}: Blood row text sequence found',b is not None,str(sig))
    if not b or not z: return None
    check(f'{name}: wrapped line count matches',len(b)==len(z),f'Blood {len(b)} ZCode {len(z)}')
    for i,(bb,zz) in enumerate(zip(b,z)):
        check(f'{name}: line {i+1} ink left edge matches',abs(bb['x0']-zz['x0'])<=1,f"Blood {bb['x0']} ZCode {zz['x0']}")
        check(f'{name}: line {i+1} ink right edge matches',abs(bb['x1']-zz['x1'])<=1,f"Blood {bb['x1']} ZCode {zz['x1']}")
    if len(b)>1:
        for i in range(1,len(b)):
            bp=b[i]['y0']-b[i-1]['y0']; zp=z[i]['y0']-z[i-1]['y0']
            check(f'{name}: line {i+1} vertical pitch matches',abs(bp-zp)<=1,f'Blood {bp}px ZCode {zp}px')
    bd=b[1]['y0']-b[0]['y0'] if len(b)>1 else 0
    zd=z[1]['y0']-z[0]['y0'] if len(z)>1 else 0
    if len(b)>1: check(f'{name}: label-to-description rhythm matches',abs(bd-zd)<=1,f'Blood {bd}px ZCode {zd}px')
    return b,z

def card_width_at(path,y):
    im=Image.open(path).convert('RGB')
    xs=[x for x in range(300,min(1210,im.width)) if im.getpixel((x,y))!=(22,22,22)]
    return (min(xs),max(xs),max(xs)-min(xs)+1) if xs else None

def switch_bbox(path,y0,y1):
    im=Image.open(path).convert('RGB')
    pts=[]
    for y in range(max(0,y0),min(im.height,y1)):
        for x in range(1100,min(1176,im.width)):
            c=im.getpixel((x,y))
            if c not in [(43,43,43),(22,22,22)]: pts.append((x,y,c))
    if not pts: return None
    return {
        'x0':min(p[0] for p in pts),'x1':max(p[0] for p in pts),
        'y0':min(p[1] for p in pts),'y1':max(p[1] for p in pts),
        'track107':sum(1 for p in pts if p[2]==(107,107,107)),
        'track255':sum(1 for p in pts if p[2]==(255,255,255)),
    }

def compare_switch(name,blood_seq,zcode_seq,blood_path,zcode_path):
    if not blood_seq or not zcode_seq: return
    spans={'token':(25,55),'reasoning':(20,50),'todos':(10,40)}
    lo,hi=spans.get(name,(15,55))
    bb=switch_bbox(blood_path,blood_seq[0]['y0']+lo,blood_seq[0]['y0']+hi)
    zz=switch_bbox(zcode_path,zcode_seq[0]['y0']+lo,zcode_seq[0]['y0']+hi)
    check(f'{name}: switch pixels found',bb is not None and zz is not None,f'Blood {bb} ZCode {zz}')
    if not bb or not zz: return
    check(f'{name}: switch horizontal position matches',bb['x0']==zz['x0'] and bb['x1']==zz['x1'],f"Blood {bb['x0']}..{bb['x1']} ZCode {zz['x0']}..{zz['x1']}")
    check(f'{name}: switch raster height within 1px',abs((bb['y1']-bb['y0'])-(zz['y1']-zz['y0']))<=1,f"Blood {bb['y1']-bb['y0']+1}px ZCode {zz['y1']-zz['y0']+1}px")
    if name == 'reasoning':
        check(f'{name}: checked track color matches',bb['track255']>100 and zz['track255']>100,f"Blood {bb['track255']} ZCode {zz['track255']} exact-rgb255 pixels")
    else:
        check(f'{name}: unchecked track sRGB composite matches',bb['track107']>100 and zz['track107']>100,f"Blood {bb['track107']} ZCode {zz['track107']} exact-rgb107 pixels")

def input_edges(path,y0,y1):
    im=Image.open(path).convert('RGB')
    out={}
    for x in (886,1165):
        ys=[y for y in range(y0,y1) if im.getpixel((x,y))==(64,64,64)]
        out[x]=(min(ys),max(ys)) if ys else None
    return out

def main():
    root=Path('/tmp')
    blood=str(root/'behavior-blood.png')
    refs={
      'token':str(root/'behavior-zcode-token.png'),
      'reply':str(root/'behavior-zcode-reply.png'),
      'reasoning':str(root/'behavior-zcode-reasoning.png'),
      'todos':str(root/'behavior-zcode-todos.png'),
    }
    dom_path=root/'zcode-behavior-measure.json'
    probe_path=root/'behavior-probe-result.json'
    if dom_path.exists():
        dom=json.loads(dom_path.read_text())
        rows=dom['rows']
        expected={
          'Token budget reminder':(590.0,98.75,192.0,18.0,3),
          'Reply language':(502.0,74.75,280.0,32.0,2),
          'Show reasoning':(590.0,74.75,192.0,18.0,2),
          'Show todos':(590.0,50.75,192.0,18.0,1),
        }
        for label,(cw,ch,ctlw,ctlh,lines) in expected.items():
            r=rows[label]
            check(f'DOM {label}: copy width/height contract',abs(r['copy']['w']-cw)<0.01 and abs(r['copy']['h']-ch)<0.01,f"{r['copy']['w']}x{r['copy']['h']} expected {cw}x{ch}")
            check(f'DOM {label}: control size contract',abs(r['control']['w']-ctlw)<0.01 and abs(r['control']['h']-ctlh)<0.01,f"{r['control']['w']}x{r['control']['h']} expected {ctlw}x{ctlh}")
            check(f'DOM {label}: source line count contract',len(r['descriptionLines'])==lines,f"{len(r['descriptionLines'])} expected {lines}")
    seqs={}
    seqs['token']=compare_text_rows('token row',blood,refs['token'],[529,893,942,774])
    seqs['reply']=compare_text_rows('reply row',blood,refs['reply'],[475,962,530])
    seqs['reasoning']=compare_text_rows('reasoning row',blood,refs['reasoning'],[477,942,564])
    seqs['todos']=compare_text_rows('todos row',blood,refs['todos'],[448,712])
    # First-card outer width is directly visible in both captures.
    bw=card_width_at(blood,140); zw=card_width_at(refs['token'],450)
    check('first card outer width is exactly 832px',bw and zw and bw[2]==832 and zw[2]==832,f'Blood {bw} ZCode {zw}')
    check('first card horizontal position matches',bw and zw and bw[:2]==zw[:2],f'Blood {bw} ZCode {zw}')
    for name in ['token','reasoning','todos']:
        compare_switch(name,seqs[name][0],seqs[name][1],blood,refs[name])
    # Reply input vertical borders are visible at the exact CSS x edges in both renderers.
    if seqs['reply'][0] and seqs['reply'][1]:
        bi=input_edges(blood,seqs['reply'][0][0]['y0'],seqs['reply'][0][0]['y0']+80)
        zi=input_edges(refs['reply'],seqs['reply'][1][0]['y0'],seqs['reply'][1][0]['y0']+80)
        check('reply input left edge at x=886',bi.get(886) is not None and zi.get(886) is not None,f'Blood {bi} ZCode {zi}')
        check('reply input right edge at x=1165',bi.get(1165) is not None and zi.get(1165) is not None,f'Blood {bi} ZCode {zi}')
    if probe_path.exists():
        probe=json.loads(probe_path.read_text())
        for key,ok in probe.get('checks',{}).items(): check(f'behavior interaction: {key}',ok)
    else:
        check('behavior interaction probe result exists',False,str(probe_path))
    passed=sum(1 for _,ok,_ in checks if ok)
    total=len(checks)
    print(f'behavior validation: {passed}/{total} checks passed')
    for name,ok,detail in checks:
        print(('PASS' if ok else 'FAIL')+f' {name}'+(f' — {detail}' if detail else ''))
    return 0 if passed==total else 1
if __name__=='__main__': sys.exit(main())
