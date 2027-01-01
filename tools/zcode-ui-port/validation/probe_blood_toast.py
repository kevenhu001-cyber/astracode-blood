import json, os, re, shutil, signal, subprocess, time
from pathlib import Path
from PIL import Image

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/toast-probe')
shutil.rmtree(OUT,ignore_errors=True)
OUT.mkdir(parents=True)
repo=OUT/'repo'; repo.mkdir()
BASE_HOME=OUT/'baseline-home'; BASE_HOME.mkdir()
DISPLAY=os.environ.get('ASTRACODE_XDISPLAY',':99')

def write_config(home,theme='light'):
    home.mkdir(parents=True,exist_ok=True)
    config={'providers':[], 'models':[], 'default_model':'', 'theme':theme,'permission_mode':'default','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':False,'terminal_font_family':'','side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo)],'total_tokens_reminder_enabled':False,'message_stream_show_reasoning':True,'message_stream_show_todos':False,'reply_language':'','ui_font_size_px':14,'code_light_theme':'github-light','code_dark_theme':'github-dark','code_show_line_numbers':True,'code_wrap_long_lines':False,'code_font_size_px':12,'shortcut_bindings':{}}
    (home/'config.json').write_text(json.dumps(config))

def prepare_binary(name='astracode-toast'):
    binary=Path('/tmp')/name; shutil.copy2(ROOT/'desktop/desktop',binary); binary.chmod(0o755)
    Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
    for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
    for src in (ROOT/'assets/fonts').iterdir():
        if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)
    return binary
binary=prepare_binary()

def kill_binary():
    for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
        p=line.strip().split(None,1)
        if len(p)==2 and p[1].split()[0]==str(binary):
            try: os.kill(int(p[0]),signal.SIGTERM)
            except ProcessLookupError: pass
    time.sleep(.2)

def run(args): return subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
def cap(args): return subprocess.run(args,text=True,capture_output=True,timeout=10)
def window_geometry(wid):
    info=cap(['xwininfo','-id',wid]).stdout
    def number(label):
        m=re.search(label+r':\s+(-?\d+)',info); return int(m.group(1)) if m else 0
    return number('Absolute upper-left X'),number('Absolute upper-left Y'),number('Width'),number('Height')
def shot(wid,path):
    path=Path(path); path.unlink(missing_ok=True)
    x,y,w,h=window_geometry(wid)
    run(['scrot','-a',f'{x},{y},{w},{h}',str(path)])
    return path
def click(x,y):
    run(['xdotool','mousemove',str(round(x)),str(round(y)),'mousedown','1'])
    time.sleep(.04); run(['xdotool','mouseup','1'])
    time.sleep(.25); run(['xdotool','mousemove','640','400'])
def click_fast(x,y):
    run(['xdotool','mousemove',str(round(x)),str(round(y)),'mousedown','1'])
    time.sleep(.04); run(['xdotool','mouseup','1'])

def click_window(wid,x,y):
    ox,oy,_,_=window_geometry(wid)
    click(ox+x,oy+y)

def click_window_fast(wid,x,y):
    ox,oy,_,_=window_geometry(wid)
    click_fast(ox+x,oy+y)

def prime_application_tick(wid):
    # Drag the sidebar divider out and back to its exact original position. SidebarDragMove
    # schedules the real application Tick message used by the validation-only fixture handoff;
    # the net layout is unchanged afterward.
    ox,oy,_,_=window_geometry(wid)
    x=ox+265; y=oy+400
    run(['xdotool','mousemove',str(x),str(y),'mousedown','1'])
    time.sleep(.03)
    run(['xdotool','mousemove',str(x+2),str(y)])
    time.sleep(.05)
    run(['xdotool','mousemove',str(x),str(y),'mouseup','1'])
    time.sleep(.18)

