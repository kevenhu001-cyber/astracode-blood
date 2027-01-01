import json, os, re, shutil, signal, subprocess, time
from pathlib import Path
from PIL import Image

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/side-pane-focus-within-probe')
shutil.rmtree(OUT,ignore_errors=True)
OUT.mkdir(parents=True)
repo=OUT/'repo'; home=OUT/'home'; trace_dir=OUT/'geometry-trace'
repo.mkdir(); home.mkdir(); trace_dir.mkdir()

def workspace_key(path):
    h=0xcbf29ce484222325
    for b in path.encode(): h=((h^b)*0x100000001b3)&((1<<64)-1)
    return ''.join('0123456789abcdef'[(h>>((15-i)*4))&0xf] for i in range(16))

config={'providers':[{'id':'mock','kind':'openai','base_url':'http://127.0.0.1:18231/v1','api_key_env':'','api_key':'mock-key','enabled':True}], 'models':[{'id':'mock-model','provider_id':'mock','model':'mock-model','display_name':'Mock Model','context_window':128000,'input_cost_per_million':1.25,'output_cost_per_million':2.5,'reasoning':True,'enabled':True}], 'default_model':'mock-model', 'theme':'dark','permission_mode':'default','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':False,'terminal_font_family':'','side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo)],'total_tokens_reminder_enabled':False,'message_stream_show_reasoning':True,'message_stream_show_todos':False,'reply_language':'','ui_font_size_px':14,'code_light_theme':'github-light','code_dark_theme':'github-dark','code_show_line_numbers':True,'code_wrap_long_lines':False,'code_font_size_px':12,'shortcut_bindings':{}}
(home/'config.json').write_text(json.dumps(config))
sd=home/'sessions'/workspace_key(str(repo)); sd.mkdir(parents=True)
(sd/'alpha.json').write_text(json.dumps({'id':'alpha','workspace':str(repo),'title':'Focus task','model':'','created_at':'100','updated_at':'100','messages':[{'role':'user','content':'focus probe','name':'','tool_call_id':'','tool_calls':[],'reasoning':'','error':False}], 'total_usage':{'input_tokens':0,'output_tokens':0,'reasoning_tokens':0,'cached_input_tokens':0,'cost_usd':0.0},'pinned':False,'permission_mode':'','plan_return_mode':''}))
for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
    parts=line.strip().split(None,1)
    if len(parts)==2 and parts[1].split()[0].startswith('/tmp/astracode-side-pane-focus'):
        try: os.kill(int(parts[0]),signal.SIGTERM)
        except: pass
time.sleep(.25)
binary=Path('/tmp/astracode-side-pane-focus-within'); shutil.copy2(ROOT/'desktop/desktop',binary); binary.chmod(0o755)
Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
for src in (ROOT/'assets/fonts').iterdir():
    if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)
env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','ASTRACODE_SIDE_PANE_MENU_MS':'750','ASTRACODE_SIDE_PANE_GEOMETRY_TRACE':str(trace_dir),'DISPLAY':os.environ.get('ASTRACODE_XDISPLAY',':99'),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
log=open(OUT/'app.log','w'); proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
time.sleep(1.5)
os.environ['DISPLAY']=env['DISPLAY']

def run(args): return subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
def cap(args): return subprocess.run(args,text=True,capture_output=True,timeout=10)
def key(name): run(['xdotool','key',name])
def click(x,y):
    run(['xdotool','mousemove',str(x),str(y),'mousedown','1'])
    time.sleep(.04); run(['xdotool','mouseup','1'])
    time.sleep(.18); run(['xdotool','mousemove','650','800'])
def px(path,x,y): return Image.open(path).convert('RGB').getpixel((x,y))
def near(c,target,tol=2): return all(abs(c[i]-target[i])<=tol for i in range(3))
def window_geometry(wid):
    info=cap(['xwininfo','-id',wid]).stdout
    def number(label):
        match=re.search(label+r':\s+(-?\d+)',info)
        return int(match.group(1)) if match else 0
    return (number('Absolute upper-left X'),number('Absolute upper-left Y'),number('Width'),number('Height'))
def shot(wid,name):
    path=OUT/name; path.unlink(missing_ok=True)
    x,y,width,height=window_geometry(wid)
    run(['scrot','-a',f'{x},{y},{width},{height}',str(path)])
    return path
