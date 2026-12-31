import json, os, re, signal, subprocess, sys, time
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import validate_terminal_static as vt

ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/terminal-behavior'); OUT.mkdir(exist_ok=True)

def run(args, **kw): return subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)
def cap(args): return subprocess.run(args,text=True,capture_output=True)

def window():
    wid=cap(['xdotool','search','--name','Astracode']).stdout.strip().splitlines()[-1]
    out=cap(['xdotool','search','--name','Astracode','getwindowgeometry','--shell']).stdout
    vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
    return wid,int(vals['X']),int(vals['Y'])

def shot(wid,name):
    path=OUT/name
    run(['import','-window',wid,str(path)])
    return path

def click(wx,wy,lx,ly):
    run(['xdotool','mousemove',str(wx+lx),str(wy+ly),'mousedown','1'])
    time.sleep(.05); run(['xdotool','mouseup','1'])

def key(name): run(['xdotool','key',name])
def type_text(text): run(['xdotool','type','--delay','12',text])
def config(): return json.loads((Path('/tmp/terminal-probe/home/config.json')).read_text())
def pixel_near(path,x,y,pred,r=2):
    im=Image.open(path).convert('RGB')
    for yy in range(y-r,y+r+1):
        for xx in range(x-r,x+r+1):
            if pred(im.getpixel((xx,yy))): return True
    return False

def terminal_bg_count(path):
    im=Image.open(path).convert('RGB')
    return sum(1 for y in range(im.height) for x in range(im.width) if im.getpixel((x,y))==(15,17,22))

def crop_tuple(path,box):
    im=Image.open(path).convert('RGB')
    return im.crop(box)

checks=[]
def check(name,ok,detail=''):
    checks.append({'name':name,'ok':bool(ok),'detail':detail})
    print(('ok ' if ok else 'not ok ')+name+((' - '+str(detail)) if detail else ''))

