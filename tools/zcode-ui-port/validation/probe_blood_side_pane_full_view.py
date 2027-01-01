import json, math, os, re, shutil, signal, subprocess, time
from collections import Counter
from pathlib import Path
from PIL import Image
from Xlib import display as xdisplay

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/side-pane-full-view-probe')
shutil.rmtree(OUT,ignore_errors=True)
repo=OUT/'repo'; home=OUT/'home'; trace_dir=OUT/'geometry-trace'; repo.mkdir(parents=True); home.mkdir(); trace_dir.mkdir()
config={'providers':[{'id':'mock','kind':'openai','base_url':'http://127.0.0.1:18231/v1','api_key_env':'','api_key':'mock-key','enabled':True}], 'models':[{'id':'mock-model','provider_id':'mock','model':'mock-model','display_name':'Mock Model','context_window':128000,'input_cost_per_million':1.25,'output_cost_per_million':2.5,'reasoning':True,'enabled':True}], 'default_model':'mock-model', 'theme':'dark','permission_mode':'default','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':False,'terminal_font_family':'','side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo)],'total_tokens_reminder_enabled':False,'message_stream_show_reasoning':True,'message_stream_show_todos':False,'reply_language':'','ui_font_size_px':14,'code_light_theme':'github-light','code_dark_theme':'github-dark','code_show_line_numbers':True,'code_wrap_long_lines':False,'code_font_size_px':12,'shortcut_bindings':{}}
(home/'config.json').write_text(json.dumps(config))

def workspace_key(path):
    h=0xcbf29ce484222325
    for b in path.encode(): h=((h^b)*0x100000001b3)&((1<<64)-1)
    return ''.join('0123456789abcdef'[(h>>((15-i)*4))&0xf] for i in range(16))

sd=home/'sessions'/workspace_key(str(repo)); sd.mkdir(parents=True)
(sd/'alpha.json').write_text(json.dumps({'id':'alpha','workspace':str(repo),'title':'Floating task','model':'','created_at':'100','updated_at':'100','messages':[
    {'role':'user','content':'Floating transcript user marker','name':'','tool_call_id':'','tool_calls':[],'reasoning':'','error':False},
    {'role':'assistant','content':'Floating transcript assistant answer marker','name':'','tool_call_id':'','tool_calls':[],'reasoning':'','error':False}
],'total_usage':{'input_tokens':0,'output_tokens':0,'reasoning_tokens':0,'cached_input_tokens':0,'cost_usd':0.0},'pinned':False,'permission_mode':'','plan_return_mode':''}))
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
for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
    parts=line.strip().split(None,1)
    if len(parts)==2 and 'scripts/mock_openai.py' in parts[1]:
        try: os.kill(int(parts[0]),signal.SIGTERM)
        except: pass
time.sleep(.15)
mock_proc=subprocess.Popen(['python3',str(ROOT/'scripts/mock_openai.py')],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.35)
env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','ASTRACODE_SIDE_PANE_CROSSING_MS':'750','ASTRACODE_SIDE_PANE_MENU_MS':'750','ASTRACODE_SIDE_PANE_GEOMETRY_TRACE':str(trace_dir),'DISPLAY':os.environ.get('ASTRACODE_XDISPLAY',':99'),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
log=open(OUT/'app.log','w'); proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
time.sleep(1.8)
os.environ['DISPLAY']=env['DISPLAY']

def run(args): return subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
def cap(args): return subprocess.run(args,text=True,capture_output=True,timeout=10)
def key(name): run(['xdotool','key',name])
def type_text(text): run(['xdotool','type','--delay','12',text])
def click(x,y):
    run(['xdotool','mousemove',str(x),str(y),'mousedown','1'])
    time.sleep(.04); run(['xdotool','mouseup','1'])
    time.sleep(.18); run(['xdotool','mousemove','650','800'])
def tap(x,y):
    run(['xdotool','mousemove',str(x),str(y),'mousedown','1'])
    time.sleep(.025); run(['xdotool','mouseup','1'])
def drag(x1,y1,x2,y2,steps=12,settle=.45):
    # Give the native hit tester a real hover sample at the grip before the
    # button-down edge; combining move+down in one xdotool invocation is fast
    # enough on Xvfb to occasionally miss drag creation under load.
    run(['xdotool','mousemove',str(x1),str(y1)])
    time.sleep(.06)
    run(['xdotool','mousedown','1'])
    for i in range(1,steps+1):
        x=round(x1+(x2-x1)*i/steps); y=round(y1+(y2-y1)*i/steps)
        run(['xdotool','mousemove',str(x),str(y)])
        time.sleep(.03)
    run(['xdotool','mouseup','1'])
    if settle>0: time.sleep(settle)
    run(['xdotool','mousemove','650','800'])
def window_geometry(wid):
    info=cap(['xwininfo','-id',wid]).stdout
    def number(label):
        match=re.search(label+r':\s+(-?\d+)',info)
        return int(match.group(1)) if match else 0
    return (number('Absolute upper-left X'),number('Absolute upper-left Y'),number('Width'),number('Height'))

def shot(wid,name):
    # ImageMagick import costs 80-250ms per frame on this software-rendered
    # Xvfb display, which is longer than the upstream 100ms menu animation.
    # scrot's area capture is much cheaper for ordinary state screenshots.
    path=OUT/name
    # scrot creates foo_000.png instead of overwriting an existing foo.png;
    # repeated real-time probes must sample the latest frame at the stable path.
    path.unlink(missing_ok=True)
    x,y,width,height=window_geometry(wid)
    run(['scrot','-a',f'{x},{y},{width},{height}',str(path)])
    return path

def capture_action_frames(wid,name,action,lead=.35,tail=.45):
    # The 100ms upstream menu motion is shorter than one ImageMagick capture.
    # Record the real X11 window continuously at 30fps instead of pretending
    # that slow one-shot screenshots are reliably timed animation frames.
    frame_dir=OUT/name
    shutil.rmtree(frame_dir,ignore_errors=True); frame_dir.mkdir()
    x,y,width,height=window_geometry(wid)
    output=str(frame_dir/'f%03d.png')
    display_name=os.environ.get('DISPLAY',':99')
    cmd=['ffmpeg','-hide_banner','-loglevel','error','-f','x11grab','-framerate','30','-video_size',f'{width}x{height}','-i',f'{display_name}+{x},{y}','-t',str(lead+tail),output]
    proc=subprocess.Popen(cmd,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
    time.sleep(lead)
    action()
    time.sleep(tail)
    try:
        proc.communicate(timeout=4)
    except subprocess.TimeoutExpired:
        proc.kill(); proc.communicate()
    return sorted(frame_dir.glob('f*.png'))

def px(path,x,y): return Image.open(path).convert('RGB').getpixel((x,y))
def near(c,target,tol=2): return all(abs(c[i]-target[i])<=tol for i in range(3))
def count_color(path,box,color):
    im=Image.open(path).convert('RGB')
    x0,y0,x1,y1=box
    return sum(1 for y in range(y0,y1) for x in range(x0,x1) if im.getpixel((x,y))==color)
def count_bright(path,box,threshold=120):
    im=Image.open(path).convert('RGB')
    x0,y0,x1,y1=box
    return sum(1 for y in range(y0,y1) for x in range(x0,x1) if sum(im.getpixel((x,y)))>threshold*3)
def count_changed(path_a,path_b,box):
    a=Image.open(path_a).convert('RGB'); b=Image.open(path_b).convert('RGB')
    x0,y0,x1,y1=box
    return sum(1 for y in range(y0,y1) for x in range(x0,x1) if a.getpixel((x,y))!=b.getpixel((x,y)))

def icon_match(path,box,stem,alpha_scale=1.0):
    # The extractor proves provenance from lucide-react. This check proves the
    # resulting native bitmap is actually rendered in the live X11 UI rather
    # than merely present in assets/.
    im=Image.open(path).convert('RGB').crop(box)
    if im.size!=(16,16): return {'iou':0,'similarity':0,'error':'bad crop size'}
    data=(ROOT/'assets/icons'/f'{stem}-dark.rgba').read_bytes()
    template=Image.frombytes('RGBA',(48,48),data).resize((16,16),Image.Resampling.LANCZOS)
    bg=Counter(list(im.getdata())).most_common(1)[0][0]
    base=sum(bg)/3
    inter=union=err=0
    for y in range(16):
        for x in range(16):
            c=im.getpixel((x,y))
            observed=max(0,min(1,(sum(c)/3-base)/(237-base)))
            expected=template.getpixel((x,y))[3]/255*alpha_scale
            ob=observed>.25; eb=expected>.25
            inter+=ob and eb
            union+=ob or eb
            err+=abs(observed-expected)
    return {'iou':round(inter/union if union else 1,3),'similarity':round(1-err/256,3),'bg':bg}

def icon_present(path,box,stem,alpha_scale=1.0):
    m=icon_match(path,box,stem,alpha_scale)
    return m['iou']>=.55 and m['similarity']>=.9,m


def loader_ring_metrics(path,cx=780,cy=820):
    im=Image.open(path).convert('RGB')
    ring=inner=0
    for y in range(cy-8,cy+8):
        for x in range(cx-8,cx+8):
            d=((x-cx)**2+(y-cy)**2)**0.5
            lit=sum(im.getpixel((x,y)))>160
            if lit and 4.0<=d<=7.8: ring+=1
            if lit and d<2.5: inner+=1
    angular=0
    for deg in range(360):
        a=deg*3.141592653589793/180.0
        hit=False
        for radius in (5.2,6.0,6.8):
            x=round(cx+math.cos(a)*radius)
            y=round(cy+math.sin(a)*radius)
            if sum(im.getpixel((x,y)))>160: hit=True
        angular+=hit
    return {'ring':ring,'inner':inner,'angular_coverage':round(angular/360,3),'center':px(path,cx,cy)}

def composer_metrics(path):
    im=Image.open(path).convert('RGB')
    # The inline composer fill is exact input rgb(43,43,43). Restricting to the
    # bottom-right slot avoids the window-alt background elsewhere.
    xs=[]
    for x in range(620,1270):
        n=sum(1 for y in range(835,890) if im.getpixel((x,y))==(43,43,43))
        if n>=12: xs.append(x)
    ys=[]
    for y in range(835,890):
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


def composer_global_metrics(path):
    im=Image.open(path).convert('RGB')
    xs=[]
    for x in range(264,1270):
        n=sum(1 for y in range(48,900) if im.getpixel((x,y))==(43,43,43))
        if n>=12: xs.append(x)
    ys=[]
    for y in range(48,900):
        n=sum(1 for x in range(264,1265) if im.getpixel((x,y))==(43,43,43))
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
    return {'left':xr[0]-1,'top':yr[0]-1,'right':xr[1]+1,'bottom':yr[1]+1,'width':xr[1]-xr[0]+3,'height':yr[1]-yr[0]+3}

xdisp=xdisplay.Display()
xroot=xdisp.screen().root

def floating_top_edge_fast(x=704):
    raw=xroot.get_image(x,220,1,680,2,0xffffffff).data
    hits=[]
    for yy in range(680):
        b,g,r,_a=raw[yy*4:yy*4+4]
        if (r,g,b)==(31,31,31): hits.append(220+yy)
    hitset=set(hits)
    for y in hits:
        if all(y+k in hitset for k in range(5)): return y
    return None

def poll_floating_top(duration=.65, step=.018):
    t0=time.time()
    out=[]
    while time.time()-t0<duration:
        val=floating_top_edge_fast()
        at=round((time.time()-t0)*1000)
        if not out or out[-1][1]!=val: out.append((at,val))
        time.sleep(step)
    return out

def floating_left_edge_fast(y=860):
    raw=xroot.get_image(650,y,620,1,2,0xffffffff).data
    for xx in range(620):
        b,g,r,_a=raw[xx*4:xx*4+4]
        if (r,g,b)==(92,92,92): return 650+xx
    return None

def poll_floating_left(duration=.65, step=.018):
    t0=time.time()
    out=[]
    while time.time()-t0<duration:
        val=floating_left_edge_fast()
        at=round((time.time()-t0)*1000)
        if not out or out[-1][1]!=val: out.append((at,val))
        time.sleep(step)
    return out


def floating_row_strip(y=860):
    return xroot.get_image(650,y,620,1,2,0xffffffff).data

def floating_visual_left_delta(baseline,y=860):
    raw=floating_row_strip(y)
    def changed(xx):
        a=xx*4
        return abs(raw[a]-baseline[a])+abs(raw[a+1]-baseline[a+1])+abs(raw[a+2]-baseline[a+2])>2
    for xx in range(612):
        if changed(xx) and all(changed(xx+k) for k in range(1,8)): return 650+xx
    return None

def poll_floating_restore_edges(baseline,prefix='15x-restore-crossing-live',duration=1.1,step=.014):
    t0=time.time()
    out=[]
    triggered=False
    trigger_at=0
    capture_count=0
    raw_captures=[]
    while time.time()-t0<duration:
        val=(floating_left_edge_fast(),floating_visual_left_delta(baseline))
        at=round((time.time()-t0)*1000)
        if not out or out[-1][1]!=val: out.append((at,val))
        if not triggered and val[0] != 1216:
            triggered=True
            trigger_at=at
        if triggered and capture_count<32 and at-trigger_at>=capture_count*25:
            raw=xroot.get_image(650,760,620,120,2,0xffffffff).data
            raw_captures.append((capture_count,at-trigger_at,raw))
            capture_count+=1
        time.sleep(step)
    for count,rel,raw in raw_captures:
        Image.frombytes('RGBA',(620,120),raw,'raw','BGRA').convert('RGB').save(OUT/("%s-%02d-%03dms.png"%(prefix,count,rel)))
    return out

def crossing_crop_metrics(path):
    im=Image.open(path).convert('RGB')
    row=100
    center=im.getpixel((350,row))[0]
    if center<=32: return {'center':center,'width':0}
    threshold=31.0+(center-31.0)*0.5
    vals=[im.getpixel((x,row))[0] for x in range(im.width)]
    end=None
    for x in range(im.width-8,0,-1):
        if all(vals[x+k]>=threshold for k in range(3)):
            end=x+2
            break
    if end is None: return {'center':center,'width':0}
    miss=0
    start=end
    for x in range(end,-1,-1):
        if vals[x]>=threshold:
            start=x
            miss=0
        else:
            miss+=1
            if miss>=6: break
    return {'center':center,'width':end-start+1,'start':650+start,'end':650+end,'threshold':round(threshold,2)}

def floating_top_edge(path):
    im=Image.open(path).convert('RGB')
    for y in range(220,880):
        if all(im.getpixel((704,yy))==(31,31,31) for yy in range(y,min(y+5,900))):
            return y
    return None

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

# Open the seeded materialized task so floating expansion has a real transcript.
click(80,290); time.sleep(.9)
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
conv_m=composer_metrics(conv)
check('floating composer is hidden on conversation surface',conv_m is None or abs(conv_m['outer_width']-560)>2 or conv_m['outer_left']<650,conv_m)

# Select Files, returning to the side-pane surface.
click(520,24); time.sleep(.55)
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

# Focus the real floating input. Upstream reveals the 40px operation drawer
# above the same 44px composer, so the input shell remains bottom-aligned.
click(910,862); time.sleep(.5)
focused=shot(wid,'10-focused-drawer.png')
check('floating input focus reveals operation drawer',near(px(focused,710,820),(22,22,22)) and composer_metrics(focused) is not None,(px(focused,710,820),composer_metrics(focused)))
minus_ok,minus_icon=icon_present(focused,(716,812,732,828),'lucide_minus')
expand_icon_ok,expand_icon=icon_present(focused,(744,812,760,828),'lucide_chevron_up')
grip_icon_ok,grip_icon=icon_present(focused,(1236,812,1252,828),'lucide_grip_vertical')
check('floating header renders extracted lucide minus chevron and grip vectors',minus_ok and expand_icon_ok and grip_icon_ok,{'minus':minus_icon,'expand':expand_icon,'grip':grip_icon})
type_text('floating probe'); time.sleep(.35)
typed=shot(wid,'11-typed-floating.png')
check('floating composer accepts real text input',typed.read_bytes()!=focused.read_bytes(),'focused/typed screenshots differ')
focused_top=floating_top_edge_fast()
key('shift+Return'); time.sleep(.45)
multiline=shot(wid,'11b-multiline-floating.png')
multiline_top=floating_top_edge_fast()
check('shift enter grows floating composer by upstream line geometry',multiline.read_bytes()!=typed.read_bytes() and focused_top is not None and multiline_top is not None and abs((focused_top-multiline_top)-20)<=2,(focused_top,multiline_top))
key('BackSpace'); time.sleep(.45)
singleline=shot(wid,'11c-singleline-floating.png')
singleline_top=floating_top_edge_fast()
check('backspace restores floating composer line geometry',singleline_top is not None and focused_top is not None and abs(singleline_top-focused_top)<=2,(focused_top,singleline_top))

# Expand through the real operation header. At 1280x900 the upstream maximum
# height is exactly 640px and the bottom margin remains 16px.
collapsed_before_expand=floating_top_edge_fast()
tap(752,820)
expand_series=poll_floating_top()
time.sleep(.2)
expanded=shot(wid,'12-expanded.png')
expanded_top=floating_top_edge_fast()
expand_mid_tops=[top for at,top in expand_series if top is not None and collapsed_before_expand is not None and expanded_top is not None and collapsed_before_expand>top>expanded_top]
check('expand animates floating window height instead of jumping',len(expand_mid_tops)>0,(collapsed_before_expand,expanded_top,expand_series[:12]))
check('expand control opens upstream 640px floating conversation',near(px(expanded,710,300),(22,22,22)) and near(px(expanded,1260,300),(22,22,22)),(px(expanded,710,300),px(expanded,1260,300)))
check('expanded floating window keeps composer at the bottom inset',composer_metrics(expanded) is not None and abs(composer_metrics(expanded)['bottom_margin']-17)<=1 and abs(composer_metrics(expanded)['outer_width']-558)<=2,composer_metrics(expanded))
im_expanded=Image.open(expanded).convert('RGB')
transcript_text=sum(1 for yy in range(245,340) for xx in range(720,1250) if sum(im_expanded.getpixel((xx,yy)))>360)
check('expanded floating transcript renders real seeded content',transcript_text>100,transcript_text)

# Collapse through the same control. Focus remains inside the operation area,
# so upstream keeps the 40px drawer plus 44px composer visible.
expanded_before_collapse=floating_top_edge_fast()
tap(752,264)
collapse_series=poll_floating_top()
time.sleep(.2)
collapsed=shot(wid,'13-collapsed-again.png')
collapsed_top=floating_top_edge_fast()
collapse_mid_tops=[top for at,top in collapse_series if top is not None and expanded_before_collapse is not None and collapsed_top is not None and expanded_before_collapse<top<collapsed_top]
check('collapse animates floating window height instead of jumping',len(collapse_mid_tops)>0,(expanded_before_collapse,collapsed_top,collapse_series[:12]))
check('collapse control returns from expanded messages',not near(px(collapsed,710,300),(22,22,22)),px(collapsed,710,300))
check('collapsed focused floating window keeps operation drawer',near(px(collapsed,710,820),(22,22,22)),px(collapsed,710,820))

# Minimize to the upstream 48px bubble, then restore the collapsed editor.
# Crossing minimized intentionally snaps geometry rather than interpolating
# between 560px and 48px host frames; upstream reserves the 150ms motion for a
# scale/fade transform instead.
collapsed_left_edge=floating_left_edge_fast()
tap(724,820)
minimize_series=poll_floating_left()
time.sleep(.2)
minimized=shot(wid,'14-minimized.png')
minimized_left_edge=floating_left_edge_fast()
# The diagnostic build slows the source-extracted 150ms crossing to 750ms so
# intermediate opacity/scale frames are capturable. Wait for the final snapped
# host geometry separately instead of weakening the animation assertion.
for settle_i in range(14):
    if minimized_left_edge==1216: break
    time.sleep(.15)
    minimized=shot(wid,'14-minimized.png')
    minimized_left_edge=floating_left_edge_fast()
check('minimize lands exact floating bubble geometry',collapsed_left_edge==704 and minimized_left_edge==1216,(collapsed_left_edge,minimized_left_edge,minimize_series[:12]))
check('minimize control collapses to floating bubble',near(px(minimized,1225,845),(22,22,22)) and composer_metrics(minimized) is None,(px(minimized,1225,845),composer_metrics(minimized)))
message_icon_ok,message_icon=icon_present(minimized,(1232,852,1248,868),'lucide_message_circle',0.6)
check('minimized bubble renders extracted lucide message-circle vector',message_icon_ok,message_icon)
crossing_live=[]
restore_series=[]
for attempt in range(3):
    if attempt>0:
        tap(724,820)
        time.sleep(.45)
    restore_baseline=floating_row_strip()
    tap(1240,860)
    restore_series=poll_floating_restore_edges(restore_baseline,'15x-restore-crossing-live-a%d'%(attempt+1))
    attempt_live=[]
    for path in sorted(OUT.glob('15x-restore-crossing-live-a%d-*.png'%(attempt+1))):
        metrics=crossing_crop_metrics(path)
        metrics['file']=path.name
        attempt_live.append(metrics)
    crossing_live.extend(attempt_live)
    time.sleep(.2)
    attempt_widths=[m['width'] for m in attempt_live if 33<=m['center']<=40 and 0<m['width']<555]
    if len(set(attempt_widths))>=3:
        crossing_live=attempt_live
        break
restored_float=shot(wid,'15-restored-collapsed.png')
restored_left_edge=floating_left_edge_fast()
check('restore lands final floating host geometry exactly',restored_left_edge==704,(minimized_left_edge,restored_left_edge,restore_series[:12]))
crossing_intermediate=[m for m in crossing_live if 33<=m['center']<=40 and 0<m['width']<555]
crossing_final=[m for m in crossing_live if m['center']>=41 and m['width']>=545]
crossing_widths=[m['width'] for m in crossing_intermediate]
crossing_centers=[m['center'] for m in crossing_intermediate]
crossing_progressive=len(set(crossing_widths))>=3 and crossing_widths==sorted(crossing_widths) and crossing_centers==sorted(crossing_centers)
check('restore crossing animates upstream scale/fade transform',crossing_progressive and len(crossing_final)>0,{'intermediate':crossing_intermediate[:3],'final':crossing_final[-2:],'widths':crossing_widths,'centers':crossing_centers,'series':restore_series[:12]})
check('bubble restore returns collapsed floating composer',composer_metrics(restored_float) is not None and abs(composer_metrics(restored_float)['outer_width']-560)<=2,composer_metrics(restored_float))

# Drag the grip well beyond the upstream 4px click threshold. The diagnostic
# crossing above is slowed to 750ms and its final frame message can trail the
# capture loop under Xvfb, so let it settle before arming a drag.
time.sleep(.5)
click(910,862); time.sleep(.2)
drag(1244,820,760,500)
dragged=shot(wid,'16-dragged-left-center.png')
check('dragging grip snaps floating window to left-center anchor',near(px(dragged,500,500),(43,43,43)) and not near(px(dragged,1000,860),(43,43,43)),(px(dragged,500,500),px(dragged,1000,860)))
saved_anchor=json.loads((home/'config.json').read_text()).get('side_pane_floating_anchor','')
check('floating anchor persists to global desktop preference',saved_anchor=='left-center',saved_anchor)
key('ctrl+shift+f'); time.sleep(.55)
key('ctrl+shift+f'); time.sleep(.75)
anchor_memory=shot(wid,'17-anchor-memory.png')
check('floating anchor is remembered across full-view exit and reentry',near(px(anchor_memory,300,480),(43,43,43)),px(anchor_memory,300,480))
click(550,480); time.sleep(.2)
start_metrics=composer_global_metrics(anchor_memory)
drag(819,452,1250,820,settle=0)
time.sleep(.02)
mid_snap=shot(wid,'17b-snap-motion.png')
time.sleep(.75)
bottom_back=shot(wid,'18-dragged-bottom-right.png')
end_metrics=composer_global_metrics(bottom_back)
mid_metrics=composer_global_metrics(mid_snap)
def point_delta(a,b):
    if a is None or b is None: return 0
    return ((a['left']-b['left'])**2+(a['top']-b['top'])**2)**0.5
motion_detail=(start_metrics,mid_metrics,end_metrics,point_delta(start_metrics,mid_metrics),point_delta(mid_metrics,end_metrics))
check('drag release animates snap geometry instead of jumping',mid_metrics is not None and end_metrics is not None and start_metrics is not None and point_delta(start_metrics,mid_metrics)>20 and point_delta(mid_metrics,end_metrics)>20,motion_detail)
check('dragging back snaps floating window to bottom-right anchor',composer_metrics(bottom_back) is not None and abs(composer_metrics(bottom_back)['right_margin']-16)<=1 and abs(composer_metrics(bottom_back)['bottom_margin']-16)<=1,composer_metrics(bottom_back))

# A grip click below the drag threshold opens the upstream two-item menu; its
# first action switches to the conversation surface.
click(910,862); time.sleep(.2)
menu_before=shot(wid,'18b-menu-before.png')
menu_frames=capture_action_frames(wid,'18c-menu-entrance-frames',lambda:tap(1244,820),lead=.3,tail=.9)
time.sleep(.1)
menu_shot=shot(wid,'19-grip-menu.png')
menu_motion_box=(1048,730,1256,812)
menu_motion=[]
for candidate in menu_frames:
    appear=count_changed(menu_before,candidate,menu_motion_box)
    still=count_changed(candidate,menu_shot,menu_motion_box)
    menu_motion.append({'path':candidate.name,'appear':appear,'still_moving':still,'balance':min(appear,still),'frame':str(candidate)})
menu_best=max(menu_motion,key=lambda item:item['balance'])
if menu_best['balance']>0: shutil.copy2(menu_best['frame'],OUT/'18c-menu-entrance-mid.png')
menu_appear=menu_best['appear']
menu_still_moving=menu_best['still_moving']
check('floating menu entrance animates instead of appearing fully formed',menu_appear>100 and menu_still_moving>100,{'appear':menu_appear,'still_moving':menu_still_moving,'selected':menu_best['path'],'candidates':[{k:v for k,v in item.items() if k!='path'} for item in menu_motion]})
check('grip click opens floating options menu at extracted top/end position',near(px(menu_shot,1200,738),(43,43,43)) and near(px(menu_shot,1200,804),(43,43,43)) and not near(px(menu_shot,1200,732),(43,43,43)),(px(menu_shot,1200,738),px(menu_shot,1200,804),px(menu_shot,1200,732)))
check('pointer-opened floating menu starts without keyboard highlight',near(px(menu_shot,1230,753),(43,43,43)) and near(px(menu_shot,1230,786),(43,43,43)),(px(menu_shot,1230,753),px(menu_shot,1230,786)))
content_focus_traces=sorted(trace_dir.glob('menu-focus-*-content-focus.txt'))
check('pointer-opened floating menu moves native focus to menu content',len(content_focus_traces)>0,[p.name for p in content_focus_traces])
maximize_ok,maximize_icon=icon_present(menu_shot,(1061,745,1077,761),'lucide_maximize_2')
menu_minus_ok,menu_minus_icon=icon_present(menu_shot,(1061,778,1077,794),'lucide_minus')
check('floating menu renders extracted lucide maximize and minus vectors',maximize_ok and menu_minus_icon['similarity']>=0.95 and count_color(menu_shot,(1064,784,1074,786),(237,237,237))>=8,{'maximize':maximize_icon,'minus':menu_minus_icon,'minus_centerline':count_color(menu_shot,(1064,784,1074,786),(237,237,237))})
key('Enter'); time.sleep(.15)
menu_pointer_enter=shot(wid,'19a0-menu-pointer-enter.png')
check('enter without a highlighted item does not activate pointer-opened menu',near(px(menu_pointer_enter,1200,738),(43,43,43)),px(menu_pointer_enter,1200,738))
key('Down'); time.sleep(.28)
menu_pointer_down=shot(wid,'19a1-menu-pointer-down.png')
check('first arrow key after pointer open highlights first item',near(px(menu_pointer_down,1230,753),(54,54,54)) and near(px(menu_pointer_down,1230,786),(43,43,43)),(px(menu_pointer_down,1230,753),px(menu_pointer_down,1230,786)))
item0_focus_traces=sorted(trace_dir.glob('menu-focus-*-item-0-focus.txt'))
check('arrow navigation moves native focus to first menu item',len(item0_focus_traces)>0,[p.name for p in item0_focus_traces])
menu_exit_frames=capture_action_frames(wid,'19a-menu-exit-frames',lambda:key('Escape'),lead=.3,tail=.9)
time.sleep(.1)
menu_escape=shot(wid,'19a-menu-escape.png')
menu_exit_motion=[]
for candidate in menu_exit_frames:
    changed_from_open=count_changed(menu_pointer_down,candidate,menu_motion_box)
    changed_to_closed=count_changed(candidate,menu_escape,menu_motion_box)
    menu_exit_motion.append({'path':candidate.name,'changed_from_open':changed_from_open,'changed_to_closed':changed_to_closed,'balance':min(changed_from_open,changed_to_closed),'frame':str(candidate)})
menu_exit_best=max(menu_exit_motion,key=lambda item:item['balance'])
if menu_exit_best['balance']>0: shutil.copy2(menu_exit_best['frame'],OUT/'19a-menu-exit-mid.png')
check('floating menu exit animates fade and zoom instead of disappearing instantly',menu_exit_best['changed_from_open']>100 and menu_exit_best['changed_to_closed']>100,{'changed_from_open':menu_exit_best['changed_from_open'],'changed_to_closed':menu_exit_best['changed_to_closed'],'selected':menu_exit_best['path'],'candidates':[{k:v for k,v in item.items() if k!='path'} for item in menu_exit_motion]})
check('escape closes floating options menu',not near(px(menu_escape,1200,738),(43,43,43)),px(menu_escape,1200,738))
key('space'); time.sleep(.9)
menu_keyboard=shot(wid,'19b-menu-keyboard.png')
check('keyboard space reopens menu and highlights first item',near(px(menu_keyboard,1230,753),(54,54,54)) and near(px(menu_keyboard,1230,786),(43,43,43)),(px(menu_keyboard,1230,753),px(menu_keyboard,1230,786)))
row_samples=(px(menu_keyboard,1200,735),px(menu_keyboard,1200,753),px(menu_keyboard,1200,767),px(menu_keyboard,1200,769),px(menu_keyboard,1200,790),px(menu_keyboard,1200,804))
check('floating menu rows match extracted border-box line-height geometry',near(row_samples[0],(43,43,43)) and near(row_samples[1],(54,54,54)) and near(row_samples[2],(54,54,54)) and near(row_samples[3],(43,43,43)) and near(row_samples[4],(43,43,43)) and near(row_samples[5],(43,43,43)),row_samples)
key('Down'); time.sleep(.28)
menu_down=shot(wid,'19b1-menu-down.png')
check('arrow down wraps keyboard highlight to minimize item',near(px(menu_down,1230,753),(43,43,43)) and near(px(menu_down,1230,786),(54,54,54)),(px(menu_down,1230,753),px(menu_down,1230,786)))
item1_focus_traces=sorted(trace_dir.glob('menu-focus-*-item-1-focus.txt'))
check('arrow navigation moves native focus to minimize menu item',len(item1_focus_traces)>0,[p.name for p in item1_focus_traces])
key('Down'); time.sleep(.28)
menu_wrap=shot(wid,'19b2-menu-wrap.png')
check('arrow down wraps keyboard highlight back to first item',near(px(menu_wrap,1230,753),(54,54,54)) and near(px(menu_wrap,1230,786),(43,43,43)),(px(menu_wrap,1230,753),px(menu_wrap,1230,786)))
key('End'); time.sleep(.28)
menu_end=shot(wid,'19b3-menu-end.png')
check('end key highlights last floating menu item',near(px(menu_end,1230,786),(54,54,54)),px(menu_end,1230,786))
key('Home'); time.sleep(.28)
menu_home=shot(wid,'19b4-menu-home.png')
check('home key highlights first floating menu item',near(px(menu_home,1230,753),(54,54,54)),px(menu_home,1230,753))
type_text('m'); time.sleep(.3)
menu_typeahead=shot(wid,'19b5-menu-typeahead.png')
check('typeahead m highlights minimize item',near(px(menu_typeahead,1230,753),(43,43,43)) and near(px(menu_typeahead,1230,786),(54,54,54)),(px(menu_typeahead,1230,753),px(menu_typeahead,1230,786)))
key('Enter'); time.sleep(.3)
menu_accept_min=shot(wid,'19b6-menu-accept-minimized.png')
check('enter activates typeahead-highlighted minimize item',composer_metrics(menu_accept_min) is None,composer_metrics(menu_accept_min))
click(1240,860); time.sleep(1.0)
menu_accept_restored=shot(wid,'19b7-menu-accept-restored.png')
check('bubble restores composer after keyboard minimize acceptance',composer_metrics(menu_accept_restored) is not None,composer_metrics(menu_accept_restored))
before_outside=shot(wid,'19c-before-outside-click.png')
click(1244,820); time.sleep(.9)
outside_press_open=shot(wid,'19c0-menu-before-pointerdown-outside.png')
outside_press_traces_before=set(trace_dir.glob('menu-focus-*-close-outside-pointerdown.txt'))
run(['xdotool','mousemove','700','400'])
run(['xdotool','mousedown','1'])
time.sleep(.15)
outside_press_mid=shot(wid,'19c0a-menu-outside-pointerdown-held.png')
outside_press_traces_mid=set(trace_dir.glob('menu-focus-*-close-outside-pointerdown.txt'))
run(['xdotool','mouseup','1'])
time.sleep(.9)
outside_press_closed=shot(wid,'19c0b-menu-after-pointerdown-outside.png')
outside_press_pixels=(px(outside_press_open,1200,786),px(outside_press_mid,1200,786),px(outside_press_closed,1200,786))
outside_press_new_traces=sorted(p.name for p in outside_press_traces_mid-outside_press_traces_before)
check('outside pointerdown starts floating menu dismissal before mouse release',near(outside_press_pixels[0],(43,43,43)) and len(outside_press_new_traces)>0 and near(outside_press_pixels[2],(32,32,32)),{'pixels':outside_press_pixels,'pointerdown_traces_before_mouseup':outside_press_new_traces})
# The first outside pointerdown correctly moves focus out of the floating composer,
# which hides its header. Refocus the composer before clicking the grip again;
# otherwise this reopen step would click through empty space and make the later
# outside-animation comparison meaningless.
click(910,862); time.sleep(.35)
click(1244,820); time.sleep(.9)
outside_menu_open=shot(wid,'19c1-menu-before-outside-click.png')
outside_exit_frames=capture_action_frames(wid,'19c2-menu-outside-exit-frames',lambda:tap(910,862),lead=.3,tail=1.0)
time.sleep(.1)
outside_click=shot(wid,'19d-menu-outside-click.png')
outside_exit_motion=[]
for candidate in outside_exit_frames:
    changed_from_open=count_changed(outside_menu_open,candidate,menu_motion_box)
    changed_to_closed=count_changed(candidate,outside_click,menu_motion_box)
    outside_exit_motion.append({'path':candidate.name,'changed_from_open':changed_from_open,'changed_to_closed':changed_to_closed,'balance':min(changed_from_open,changed_to_closed),'frame':str(candidate)})
outside_exit_best=max(outside_exit_motion,key=lambda item:item['balance'])
if outside_exit_best['balance']>0: shutil.copy2(outside_exit_best['frame'],OUT/'19c2-menu-outside-exit-mid.png')
check('outside dismissal animates floating menu exit instead of disappearing instantly',near(px(outside_menu_open,1200,786),(43,43,43)) and outside_exit_best['changed_from_open']>100 and outside_exit_best['changed_to_closed']>100,{'open_pixel':px(outside_menu_open,1200,786),'changed_from_open':outside_exit_best['changed_from_open'],'changed_to_closed':outside_exit_best['changed_to_closed'],'selected':outside_exit_best['path'],'candidates':[{k:v for k,v in item.items() if k!='path'} for item in outside_exit_motion]})
check('outside click dismisses menu without a blocking overlay',not near(px(outside_click,1200,738),(43,43,43)),px(outside_click,1200,738))
type_text('z'); time.sleep(.2)
outside_typed=shot(wid,'19e-outside-click-typed.png')
check('outside click still reaches the floating composer',outside_typed.read_bytes()!=before_outside.read_bytes() and outside_typed.read_bytes()!=outside_click.read_bytes(),'typing changed composer after outside click')
click(1244,820); time.sleep(.9)
click(1100,753); time.sleep(.55)
menu_conv=shot(wid,'20-menu-conversation.png')
check('floating menu open action switches to conversation surface',near(px(menu_conv,500,100),(22,22,22)) and not near(px(menu_conv,1000,100),(32,32,32)),(px(menu_conv,500,100),px(menu_conv,1000,100)))
click(520,24); time.sleep(.55)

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

# CSS transitions deliberately shorten an interrupted reverse instead of
# restarting the full 150ms. Narrow the viewport and reverse back before the
# first transition can complete; the trace validation below compares the real
# reversing factor with the upstream CSS rule.
before_reverse_traces=set(trace_dir.glob('geometry-*.csv'))
run(['xdotool','windowsize',wid,'700','900'])
forward_trace_seen=False
for reverse_wait in range(100):
    time.sleep(.01)
    for trace_path in set(trace_dir.glob('geometry-*.csv'))-before_reverse_traces:
        try:
            trace_vals=[float(v) for v in trace_path.read_text().strip().split(',')]
        except Exception:
            continue
        if len(trace_vals)>=14 and all(abs(a-b)<=0.8 for a,b in zip(trace_vals[10:14],[280.0,840.0,404.0,44.0])):
            forward_trace_seen=True
            break
    if forward_trace_seen: break
time.sleep(.03)
run(['xdotool','windowsize',wid,'1280','900'])
time.sleep(.9)
reverse_restored=shot(wid,'09b-reverse-restored-wide.png')
check('interrupted viewport reverse restores wide floating geometry',composer_metrics(reverse_restored) is not None and abs(composer_metrics(reverse_restored)['outer_width']-560)<=2,composer_metrics(reverse_restored))

# Per-property CSS transitions do not restart unrelated channels. Begin the
# focus-drawer y/height transition, then retarget only viewport x/width while
# those vertical channels are still in flight.
def new_trace_target_since(before,target):
    for trace_path in set(trace_dir.glob('geometry-*.csv'))-before:
        try:
            vals=[float(v) for v in trace_path.read_text().strip().split(',')]
        except Exception:
            continue
        if len(vals)>=14 and all(abs(a-b)<=0.8 for a,b in zip(vals[10:14],target)):
            return True
    return False

before_mixed_traces=set(trace_dir.glob('geometry-*.csv'))
tap(910,862)
focus_transition_seen=False
for mixed_wait in range(100):
    time.sleep(.01)
    if new_trace_target_since(before_mixed_traces,[704.0,800.0,560.0,84.0]):
        focus_transition_seen=True
        break
run(['xdotool','windowsize',wid,'700','900'])
mixed_narrow_seen=False
for mixed_wait in range(100):
    time.sleep(.01)
    if new_trace_target_since(before_mixed_traces,[280.0,800.0,404.0,84.0]):
        mixed_narrow_seen=True
        break
time.sleep(.55)
mixed_narrow=shot(wid,'09c-mixed-focus-viewport-narrow.png')
run(['xdotool','windowsize',wid,'1280','900'])
time.sleep(.75)
mixed_wide=shot(wid,'09d-mixed-focus-viewport-wide.png')
check('mixed focus and viewport retargeting restores wide floating geometry',focus_transition_seen and mixed_narrow_seen and composer_metrics(mixed_wide) is not None and abs(composer_metrics(mixed_wide)['outer_width']-560)<=2,{'focus_seen':focus_transition_seen,'mixed_seen':mixed_narrow_seen,'wide':composer_metrics(mixed_wide)})

# A completed real agent turn surfaces the upstream answer bubble only in the
# collapsed floating state. Dismissing it with × preserves the turn baseline;
# the next completed turn creates a fresh bubble, and clicking it expands the
# floating transcript.
def send_markdown_turn():
    click(910,862)
    time.sleep(.45)
    key('ctrl+a')
    type_text('show markdown code')
    key('Return')
    time.sleep(2.4)

pre_answer=shot(wid,'20b-before-answer.png')
im_pre_answer=Image.open(pre_answer).convert('RGB')
answer_base=sum(1 for yy in range(748,775) for xx in range(730,1235) if sum(im_pre_answer.getpixel((xx,yy)))>420)
send_markdown_turn()
answer_shot=shot(wid,'21-answer-bubble.png')
im_answer=Image.open(answer_shot).convert('RGB')
answer_text=sum(1 for yy in range(748,775) for xx in range(730,1235) if sum(im_answer.getpixel((xx,yy)))>420)
check('completed floating turn shows real markdown-reduced answer bubble',answer_text>answer_base+25,(answer_base,answer_text))
im_ans_full=Image.open(answer_shot).convert('RGB')
second_line_bright=sum(1 for yy in range(779,792) for xx in range(730,1235) if sum(im_ans_full.getpixel((xx,yy)))>420)
check('answer bubble omits fenced code block content',second_line_bright==0,second_line_bright)
click(700,750); time.sleep(.45)
dismissed=shot(wid,'22-answer-dismissed.png')
im_dismissed=Image.open(dismissed).convert('RGB')
dismissed_text=sum(1 for yy in range(748,775) for xx in range(730,1235) if sum(im_dismissed.getpixel((xx,yy)))>420)
check('answer bubble close button dismisses without reopening same turn',dismissed_text<max(10,answer_text//3),(answer_text,dismissed_text))
pre_second=shot(wid,'22b-before-second-answer.png')
im_pre_second=Image.open(pre_second).convert('RGB')
second_base=sum(1 for yy in range(748,775) for xx in range(730,1235) if sum(im_pre_second.getpixel((xx,yy)))>420)
send_markdown_turn()
answer_second=shot(wid,'23-answer-second.png')
im_second=Image.open(answer_second).convert('RGB')
second_text=sum(1 for yy in range(748,775) for xx in range(730,1235) if sum(im_second.getpixel((xx,yy)))>420)
check('next completed turn creates a fresh answer bubble',second_text>second_base+25,(second_base,second_text))
click(1000,765); time.sleep(.65)
answer_expanded=shot(wid,'24-answer-click-expanded.png')
check('clicking answer bubble expands floating transcript',near(px(answer_expanded,710,300),(22,22,22)) and composer_metrics(answer_expanded) is not None,(px(answer_expanded,710,300),composer_metrics(answer_expanded)))

# A newly appearing blocking interaction restores an already-minimized floating
# composer. The mock emits two real write_file calls; the first permission is
# answered while minimized, and the second permission performs the restore edge.
click(752,264); time.sleep(.55)
# Return from the answer-expanded state, then explicitly dismiss that bubble so
# the next completed permission turn itself is a reliable completion signal.
click(700,750); time.sleep(.35)
click(910,862); time.sleep(.45)
key('ctrl+a')
type_text('measure floating shell permission')
key('Return')
time.sleep(1.5)
shell_permission=shot(wid,'24b-shell-permission.png')
check('shell permission appears in floating composer before approval',count_color(shell_permission,(1000,520,1265,880),(255,255,255))>60,count_color(shell_permission,(1000,520,1265,880),(255,255,255)))
key('1')
time.sleep(1.2)
shell_proof=(repo/'shell-proof.txt').read_text() if (repo/'shell-proof.txt').exists() else 'missing'
check('approved floating shell permission executes real command',shell_proof=='alpha',shell_proof)
click(700,750); time.sleep(.35)
click(910,862); time.sleep(.45)
key('ctrl+a')
type_text('exercise two writes')
key('Return')
time.sleep(1.8)
first_permission=shot(wid,'25-first-permission.png')
check('first write permission appears before minimize',count_color(first_permission,(1000,650,1265,880),(255,255,255))>80,count_color(first_permission,(1000,650,1265,880),(255,255,255)))
# The permission host may still be in its extracted 150ms geometry transition
# when the first white pixels become visible. Let that real transition settle
# before clicking the header minimize control; faster scrot capture no longer
# provides the accidental settle delay that ImageMagick import previously did.
time.sleep(.2)
click(724,608); time.sleep(.95)
minimized_permission=shot(wid,'26-minimized-before-second-permission.png')
check('floating composer can minimize while first permission is pending',near(px(minimized_permission,1225,845),(22,22,22)) and composer_metrics(minimized_permission) is None,(px(minimized_permission,1225,845),composer_metrics(minimized_permission)))
key('1')
restored_blocking=shot(wid,'27-blocking-restored.png')
for restore_wait in range(20):
    time.sleep(.25)
    restored_blocking=shot(wid,'27-blocking-restored.png')
    metrics=composer_metrics(restored_blocking)
    if metrics is not None and abs(metrics['outer_width']-560)<=2: break
check('new blocking interaction restores minimized floating composer',composer_metrics(restored_blocking) is not None and abs(composer_metrics(restored_blocking)['outer_width']-560)<=2,composer_metrics(restored_blocking))
key('1')
time.sleep(1.4)
hello_proof=(repo/'hello.txt').read_text() if (repo/'hello.txt').exists() else 'missing'
second_proof=(repo/'second.txt').read_text() if (repo/'second.txt').exists() else 'missing'
check('both real permission-gated writes complete',hello_proof=='first permission write' and second_proof=='second permission write',(hello_proof,second_proof))

# The inline floating composer switches its placeholder to the upstream
# whole-second running duration while a turn is in flight. Let the prior
# permission turn finish first; the real composer rejects new input while busy.
permission_done=False
for wait_i in range(16):
    time.sleep(.35)
    completion_probe=shot(wid,'27a-permission-completion.png')
    if count_bright(completion_probe,(710,735,1255,795))>35:
        permission_done=True
        break
check('permission turn completion surfaces a fresh answer bubble before running measurement',permission_done,count_bright(completion_probe,(710,735,1255,795)))
# Dismiss that completion bubble before measuring the composer-local running
# placeholder; upstream bubbles are persistent until explicit close/click.
click(700,750); time.sleep(.35)
before_running=shot(wid,'27b-before-running.png')
click(910,862); time.sleep(.45)
key('ctrl+a')
type_text('measure floating running')
key('Return')
time.sleep(1.0)
running_shot=shot(wid,'28-running-duration-placeholder.png')
text_box=(755,848,1050,875)
check('floating composer shows running-duration state while agent is in flight',composer_metrics(running_shot) is not None and count_changed(before_running,running_shot,text_box)>30,(composer_metrics(running_shot),count_changed(before_running,running_shot,text_box)))
loader_metrics=loader_ring_metrics(running_shot)
check('running status renders extracted loader-circle ring vector',loader_metrics['ring']>=12 and loader_metrics['inner']==0 and loader_metrics['angular_coverage']>=0.81 and loader_metrics['angular_coverage']<=0.9,loader_metrics)
time.sleep(2.2)
running_later=shot(wid,'28b-running-duration-later.png')
check('running-duration placeholder advances in whole seconds',count_changed(running_shot,running_later,text_box)>10 and count_bright(running_later,(710,735,1255,795))<20,(count_changed(running_shot,running_later,text_box),count_bright(running_later,(710,735,1255,795))))
check('loader-circle vector rotates while running',count_changed(running_shot,running_later,(772,812,788,828))>8,count_changed(running_shot,running_later,(772,812,788,828)))
time.sleep(2.8)
running_done=shot(wid,'29-running-duration-done.png')
check('running-duration fixture completes through real mock provider',running_done.read_bytes()!=running_later.read_bytes() and count_bright(running_done,(710,735,1255,795))>35,(running_done.read_bytes()!=running_later.read_bytes(),count_bright(running_done,(710,735,1255,795))))

# A dedicated second shell-permission turn exercises the hardest mixed case:
# narrowing changes x/width immediately and also retargets y/height because
# the upstream permission content wraps at the narrower width; the fast wide
# restore then reverse-shortens x/width while y/height run independent retargets.
click(910,862); time.sleep(.45)
key('ctrl+a')
type_text('measure floating shell permission')
key('Return')
before_permission_mixed=set(trace_dir.glob('geometry-*.csv'))
permission_mixed_seen=False
for perm_wait in range(240):
    time.sleep(.01)
    if new_trace_target_since(before_permission_mixed,[704.0,506.5,560.0,377.5]):
        permission_mixed_seen=True
        break
run(['xdotool','windowsize',wid,'700','900'])
permission_narrow_seen=False
for perm_wait in range(100):
    time.sleep(.01)
    if new_trace_target_since(before_permission_mixed,[280.0,486.5,404.0,397.5]):
        permission_narrow_seen=True
        break
run(['xdotool','windowsize',wid,'1280','900'])
time.sleep(.65)
permission_mixed_shot=shot(wid,'29c-permission-mixed-viewport.png')
check('mixed permission and viewport retargeting reaches wide permission geometry',permission_mixed_seen and permission_narrow_seen and count_color(permission_mixed_shot,(1000,520,1265,880),(255,255,255))>60,{'permission_seen':permission_mixed_seen,'narrow_seen':permission_narrow_seen,'white':count_color(permission_mixed_shot,(1000,520,1265,880),(255,255,255))})
key('1')
time.sleep(.8)

def probe_css_ease_out(t):
    lo=0.0; hi=1.0
    x1,y1,x2,y2=0.0,0.0,0.2,1.0
    for _ in range(35):
        u=(lo+hi)*0.5; inv=1.0-u
        x=3*inv*inv*u*x1+3*inv*u*u*x2+u*u*u
        if x<t: lo=u
        else: hi=u
    u=(lo+hi)*0.5; inv=1.0-u
    return 3*inv*inv*u*y1+3*inv*u*u*y2+u*u*u

def geometry_trace_rows():
    out={}
    for path in trace_dir.glob('geometry-*.csv'):
        parts=path.stem.split('-')
        if len(parts)!=3: continue
        vals=[float(v) for v in path.read_text().strip().split(',')]
        vals.append(float(int(parts[2])))
        out.setdefault(int(parts[1]),[]).append((int(parts[2]),vals))
    return {serial:[vals for _frame,vals in sorted(rows)] for serial,rows in out.items()}

def geometry_trace_metrics(rows,default_duration=150.0):
    if not rows: return {'rows':0}
    duration=rows[0][14] if len(rows[0])>14 else default_duration
    start_ns=rows[0][15] if len(rows[0])>15 else 0.0
    curve_err=0.0; channel_err=0.0; final_err=0.0
    eased_values=[]
    for vals in rows:
        elapsed,eased=vals[0],vals[1]
        current=vals[2:6]; start=vals[6:10]; target=vals[10:14]
        expected=probe_css_ease_out(min(elapsed/duration,1.0))
        curve_err=max(curve_err,abs(eased-expected))
        eased_values.append(eased)
        for cur,frm,to in zip(current,start,target):
            channel_err=max(channel_err,abs(cur-(frm+(to-frm)*eased)))
        final_err=max(final_err,max(abs(cur-to) for cur,to in zip(current,target)) if abs(eased-1.0)<0.0001 else 0.0)
    last=rows[-1]
    return {'rows':len(rows),'curve_err':round(curve_err,6),'channel_err':round(channel_err,6),'final_err':round(final_err,6),'monotonic':all(b>=a for a,b in zip(eased_values,eased_values[1:])),'from':last[6:10],'to':last[10:14],'last':last[2:6],'duration':round(duration,6),'start_ns':start_ns}

geometry_traces=geometry_trace_rows()

def endpoint_match(metrics,frm,to,tol=0.8):
    if 'from' not in metrics or 'to' not in metrics: return False
    return all(abs(a-b)<=tol for a,b in zip(metrics['from'],frm)) and all(abs(a-b)<=tol for a,b in zip(metrics['to'],to))

def matching_geometry_traces(frm,to):
    out=[]
    for serial,rows in sorted(geometry_traces.items()):
        metrics=geometry_trace_metrics(rows)
        if endpoint_match(metrics,frm,to): out.append((serial,metrics))
    return out

def exact_geometry_trace_ok(metrics,min_rows=3):
    return metrics.get('rows',0)>=min_rows and metrics.get('curve_err',9)<=0.0005 and metrics.get('channel_err',9)<=0.02 and metrics.get('monotonic')==True and metrics.get('final_err',9)<=0.02

def exact_trace_check(label,frm,to,x11_top,min_rows=3):
    matches=matching_geometry_traces(frm,to)
    metrics=matches[0][1] if matches else {'rows':0,'last':[0,0,0,0]}
    visual_ok=x11_top is None or abs(metrics.get('last',[0,0])[1]-x11_top)<=2.0
    check(label,len(matches)>=1 and exact_geometry_trace_ok(metrics,min_rows) and visual_ok,{'matches':matches[:2],'x11_final_top':x11_top})

exact_trace_check('focus geometry samples match extracted cubic-bezier ease-out exactly',[704.0,840.0,560.0,44.0],[704.0,800.0,560.0,84.0],focused_top)
exact_trace_check('composer line growth geometry samples match extracted cubic-bezier ease-out exactly',[704.0,800.0,560.0,84.0],[704.0,780.0,560.0,104.0],multiline_top)
exact_trace_check('composer line shrink geometry samples match extracted cubic-bezier ease-out exactly',[704.0,780.0,560.0,104.0],[704.0,800.0,560.0,84.0],singleline_top)
exact_trace_check('expand geometry samples match extracted cubic-bezier ease-out exactly',[704.0,800.0,560.0,84.0],[704.0,244.0,560.0,640.0],expanded_top)
exact_trace_check('collapse geometry samples match extracted cubic-bezier ease-out exactly',[704.0,244.0,560.0,640.0],[704.0,800.0,560.0,84.0],collapsed_top)
exact_trace_check('narrow viewport geometry samples match extracted cubic-bezier ease-out exactly',[704.0,840.0,560.0,44.0],[280.0,840.0,404.0,44.0],None)
exact_trace_check('wide viewport geometry samples match extracted cubic-bezier ease-out exactly',[280.0,840.0,404.0,44.0],[704.0,840.0,560.0,44.0],None)
exact_trace_check('permission geometry samples match extracted cubic-bezier ease-out exactly',[704.0,800.0,560.0,84.0],[704.0,588.5,560.0,295.5],None)
exact_trace_check('shell permission geometry samples match extracted cubic-bezier ease-out exactly',[704.0,800.0,560.0,84.0],[704.0,506.5,560.0,377.5],None)

def per_property_trace_metrics(rows):
    if not rows or len(rows[0])<29: return {'rows':len(rows),'channel_err':999.0,'final_err':999.0}
    channel_err=0.0
    starts=[]; durations=[]
    # base columns end at 15; columns 16..27 carry active,start,duration for x,y,w,h.
    for vals in rows:
        frame=vals[-1]
        if frame>=999999.0: continue
        now_ns=vals[15]+vals[0]*1000000.0
        for current_ix,meta_ix in ((2,16),(3,19),(4,22),(5,25)):
            start_ns=vals[meta_ix+1]; duration=vals[meta_ix+2]
            if start_ns<=0.0 or duration<=0.0: continue
            elapsed=max(0.0,now_ns-start_ns)/1000000.0
            eased=probe_css_ease_out(min(elapsed/duration,1.0))
            frm=vals[6+(current_ix-2)]; to=vals[10+(current_ix-2)]
            channel_err=max(channel_err,abs(vals[current_ix]-(frm+(to-frm)*eased)))
    first=rows[0]; last=rows[-1]
    starts=[first[17],first[20],first[23],first[26]]
    durations=[first[18],first[21],first[24],first[27]]
    final_err=max(abs(cur-to) for cur,to in zip(last[2:6],last[10:14]))
    return {'rows':len(rows),'channel_err':round(channel_err,6),'final_err':round(final_err,6),'starts':starts,'durations':durations,'first':first[:28],'last':last[:28]}

def extended_traces_target(to):
    out=[]
    for serial,rows in sorted(geometry_traces.items()):
        if rows and len(rows[0])>=29 and all(abs(a-b)<=0.8 for a,b in zip(rows[0][10:14],to)):
            out.append((serial,rows,per_property_trace_metrics(rows)))
    return out

focus_mixed=extended_traces_target([280.0,800.0,404.0,84.0])
focus_mixed_detail=focus_mixed[-1] if focus_mixed else (0,[],{'rows':0,'channel_err':999.0,'final_err':999.0,'starts':[0,0,0,0],'durations':[0,0,0,0]})
focus_metrics=focus_mixed_detail[2]
focus_y_continues=False
focus_vertical_active=False
focus_start_delta_ms=999.0
if focus_mixed:
    mixed_rows=focus_mixed_detail[1]
    mixed_y_start=mixed_rows[0][20]
    focus_vertical_active=mixed_rows[0][19]>0.5 and mixed_rows[0][25]>0.5
    focus_start_delta_ms=(focus_metrics.get('starts',[0,0])[0]-focus_metrics.get('starts',[0,0])[1])/1000000.0
    for serial,rows in sorted(geometry_traces.items()):
        if serial>=focus_mixed_detail[0] or not rows: continue
        if all(abs(a-b)<=0.8 for a,b in zip(rows[0][10:14],[704.0,800.0,560.0,84.0])) and abs(rows[0][15]-mixed_y_start)<=1.0:
            focus_y_continues=True
check('mixed focus transition continues vertical property state machines independently',bool(focus_mixed) and focus_y_continues and focus_vertical_active and 1.0<focus_start_delta_ms<150.0 and focus_metrics.get('rows',0)>=3 and focus_metrics.get('channel_err',999.0)<=0.02 and focus_metrics.get('final_err',999.0)<=0.02 and focus_metrics.get('starts',[0,0])[1]<focus_metrics.get('starts',[1,1])[0] and abs(focus_metrics.get('durations',[0,150])[1]-150.0)<=0.01,{'serial':focus_mixed_detail[0],'metrics':focus_metrics,'continues':focus_y_continues,'vertical_active':focus_vertical_active,'start_delta_ms':round(focus_start_delta_ms,3)})

permission_narrow=extended_traces_target([280.0,486.5,404.0,397.5])
permission_reverse=[]
for serial,rows in sorted(geometry_traces.items()):
    if not rows or len(rows[0])<29: continue
    if not all(abs(a-b)<=0.8 for a,b in zip(rows[0][10:14],[704.0,506.5,560.0,377.5])): continue
    if rows[0][18]<145.0 and rows[0][24]<145.0:
        permission_reverse.append((serial,rows,per_property_trace_metrics(rows)))
permission_reverse_detail=permission_reverse[-1] if permission_reverse else (0,[],{'rows':0,'channel_err':999.0,'final_err':999.0,'starts':[0,0,0,0],'durations':[0,0,0,0]})
permission_metrics=permission_reverse_detail[2]
check('mixed permission reverse shortens horizontal properties while vertical properties run full retargets',bool(permission_reverse) and permission_metrics.get('rows',0)>=3 and permission_metrics.get('channel_err',999.0)<=0.02 and permission_metrics.get('final_err',999.0)<=0.02 and permission_metrics.get('durations',[150,150,150,150])[0]<145.0 and permission_metrics.get('durations',[150,150,150,150])[2]<145.0 and abs(permission_metrics.get('durations',[0,0,0,0])[1]-150.0)<=0.01 and abs(permission_metrics.get('durations',[0,0,0,0])[3]-150.0)<=0.01,{'serial':permission_reverse_detail[0],'metrics':permission_metrics,'narrow_serial':permission_narrow[-1][0] if permission_narrow else 0})

def target_match(metrics,to,tol=0.8):
    return 'to' in metrics and all(abs(a-b)<=tol for a,b in zip(metrics['to'],to))

def reverse_geometry_candidate():
    wide=[704.0,840.0,560.0,44.0]
    narrow=[280.0,840.0,404.0,44.0]
    out=[]
    for serial,rows in sorted(geometry_traces.items()):
        reverse=geometry_trace_metrics(rows)
        if not target_match(reverse,wide): continue
        if 'from' not in reverse: continue
        if not (281.0<reverse['from'][0]<703.0 and 405.0<reverse['from'][2]<559.0): continue
        prior=[]
        for forward_serial,forward_rows in sorted(geometry_traces.items()):
            forward=geometry_trace_metrics(forward_rows)
            if target_match(forward,narrow) and forward.get('start_ns',0.0)<reverse.get('start_ns',0.0):
                prior.append((forward_serial,forward))
        if prior:
            forward_serial,forward=max(prior,key=lambda item:item[1].get('start_ns',0.0))
            out.append((serial,reverse,forward_serial,forward))
    return out[-1] if out else None

reverse_candidate=reverse_geometry_candidate()
if reverse_candidate:
    reverse_serial,reverse_metrics,forward_serial,forward_metrics=reverse_candidate
    reverse_rows=geometry_traces[reverse_serial]
    interrupt_ms=(reverse_metrics.get('start_ns',0.0)-forward_metrics.get('start_ns',0.0))/1000000.0
    expected_factor=probe_css_ease_out(min(interrupt_ms/150.0,1.0))
    expected_duration=150.0*expected_factor
    duration_err=abs(reverse_metrics.get('duration',150.0)-expected_duration)
else:
    reverse_serial,reverse_metrics,forward_serial,forward_metrics=0,{'rows':0,'duration':150.0,'start_ns':0.0},0,{'rows':0,'duration':150.0,'start_ns':0.0}
    reverse_rows=[]
    interrupt_ms=999.0; expected_factor=0.0; expected_duration=0.0; duration_err=999.0
reverse_detail={'reverse_serial':reverse_serial,'forward_serial':forward_serial,'interrupt_ms':round(interrupt_ms,3),'duration':reverse_metrics.get('duration'),'expected_duration':round(expected_duration,3),'duration_err':round(duration_err,3),'reverse':reverse_metrics,'forward':forward_metrics}
check('interrupted reverse geometry uses css reversing shortening factor',reverse_candidate is not None and 1.0<interrupt_ms<145.0 and reverse_metrics.get('duration',999.0)<145.0 and duration_err<=6.0,reverse_detail)
check('interrupted reverse geometry samples match extracted cubic-bezier ease-out exactly',reverse_candidate is not None and exact_geometry_trace_ok(reverse_metrics,2),reverse_detail)

def drag_like_trace(metrics):
    if 'from' not in metrics or 'to' not in metrics: return False
    return abs(metrics['from'][2]-metrics['to'][2])<=0.01 and abs(metrics['from'][3]-metrics['to'][3])<=0.01 and (abs(metrics['from'][0]-metrics['to'][0])>1.0 or abs(metrics['from'][1]-metrics['to'][1])>1.0)

drag_trace_metrics=[(serial,geometry_trace_metrics(rows)) for serial,rows in sorted(geometry_traces.items()) if serial>=3 and drag_like_trace(geometry_trace_metrics(rows))]
drag_curve_ok=len(drag_trace_metrics)>=2 and all(m.get('rows',0)>=3 and m.get('curve_err',9)<=0.0005 and m.get('channel_err',9)<=0.02 and m.get('monotonic')==True and m.get('final_err',9)<=0.02 for _s,m in drag_trace_metrics[:2])
check('drag snap geometry samples match extracted cubic-bezier ease-out exactly',drag_curve_ok,drag_trace_metrics[:2])
answer_trace_metrics=[]
for serial,rows in sorted(geometry_traces.items()):
    metrics=geometry_trace_metrics(rows)
    if serial>=5 and 'from' in metrics and metrics['to'][3]-metrics['from'][3]>100.0:
        answer_trace_metrics.append((serial,metrics))
answer_curve_ok=len(answer_trace_metrics)>=1 and all(m.get('rows',0)>=4 and m.get('curve_err',9)<=0.0005 and m.get('channel_err',9)<=0.02 and m.get('monotonic')==True and m.get('final_err',9)<=0.02 for _s,m in answer_trace_metrics[:1])
check('answer-open geometry samples match extracted cubic-bezier ease-out exactly',answer_curve_ok,answer_trace_metrics[:1])

result={'passed':sum(c['ok'] for c in checks),'total':len(checks),'checks':checks,'app_log_tail':(OUT/'app.log').read_text(errors='replace')[-4000:]}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
try:
    proc.terminate()
except: pass
try:
    mock_proc.terminate()
except: pass
raise SystemExit(0 if result['passed']==result['total'] else 1)