def window():
    deadline=time.time()+5
    while time.time()<deadline:
        out=cap(['xdotool','search','--name','Astracode']).stdout.strip().splitlines()
        if out:
            wid=out[-1]
            geom=cap(['xdotool','getwindowgeometry','--shell',wid]).stdout
            vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',geom))
            return wid,int(vals['X']),int(vals['Y']),int(vals['WIDTH']),int(vals['HEIGHT'])
        time.sleep(.1)
    raise RuntimeError('Astracode window did not appear')
def trace_rows(path):
    try: return [float(v) for v in path.read_text().strip().split(',')]
    except Exception: return []
def matching_new_traces(before,target):
    out=[]
    for path in set(trace_dir.glob('geometry-*.csv'))-before:
        vals=trace_rows(path)
        if len(vals)>=16 and all(abs(a-b)<=0.8 for a,b in zip(vals[10:14],target)):
            out.append((path,vals))
    return out

wid,wx,wy,ww,wh=window()
run(['xdotool','windowsize',wid,'1280','900'])
run(['xdotool','windowmove',wid,'0','0'])
try:
    run(['xdotool','windowactivate',wid]); run(['xdotool','windowfocus',wid])
except: pass
time.sleep(.8)
checks=[]
def check(name,ok,detail=''):
    checks.append({'name':name,'ok':bool(ok),'detail':detail})
    print(('ok ' if ok else 'not ok ')+name+((' - '+str(detail)) if detail else ''))

click(80,290); time.sleep(.85)
key('ctrl+shift+f'); time.sleep(.85)
click(910,862); time.sleep(.65)
focused=shot(wid,'01-focused.png')
check('floating composer focus reveals upstream operation drawer',near(px(focused,710,820),(22,22,22)),px(focused,710,820))

before_grip=set(trace_dir.glob('geometry-*.csv'))
before_grip_focus=set(trace_dir.glob('focus-within-*-apply.txt'))
click(1244,820); time.sleep(1.0)
grip_menu=shot(wid,'02-grip-menu.png')
grip_hide=matching_new_traces(before_grip,[704.0,840.0,560.0,44.0])
grip_applies=sorted(set(trace_dir.glob('focus-within-*-apply.txt'))-before_grip_focus)
check('grip pointer interaction keeps focus-within ownership without hide transition',len(grip_hide)==0 and len(grip_applies)==0 and near(px(grip_menu,1200,740),(43,43,43)),{'hide_traces':[str(p) for p,_v in grip_hide],'apply_traces':[str(p) for p in grip_applies],'menu_pixel':px(grip_menu,1200,740)})
key('Escape'); time.sleep(1.0)
after_close=shot(wid,'03-after-menu-close.png')
check('menu close restores internal grip focus and keeps drawer',near(px(after_close,710,820),(22,22,22)),px(after_close,710,820))

click(910,862); time.sleep(.45)
before_outside=set(trace_dir.glob('geometry-*.csv'))
before_outside_focus=set(trace_dir.glob('focus-within-*-apply.txt'))
run(['xdotool','mousemove','600','500','mousedown','1'])
time.sleep(.04)
run(['xdotool','mouseup','1'])
apply_match=[]
for _wait in range(200):
    time.sleep(.01)
    apply_match=sorted(set(trace_dir.glob('focus-within-*-apply.txt'))-before_outside_focus)
    if apply_match: break
time.sleep(.65)
outside=shot(wid,'04-after-outside-click.png')
hide_match=matching_new_traces(before_outside,[704.0,840.0,560.0,44.0])
apply_delta_ms=999999.0
apply_detail={}
if apply_match:
    apply_path=apply_match[0]
    try:
        blur_ns,apply_ns,delta_ns=[int(v) for v in apply_path.read_text().strip().split(',')]
        apply_delta_ms=delta_ns/1000000.0
        apply_detail={'trace':str(apply_path),'blur_ns':blur_ns,'apply_ns':apply_ns,'delta_ms':round(apply_delta_ms,3)}
    except Exception as exc:
        apply_detail={'trace':str(apply_path),'error':str(exc)}
check('outside focusout applies after one native focus-settling millisecond',len(apply_match)>0 and apply_delta_ms<50.0,apply_detail)
check('outside focusout starts the upstream drawer hide geometry transition',len(hide_match)>0,{'hide_traces':[str(p) for p,_v in hide_match]})
check('outside focusout leaves drawer hidden after transition',not near(px(outside,710,820),(22,22,22)),px(outside,710,820))

result={'passed':sum(c['ok'] for c in checks),'total':len(checks),'checks':checks}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
try: proc.terminate(); proc.wait(timeout=2)
except:
    try: proc.kill()
    except: pass
raise SystemExit(0 if result['passed']==result['total'] else 1)
