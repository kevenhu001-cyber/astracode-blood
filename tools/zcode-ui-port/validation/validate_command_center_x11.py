#!/usr/bin/env python3
"""Measure the real Blood Command Center window against captured ZCode DOM geometry."""
import json
import math
import os
import shutil
import subprocess
import sys
import time
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
BIN = ROOT / 'target/bin/astracode-desktop'
REF = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'evidence/zcode-command-center/browser-reference'
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('/tmp/cc-blood-measure')
HOME = Path('/tmp/cc-measure-home')
REPO = Path('/tmp/cc-measure-repo')
DISPLAY = os.environ.get('ASTRACODE_XDISPLAY', ':99')
OUT.mkdir(parents=True, exist_ok=True)
checks = []


def check(name, actual, expected, tol=0.0):
    diff = abs(float(actual) - float(expected))
    ok = diff <= float(tol) + 1e-6
    checks.append((ok, name, actual, expected, tol, diff))
    return ok


def run(cmd, **kw):
    return subprocess.run(cmd, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kw)


def xdo(*args):
    env = os.environ.copy(); env['DISPLAY'] = DISPLAY
    return run(['xdotool', *map(str, args)], env=env)


def import_window(wid, path):
    env = os.environ.copy(); env['DISPLAY'] = DISPLAY
    r = run(['import', '-window', str(wid), str(path)], env=env)
    if r.returncode != 0:
        raise RuntimeError('import failed: ' + r.stderr)


def fnv1a64(text):
    h = 0xcbf29ce484222325
    for b in text.encode('utf-8'):
        h = ((h ^ b) * 0x100000001b3) & 0xffffffffffffffff
    return f'{h:016x}'


def seed_conversation_fixture():
    key = fnv1a64(str(REPO))
    directory = HOME / 'sessions' / key
    shutil.rmtree(directory, ignore_errors=True)
    directory.mkdir(parents=True, exist_ok=True)
    now = time.time_ns()
    session = {
        'id': 'cc-snippet-session',
        'workspace': str(REPO),
        'title': 'Exercise tools workflow',
        'model': 'mock-model',
        'created_at': str(now - 200_000_000_000),
        'updated_at': str(now - 120_000_000_000),
        'messages': [
            {'role': 'user', 'content': 'Please run diagnostics', 'name': '', 'tool_call_id': '', 'tool_calls': [], 'reasoning': '', 'error': False},
            {'role': 'assistant', 'content': 'exercise tools in the real transcript', 'name': '', 'tool_call_id': '', 'tool_calls': [], 'reasoning': '', 'error': False},
        ],
        'total_usage': {'input_tokens': 0, 'output_tokens': 0, 'reasoning_tokens': 0, 'cached_input_tokens': 0, 'cost_usd': 0.0},
        'pinned': False,
        'permission_mode': '',
        'plan_return_mode': '',
    }
    (directory / 'cc-snippet-session.json').write_text(json.dumps(session, indent=2))
    current = {
        'id': 'cc-current-empty-session',
        'workspace': str(REPO),
        'title': 'zz',
        'model': 'mock-model',
        'created_at': str(now - 2_000_000_000),
        'updated_at': str(now - 1_000_000_000),
        'messages': [],
        'total_usage': {'input_tokens': 0, 'output_tokens': 0, 'reasoning_tokens': 0, 'cached_input_tokens': 0, 'cost_usd': 0.0},
        'pinned': False,
        'permission_mode': '',
        'plan_return_mode': '',
    }
    (directory / 'cc-current-empty-session.json').write_text(json.dumps(current, indent=2))