def launch(mode,home):
    kill_binary(); shutil.rmtree(home,ignore_errors=True)
    theme='dark' if mode.startswith('dark-') else 'light'
    fixture=mode[5:] if mode.startswith('dark-') else mode
    write_config(home,theme)
    env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':DISPLAY,'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
    if fixture: env['ASTRACODE_TOAST_FIXTURE']=fixture
    log=open(OUT/f'app-{mode or "baseline"}.log','w')
    proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
    os.environ['DISPLAY']=DISPLAY
    wid=''
    for _ in range(30):
        time.sleep(.2)
        ids=cap(['xdotool','search','--onlyvisible','--name','Astracode']).stdout.strip().splitlines()
        if ids and ids[-1]:
            wid=ids[-1]
            break
    if not wid:
        raise RuntimeError(f'Astracode window did not appear for fixture {mode!r}; see {OUT}/app-{mode or "baseline"}.log')
    # Let the source-extracted 200ms entrance fully settle even on a slow Xvfb frame cadence.
    time.sleep(1.2)
    return proc,wid

def pixdiff(im_a,im_b,x,y):
    a=im_a.getpixel((x,y)); b=im_b.getpixel((x,y))
    return max(abs(a[i]-b[i]) for i in range(3))

def clusters(values):
    out=[]
    for v in values:
        if not out or v>out[-1][-1]+1: out.append([v])
        else: out[-1].append(v)
    return out

def choose_span(base_path,img_path,axis,fixed,start,end,near):
    ia=Image.open(base_path).convert('RGB'); ib=Image.open(img_path).convert('RGB')
    vals=[]
    limit_w,limit_h=ib.size
    for v in range(max(0,start),min(limit_w if axis=='x' else limit_h,end)):
        d=pixdiff(ia,ib,v,fixed) if axis=='x' else pixdiff(ia,ib,fixed,v)
        if d>1: vals.append(v)
    cs=clusters(vals)
    if not cs: return None
    # Isolated fixtures leave no unrelated changes inside the narrow scan window. Use the union
    # of all diff clusters because translucent fills expose text/button edges as holes inside the
    # toast even though the composited card itself is continuous.
    return {'x' if axis=='x' else 'y':cs[0][0],'w' if axis=='x' else 'h':cs[-1][-1]-cs[0][0]+1,'end':cs[-1][-1],'clusters':len(cs)}

def measure_edge(base_path,img_path,axis,fixed,expected):
    ia=Image.open(base_path).convert('RGB'); ib=Image.open(img_path).convert('RGB')
    candidates=[]
    for v in range(max(0,round(expected)-8),round(expected)+9):
        d=pixdiff(ia,ib,v,fixed) if axis=='x' else pixdiff(ia,ib,fixed,v)
        if d>=3: candidates.append((abs(v-expected),-d,v,d))
    if not candidates: return None
    candidates.sort()
    _,_,v,d=candidates[0]
    return {'edge':v,'diff':d}

def measure_root(base,img,e):
    # Shadows deliberately extend beyond the CSS border-box. Measure the strongest edge transition
    # near each upstream edge instead of taking the union of every changed shadow pixel.
    cx=e['x']+e['w']/2; cy=e['y']+e['h']/2
    left=measure_edge(base,img,'x',round(cy),e['x'])
    right=measure_edge(base,img,'x',round(cy),e['x']+e['w']-1)
    top=measure_edge(base,img,'y',round(cx),e['y'])
    bottom=measure_edge(base,img,'y',round(cx),e['y']+e['h']-1)
    if not left or not right or not top or not bottom: return {'count':0,'left':left,'right':right,'top':top,'bottom':bottom}
    x=left['edge']; y=top['edge']; x2=right['edge']; y2=bottom['edge']
    return {'count':1,'x':x,'y':y,'w':x2-x+1,'h':y2-y+1,'left':left,'right':right,'top':top,'bottom':bottom}

def count_dark(path,region,threshold=150):
    im=Image.open(path).convert('RGB'); x0,y0,x1,y1=map(int,region); count=0
    for y in range(y0,y1):
        for x in range(x0,x1):
            if sum(im.getpixel((x,y)))<threshold*3: count+=1
    return count

def count_color(path,region,pred):
    im=Image.open(path).convert('RGB'); x0,y0,x1,y1=map(int,region); count=0
    for y in range(y0,y1):
        for x in range(x0,x1):
            if pred(im.getpixel((x,y))): count+=1
    return count

def min_luminance(path,region):
    im=Image.open(path).convert('RGB'); x0,y0,x1,y1=map(int,region); best=765
    for y in range(y0,y1):
        for x in range(x0,x1):
            best=min(best,sum(im.getpixel((x,y))))
    return best/3.0

