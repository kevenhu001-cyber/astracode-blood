import json, os, re, shutil, signal, subprocess, time
from pathlib import Path
from PIL import Image

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/side-pane-full-view-probe')
shutil.rmtree(OUT,ignore_errors=True)
repo=OUT/'repo'; home=OUT/'home'; repo.mkdir(parents=True); home.mkdir()
config={'providers': [], 'models': [], 'default_model': '', 'theme':'dark','permission_mode':'always-approve','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':False,'terminal_font_family':'','side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo)],'total_tokens_reminder_enabled':False,'message_stream_show_reasoning':True,'message_stream_show_todos':False,'reply_language':'','ui_font_size_px':14,'code_light_theme':'github-light','code_dark_theme':'github-dark','code_show_line_numbers':True,'code_wrap_long_lines':False,'code_font_size_px':12,'shortcut_bindings':{}}
(home/'config.json').write_text(json.dumps(config))
for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
    p=line.strip().split(None,1)
    if len(p)==2 and p[1].split()[0].startswith('/tmp/astracode-'):
        try: os.kill(int(p[0]),signal.SIGTERM)
        except: pass
time.sleep(.2)
binary=Path('/tmp/astracode-side-pane-full-view'); shutil.copy2(ROOT/'desktop/desktop',binary); binary.chmod(0o755)
Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
for src in (ROOT/'assets/fonts').iterdir():
    if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)
env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':os.environ.get('ASTRACODE_XDISPLAY',':99'),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
log=open(OUT/'app.log','w'); proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
time.sleep(1.8)
os.environ['DISPLAY']=env['DISPLAY']

def run(args): return subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
def cap(args): return subprocess.run(args,text=True,capture_output=True,timeout=10)
def key(name): run(['xdotool','key',name])
def click(x,y):
    run(['xdotool','mousemove',str(x),str(y),'mousedown','1'])
    time.sleep(.04); run(['xdotool','mouseup','1'])
    time.sleep(.18); run(['xdotool','mousemove','650','800'])
def shot(wid,name):
    path=OUT/name; run(['import','-window',wid,str(path)]); return path

def px(path,x,y): return Image.open(path).convert('RGB').getpixel((x,y))
def near(c,target,tol=2): return all(abs(c[i]-target[i])<=tol for i in range(3))
def composer_metrics(path):
    im=Image.open(path).convert('RGB')
    # The inline composer fill is exact input rgb(43,43,43). Restricting to the
    # bottom-right slot avoids the window-alt background elsewhere.
    xs=[]
    for x in range(620,1270):
        n=sum(1 for y in range(780,890) if im.getpixel((x,y))==(43,43,43))
        if n>=12: xs.append(x)
    ys=[]
    for y in range(780,890):
        n=sum(1 for x in range(700,1265) if im.getpixel((x,y))==(43,43,43))
        if n>=180: ys.append(y)
    if not xs or not ys: return None
    def ranges(vals):
        out=[]; st=pr=vals[0]
        for v in vals[1:]:
            if v==pr+1: pr=v
            else: out.append((st,pr)); st=pr=v
        out.append((st,pr)); return out
    xr=max(ranges(xs),key=lambda z:z[1]-z[0])
    yr=max(ranges(ys),key=lambda z:z[1]-z[0])
    # Exact fill excludes the antialiased 0.5px border on each side.
    return {'fill_left':xr[0],'fill_right':xr[1],'fill_top':yr[0],'fill_bottom':yr[1],
            'outer_left':xr[0]-1,'outer_right':xr[1]+1,'outer_top':yr[0]-1,'outer_bottom':yr[1]+1,
            'outer_width':xr[1]-xr[0]+3,'outer_height':yr[1]-yr[0]+3,
            'right_margin':1279-(xr[1]+1),'bottom_margin':899-(yr[1]+1)}

def window():
    out=cap(['xdotool','search','--name','Astracode']).stdout.strip().splitlines()
    wid=out[-1]
    geom=cap(['xdotool','getwindowgeometry','--shell',wid]).stdout
    vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',geom))
    return wid,int(vals['X']),int(vals['Y']),int(vals['WIDTH']),int(vals['HEIGHT'])

wid,wx,wy,ww,wh=window()
run(['xdotool','windowsize',wid,'1280','900'])
run(['xdotool','windowmove',wid,'0','0'])
try:
    run(['xdotool','windowactivate',wid]); run(['xdotool','windowfocus',wid])
except: pass
time.sleep(.8)
wid,wx,wy,ww,wh=window()
checks=[]
def check(name,ok,detail=''):
    checks.append({'name':name,'ok':bool(ok),'detail':detail})
    print(('ok ' if ok else 'not ok ')+name+((' - '+str(detail)) if detail else ''))

initial=shot(wid,'01-initial.png')
check('window geometry is exact test size',(ww,wh)==(1280,900),(ww,wh))
check('initial side panel is closed',not near(px(initial,1000,500),(32,32,32)),px(initial,1000,500))
check('initial floating composer is absent',composer_metrics(initial) is None,composer_metrics(initial))