def launch():
    old = run(['pgrep', '-f', 'target/bin/astracode-desktop']).stdout.split()
    for pid in old:
        if pid != str(os.getpid()):
            run(['kill', pid])
    time.sleep(0.3)
    log = open(OUT / 'app.log', 'w')
    env = os.environ.copy()
    env['ASTRACODE_HOME'] = str(HOME)
    env['ASTRACODE_UI_SCALE'] = '1000'
    env['DISPLAY'] = DISPLAY
    proc = subprocess.Popen([str(BIN)], cwd=str(REPO), env=env, stdout=log, stderr=log)
    time.sleep(2.0)
    env2 = os.environ.copy(); env2['DISPLAY'] = DISPLAY
    ids = run(['xdotool', 'search', '--name', 'Astracode'], env=env2).stdout.split()
    if not ids:
        raise RuntimeError('no Astracode X11 window')
    wid = ids[-1]
    xdo('windowsize', wid, 1280, 800)
    xdo('windowmove', wid, 0, 0)
    xdo('windowfocus', wid)
    time.sleep(0.5)
    return proc, wid


def bbox_color(im, color, region):
    x0, y0, x1, y1 = region
    xs=[]; ys=[]
    pix=im.load()
    for y in range(max(0,y0), min(im.height,y1)):
        for x in range(max(0,x0), min(im.width,x1)):
            if pix[x,y] == color:
                xs.append(x); ys.append(y)
    if not xs: return None
    return (min(xs), min(ys), max(xs)+1, max(ys)+1, len(xs))


def components(mask, region):
    x0,y0,x1,y1=region
    w=max(0,min(x1,imwidth)-max(0,x0)); h=max(0,min(y1,imheight)-max(0,y0))
    seen=set(); out=[]
    sx=max(0,x0); sy=max(0,y0)
    for yy in range(sy, sy+h):
        for xx in range(sx, sx+w):
            if (xx,yy) in seen or not mask(xx,yy): continue
            q=deque([(xx,yy)]); seen.add((xx,yy)); pts=[]
            while q:
                x,y=q.popleft(); pts.append((x,y))
                for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                    if nx<sx or ny<sy or nx>=sx+w or ny>=sy+h or (nx,ny) in seen or not mask(nx,ny): continue
                    seen.add((nx,ny)); q.append((nx,ny))
            xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
            out.append((len(pts),(min(xs),min(ys),max(xs)+1,max(ys)+1)))
    return sorted(out, reverse=True)


def gray(v):
    return (v,v,v)


def measure_image(path, ref):
    global imwidth, imheight
    im=Image.open(path).convert('RGB'); imwidth,imheight=im.size
    pix=im.load()
    result={}
    # Interior is exact opaque white after popover motion settles. Expand by the 1px border on every side.
    white=bbox_color(im, gray(255), (300,60,980,560))
    result['white_bbox']=white
    if white:
        x0,y0,x1,y1,n=white
        result['dialog']={'x':x0-1,'y':y0-1,'w':(x1-x0)+2,'h':(y1-y0)+2,'pixels':n}
    # Focus border is the ZCode input-border-focused color (13/13/13 at 15% over white => 219).
    # Rounded corners make the exact color discontinuous, so measure the horizontal border rows
    # and the vertical side positions independently rather than treating it as one component.
    horizontal=[]
    for y in range(84,128):
        count=sum(1 for x in range(384,896) if pix[x,y] == gray(219))
        if count > 100:
            horizontal.append(y)
    if horizontal:
        ytop=min(horizontal); ybottom=max(horizontal); ymid=(ytop+ybottom)//2
        side_xs=[x for x in range(384,896) if pix[x,ymid] == gray(219)]
        if side_xs:
            xleft=min(side_xs); xright=max(side_xs)
            result['input_wrap']={'x':xleft,'y':ytop,'w':xright-xleft+1,'h':ybottom-ytop+1,'pixels':len(horizontal)}
    # Selected scope uses 13/13/13 at 5% over white (243); command rows use ZCode menu-hover #f0f0f0.
    # Use connected components so isolated exact-colored text antialias pixels do not inflate bounds.
    def is_scope(x,y): return pix[x,y] == gray(243)
    def is_row(x,y): return pix[x,y] == gray(240)
    scope_comps=components(is_scope,(370,120,910,164))
    row_comps=components(is_row,(370,164,910,560))
    result['scope_components']=scope_comps[:4]
    result['row_components']=row_comps[:4]
    if scope_comps:
        x0,y0,x1,y1=scope_comps[0][1]
        # CSS backgrounds under a 1px translucent border only expose the exact fill in the interior.
        result['scope_bbox']=(x0-1,y0-1,x1+1,y1+1,scope_comps[0][0])
    if row_comps:
        x0,y0,x1,y1=row_comps[0][1]
        result['row_bbox']=(x0,y0,x1,y1,row_comps[0][0])
    # The search glyph has subtlest ink. Restrict the scan away from rounded input-border corners.
    xs=[]; ys=[]
    for y in range(96,118):
        for x in range(398,425):
            r,g,b=pix[x,y]
            if r==g==b and 120 <= r <= 220:
                xs.append(x); ys.append(y)
    result['search_ink_bbox']=(min(xs),min(ys),max(xs)+1,max(ys)+1,len(xs)) if xs else None
    # ZCode match marks use zai-light accent #ebf4ff. The rounded inline box is
    # contiguous through its center even though exact corner pixels are rounded away.
    def is_mark(x,y): return pix[x,y] == (235,244,255)
    mark_comps=components(is_mark,(391,200,889,310))
    result['mark_components']=mark_comps[:4]
    if mark_comps:
        top_mark = min(mark_comps, key=lambda comp: (comp[1][1], comp[1][0]))
        result['mark_bbox']=(*top_mark[1],top_mark[0])
    return result