def accent_bbox(path,region):
    im=Image.open(path).convert('RGB'); x0,y0,x1,y1=map(int,region); xs=[]; ys=[]
    for y in range(y0,y1):
        for x in range(x0,x1):
            r,g,b=im.getpixel((x,y))
            if 225<=r<=240 and 238<=g<=247 and b>=250 and (b-r)>=14:
                xs.append(x); ys.append(y)
    if not xs: return None
    return {'x':min(xs),'y':min(ys),'x2':max(xs),'y2':max(ys),'count':len(xs)}

def dark_bbox(path,region,threshold=180):
    im=Image.open(path).convert('RGB'); x0,y0,x1,y1=map(int,region); xs=[]; ys=[]
    for y in range(y0,y1):
        for x in range(x0,x1):
            if sum(im.getpixel((x,y)))<threshold*3:
                xs.append(x); ys.append(y)
    if not xs: return None
    return {'x':min(xs),'y':min(ys),'x2':max(xs),'y2':max(ys),'count':len(xs)}

def bbox_close(actual,expected,tol=1):
    if not actual: return False
    return all(abs(actual[k]-expected[k])<=tol for k in ('x','y','x2','y2'))

def count_changed(a,b,region,tol=5):
    ia=Image.open(a).convert('RGB'); ib=Image.open(b).convert('RGB')
    x0,y0,x1,y1=map(int,region); count=0
    for y in range(y0,y1):
        for x in range(x0,x1):
            if pixdiff(ia,ib,x,y)>tol: count+=1
    return count

def check(results,name,cond,detail):
    results.append({'name':name,'ok':bool(cond),'detail':detail})
    print(('ok ' if cond else 'not ok ')+name+' '+json.dumps(detail,ensure_ascii=False))

def geometry_ok(m,e,tol=3.0):
    return m.get('count',0)>0 and abs(m['x']-e['x'])<=tol and abs(m['y']-e['y'])<=tol and abs(m['w']-e['w'])<=tol and abs(m['h']-e['h'])<=tol

results=[]
proc,wid=launch('',BASE_HOME)
base=shot(wid,OUT/'baseline.png')
proc.terminate(); proc.wait(timeout=3)
W,H=Image.open(base).size
check(results,'viewport',(W,H)==(1280,800),{'w':W,'h':H})

