import json, os, re, shutil, signal, subprocess, time
from pathlib import Path
from PIL import Image
import numpy as np

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/navigation-probe')
shutil.rmtree(OUT,ignore_errors=True)
repo=OUT/'repo'; repo2=OUT/'repo2'; home=OUT/'home'; repo.mkdir(parents=True); repo2.mkdir(); home.mkdir()
config={'providers': [], 'models': [], 'default_model': '', 'theme':'dark','permission_mode':'always-approve','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':False,'terminal_font_family':'','side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo),str(repo2)],'total_tokens_reminder_enabled':False,'message_stream_show_reasoning':True,'message_stream_show_todos':False,'reply_language':'','ui_font_size_px':14,'code_light_theme':'github-light','code_dark_theme':'github-dark','code_show_line_numbers':True,'code_wrap_long_lines':False,'code_font_size_px':12,'shortcut_bindings':{}}
(home/'config.json').write_text(json.dumps(config))

def workspace_key(path):
    h=0xcbf29ce484222325
    for b in path.encode(): h=((h^b)*0x100000001b3)&((1<<64)-1)
    return ''.join('0123456789abcdef'[(h>>((15-i)*4))&0xf] for i in range(16))

sessions=[('delta','Delta task',400),('charlie','Charlie task',300),('bravo','Bravo task',200),('alpha','Alpha task',100)]
sd=home/'sessions'/workspace_key(str(repo)); sd.mkdir(parents=True)
for sid,title,ts in sessions:
    (sd/f'{sid}.json').write_text(json.dumps({'id':sid,'workspace':str(repo),'title':title,'model':'','created_at':str(ts),'updated_at':str(ts),'messages':[{'role':'user','content':f'{title} unique marker','name':'','tool_call_id':'','tool_calls':[],'reasoning':'','error':False}],'total_usage':{'input_tokens':0,'output_tokens':0,'reasoning_tokens':0,'cached_input_tokens':0,'cost_usd':0.0},'pinned':False,'permission_mode':'','plan_return_mode':''}))

sd2=home/'sessions'/workspace_key(str(repo2)); sd2.mkdir(parents=True)
(sd2/'omega.json').write_text(json.dumps({'id':'omega','workspace':str(repo2),'title':'Omega task','model':'','created_at':'500','updated_at':'500','messages':[{'role':'user','content':'Omega task unique marker','name':'','tool_call_id':'','tool_calls':[],'reasoning':'','error':False}],'total_usage':{'input_tokens':0,'output_tokens':0,'reasoning_tokens':0,'cached_input_tokens':0,'cost_usd':0.0},'pinned':False,'permission_mode':'','plan_return_mode':''}))

for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
    p=line.strip().split(None,1)
    if len(p)==2 and p[1].split()[0].startswith('/tmp/astracode-'):
        try: os.kill(int(p[0]),signal.SIGTERM)
        except: pass
time.sleep(.2)
binary=Path('/tmp/astracode-navigation'); shutil.copy2(ROOT/'desktop/desktop',binary); binary.chmod(0o755)
Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
for src in (ROOT/'assets/fonts').iterdir():
    if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)
env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':os.environ.get('ASTRACODE_XDISPLAY',os.environ.get('DISPLAY',':99')),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
log=open(OUT/'app.log','w'); proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
time.sleep(1.8)
os.environ['DISPLAY']=env['DISPLAY']

def run(args): return subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def cap(args): return subprocess.run(args,text=True,capture_output=True)
def window():
    wid=cap(['xdotool','search','--name','Astracode']).stdout.strip().splitlines()[-1]
    out=cap(['xdotool','search','--name','Astracode','getwindowgeometry','--shell']).stdout
    vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
    return wid,int(vals['X']),int(vals['Y'])
def key(name): run(['xdotool','key',name])
def type_text(text): run(['xdotool','type','--delay','12',text])
def click(lx,ly):
    run(['xdotool','mousemove',str(lx),str(ly),'mousedown','1'])
    time.sleep(.04); run(['xdotool','mouseup','1'])
    time.sleep(.15); run(['xdotool','mousemove','650','800'])
def shot(wid,name):
    path=OUT/name; run(['import','-window',wid,str(path)]); return path