def measure_dialog_border(path):
    im=Image.open(path).convert('RGB'); pix=im.load()
    runs=[]
    for x in (384,895):
        xruns=[]; on=False
        for y in range(60,min(760,im.height)):
            hit=pix[x,y] == (231,231,231)
            if hit and not on: st=y; on=True
            if on and (not hit or y==min(760,im.height)-1):
                en=y-1 if not hit else y; xruns.append((st,en)); on=False
        if xruns: runs.append(max(xruns,key=lambda r:r[1]-r[0]))
    if len(runs) != 2 or abs(runs[0][0]-runs[1][0]) > 1 or abs(runs[0][1]-runs[1][1]) > 1:
        return None
    st=(runs[0][0]+runs[1][0])/2
    en=(runs[0][1]+runs[1][1])/2
    return {'x':384,'y':st-16,'w':512,'h':en-st+1+32}


def measure_history_chip(path, dialog):
    im=Image.open(path).convert('RGB'); pix=im.load()
    bottom=dialog['y']+dialog['h']
    y0=max(0,int(bottom-42)); y1=min(im.height,int(bottom-4))
    band_rows=[]
    for y in range(y0,y1):
        runs=[]; on=False
        for x in range(390,510):
            r,g,b=pix[x,y]
            hit=(r<253 or g<253 or b<253)
            if hit and not on: st=x; on=True
            if on and (not hit or x==509):
                en=x-1 if not hit else x
                if en-st+1 >= 35: runs.append((st,en))
                on=False
        if runs: band_rows.append((y,max(runs,key=lambda r:r[1]-r[0])))
    if not band_rows: return None
    top=band_rows[0][0]; bottom_row=band_rows[-1][0]
    center_y=int(round((top+bottom_row)/2))
    xs=[]
    for x in range(390,510):
        r,g,b=pix[x,center_y]
        if r<253 or g<253 or b<253: xs.append(x)
    if not xs: return None
    return {'x':min(xs),'y':top,'w':max(xs)-min(xs)+1,'h':bottom_row-top+1,'cx':(min(xs)+max(xs))/2,'cy':(top+bottom_row)/2}



def measure_more_hover_row(path):
    im=Image.open(path).convert('RGB'); pix=im.load()
    def hit(x,y): return pix[x,y] == (240,240,240)
    comps=components(hit,(391,300,889,345))
    if not comps: return None
    comp=max(comps,key=lambda c:c[0])
    return (*comp[1],comp[0])


