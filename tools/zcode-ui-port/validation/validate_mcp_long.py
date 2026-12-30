#!/usr/bin/env python3
"""Validate the capped long MCP result surface in the real Linux desktop."""
import json
import sys
from pathlib import Path
from PIL import Image

BG=(22,22,22); PANEL=(43,43,43); BORDER=(64,64,64)

def surface_rows(im,x_center=620,y0=175,y1=650):
    rows=[]
    for y in range(y0,y1):
        if im.getpixel((x_center,y)) in (PANEL,BORDER): rows.append(y)
    runs=[]
    for y in rows:
        if not runs or y>runs[-1][1]+1:runs.append([y,y])
        else:runs[-1][1]=y
    surfaces=[]
    for top,bottom in runs:
        if bottom-top+1<8:continue
        mid=(top+bottom)//2
        xs=[x for x in range(270,1275) if im.getpixel((x,mid)) in (PANEL,BORDER)]
        if xs:surfaces.append({'left':min(xs),'right':max(xs),'top':top,'bottom':bottom,'width':max(xs)-min(xs)+1,'height':bottom-top+1})
    return surfaces

def ink_clusters(im,x0,x1,y0,y1):
    rows=[]
    for y in range(y0,y1):
        xs=[]
        for x in range(x0,x1):
            c=im.getpixel((x,y))
            if c not in (BG,PANEL,BORDER) and sum(c)>80:xs.append(x)
        if len(xs)>=3:rows.append((y,min(xs)))
    clusters=[]
    for row in rows:
        if not clusters or row[0]>clusters[-1][-1][0]+1:clusters.append([])
        clusters[-1].append(row)
    return [{'top':c[0][0],'bottom':c[-1][0],'left':min(i[1] for i in c)} for c in clusters]

def ink_mask(path, box):
    im=Image.open(path).convert('RGB')
    x0,y0,x1,y1=box
    return [[1 if (im.getpixel((x,y)) not in (PANEL,BORDER,BG) and sum(im.getpixel((x,y)))>100) else 0 for x in range(x0,x1)] for y in range(y0,y1)]

def upward_scroll_shift(before_path, after_path, box):
    before=ink_mask(before_path, box)
    after=ink_mask(after_path, box)
    height=len(before); width=len(before[0]) if height else 0
    best=(0.0,0)
    for dy in range(1,120):
        num=den=0
        for y in range(0,height-dy):
            for x in range(width):
                if before[y+dy][x] or after[y][x]:
                    den+=1
                    if before[y+dy][x]==after[y][x]:num+=1
        score=num/(den or 1)
        if score>best[0]:best=(score,dy)
    return best

def motion_surface_span(path, x=620, y0=210, y1=560):
    if not path.exists():
        return None
    im = Image.open(path).convert('RGB')
    rows = []
    for y in range(y0, y1):
        c = im.getpixel((x, y))
        if c != BG and max(c) > 24:
            rows.append(y)
    if not rows:
        return None
    return {'top': rows[0], 'bottom': rows[-1], 'height': rows[-1] - rows[0] + 1}

def motion_sequence_spans(out, prefix):
    spans = []
    for ms in (120, 180, 240):
        span = motion_surface_span(out / f'{prefix}-{ms}.png')
        if span is not None:
            spans.append((ms, span['height'], span))
    return spans

def bright_motion_rows(path):
    if not path.exists():
        return []
    im = Image.open(path).convert('RGB')
    rows = []
    for y in range(150, 700):
        count = 0
        for x in range(288, 360):
            c = im.getpixel((x, y))
            if c != BG and sum(c) > 520:
                count += 1
        if count >= 1:
            rows.append(y)
    clusters = []
    for y in rows:
        if not clusters or y > clusters[-1][-1] + 1:
            clusters.append([])
        clusters[-1].append(y)
    return [cluster[0] for cluster in clusters]

def bright_motion_position(path):
    rows = bright_motion_rows(path)
    return rows[-1] if rows else None

def motion_positions(out, prefix):
    positions = []
    for ms in (120, 180, 240):
        pos = bright_motion_position(out / f'{prefix}-{ms}.png')
        if pos is not None:
            positions.append((ms, pos))
    return positions