# Fresh real desktop fixture.
subprocess.run(['python3',str(ROOT/'tools/zcode-ui-port/validation/probe_blood_terminal_fixture.py')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(2.0)
wid,wx,wy=window()
run(['xdotool','windowsize',wid,'1280','1400'])
run(['xdotool','windowmove',wid,'0','0'])
time.sleep(.7)
wid,wx,wy=window()

# Render the same real shell output once with profile inheritance disabled, using the upstream fallback stack.
click(wx,wy,200,1368)
time.sleep(.9)
open_shot=shot(wid,'terminal-open-default.png')
check('terminal opens real shell pane',terminal_bg_count(open_shot)>100000,terminal_bg_count(open_shot))
click(wx,wy,600,1260)
time.sleep(.2)
type_text('echo MMMMMMMMiiiiiiiiWWWWWWWW')
key('Return')
time.sleep(.8)
default_shot=shot(wid,'terminal-font-default.png')

# Hide terminal, open Terminal settings and edit the generated upstream input.
click(wx,wy,200,1368)
time.sleep(.35)
click(wx,wy,234,1368)
time.sleep(.8)
click(wx,wy,129,266)
time.sleep(.9)
settings_shot=shot(wid,'settings-initial.png')
feat=vt.features(settings_shot)
card_x=feat['card_x']; card_top=feat['card_top']
input_x=card_x+277; input_y=card_top+216
save_x=card_x+787; save_y=card_top+150
switch_x=card_x+789; switch_y=card_top+50
check('terminal settings card detected',card_x==351 and 100<=card_top<=140,{'x':card_x,'top':card_top})
check('save initially disabled',pixel_near(settings_shot,save_x,save_y,lambda p: 130<=p[0]<=170 and p[0]==p[1]==p[2]))

# The isolated fixture starts with inheritance off but contains a real kitty config.
# Enabling the upstream profile switch must detect that file and rebind the pane.
click(wx,wy,switch_x,switch_y)
time.sleep(.55)
check('profile switch enables system font detection',config().get('terminal_inherit_profile') is True,config().get('terminal_inherit_profile'))
key('Escape')
time.sleep(.7)
click(wx,wy,200,1368)
time.sleep(.9)
detected_shot=shot(wid,'terminal-font-detected.png')
time.sleep(1.5)
detected_settled_shot=shot(wid,'terminal-font-detected-settled.png')
fb=crop_tuple(default_shot,(284,1224,520,1265)); det=crop_tuple(detected_shot,(284,1224,520,1265))
detect_diff=sum(1 for pa,pb in zip(fb.getdata(),det.getdata()) if pa!=pb) if fb.size==det.size else 999999
check('kitty profile Courier font detection changes rendered glyphs',detect_diff>100,detect_diff)
click(wx,wy,200,1368)
time.sleep(.35)
click(wx,wy,234,1368)
time.sleep(.8)
click(wx,wy,129,266)
time.sleep(.8)
settings_shot=shot(wid,'settings-before-font-edit.png')
feat=vt.features(settings_shot)
card_x=feat['card_x']; card_top=feat['card_top']
input_x=card_x+277; input_y=card_top+216
save_x=card_x+787; save_y=card_top+150
switch_x=card_x+789; switch_y=card_top+50

click(wx,wy,input_x,input_y)
time.sleep(.2)
type_text('  JetBrains Mono  ')
time.sleep(.4)
dirty_shot=shot(wid,'settings-font-dirty.png')
check('dirty draft enables save',pixel_near(dirty_shot,save_x,save_y,lambda p: p[0]>235 and p[1]>235 and p[2]>235))
key('Return')
time.sleep(.8)
saved_enter_shot=shot(wid,'settings-font-saved-enter.png')
check('enter trims and persists terminal font',config().get('terminal_font_family')=='JetBrains Mono',config().get('terminal_font_family'))
check('save disabled after enter commit',pixel_near(saved_enter_shot,save_x,save_y,lambda p: 130<=p[0]<=170 and p[0]==p[1]==p[2]))

# Exercise the separate upstream Save click path with a comma fallback list.
type_text(', monospace')
time.sleep(.35)
dirty_click_shot=shot(wid,'settings-font-dirty-click.png')
check('comma fallback draft enables save',pixel_near(dirty_click_shot,save_x,save_y,lambda p: p[0]>235 and p[1]>235 and p[2]>235))
click(wx,wy,save_x,save_y)
time.sleep(.8)
check('save button persists comma fallback font list',config().get('terminal_font_family')=='JetBrains Mono, monospace',config().get('terminal_font_family'))

# Exercise the real profile switch persistence both ways.
click(wx,wy,switch_x,switch_y)
time.sleep(.55)
check('profile switch persists disabled',config().get('terminal_inherit_profile') is False,config().get('terminal_inherit_profile'))
click(wx,wy,switch_x,switch_y)
time.sleep(.55)
check('profile switch persists re-enabled',config().get('terminal_inherit_profile') is True,config().get('terminal_inherit_profile'))

# Return to the same terminal pane. Live rebinding must change the already-rendered shell text pixels.
key('Escape')
time.sleep(.7)
click(wx,wy,200,1368)
time.sleep(1.0)
custom_shot=shot(wid,'terminal-font-custom.png')
check('terminal reopens after custom font save',terminal_bg_count(custom_shot)>100000,terminal_bg_count(custom_shot))
box=(284,1224,520,1290)
a=crop_tuple(detected_shot,box); b=crop_tuple(custom_shot,box)
if a.size!=b.size:
    diff_count=0
else:
    diff_count=sum(1 for pa,pb in zip(a.getdata(),b.getdata()) if pa!=pb)
check('live terminal font rebinding changes rendered glyphs',diff_count>100,diff_count)
a.save(OUT/'terminal-font-detected-crop.png')
b.save(OUT/'terminal-font-custom-crop.png')

# Blank is a real inherit value upstream: clear the saved family and verify the pane returns to the detected system profile font.
click(wx,wy,234,1368)
time.sleep(.8)
click(wx,wy,129,266)
time.sleep(.7)
blank_settings=shot(wid,'settings-before-blank.png')
feat=vt.features(blank_settings)
input_x=feat['card_x']+277; input_y=feat['card_top']+216
save_x=feat['card_x']+787; save_y=feat['card_top']+150
click(wx,wy,input_x,input_y)
time.sleep(.2)
key('ctrl+a')
time.sleep(.1)
key('BackSpace')
time.sleep(.9)
blank_dirty=shot(wid,'settings-font-blank-dirty.png')
check('blank draft enables save',pixel_near(blank_dirty,save_x,save_y,lambda p: p[0]>235 and p[1]>235 and p[2]>235))
click(wx,wy,save_x,save_y)
time.sleep(.8)
check('blank save restores inherited font setting',config().get('terminal_font_family')=='',repr(config().get('terminal_font_family')))
key('Escape')
time.sleep(.9)
restored_shot=shot(wid,'terminal-font-restored.png')
text_box=(284,1224,520,1265)
ad=crop_tuple(detected_shot,text_box); rd=crop_tuple(restored_shot,text_box)
restore_diff=sum(1 for pa,pb in zip(ad.getdata(),rd.getdata()) if pa!=pb) if ad.size==rd.size else 999999
print('informational first-transition restore diff',restore_diff)
rd.save(OUT/'terminal-font-restored-crop.png')

# A live font change does not imply that already-shaped scrollback must be bit-identical
# to a cold-started terminal. Restart the same real configuration and compare the restored
# live pane with a fresh inherited-profile pane instead of with the first transition frame.
for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
    parts=line.strip().split(None,1)
    if len(parts)==2 and parts[1].split()[0]=='/tmp/astracode-terminal':
        try: os.kill(int(parts[0]),signal.SIGTERM)
        except ProcessLookupError: pass
time.sleep(.5)
env=os.environ.copy()
env.update({'ASTRACODE_HOME':'/tmp/terminal-probe/home','HOME':'/tmp/terminal-probe/home','XDG_CONFIG_HOME':'/tmp/terminal-probe/home/.config','XAUTHORITY':'/home/ubuntu/.Xauthority','DISPLAY':':0','XDG_SESSION_TYPE':'x11','ASTRACODE_UI_SCALE':'1.0'})
fresh_log=open('/tmp/terminal-probe/fresh-inherit.log','w')
subprocess.Popen(['/tmp/astracode-terminal'],cwd='/tmp/terminal-probe/repo',env=env,stdout=fresh_log,stderr=subprocess.STDOUT)
time.sleep(2.0)
wid,wx,wy=window()
run(['xdotool','windowsize',wid,'1280','1400'])
run(['xdotool','windowmove',wid,'0','0'])
run(['xdotool','windowactivate',wid])
time.sleep(.7)
wid,wx,wy=window()
click(wx,wy,200,1368)
time.sleep(.9)
click(wx,wy,600,1260)
time.sleep(.2)
type_text('echo MMMMMMMMiiiiiiiiWWWWWWWW')
key('Return')
time.sleep(.9)
fresh_shot=shot(wid,'terminal-font-fresh-inherit.png')
fresh_crop=crop_tuple(fresh_shot,text_box)
fresh_crop.save(OUT/'terminal-font-fresh-inherit-crop.png')
fresh_fallback_diff=sum(1 for pa,pb in zip(fresh_crop.getdata(),crop_tuple(default_shot,text_box).getdata()) if pa!=pb)
check('fresh inherited pane differs from fallback monospace',fresh_fallback_diff>100,fresh_fallback_diff)
fresh_restore_diff=sum(1 for pa,pb in zip(rd.getdata(),fresh_crop.getdata()) if pa!=pb) if rd.size==fresh_crop.size else 999999
check('blank inherit rebind matches fresh inherited profile rendering',fresh_restore_diff<40,fresh_restore_diff)
detected_settled_crop=crop_tuple(detected_settled_shot,text_box)
settled_fresh_diff=sum(1 for pa,pb in zip(detected_settled_crop.getdata(),fresh_crop.getdata()) if pa!=pb) if detected_settled_crop.size==fresh_crop.size else 999999
check('settled detected profile matches fresh inherited rendering',settled_fresh_diff<40,settled_fresh_diff)
detected_settled_crop.save(OUT/'terminal-font-detected-settled-crop.png')

result={'passed':sum(1 for c in checks if c['ok']),'total':len(checks),'checks':checks,'diff_count':diff_count,'detect_diff':detect_diff,'restore_diff':restore_diff,'fresh_restore_diff':fresh_restore_diff,'settled_fresh_diff':settled_fresh_diff}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
print(json.dumps({'passed':result['passed'],'total':result['total'],'diff_count':diff_count,'detect_diff':detect_diff,'restore_diff':restore_diff,'fresh_restore_diff':fresh_restore_diff,'settled_fresh_diff':settled_fresh_diff},indent=2))
if result['passed']!=result['total']: sys.exit(1)