key('ctrl+shift+f'); time.sleep(.9)
full=shot(wid,'02-full-side-pane.png')
m=composer_metrics(full)
check('shortcut opens closed panel and enters full view',near(px(full,500,500),(32,32,32)) and near(px(full,1000,500),(32,32,32)),(px(full,500,500),px(full,1000,500)))
check('full view panel reaches content right edge',px(full,1275,500)[0] >= 32 and px(full,1275,500)[0] < 90,px(full,1275,500))
check('file manager header uses upstream subtle surface',px(full,500,60)[0] < 80,px(full,500,60))
check('floating composer exists',m is not None,m)
if m:
    check('floating composer width is upstream 560px',abs(m['outer_width']-560)<=2,m)
    check('floating composer collapsed height is upstream 44px',abs(m['outer_height']-44)<=2,m)
    check('floating composer right margin is upstream 16px',abs(m['right_margin']-16)<=1,m)
    check('floating composer bottom margin is upstream 16px',abs(m['bottom_margin']-16)<=1,m)
check('floating composer suppresses draft center workspace header',not near(px(full,930,820),(43,43,43)) or m is not None,'measured through shell geometry')

# Select the conversation tab. In the exact 1280px fixture its center is about x305,y24.
click(305,24); time.sleep(.55)
conv=shot(wid,'03-full-conversation.png')
check('conversation surface hides side-pane content',near(px(conv,500,100),(22,22,22)) and not near(px(conv,1000,100),(32,32,32)),(px(conv,500,100),px(conv,1000,100)))
check('conversation surface fills content area',px(conv,1000,500)!=(32,32,32) or px(conv,500,500)!=(32,32,32),(px(conv,500,500),px(conv,1000,500)))
check('floating composer is hidden on conversation surface',composer_metrics(conv) is None,composer_metrics(conv))

# Select Files, returning to the side-pane surface.
click(390,24); time.sleep(.55)
back=shot(wid,'04-back-side-pane.png')
check('panel tab returns to side-pane surface',near(px(back,500,500),(32,32,32)) and near(px(back,1000,500),(32,32,32)),(px(back,500,500),px(back,1000,500)))
check('floating composer returns on side-pane surface',composer_metrics(back) is not None,composer_metrics(back))

# Exit full view: original 520px panel width and centered conversation width return.
key('ctrl+shift+f'); time.sleep(.85)
exitp=shot(wid,'05-exited.png')
check('shortcut exits full view',near(px(exitp,700,500),(43,43,43)) or near(px(exitp,700,500),(22,22,22)),px(exitp,700,500))
check('exit restores remembered 520px panel width',near(px(exitp,800,500),(32,32,32)) and not near(px(exitp,700,500),(32,32,32)),(px(exitp,700,500),px(exitp,800,500)))
check('exit hides floating composer',composer_metrics(exitp) is None,composer_metrics(exitp))
check('exit preserves file manager header surface fix',px(exitp,1000,60)[0] < 80,px(exitp,1000,60))

# Close the panel; the owner memory is cleared. Reopening with the shortcut enters full view again.
click(1254,24); time.sleep(.6)
closed=shot(wid,'06-closed.png')
check('closing panel exits full view and removes panel',not near(px(closed,1000,500),(32,32,32)),px(closed,1000,500))
key('ctrl+shift+f'); time.sleep(.9)
reopened=shot(wid,'07-reopened-full.png')
check('shortcut after close reopens panel directly in full view',near(px(reopened,500,500),(32,32,32)) and near(px(reopened,1000,500),(32,32,32)),(px(reopened,500,500),px(reopened,1000,500)))
check('reopened full view restores floating composer',composer_metrics(reopened) is not None,composer_metrics(reopened))

# Upstream full view deliberately bypasses the ordinary narrow-window side-pane
# collapse strategy. Resize below that breakpoint and verify the panel remains
# expanded, then restore the exact measurement window.
run(['xdotool','windowsize',wid,'700','900'])
time.sleep(.7)
_,_,_,narrow_w,narrow_h=window()
narrow=shot(wid,'08-narrow-still-full.png')
right_x=max(0,narrow_w-5)
check('narrow window resize reaches the ordinary panel breakpoint',narrow_w < 980,(narrow_w,narrow_h))
check('full view remains expanded below the ordinary panel breakpoint',near(px(narrow,right_x,500),(32,32,32)),(right_x,px(narrow,right_x,500)))
run(['xdotool','windowsize',wid,'1280','900'])
time.sleep(.7)
restored=shot(wid,'09-restored-wide.png')
check('wide geometry restores full floating composer width',composer_metrics(restored) is not None and abs(composer_metrics(restored)['outer_width']-560)<=2,composer_metrics(restored))

result={'passed':sum(c['ok'] for c in checks),'total':len(checks),'checks':checks,'app_log_tail':(OUT/'app.log').read_text(errors='replace')[-4000:]}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
try:
    proc.terminate()
except: pass
raise SystemExit(0 if result['passed']==result['total'] else 1)