def measure(path):
    im=Image.open(path).convert('RGB')
    surfaces=surface_rows(im)
    if not surfaces:return {'surface':None}
    surface=surfaces[0]
    clusters=ink_clusters(im,surface['left']+4,surface['left']+170,surface['top']+42,surface['top']+130)
    return {'surface':surface,'fill':im.getpixel((surface['left']+100,surface['top']+20)),'border':im.getpixel((surface['left'],(surface['top']+surface['bottom'])//2)),'clusters':clusters}

def main():
    out=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/mcplong-validation')
    browser=json.loads((out/'browser-long.json').read_text()) if (out/'browser-long.json').exists() else {}
    blood=measure(out/'expanded.png')
    collapsed=measure(out/'recollapsed.png') if (out/'recollapsed.png').exists() else {'surface':None}
    checks=[]
    def check(name,actual,expected,ok):checks.append({'name':name,'actual':actual,'expected':expected,'ok':bool(ok)})
    if browser:
        check('browser long surface geometry',(browser.get('surface',{}).get('y'),browser.get('surface',{}).get('width'),browser.get('surface',{}).get('height')),(4,968,288),(browser.get('surface',{}).get('y'),browser.get('surface',{}).get('width'),browser.get('surface',{}).get('height'))==(4,968,288))
        check('browser long header geometry',(browser.get('header',{}).get('y'),browser.get('header',{}).get('height'),browser.get('title',{}).get('x'),browser.get('title',{}).get('y')),(5,37,13,13),(browser.get('header',{}).get('y'),browser.get('header',{}).get('height'),round(browser.get('title',{}).get('x')),round(browser.get('title',{}).get('y')))==(5,37,13,13))
        check('browser long code geometry',(browser.get('codepad',{}).get('y'),round(browser.get('code',{}).get('x')),browser.get('code',{}).get('y')),(42,9,50),(browser.get('codepad',{}).get('y'),round(browser.get('code',{}).get('x')),browser.get('code',{}).get('y'))==(42,9,50))
    surface=blood.get('surface')
    check('blood long surface detected',surface is not None,True,surface is not None)
    if surface:
        check('blood long surface width',surface['width'],968,surface['width']==968)
        check('blood long surface height cap',surface['height'],288,surface['height']==288)
        check('blood long fill exact',blood.get('fill'),PANEL,blood.get('fill')==PANEL)
        check('blood long border exact',blood.get('border'),BORDER,blood.get('border')==BORDER)
        clusters=blood.get('clusters',[])
        check('blood long mono rows detected',len(clusters),'>=3',len(clusters)>=3)
        if len(clusters)>=3:
            first_offset=clusters[0]['top']-surface['top']
            pitch=clusters[1]['top']-clusters[0]['top']
            pitch2=clusters[2]['top']-clusters[1]['top']
            check('blood long first code ink offset',first_offset,50,abs(first_offset-50)<=1)
            check('blood long code line pitch',(pitch,pitch2),(20,20),pitch==20 and pitch2==20)
    scrolled_path=out/'scrolled.png'
    if surface and scrolled_path.exists():
        box=(surface['left']+9,surface['top']+46,min(surface['left']+180,surface['right']-1),surface['top']+280)
        score,shift=upward_scroll_shift(out/'expanded.png',scrolled_path,box)
        check('nested long MCP wheel scrolls content upward',(shift,round(score,3)),'shift>=3px with strong raster match',shift>=3 and score>0.5)
    clipboard=(out/'clipboard.txt').read_text() if (out/'clipboard.txt').exists() else ''
    if clipboard:
        check('long MCP copy wrote real full result clipboard', (clipboard.startswith('long echo 01'), clipboard.endswith('long echo 30\n') or clipboard.endswith('long echo 30'), clipboard.count('\n')), (True, True, 29), clipboard.startswith('long echo 01') and (clipboard.endswith('long echo 30\n') or clipboard.endswith('long echo 30')) and clipboard.count('\n') == 29)
    opening = motion_positions(out, 'opening')
    closing = motion_positions(out, 'closing')
    collapsed_pos = bright_motion_position(out / 'collapsed.png')
    expanded_pos = bright_motion_position(out / 'expanded.png')
    opening_positions = [pos for _, pos in opening]
    closing_positions = [pos for _, pos in closing]
    opening_intermediate = collapsed_pos is not None and expanded_pos is not None and any(collapsed_pos < pos < expanded_pos for pos in opening_positions)
    closing_intermediate = collapsed_pos is not None and expanded_pos is not None and any(collapsed_pos < pos < expanded_pos for pos in closing_positions)
    opening_monotonic = all(opening_positions[i] <= opening_positions[i + 1] + 2 for i in range(len(opening_positions) - 1))
    closing_monotonic = all(closing_positions[i] >= closing_positions[i + 1] - 2 for i in range(len(closing_positions) - 1))
    check('long MCP opening motion translates following content', {'collapsed': collapsed_pos, 'expanded': expanded_pos, 'sequence': opening}, 'strictly intermediate monotonic positions', opening_intermediate and opening_monotonic)
    check('long MCP closing motion translates following content', {'collapsed': collapsed_pos, 'expanded': expanded_pos, 'sequence': closing}, 'strictly intermediate monotonic positions', closing_intermediate and closing_monotonic)
    check('long MCP click recollapses detail',collapsed.get('surface'),None,collapsed.get('surface') is None)
    passed=sum(1 for item in checks if item['ok'])
    (out/'mcp-long-validation.json').write_text(json.dumps({'passed':passed,'total':len(checks),'checks':checks,'browser':browser,'blood':blood},indent=2)+'\n')
    print(f'passed {passed}/{len(checks)}')
    for item in checks:print(('ok' if item['ok'] else 'FAIL'),item['name'],item['actual'],'expected',item['expected'])
    return 0 if passed==len(checks) else 1
if __name__=='__main__':raise SystemExit(main())
