import json, os, re, signal, subprocess, time
from pathlib import Path
from PIL import Image

os.environ['DISPLAY']=os.environ.get('ASTRACODE_XDISPLAY',os.environ.get('DISPLAY',':0'))
ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/shortcuts-zoom'); OUT.mkdir(exist_ok=True)
HOME=Path('/tmp/shortcuts-probe/home')
REPO=Path('/tmp/shortcuts-probe/repo')
BIN=Path('/tmp/astracode-shortcuts')

def run(args, **kw): return subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)
def cap(args): return subprocess.run(args,text=True,capture_output=True)
def key(k): run(['xdotool','key',k]); time.sleep(.22)
def click(wx,wy,x,y):
    run(['xdotool','mousemove',str(wx+x),str(wy+y),'mousedown','1']); time.sleep(.05); run(['xdotool','mouseup','1'])

def window():
    wid=cap(['xdotool','search','--name','Astracode']).stdout.strip().splitlines()[-1]
    out=cap(['xdotool','search','--name','Astracode','getwindowgeometry','--shell']).stdout
    vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
    return wid,int(vals['X']),int(vals['Y'])

def shot(wid,name):
    p=OUT/name
    run(['import','-window',wid,str(p)])
    return p

def config():
    return json.load(open(HOME/'config.json'))

def main_start_x(path,y=500):
    im=Image.open(path).convert('RGB')
    for x in range(150,520):
        if all(im.getpixel((xx,y))==(22,22,22) for xx in range(x,min(x+5,im.width))):
            return x
    return -1

def app_pids():
    out=[]
    for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
        parts=line.strip().split(None,1)
        if len(parts)==2 and parts[1].split()[0]==str(BIN): out.append(int(parts[0]))
    return out

def stop_app():
    for pid in app_pids():
        try: os.kill(pid,signal.SIGTERM)
        except ProcessLookupError: pass
    time.sleep(.5)

def start_app():
    env=os.environ.copy()
    env.update({'ASTRACODE_HOME':str(HOME),'HOME':str(HOME),'XDG_CONFIG_HOME':str(HOME/'.config'),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':os.environ.get('DISPLAY',':99'),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
    log=open('/tmp/shortcuts-probe/app-zoom-restart.log','w')
    return subprocess.Popen([str(BIN)],cwd=REPO,env=env,stdout=log,stderr=subprocess.STDOUT)

checks=[]
def check(name,ok,detail=''):
    checks.append({'name':name,'ok':bool(ok),'detail':detail})
    print(('ok ' if ok else 'not ok ')+name+((' - '+str(detail)) if detail else ''))

subprocess.run(['python3',str(ROOT/'tools/zcode-ui-port/validation/probe_blood_shortcuts_fixture.py')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(2.0)
wid,wx,wy=window()
run(['xdotool','windowsize',wid,'1280','1400'])
run(['xdotool','windowmove',wid,'0','0'])
run(['xdotool','windowactivate',wid]); run(['xdotool','windowfocus',wid])
time.sleep(.8)
wid,wx,wy=window()
baseshot=shot(wid,'zoom-base.png')
base_x=main_start_x(baseshot)
check('baseline desktop zoom level is zero',config().get('desktop_zoom_level',0)==0,config().get('desktop_zoom_level'))
check('baseline sidebar/main boundary detected',260<=base_x<=275,base_x)

key('ctrl+equal')
time.sleep(1.0)
in1=shot(wid,'zoom-in-one.png')
in1_x=main_start_x(in1)
check('Ctrl+= persists upstream zoom level one',config().get('desktop_zoom_level')==1,config().get('desktop_zoom_level'))
check('Ctrl+= visibly scales native desktop UI',in1_x>=base_x+18,{'base':base_x,'zoomed':in1_x})

# Restart with the same home: desktopZoomLevel is a persisted setting, not a transient shortcut.
stop_app()
proc=start_app()
time.sleep(2.0)
wid,wx,wy=window()
run(['xdotool','windowsize',wid,'1280','1400'])
run(['xdotool','windowmove',wid,'0','0'])
time.sleep(.8)
restarted=shot(wid,'zoom-in-one-restarted.png')
restart_x=main_start_x(restarted)
check('zoom level one survives real app restart',restart_x>=base_x+18,{'base':base_x,'restarted':restart_x})

key('ctrl+minus')
time.sleep(1.0)
out0=shot(wid,'zoom-out-back-to-base.png')
out0_x=main_start_x(out0)
check('Ctrl+- returns from level one to zero',config().get('desktop_zoom_level')==0,config().get('desktop_zoom_level'))
check('Ctrl+- restores native geometry',abs(out0_x-base_x)<=2,{'base':base_x,'after':out0_x})

key('ctrl+minus')
time.sleep(1.0)
out1=shot(wid,'zoom-out-one.png')
out1_x=main_start_x(out1)
check('Ctrl+- persists upstream zoom level minus one',config().get('desktop_zoom_level')==-1,config().get('desktop_zoom_level'))
check('Ctrl+- visibly shrinks native desktop UI',0<out1_x<=base_x-15,{'base':base_x,'zoomed':out1_x})

for _ in range(4): key('ctrl+minus')
time.sleep(1.0)
check('zoom out clamps at upstream minimum level minus three',config().get('desktop_zoom_level')==-3,config().get('desktop_zoom_level'))
key('ctrl+0')
time.sleep(1.0)
resetshot=shot(wid,'zoom-reset.png')
reset_x=main_start_x(resetshot)
check('Ctrl+0 persists upstream reset zoom level zero',config().get('desktop_zoom_level')==0,config().get('desktop_zoom_level'))
check('Ctrl+0 restores baseline native geometry',abs(reset_x-base_x)<=2,{'base':base_x,'reset':reset_x})

for _ in range(6): key('ctrl+equal')
time.sleep(1.0)
check('zoom in clamps at upstream maximum level five',config().get('desktop_zoom_level')==5,config().get('desktop_zoom_level'))
key('ctrl+0')
time.sleep(1.0)
finalshot=shot(wid,'zoom-final-reset.png')
final_x=main_start_x(finalshot)
check('final reset restores baseline after maximum zoom',config().get('desktop_zoom_level')==0 and abs(final_x-base_x)<=2,{'level':config().get('desktop_zoom_level'),'base':base_x,'final':final_x})

result={'passed':sum(1 for c in checks if c['ok']),'total':len(checks),'checks':checks,'base_x':base_x,'zoomed_x':in1_x,'out_x':out1_x,'reset_x':reset_x}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
print(json.dumps({k:result[k] for k in ('passed','total','base_x','zoomed_x','out_x','reset_x')},indent=2))
if result['passed']!=result['total']: raise SystemExit(1)
