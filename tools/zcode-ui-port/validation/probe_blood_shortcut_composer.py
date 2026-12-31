import json, os, re, signal, subprocess, sys, time
from pathlib import Path
from PIL import Image
import numpy as np

os.environ['DISPLAY']=os.environ.get('ASTRACODE_XDISPLAY',os.environ.get('DISPLAY',':0'))
ROOT=Path('/home/ubuntu/repos/astracode-blood')
OUT=Path('/tmp/shortcuts-composer'); OUT.mkdir(exist_ok=True)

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
def config(): return json.loads((Path('/tmp/shortcuts-probe/home/config.json')).read_text())
def bright_count(path,box=(430,520,700,575),threshold=180):
    im=Image.open(path).convert('RGB').crop(box)
    return sum(1 for p in im.getdata() if min(p)>=threshold)

def diff_count(a_path,b_path,box=(430,500,1120,650),threshold=8):
    a=np.array(Image.open(a_path).convert('RGB').crop(box),dtype=np.int16)
    b=np.array(Image.open(b_path).convert('RGB').crop(box),dtype=np.int16)
    return int(np.sum(np.max(np.abs(a-b),axis=2)>threshold))

def table_rows(path):
    im=Image.open(path).convert('RGB')
    rows=[]
    for y in range(160,390):
        count=sum(1 for x in range(350,1185) if im.getpixel((x,y))==(45,45,45))
        if count>700: rows.append(y)
    flat=[]
    for y in rows:
        if not flat or y>flat[-1]+1: flat.append(y)
    return flat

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

# Rebind composerSend through the real Shortcuts UI to Ctrl+Enter.
key('ctrl+comma')
time.sleep(.9)
click(wx,wy,129,300)
time.sleep(1.2)
click(wx,wy,1040,139)
time.sleep(.2)
key('ctrl+a')
time.sleep(.05)
type_text('send message')
time.sleep(.55)
click(wx,wy,725,251)
time.sleep(.35)
key('ctrl+Return')
time.sleep(.8)
check('composerSend Ctrl+Enter override persists',config().get('shortcut_bindings',{}).get('composerSend')==['CmdOrCtrl+Enter'],config().get('shortcut_bindings',{}).get('composerSend'))
key('Escape')
time.sleep(.9)
closed=shot(wid,'composer-settings-closed.png')
check('settings closes before composer runtime test',len(table_rows(closed))==0,table_rows(closed))

# Draft-empty composer is centered. Click its shell, type text, then press bare Enter.
# With send remapped away, upstream semantics make bare Enter fall through to newline.
click(wx,wy,700,548)
time.sleep(.25)
type_text('abc')
time.sleep(.35)
typed=shot(wid,'composer-typed.png')
typed_bright=bright_count(typed)
key('Return')
time.sleep(.65)
after_enter=shot(wid,'composer-after-bare-enter.png')
enter_bright=bright_count(after_enter)
check('typed composer text is visible before Enter',typed_bright>10,typed_bright)
enter_diff=diff_count(typed,after_enter)
check('bare Enter falls through to newline instead of sending',enter_bright>=max(8,int(typed_bright*.6)) and 100<enter_diff<5000,{'typed':typed_bright,'after_enter':enter_bright,'localized_diff':enter_diff})

# The rebound Ctrl+Enter chord is the real send action and clears the multiline composer.
key('ctrl+Return')
time.sleep(.9)
after_send=shot(wid,'composer-after-ctrl-enter.png')
send_bright=bright_count(after_send)
check('Ctrl+Enter sends and clears composer',send_bright<max(8,int(enter_bright*.35)),{'after_enter':enter_bright,'after_send':send_bright})

result={'passed':sum(1 for c in checks if c['ok']),'total':len(checks),'checks':checks,'typed_bright':typed_bright,'enter_bright':enter_bright,'send_bright':send_bright,'enter_diff':enter_diff}
(OUT/'result.json').write_text(json.dumps(result,indent=2))
print(json.dumps({k:result[k] for k in ('passed','total','typed_bright','enter_bright','send_bright')},indent=2))
if result['passed']!=result['total']: sys.exit(1)