def dark_ink_count(path, region=(280, 150, 700, 200)):
    im = Image.open(path).convert('RGB')
    pix = im.load()
    x0, y0, x1, y1 = region
    count = 0
    for y in range(y0, min(y1, im.height)):
        for x in range(x0, min(x1, im.width)):
            r, g, b = pix[x, y]
            if r < 100 and g < 100 and b < 100:
                count += 1
    return count


def compare_mark(meas, ref, prefix):
    if not ref.get('marks'):
        return
    bb=meas.get('mark_bbox')
    if not bb:
        checks.append((False,prefix+' highlight mark detect','missing','accent bbox',0,999)); return
    x0,y0,x1,y1,n=bb
    rr=ref['marks'][0]['rect']
    check(prefix+' highlight mark x',x0,rr['x'],1)
    # The exact-color core starts one physical pixel inside the vertically fractional/rounded
    # inline box. Reconstruct the outer raster edge for comparison with the DOM rect.
    check(prefix+' highlight mark y',y0-1,rr['y'],1)
    check(prefix+' highlight mark width',x1-x0,rr['w'],1)
    check(prefix+' highlight mark height',(y1-y0)+1,rr['h'],1)
    checks.append((n > 50,prefix+' highlight accent pixel coverage',n,'>50',0,0 if n > 50 else 1))

def compare_common(meas, ref, prefix):
    rd=ref['dialog']
    if 'dialog' in meas:
        d=meas['dialog']
        check(prefix+' dialog x',d['x'],rd['x'],0)
        check(prefix+' dialog y',d['y'],rd['y'],0)
        check(prefix+' dialog width',d['w'],rd['w'],0)
        check(prefix+' dialog height',d['h'],rd['h'],1)
    else:
        checks.append((False,prefix+' dialog detect','missing','white bbox',0,999))
    ri=ref['inputWrap']
    if 'input_wrap' in meas:
        b=meas['input_wrap']
        check(prefix+' input x',b['x'],ri['x'],1)
        check(prefix+' input y',b['y'],ri['y'],1)
        check(prefix+' input width',b['w'],ri['w'],1)
        check(prefix+' input height',b['h'],ri['h'],1)
    else:
        checks.append((False,prefix+' input detect','missing','border component',0,999))
    rs=ref['searchIcon']
    if meas.get('search_ink_bbox'):
        x0,y0,x1,y1,n=meas['search_ink_bbox']
        inside = x0 >= rs['x']-1 and x1 <= rs['x']+rs['w']+1 and y0 >= rs['y']-1 and y1 <= rs['y']+rs['h']+1 and n >= 20
        checks.append((inside,prefix+' search icon inside upstream 16px lane',meas['search_ink_bbox'],rs,0,0 if inside else 1))
    else:
        checks.append((False,prefix+' search icon detect','missing','ink bbox',0,999))


def compare_scope(meas, ref, prefix):
    active=next((t for t in ref['tabs'] if '0.05' in t['computed'].get('backgroundColor','')), ref['tabs'][-1])
    bb=meas.get('scope_bbox')
    if not bb:
        checks.append((False,prefix+' scope detect','missing','selected bbox',0,999)); return
    x0,y0,x1,y1,n=bb
    check(prefix+' active scope x',x0,active['rect']['x'],1)
    check(prefix+' active scope y',y0,active['rect']['y'],1)
    check(prefix+' active scope width',x1-x0,active['rect']['w'],1)
    check(prefix+' active scope height',y1-y0,active['rect']['h'],1)


def compare_row(meas, rowref, prefix):
    bb=meas.get('row_bbox')
    if not bb:
        checks.append((False,prefix+' selected row detect','missing','selected bbox',0,999)); return
    x0,y0,x1,y1,n=bb
    rr=rowref['rect']
    check(prefix+' row x',x0,rr['x'],0)
    check(prefix+' row y',y0,rr['y'],1)
    check(prefix+' row width',x1-x0,rr['w'],0)
    check(prefix+' row height',y1-y0,rr['h'],1)