expected={
 'info':{'x':(W-536)/2,'y':64,'w':536,'h':68},
 'warning':{'x':(W-536)/2,'y':64,'w':536,'h':68},
 'source-server-update':{'x':W-16-480,'y':64,'w':480,'h':70},
 'update':{'x':16,'y':H-16-57,'w':300,'h':57},
 'success':{'x':(W-536)/2,'y':H-16-68,'w':536,'h':68},
 'progress':{'x':(W-536)/2,'y':H-16-79.14,'w':536,'h':79.14},
}
shots={}; measurements={}
for mode,e in expected.items():
    proc,wid=launch(mode,OUT/f'home-{mode}')
    path=shot(wid,OUT/f'{mode}.png')
    shots[mode]=path
    m=measure_root(base,path,e)
    measurements[mode]=m
    check(results,f'{mode} root geometry',geometry_ok(m,e),{'measured':m,'expected':e})
    pad=8; x0=max(0,round(e['x'])-pad); y0=max(0,round(e['y'])-pad); x1=min(W,round(e['x']+e['w'])+pad); y1=min(H,round(e['y']+e['h'])+pad)
    Image.open(path).crop((x0,y0,x1,y1)).save(OUT/f'{mode}-crop.png')

    if mode=='info':
        # The native vector Lucide icon, title text, and close glyph occupy the extracted 16/48/510px grid.
        icon_ink=count_dark(path,(e['x']+17,e['y']+26,e['x']+33,e['y']+42),170)
        title_ink=count_dark(path,(e['x']+49,e['y']+13,e['x']+150,e['y']+33),150)
        close_ink=count_dark(path,(e['x']+499,e['y']+28,e['x']+514,e['y']+43),170)
        check(results,'info icon text and close positions',icon_ink>8 and title_ink>8 and close_ink>2,{'iconInk':icon_ink,'titleInk':title_ink,'closeInk':close_ink})
        title_bbox=dark_bbox(path,(410,75,540,99),180)
        body_bbox=dark_bbox(path,(410,95,740,125),180)
        action_bbox=dark_bbox(path,(779,88,851,103),180)
        underline_row=count_dark(path,(779,104,851,105),180)
        title_min=min_luminance(path,(421,77,523,97))
        body_min=min_luminance(path,(421,99,721,119))
        action_exact=bbox_close(action_bbox,{'x':779,'y':91,'x2':850,'y2':102})
        text_exact=bbox_close(title_bbox,{'x':422,'y':81,'x2':522,'y2':94}) and bbox_close(body_bbox,{'x':421,'y':103,'x2':720,'y2':116}) and action_exact
        color_exact=title_min<30.0 and 85.0<=body_min<=105.0
        surface_lum=sum(Image.open(path).convert('RGB').getpixel((500,66)))/3.0
        surface_exact=250.0<=surface_lum<=253.0
        check(results,'notice text glyph bounds and underline offset are source exact',text_exact and underline_row>50 and color_exact and surface_exact,{'titleBBox':title_bbox,'bodyBBox':body_bbox,'actionBBox':action_bbox,'underlineRowDarkPixels':underline_row,'titleMinLuminance':title_min,'bodyMinLuminance':body_min,'surfaceLuminance':surface_lum,'expectedSurface':'250..253','expectedTitle':{'x':422,'y':81,'x2':522,'y2':94},'expectedBody':{'x':421,'y':103,'x2':720,'y2':116},'expectedAction':{'x':779,'y':91,'x2':850,'y2':102},'expectedBodyCore':'85..105'})
        click_window_fast(wid,e['x']+420,e['y']+34)
        mid=shot(wid,OUT/'during-info-action-exit.png')
        mid_remaining=count_changed(base,mid,(e['x'],e['y'],e['x']+e['w'],e['y']+e['h']))
        time.sleep(.35)
        clip=cap(['/tmp/xcb_clipread']).stdout.strip()
        after=shot(wid,OUT/'after-info-action.png')
        remaining=count_changed(base,after,(e['x'],e['y'],e['x']+e['w'],e['y']+e['h']))
        check(results,'info action copies real workspace path',clip==str(repo),{'clipboard':clip})
        check(results,'info action exit is animated',mid_remaining>300 and mid_remaining!=remaining,{'midChangedPixels':mid_remaining,'finalChangedPixels':remaining})
        check(results,'info action dismisses notice',remaining<300,{'remainingChangedPixels':remaining})
    if mode=='warning':
        warning_orange=count_color(path,(round(e['x']+17),round(e['y']+25),round(e['x']+34),round(e['y']+43)),lambda px: px[0]>150 and 70<=px[1]<=170 and px[2]<80)
        check(results,'warning triangle icon uses extracted warning color',warning_orange>10,{'orangePixels':warning_orange})
    if mode=='success':
        success_icon=count_dark(path,(round(e['x']+17),round(e['y']+25),round(e['x']+34),round(e['y']+43)),170)
        check(results,'success circle-check icon position',success_icon>8,{'iconInk':success_icon})
    if mode=='source-server-update':
        dot=accent_bbox(path,(round(e['x']),round(e['y']),round(e['x']+60),round(e['y']+55)))
        check(results,'source dot ring overflow position is source exact',bbox_close(dot,{'x':797,'y':79,'x2':812,'y2':94}),{'measured':dot,'expected':{'x':797,'y':79,'x2':812,'y2':94}})
        click_window(wid,e['x']+e['w']-22,e['y']+25)
        time.sleep(.35)
        after=shot(wid,OUT/'after-source-close.png')
        remaining=count_changed(base,after,(e['x'],e['y'],e['x']+e['w'],e['y']+e['h']))
        check(results,'source close dismisses toast',remaining<300,{'remainingChangedPixels':remaining})
    if mode=='update':
        exact_region=(23,748,39,764)
        im=Image.open(path).convert('RGB'); accent_count=0
        for yy in range(exact_region[1],exact_region[3]):
            for xx in range(exact_region[0],exact_region[2]):
                rr,gg,bb=im.getpixel((xx,yy))
                if 225<=rr<=240 and 238<=gg<=247 and bb>=250 and (bb-rr)>=14: accent_count+=1
        dot=accent_bbox(path,(20,744,43,768))
        dot_core_min=min_luminance(path,(28,753,34,759))
        dot_core_ok=42.0<=dot_core_min<=75.0
        check(results,'update dot ring overflow position is source exact',accent_count>110 and bbox_close(dot,{'x':23,'y':748,'x2':38,'y2':763}) and dot_core_ok,{'measured':dot,'exactRegionAccentPixels':accent_count,'dotCoreMinLuminance':dot_core_min,'expected':{'x':23,'y':748,'x2':38,'y2':763},'expectedDotCore':'42..75'})
        click_window(wid,e['x']+e['w']-34,e['y']+e['h']/2)
        time.sleep(.35)
        after=shot(wid,OUT/'after-update-action.png')
        remaining=count_changed(base,after,(e['x'],e['y'],e['x']+e['w'],e['y']+e['h']))
        check(results,'update action dismisses toast',remaining<250,{'remainingChangedPixels':remaining})
    if mode=='progress':
        icon_region=(round(e['x']+17),round(e['y']+31),round(e['x']+33),round(e['y']+47))
        spin_a=shot(wid,OUT/'progress-spin-a.png')
        time.sleep(.32)
        spin_b=shot(wid,OUT/'progress-spin-b.png')
        changed=count_changed(spin_a,spin_b,icon_region)
        check(results,'progress loader spins',changed>4,{'changedPixels':changed,'region':icon_region})
        track_y=round(e['y']+39)
        fill_start=count_dark(path,(round(e['x']+50),track_y,round(e['x']+220),track_y+2),150)
        tail_dark=count_dark(path,(round(e['x']+245),track_y,round(e['x']+470),track_y+2),100)
        check(results,'progress indicator width',fill_start>80 and tail_dark<20,{'fillStartDarkPixels':fill_start,'tailVeryDarkPixels':tail_dark,'trackY':track_y})
    proc.terminate(); proc.wait(timeout=3)

