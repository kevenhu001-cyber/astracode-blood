import json, os, re, shutil, signal, subprocess, time
from pathlib import Path
from PIL import Image

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/side-pane-menu-collision-probe')
shutil.rmtree(OUT,ignore_errors=True)
OUT.mkdir(parents=True)
repo=OUT/'repo'; repo.mkdir()

def workspace_key(path):
    h=0xcbf29ce484222325
    for b in path.encode(): h=((h^b)*0x100000001b3)&((1<<64)-1)
    return ''.join('0123456789abcdef'[(h>>((15-i)*4))&0xf] for i in range(16))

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
    path=OUT/name
    path.unlink(missing_ok=True)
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

def kill_copies():
    for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
        parts=line.strip().split(None,1)
        if len(parts)==2 and parts[1].split()[0].startswith('/tmp/astracode-side-pane-collision'):
            try: os.kill(int(parts[0]),signal.SIGTERM)
            except: pass
    time.sleep(.35)

kill_copies()
binary=Path('/tmp/astracode-side-pane-collision'); shutil.copy2(ROOT/'desktop/desktop',binary); binary.chmod(0o755)
Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
for src in (ROOT/'assets/fonts').iterdir():
    if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)

checks=[]
def check(name,ok,detail=''):
    checks.append({'name':name,'ok':bool(ok),'detail':detail})
    print(('ok ' if ok else 'not ok ')+name+((' - '+str(detail)) if detail else ''))

reference=json.loads((ROOT/'evidence/zcode-side-pane-full-view/radix-popper-reference.json').read_text())
check('browser radix reference records exact zero-padding top flip',reference['top-edge']['side']=='bottom' and reference['top-edge']['content']['y']==36,reference['top-edge'])
check('browser radix reference records horizontal shift clamping',reference['left-edge']['content']['x']==0 and reference['right-outside']['content']['x']==1072,{'left':reference['left-edge']['content'],'right':reference['right-outside']['content']})
check('browser radix reference records best-fit constrained viewport placement',reference['small-top']['content']['y']==36 and reference['small-top']['side']=='bottom' and reference['small-middle']['content']['y']==-25 and reference['small-middle']['side']=='top',{'small_top':reference['small-top'],'small_middle':reference['small-middle']})

def write_home(home,anchor):
    home.mkdir(parents=True)
    config={'providers':[{'id':'mock','kind':'openai','base_url':'http://127.0.0.1:18231/v1','api_key_env':'','api_key':'mock-key','enabled':True}], 'models':[{'id':'mock-model','provider_id':'mock','model':'mock-model','display_name':'Mock Model','context_window':128000,'input_cost_per_million':1.25,'output_cost_per_million':2.5,'reasoning':True,'enabled':True}], 'default_model':'mock-model', 'theme':'dark','permission_mode':'default','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':False,'terminal_font_family':'','side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo)],'total_tokens_reminder_enabled':False,'message_stream_show_reasoning':True,'message_stream_show_todos':False,'reply_language':'','ui_font_size_px':14,'code_light_theme':'github-light','code_dark_theme':'github-dark','code_show_line_numbers':True,'code_wrap_long_lines':False,'code_font_size_px':12,'shortcut_bindings':{},'side_pane_floating_anchor':anchor}
    (home/'config.json').write_text(json.dumps(config))
    sd=home/'sessions'/workspace_key(str(repo)); sd.mkdir(parents=True)
    (sd/'alpha.json').write_text(json.dumps({'id':'alpha','workspace':str(repo),'title':'Floating task','model':'','created_at':'100','updated_at':'100','messages':[{'role':'user','content':'collision probe','name':'','tool_call_id':'','tool_calls':[],'reasoning':'','error':False}], 'total_usage':{'input_tokens':0,'output_tokens':0,'reasoning_tokens':0,'cached_input_tokens':0,'cost_usd':0.0},'pinned':False,'permission_mode':'','plan_return_mode':''}))

def scenario(anchor,input_y,drawer_y,composer_y,grip_y,menu_sample_y,menu_rail_y,top_border_y,flipped):
    home=OUT/('home-'+anchor)
    write_home(home,anchor)
    env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','ASTRACODE_SIDE_PANE_MENU_MS':'750','DISPLAY':os.environ.get('ASTRACODE_XDISPLAY',':99'),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
    log=open(OUT/(anchor+'-app.log'),'w')
    proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
    os.environ['DISPLAY']=env['DISPLAY']
    try:
        wid,wx,wy,ww,wh=window()
        run(['xdotool','windowsize',wid,'1280','900'])
        run(['xdotool','windowmove',wid,'0','0'])
        try:
            run(['xdotool','windowactivate',wid]); run(['xdotool','windowfocus',wid])
        except: pass
        time.sleep(.8)
        click(80,290); time.sleep(.85)
        key('ctrl+shift+f'); time.sleep(.85)
        click(910,input_y); time.sleep(.55)
        before=shot(wid,anchor+'-before-menu.png')
        check(anchor+' anchor focuses floating composer at measured position',near(px(before,710,drawer_y),(22,22,22)) and near(px(before,1000,composer_y),(43,43,43)),{'drawer':px(before,710,drawer_y),'composer':px(before,1000,composer_y)})
        click(1243,grip_y); time.sleep(1.0)
        menu=shot(wid,anchor+'-menu.png')
        before_pixels={'sample':px(before,1200,menu_sample_y),'left_rail':px(before,1048,menu_rail_y),'right_rail':px(before,1255,menu_rail_y)}
        menu_pixels={'sample':px(menu,1200,menu_sample_y),'left_rail':px(menu,1048,menu_rail_y),'right_rail':px(menu,1255,menu_rail_y),'top_border':px(menu,1100,top_border_y)}
        check(anchor+' anchor opens floating menu at collision-aware position',near(menu_pixels['sample'],(43,43,43)) and near(menu_pixels['left_rail'],(98,98,98),8) and near(menu_pixels['right_rail'],(98,98,98),8) and not (near(before_pixels['left_rail'],(98,98,98),8) and near(before_pixels['right_rail'],(98,98,98),8)),{'before':before_pixels,'menu':menu_pixels})
        if flipped:
            check('top anchor flips menu below grip to extracted zero-padding position',near(menu_pixels['top_border'],(98,98,98),12),menu_pixels)
        else:
            top_scan=[(y,px(menu,1200,y)) for y in range(729,736)]
            check('bottom anchor keeps menu above grip at extracted zero-padding position',sum(px(menu,1200,732))/3>50 and sum(px(menu,1200,733))/3>50 and sum(px(menu,1200,731))/3<45,top_scan)
    finally:
        try: proc.terminate(); proc.wait(timeout=2)
        except:
            try: proc.kill()
            except: pass
        time.sleep(.35)

scenario('top-right',85,70,126,84,100,106,98,True)
scenario('bottom-right',862,820,862,820,740,740,733,False)

result={'passed':sum(c['ok'] for c in checks),'total':len(checks),'checks':checks}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
raise SystemExit(0 if result['passed']==result['total'] else 1)
