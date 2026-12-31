import subprocess,time,re,json,os
from PIL import Image
ROOT='/home/ubuntu/repos/astracode-blood'
OUT='/tmp/hooks-probe'
def run(args):return subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def launch():
 subprocess.run(['python3',ROOT+'/tools/zcode-ui-port/validation/probe_blood_hooks_fixture.py'],stdout=subprocess.DEVNULL)
 time.sleep(2.0)
 run(['xdotool','search','--name','Astracode','windowactivate','--sync']);time.sleep(.2)
 run(['xdotool','key','ctrl+comma']);time.sleep(.7)
 out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
 vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out));return int(vals['X']),int(vals['Y'])
def click(x,y,lx,ly,delay=.45):
 run(['xdotool','mousemove',str(x+lx),str(y+ly),'mousedown','1']);time.sleep(.06);run(['xdotool','mouseup','1']);time.sleep(delay)
def key(k,delay=.25):
 run(['xdotool','keydown',k]);time.sleep(.06);run(['xdotool','keyup',k]);time.sleep(delay)
def shot(path):
 wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
 run(['import','-window',wid,path]);return Image.open(path).convert('RGB')
def open_edit(x,y):
 click(x,y,64,699,1.5);click(x,y,700,250,1.2)
def open_event(x,y):click(x,y,464,206,.55)
x,y=launch();open_edit(x,y);open_event(x,y)
im=shot('/tmp/hooks-select-kbd-open.png')
checks=[]
def add(name,ok,detail=None):checks.append({'name':name,'pass':bool(ok),'detail':detail})
def px(im,x,y):return im.getpixel((x,y))
add('initial selected item highlighted',px(im,520,205)==(54,54,54),px(im,520,205))
click(x,y,700,600,.55);im=shot('/tmp/hooks-select-kbd-outside.png')
add('outside click closes menu',px(im,400,300)!=(43,43,43) and px(im,520,205)!=(54,54,54),[px(im,400,300),px(im,520,205)])
key('Down',.5);im=shot('/tmp/hooks-select-kbd-reopen.png')
add('arrow down reopens after outside dismissal',px(im,520,205)==(54,54,54),px(im,520,205))
key('Escape',.5);im=shot('/tmp/hooks-select-kbd-escape.png')
add('escape closes menu',px(im,400,300)!=(43,43,43) and px(im,520,205)!=(54,54,54),[px(im,400,300),px(im,520,205)])
key('Down',.45);im=shot('/tmp/hooks-select-kbd-open-key.png')
add('arrow down opens closed select',px(im,520,205)==(54,54,54),px(im,520,205))
key('Down',.65);im=shot('/tmp/hooks-select-kbd-arrow.png')
add('arrow down moves highlight not selection',px(im,520,235)==(54,54,54) and px(im,520,205)==(43,43,43),[px(im,520,235),px(im,520,205)])
key('p',.55);im=shot('/tmp/hooks-select-kbd-typeahead.png')
add('typeahead p highlights PreToolUse',px(im,520,270)==(54,54,54) and px(im,520,235)==(43,43,43),[px(im,520,270),px(im,520,235)])
key('Return',.45);im=shot('/tmp/hooks-select-kbd-accept.png')
add('enter accepts highlighted item and closes',px(im,400,300)!=(43,43,43) and px(im,520,270)!=(54,54,54),[px(im,400,300),px(im,520,270)])
click(x,y,1058,448,.8)
path=OUT+'/home/hooks/session-start.json'
try:
 data=json.load(open(path))
 groups=data.get('hooks',{})
 group=next(iter(groups.values()),[{}])[0] if groups else {}
 entries=group.get('hooks',[{}])
 entry=entries[0] if entries else {}
 event=next(iter(groups.keys()),None)
 command=entry.get('command')
except Exception as e:
 event='read-error:'+str(e);command=None
add('accepted event persisted after save',event=='PreToolUse',{'event':event,'command':command,'path':path})
passed=sum(c['pass'] for c in checks)
print(json.dumps({'pass':passed==len(checks),'passed':passed,'total':len(checks),'checks':checks},indent=2))
raise SystemExit(0 if passed==len(checks) else 1)