def selected_nested_index(path):
    im=Image.open(path).convert('RGB')
    runs=[]; start=None; last=None
    for y in range(270,391):
        if (lambda p: p[0] == p[1] == p[2] and 90 <= p[0] <= 100)(im.getpixel((220,y))):
            if start is None: start=y
            last=y
        elif start is not None:
            if last-start+1 >= 20: runs.append((start,last))
            start=None
    if start is not None and last-start+1 >= 20: runs.append((start,last))
    if len(runs)!=1: return -999+len(runs)
    center=(runs[0][0]+runs[0][1])/2
    nominal=[290,319,348,377]
    return min(range(4),key=lambda i:abs(center-nominal[i]))


def nested_fill_centers(path):
    im=Image.open(path).convert('RGB')
    runs=[]; start=None; last=None
    for y in range(270,391):
        p=im.getpixel((220,y))
        if p[0] == p[1] == p[2] and 90 <= p[0] <= 100:
            if start is None: start=y
            last=y
        elif start is not None:
            if last-start+1 >= 20: runs.append((start,last))
            start=None
    if start is not None and last-start+1 >= 20: runs.append((start,last))
    return [(a+b)/2 for a,b in runs]

refs={}
def session_crop(path):
    return np.asarray(Image.open(path).convert('RGB').crop((700,45,1280,115)))
def remember_session(name,path):
    refs[name]=session_crop(path).copy()
def classify_session(path):
    arr=session_crop(path)
    scores={name:int(np.any(arr!=ref,axis=2).sum()) for name,ref in refs.items()}
    name=min(scores,key=scores.get)
    return name,scores[name],scores

checks=[]
def check(name,ok,detail=''):
    checks.append({'name':name,'ok':bool(ok),'detail':detail})
    print(('ok ' if ok else 'not ok ')+name+((' - '+str(detail)) if detail else ''))

wid,wx,wy=window()
run(['xdotool','windowsize',wid,'1280','1400'])
run(['xdotool','windowmove',wid,'0','0'])
run(['xdotool','windowactivate',wid]); run(['xdotool','windowfocus',wid])
time.sleep(.8)
wid,wx,wy=window()
base=shot(wid,'navigation-initial.png')
check('seeded session rows render before navigation',selected_nested_index(base)<0,'initial draft has no selected persisted task')

rows={'delta':290,'charlie':319,'bravo':348,'alpha':377}
# Establish a real browser-like stack: bravo -> alpha -> charlie.
click(80,rows['bravo']); time.sleep(1.0); p=shot(wid,'navigation-open-bravo.png')
remember_session('bravo',p)
check('clicking Bravo opens and records it',selected_nested_index(p)==2,selected_nested_index(p))
click(80,rows['alpha']); time.sleep(1.0); p=shot(wid,'navigation-open-alpha.png')
remember_session('alpha',p)
check('clicking Alpha pushes a distinct entry',selected_nested_index(p)==3,selected_nested_index(p))
click(80,rows['charlie']); time.sleep(1.0); p=shot(wid,'navigation-open-charlie.png')
remember_session('charlie',p)
check('clicking Charlie pushes a third entry',selected_nested_index(p)==1,selected_nested_index(p))

key('ctrl+bracketleft'); time.sleep(.95); p=shot(wid,'navigation-back-alpha.png')
idx,score,scores=classify_session(p); check('Ctrl+[ navigates back from Charlie to Alpha',idx=='alpha' and score<450,(idx,score))
key('ctrl+bracketleft'); time.sleep(.95); p=shot(wid,'navigation-back-bravo.png')
idx,score,scores=classify_session(p); check('Ctrl+[ navigates back again to Bravo',idx=='bravo' and score<450,(idx,score))
key('ctrl+bracketleft'); time.sleep(.45); p=shot(wid,'navigation-back-at-start.png')
idx,score,scores=classify_session(p); check('Ctrl+[ at oldest entry is a no-op',idx=='bravo' and score<450,(idx,score))