# The validation-only progress-update fixture exercises the real UpdateToast patch path:
# duration 0/progress 42% becomes duration 1000/progress 72%, then expires on the restarted timer.
proc,wid=launch('progress-update',OUT/'home-progress-update')
prime_application_tick(wid)
time.sleep(.25)
upshot=shot(wid,OUT/'progress-update-visible.png')
upe={'x':(W-536)/2,'y':H-16-79.14,'w':536,'h':79.14}
track_y=round(upe['y']+39)
updated_fill=count_dark(upshot,(round(upe['x']+230),track_y,round(upe['x']+300),track_y+2),150)
Image.open(upshot).crop((360,690,920,795)).save(OUT/'progress-update-crop.png')
time.sleep(2.6)
upgone=shot(wid,OUT/'progress-update-gone.png')
up_remaining=count_changed(base,upgone,(round(upe['x']),round(upe['y']),round(upe['x']+upe['w']),H))
check(results,'updateToast patches progress and restarts duration timer',updated_fill>30 and up_remaining<300,{'updatedFillDarkPixels':updated_fill,'remainingChangedPixels':up_remaining,'trackY':track_y})
proc.terminate(); proc.wait(timeout=3)

# Default variant is intrinsically sized from the upstream px-4/py-3 text toast.
proc,wid=launch('default',OUT/'home-default')
path=shot(wid,OUT/'default.png')
shots['default']=path
default_expected={'x':541.1015625,'y':64,'w':197.796875,'h':47}
m=measure_root(base,path,default_expected)
measurements['default']=m
width_ok=geometry_ok(m,default_expected,tol=1.0)
check(results,'default intrinsic width and position',width_ok,{'measured':m,'expected':default_expected})
Image.open(path).crop((round(W/2-125),50,round(W/2+125),125)).save(OUT/'default-crop.png')
proc.terminate(); proc.wait(timeout=3)

# Responsive width follows the extracted w-[min(536px,calc(100vw-2rem))] contract.
proc,wid=launch('',OUT/'home-responsive-baseline')
cap(['xdotool','windowsize',wid,'500','800'])
time.sleep(.5)
responsive_base=shot(wid,OUT/'responsive-baseline.png')
proc.terminate(); proc.wait(timeout=3)
proc,wid=launch('info',OUT/'home-responsive')
cap(['xdotool','windowsize',wid,'500','800'])
time.sleep(.5)
rshot=shot(wid,OUT/'responsive-info.png')
responsive_expected={'x':16,'y':64,'w':468,'h':88}
rm=measure_root(responsive_base,rshot,responsive_expected)
check(results,'notice responsive width at 500px viewport',geometry_ok(rm,responsive_expected),{'measured':rm,'expected':responsive_expected})
proc.terminate(); proc.wait(timeout=3)