def main():
    ref=json.load(open(REF/'files-alpha.json'))
    # The More-results stage creates these files near the end; remove them first so repeated
    # validation runs start from the same three-file reference state.
    for extra in ('alpha-four.txt', 'alpha-five.txt'):
        try: (REPO/extra).unlink()
        except FileNotFoundError: pass
    try: (HOME/'command-center-history.txt').unlink()
    except FileNotFoundError: pass
    seed_conversation_fixture()
    proc,wid=launch()
    shots=[]
    try:
        before_open = OUT/'before-open.png'
        import_window(wid,before_open)
        before_dark = dark_ink_count(before_open)
        checks.append((before_dark < 20,'seeded target transcript is not active before selection',before_dark,'<20',0,0 if before_dark < 20 else 1))
        xdo('key','--window',wid,'ctrl+k')
        time.sleep(1.2)
        xdo('type','--window',wid,'--delay','12','@alpha')
        time.sleep(1.2)
        for i in range(3):
            if i:
                xdo('key','--window',wid,'Down')
                time.sleep(0.55)
            p=OUT/f'files-row{i}.png'
            import_window(wid,p)
            shots.append(p)
        meas=[]
        for i,p in enumerate(shots):
            m=measure_image(p,ref); meas.append(m)
            compare_common(m,ref,f'row{i}')
            compare_scope(m,ref,f'row{i}')
            compare_row(m,ref['rows'][i],f'row{i}')
            compare_mark(m,ref,f'row{i}')
        # Mouse scope activation: click All, then verify its real selected-fill geometry against the source reference.
        xdo('mousemove','420','141')
        xdo('click','1')
        time.sleep(0.55)
        scope_shot=OUT/'scope-all-click.png'
        import_window(wid,scope_shot)
        scope_meas=measure_image(scope_shot,ref)
        compare_scope(scope_meas,json.load(open(REF/'snippets.json')),'mouse-all')
        # Real input mouse focus, then replace the query with a conversation-snippet query.
        xdo('mousemove','520','107')
        xdo('click','1')
        time.sleep(0.2)
        xdo('key','--window',wid,'ctrl+a')
        xdo('type','--window',wid,'--delay','12','exercise')
        time.sleep(1.2)
        snippet_shot=OUT/'snippet-row.png'
        import_window(wid,snippet_shot)
        snippet_ref=json.load(open(REF/'snippets.json'))
        snippet_meas=measure_image(snippet_shot,snippet_ref)
        compare_common(snippet_meas,snippet_ref,'snippet')
        compare_scope(snippet_meas,snippet_ref,'snippet')
        compare_row(snippet_meas,snippet_ref['rows'][0],'snippet')
        shots.extend([scope_shot,snippet_shot])
        # A title-only conversation hit keeps the upstream two-line container and therefore a 36px row.
        xdo('key','--window',wid,'ctrl+a')
        xdo('type','--window',wid,'--delay','12','workflow')
        time.sleep(1.0)
        plain_shot=OUT/'plain-conversation-row.png'
        import_window(wid,plain_shot)
        plain_ref=json.load(open(REF/'plain-conversation.json'))
        plain_meas=measure_image(plain_shot,plain_ref)
        compare_common(plain_meas,plain_ref,'plain-conversation')
        compare_scope(plain_meas,plain_ref,'plain-conversation')
        compare_row(plain_meas,plain_ref['rows'][0],'plain-conversation')
        shots.append(plain_shot)
        # Keyboard activation of the selected conversation row must close the command center.
        xdo('key','--window',wid,'Return')
        time.sleep(0.8)
        closed_shot=OUT/'after-enter.png'
        import_window(wid,closed_shot)
        closed_meas=measure_image(closed_shot,snippet_ref)
        checks.append(('input_wrap' not in closed_meas,'enter activates selected row and closes dialog','present' if 'input_wrap' in closed_meas else 'closed','closed',0,0 if 'input_wrap' not in closed_meas else 1))
        after_dark = dark_ink_count(closed_shot)
        checks.append((after_dark > 40,'enter opens the selected transcript text',after_dark,'>40',0,0 if after_dark > 40 else 1))
        shots.append(closed_shot)
        # Selecting the conversation must persist real scoped search history. Reopening the empty
        # palette and clicking the first bottom chip must restore the scoped query, collapsing the
        # dialog back to the measured one-result conversation geometry.
        history_text = ''
        history_path = HOME/'command-center-history.txt'
        if history_path.exists():
            history_text = history_path.read_text()
        history_ok = '\tconversations\tworkflow\t' in history_text
        checks.append((history_ok,'conversation selection persists scoped search history','present' if history_ok else history_text[:160],'workflow/conversations entry',0,0 if history_ok else 1))
        xdo('key','--window',wid,'ctrl+k')
        time.sleep(1.0)
        history_open_shot=OUT/'history-open.png'
        import_window(wid,history_open_shot)
        history_open_meas=measure_image(history_open_shot,plain_ref)
        history_ref=json.load(open(REF/'default-history.json'))
        hd=measure_dialog_border(history_open_shot)
        if not hd:
            checks.append((False,'search history dialog border detect','missing','side border runs',0,999))
        else:
            check('search history dialog x',hd['x'],history_ref['dialog']['x'],0)
            check('search history dialog y',hd['y'],history_ref['dialog']['y'],1)
            check('search history dialog width',hd['w'],history_ref['dialog']['w'],0)
            check('search history dialog height',hd['h'],history_ref['dialog']['h'],1)
            chip=measure_history_chip(history_open_shot,hd)
            chip_ref=next((b for b in history_ref.get('buttons',[]) if b['text'] == '#workflow'), None)
            if not chip or not chip_ref:
                checks.append((False,'search history chip detect','missing','border band',0,999))
            else:
                check('search history chip x',chip['x'],chip_ref['rect']['x'],1)
                check('search history chip y',chip['y'],chip_ref['rect']['y'],1)
                check('search history chip width',chip['w'],chip_ref['rect']['w'],1)
                check('search history chip height',chip['h'],chip_ref['rect']['h'],1)
                xdo('mousemove',str(int(round(chip['cx']))),str(int(round(chip['cy']))))
                xdo('click','1')
                time.sleep(0.8)
                history_restore_shot=OUT/'history-chip-restored.png'
                import_window(wid,history_restore_shot)
                history_restore_meas=measure_image(history_restore_shot,plain_ref)
                checks.append(('input_wrap' in history_restore_meas,'history chip restores a scoped query','present' if 'input_wrap' in history_restore_meas else 'missing','present',0,0 if 'input_wrap' in history_restore_meas else 1))
                if 'dialog' in history_restore_meas:
                    rd=history_restore_meas['dialog']
                    check('history chip restored dialog height',rd['h'],plain_ref['dialog']['h'],1)
                else:
                    checks.append((False,'history chip restored dialog detect','missing','white bbox',0,999))
                compare_row(history_restore_meas,plain_ref['rows'][0],'history-chip-restored')
                shots.extend([history_open_shot,history_restore_shot])
        # Colors: exact browser-equivalent sRGB compositing must be visible in settled state.
        for i,m in enumerate(meas):
            if m.get('row_bbox'):
                checks.append((m['row_bbox'][4] > 1000,f'row{i} selected fill pixel coverage',m['row_bbox'][4],'>1000',0,0 if m['row_bbox'][4]>1000 else 1))
            if m.get('scope_bbox'):
                checks.append((m['scope_bbox'][4] > 100,f'row{i} active scope fill pixel coverage',m['scope_bbox'][4],'>100',0,0 if m['scope_bbox'][4]>100 else 1))
    finally:
        proc.terminate()
        try: proc.wait(timeout=2)
        except subprocess.TimeoutExpired: proc.kill()
    # More-results behavior needs five matching real files, while the reference geometry above
    # intentionally uses three rows. Add the remaining tracked fixture files only after that pass,
    # relaunch so the real workspace scanner picks them up, then measure the source-derived
    # collapsed and expanded dialog heights around a real click on the More results row.
    (REPO/'alpha-four.txt').write_text('alpha four fixture\n')
    (REPO/'alpha-five.txt').write_text('alpha five fixture\n')
    proc2,wid2=launch()
    try:
        xdo('key','--window',wid2,'ctrl+k')
        time.sleep(1.0)
        xdo('type','--window',wid2,'--delay','12','alpha')
        time.sleep(1.4)
        more_collapsed_shot=OUT/'more-results-collapsed.png'
        import_window(wid2,more_collapsed_shot)
        collapsed_meas=measure_image(more_collapsed_shot,ref)
        more_collapsed_ref=json.load(open(REF/'more-collapsed.json'))
        more_expanded_ref=json.load(open(REF/'more-expanded.json'))
        if 'dialog' in collapsed_meas:
            check('more results collapsed dialog height',collapsed_meas['dialog']['h'],more_collapsed_ref['dialog']['h'],1.5)
        else:
            checks.append((False,'more results collapsed dialog detect','missing','white bbox',0,999))
        more_button_ref=next((b for b in more_collapsed_ref.get('buttons',[]) if 'Show more results' in b['text']), {'rect':{'x':391,'y':311,'w':498,'h':28}})
        more_cx=str(int(round(more_button_ref['rect']['x'] + more_button_ref['rect']['w'] / 2)))
        more_cy=str(int(round(more_button_ref['rect']['y'] + more_button_ref['rect']['h'] / 2)))
        xdo('mousemove',more_cx,more_cy)
        time.sleep(0.35)
        more_hover_shot=OUT/'more-results-hover.png'
        import_window(wid2,more_hover_shot)
        more_hover=measure_more_hover_row(more_hover_shot)
        if not more_hover:
            checks.append((False,'more results hover row detect','missing','menu-hover band',0,999))
        else:
            x0,y0,x1,y1,n=more_hover
            rr=more_button_ref['rect']
            check('more results hover row x',x0,rr['x'],1)
            check('more results hover row y',y0,rr['y'],1)
            check('more results hover row width',x1-x0,rr['w'],1)
            check('more results hover row height',y1-y0,rr['h'],1)
        xdo('click','1')
        time.sleep(0.8)
        more_expanded_shot=OUT/'more-results-expanded-measured.png'
        import_window(wid2,more_expanded_shot)
        expanded_meas=measure_image(more_expanded_shot,ref)
        if 'dialog' in expanded_meas:
            check('more results expanded dialog height',expanded_meas['dialog']['h'],more_expanded_ref['dialog']['h'],1.5)
        else:
            checks.append((False,'more results expanded dialog detect','missing','white bbox',0,999))
        growth = 0.0
        if 'dialog' in collapsed_meas and 'dialog' in expanded_meas:
            growth = expanded_meas['dialog']['h'] - collapsed_meas['dialog']['h']
        checks.append((growth > 30.0,'clicking more results expands real file rows',growth,'>30',0,0 if growth > 30.0 else 1))
    finally:
        proc2.terminate()
        try: proc2.wait(timeout=2)
        except subprocess.TimeoutExpired: proc2.kill()
    passed=sum(1 for c in checks if c[0]); total=len(checks)
    lines=[f'command-center X11 files/snippet/mouse measurement: {passed}/{total} passed']
    for ok,name,actual,expected,tol,diff in checks:
        lines.append(('PASS' if ok else 'FAIL')+f' {name}: actual={actual!r} expected={expected!r} tol={tol} diff={diff:.3f}')
    report='\n'.join(lines)+'\n'
    (OUT/'measurement.txt').write_text(report)
    print(report)
    return 0 if passed==total else 1

if __name__ == '__main__':
    raise SystemExit(main())