key('ctrl+bracketright'); time.sleep(.95); p=shot(wid,'navigation-forward-alpha.png')
idx,score,scores=classify_session(p); check('Ctrl+] navigates forward from Bravo to Alpha',idx=='alpha' and score<450,(idx,score))
key('ctrl+bracketright'); time.sleep(.95); p=shot(wid,'navigation-forward-charlie.png')
idx,score,scores=classify_session(p); check('Ctrl+] navigates forward again to Charlie',idx=='charlie' and score<450,(idx,score))
key('ctrl+bracketright'); time.sleep(.45); p=shot(wid,'navigation-forward-at-end.png')
idx,score,scores=classify_session(p); check('Ctrl+] at newest entry is a no-op',idx=='charlie' and score<450,(idx,score))

# Go back, then choose a different session. The forward entry must be truncated.
key('ctrl+bracketleft'); time.sleep(.95); p=shot(wid,'navigation-back-before-diverge.png')
idx,score,scores=classify_session(p); check('back before divergent navigation returns to Alpha',idx=='alpha' and score<450,(idx,score))
click(80,rows['delta']); time.sleep(1.0); p=shot(wid,'navigation-diverge-delta.png')
remember_session('delta',p)
idx=selected_nested_index(p); check('clicking Delta diverges to a new session',idx==0,idx)
key('ctrl+bracketright'); time.sleep(.45); p=shot(wid,'navigation-forward-after-truncation.png')
idx,score,scores=classify_session(p); check('divergent navigation truncates forward history',idx=='delta' and score<450,(idx,score))

# Re-opening the same current task must not create an adjacent duplicate.
click(80,rows['delta']); time.sleep(.45); p=shot(wid,'navigation-redelta.png')
idx,score,scores=classify_session(p); check('re-clicking Delta keeps it current',idx=='delta' and score<450,(idx,score))
key('ctrl+bracketleft'); time.sleep(.95); p=shot(wid,'navigation-back-after-redelta.png')
idx,score,scores=classify_session(p); check('adjacent duplicate is not pushed',idx=='alpha' and score<450,(idx,score))

# Open a task in another project, then use history across the workspace boundary.
click(80,407); time.sleep(.85); shot(wid,'navigation-switch-repo2.png')
click(80,320); time.sleep(1.0); p=shot(wid,'navigation-open-omega.png')
remember_session('omega',p)
centers=nested_fill_centers(p); check('clicking Omega opens a task in the second workspace',len(centers)==1 and abs(centers[0]-319.5)<5.0,centers)
key('ctrl+bracketleft'); time.sleep(.95); p=shot(wid,'navigation-cross-back-alpha.png')
idx,score,scores=classify_session(p); check('Ctrl+[ navigates back across workspaces to Alpha',idx=='alpha' and score<450,(idx,score))
key('ctrl+bracketright'); time.sleep(.95); p=shot(wid,'navigation-cross-forward-omega.png')
idx,score,scores=classify_session(p); check('Ctrl+] navigates forward across workspaces to Omega',idx=='omega' and score<450,(idx,score))
key('ctrl+bracketleft'); time.sleep(.95); p=shot(wid,'navigation-cross-back-before-delete.png')
idx,score,scores=classify_session(p); check('returning to Alpha before deletion still uses history',idx=='alpha' and score<450,(idx,score))

# Deleting the current session removes all of its history entries. Alpha is the current cursor entry here.
click(650,1295); time.sleep(.2)
type_text('/delete'); key('Return'); time.sleep(.45)
click(1100,223); time.sleep(.65)
p=shot(wid,'navigation-after-delete-alpha.png')
alpha_path=sd/'alpha.json'
check('deleting Alpha removes its persisted session file',not alpha_path.exists(),str(alpha_path))
key('ctrl+bracketleft'); time.sleep(.95); p=shot(wid,'navigation-back-after-delete.png')
idx,score,scores=classify_session(p); check('deleted session entries are skipped by Ctrl+[',idx=='bravo' and score<450,(idx,score))
key('ctrl+bracketright'); time.sleep(.95); p=shot(wid,'navigation-forward-after-delete.png')
idx,score,scores=classify_session(p); check('cursor adjustment still allows Ctrl+] after deletion',idx=='omega' and score<450,(idx,score))

result={'passed':sum(c['ok'] for c in checks),'total':len(checks),'checks':checks,'app_log_tail':(OUT/'app.log').read_text(errors='replace')[-4000:]}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
print(f"passed {result['passed']} total {result['total']}")
try: proc.terminate()
except: pass
raise SystemExit(0 if result['passed']==result['total'] else 1)