# The generated token table is theme-driven; verify the dark toast remains readable on real X11.
proc,wid=launch('dark-',OUT/'home-dark-baseline')
dark_base=shot(wid,OUT/'dark-baseline.png')
proc.terminate(); proc.wait(timeout=3)
proc,wid=launch('dark-info',OUT/'home-dark-info')
dshot=shot(wid,OUT/'dark-info.png')
de={'x':(W-536)/2,'y':64,'w':536,'h':68}
dm=measure_root(dark_base,dshot,de)
light_text=0
im=Image.open(dshot).convert('RGB')
for yy in range(round(de['y']+12),round(de['y']+34)):
    for xx in range(round(de['x']+49),round(de['x']+180)):
        r,g,b=im.getpixel((xx,yy))
        if (r+g+b)/3>170: light_text+=1
check(results,'dark notice geometry and light foreground',geometry_ok(dm,de) and light_text>20,{'measured':dm,'lightTextPixels':light_text})
Image.open(dshot).crop((360,52,920,144)).save(OUT/'dark-info-crop.png')
proc.terminate(); proc.wait(timeout=3)

# Trigger the production CopyWorkspacePath message through the real UI channel. It writes the real
# workspace path and creates the production default toast with its upstream 3000ms duration.
proc,wid=launch('auto-copy',OUT/'home-auto-copy')
prime_application_tick(wid)
time.sleep(.45)
auto_visible=shot(wid,OUT/'auto-copy-visible.png')
visible_text=count_dark(auto_visible,(541,64,739,111),120)
time.sleep(3.4)
auto_gone=shot(wid,OUT/'auto-copy-gone.png')
gone_text=count_dark(auto_gone,(541,64,739,111),120)
auto_clip=cap(['/tmp/xcb_clipread']).stdout.strip()
check(results,'production default toast uses real clipboard and auto duration',visible_text>30 and gone_text<10 and auto_clip==str(repo),{'visibleTextPixels':visible_text,'goneTextPixels':gone_text,'clipboard':auto_clip})
proc.terminate(); proc.wait(timeout=3)

# Stacked positions and z-order are real. Simultaneous 536px and 480px top toasts overlap exactly as upstream fixed-position stacks do; verify one distinctive rendered element in each stack rather than treating screenshot creation as success.
proc,wid=launch('all',OUT/'home-all')
allshot=shot(wid,OUT/'all.png')
Image.open(allshot).crop((350,45,1270,145)).save(OUT/'all-top-crop.png')
info_icon_ink=count_dark(allshot,(389,90,406,107),170)
source_dot=accent_bbox(allshot,(792,74,818,100))
update_dot=accent_bbox(allshot,(20,744,43,768))
progress_icon_ink=count_dark(allshot,(389,735,406,752),170)
progress_track_dark=count_dark(allshot,(421,743,610,747),150)
all_positions_ok=(info_icon_ink>8 and bbox_close(source_dot,{'x':797,'y':79,'x2':812,'y2':94}) and bbox_close(update_dot,{'x':23,'y':748,'x2':38,'y2':763}) and progress_icon_ink>4 and progress_track_dark>30)
check(results,'all fixture renders four simultaneous stacks',all_positions_ok,{'infoIconInk':info_icon_ink,'sourceDot':source_dot,'updateDot':update_dot,'progressIconInk':progress_icon_ink,'progressTrackDarkPixels':progress_track_dark})
proc.terminate(); proc.wait(timeout=3)
kill_binary()
(OUT/'probe-results.json').write_text(json.dumps({'results':results,'measurements':measurements,'viewport':{'w':W,'h':H}},indent=2))
passed=sum(1 for r in results if r['ok'])
print(f'toast probe: {passed}/{len(results)} passed')
print('wrote',OUT/'probe-results.json')
if passed!=len(results): raise SystemExit(1)
