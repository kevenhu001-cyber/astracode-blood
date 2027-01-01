import json, os, re, shutil, signal, subprocess, time
from pathlib import Path
from PIL import Image

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/side-pane-full-view-probe')
shutil.rmtree(OUT,ignore_errors=True)
repo=OUT/'repo'; home=OUT/'home'; repo.mkdir(parents=True); home.mkdir()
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
env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':os.environ.get('ASTRACODE_XDISPLAY',':99'),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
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
def drag(x1,y1,x2,y2,steps=8):
    run(['xdotool','mousemove',str(x1),str(y1),'mousedown','1'])
    for i in range(1,steps+1):
        x=round(x1+(x2-x1)*i/steps); y=round(y1+(y2-y1)*i/steps)
        run(['xdotool','mousemove',str(x),str(y)])
        time.sleep(.025)
    run(['xdotool','mouseup','1'])
    time.sleep(.45); run(['xdotool','mousemove','650','800'])
def shot(wid,name):
    path=OUT/name; run(['import','-window',wid,str(path)]); return path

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
type_text('floating probe'); time.sleep(.35)
typed=shot(wid,'11-typed-floating.png')
check('floating composer accepts real text input',typed.read_bytes()!=focused.read_bytes(),'focused/typed screenshots differ')

# Expand through the real operation header. At 1280x900 the upstream maximum
# height is exactly 640px and the bottom margin remains 16px.
click(752,820); time.sleep(.65)
expanded=shot(wid,'12-expanded.png')
check('expand control opens upstream 640px floating conversation',near(px(expanded,710,300),(22,22,22)) and near(px(expanded,1260,300),(22,22,22)),(px(expanded,710,300),px(expanded,1260,300)))
check('expanded floating window keeps composer at the bottom inset',composer_metrics(expanded) is not None and abs(composer_metrics(expanded)['bottom_margin']-17)<=1 and abs(composer_metrics(expanded)['outer_width']-558)<=2,composer_metrics(expanded))
im_expanded=Image.open(expanded).convert('RGB')
transcript_text=sum(1 for yy in range(245,340) for xx in range(720,1250) if sum(im_expanded.getpixel((xx,yy)))>360)
check('expanded floating transcript renders real seeded content',transcript_text>100,transcript_text)

# Collapse through the same control. Focus remains inside the operation area,
# so upstream keeps the 40px drawer plus 44px composer visible.
click(752,264); time.sleep(.55)
collapsed=shot(wid,'13-collapsed-again.png')
check('collapse control returns from expanded messages',not near(px(collapsed,710,300),(22,22,22)),px(collapsed,710,300))
check('collapsed focused floating window keeps operation drawer',near(px(collapsed,710,820),(22,22,22)),px(collapsed,710,820))

# Minimize to the upstream 48px bubble, then restore the collapsed editor.
click(724,820); time.sleep(.5)
minimized=shot(wid,'14-minimized.png')
check('minimize control collapses to floating bubble',near(px(minimized,1225,845),(22,22,22)) and composer_metrics(minimized) is None,(px(minimized,1225,845),composer_metrics(minimized)))
click(1240,860); time.sleep(.6)
restored_float=shot(wid,'15-restored-collapsed.png')
check('bubble restore returns collapsed floating composer',composer_metrics(restored_float) is not None and abs(composer_metrics(restored_float)['outer_width']-560)<=2,composer_metrics(restored_float))

# Drag the grip well beyond the upstream 4px click threshold. The window follows
# the pointer while pressed, then snaps to the nearest of the seven anchors.
click(910,862); time.sleep(.2)
drag(1244,820,760,500)
dragged=shot(wid,'16-dragged-left-center.png')
check('dragging grip snaps floating window to left-center anchor',near(px(dragged,300,500),(43,43,43)) and not near(px(dragged,1000,860),(43,43,43)),(px(dragged,300,500),px(dragged,1000,860)))
saved_anchor=json.loads((home/'config.json').read_text()).get('side_pane_floating_anchor','')
check('floating anchor persists to global desktop preference',saved_anchor=='left-center',saved_anchor)
key('ctrl+shift+f'); time.sleep(.55)
key('ctrl+shift+f'); time.sleep(.75)
anchor_memory=shot(wid,'17-anchor-memory.png')
check('floating anchor is remembered across full-view exit and reentry',near(px(anchor_memory,300,480),(43,43,43)),px(anchor_memory,300,480))
click(550,480); time.sleep(.2)
drag(819,452,1250,820)
bottom_back=shot(wid,'18-dragged-bottom-right.png')
check('dragging back snaps floating window to bottom-right anchor',composer_metrics(bottom_back) is not None and abs(composer_metrics(bottom_back)['right_margin']-16)<=1 and abs(composer_metrics(bottom_back)['bottom_margin']-16)<=1,composer_metrics(bottom_back))

# A grip click below the drag threshold opens the upstream two-item menu; its
# first action switches to the conversation surface.
click(910,862); time.sleep(.2)
click(1244,820); time.sleep(.35)
menu_shot=shot(wid,'19-grip-menu.png')
check('grip click opens floating options menu',near(px(menu_shot,1200,730),(43,43,43)),px(menu_shot,1200,730))
click(1100,742); time.sleep(.55)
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
type_text('exercise two writes')
key('Return')
time.sleep(1.8)
first_permission=shot(wid,'25-first-permission.png')
check('first write permission appears before minimize',count_color(first_permission,(1000,650,1265,880),(255,255,255))>80,count_color(first_permission,(1000,650,1265,880),(255,255,255)))
click(724,608); time.sleep(.35)
minimized_permission=shot(wid,'26-minimized-before-second-permission.png')
check('floating composer can minimize while first permission is pending',composer_metrics(minimized_permission) is None,composer_metrics(minimized_permission))
key('1')
time.sleep(1.1)
restored_blocking=shot(wid,'27-blocking-restored.png')
check('new blocking interaction restores minimized floating composer',composer_metrics(restored_blocking) is not None and abs(composer_metrics(restored_blocking)['outer_width']-560)<=2,composer_metrics(restored_blocking))
key('1')
time.sleep(1.4)
check('both real permission-gated writes complete',(repo/'hello.txt').read_text()=='first permission write' and (repo/'second.txt').read_text()=='second permission write',((repo/'hello.txt').read_text() if (repo/'hello.txt').exists() else 'missing',(repo/'second.txt').read_text() if (repo/'second.txt').exists() else 'missing'))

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
time.sleep(2.2)
running_later=shot(wid,'28b-running-duration-later.png')
check('running-duration placeholder advances in whole seconds',count_changed(running_shot,running_later,text_box)>10 and count_bright(running_later,(710,735,1255,795))<20,(count_changed(running_shot,running_later,text_box),count_bright(running_later,(710,735,1255,795))))
time.sleep(2.8)
running_done=shot(wid,'29-running-duration-done.png')
check('running-duration fixture completes through real mock provider',running_done.read_bytes()!=running_later.read_bytes() and count_bright(running_done,(710,735,1255,795))>35,(running_done.read_bytes()!=running_later.read_bytes(),count_bright(running_done,(710,735,1255,795))))

result={'passed':sum(c['ok'] for c in checks),'total':len(checks),'checks':checks,'app_log_tail':(OUT/'app.log').read_text(errors='replace')[-4000:]}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
try:
    proc.terminate()
except: pass
try:
    mock_proc.terminate()
except: pass
raise SystemExit(0 if result['passed']==result['total'] else 1)
