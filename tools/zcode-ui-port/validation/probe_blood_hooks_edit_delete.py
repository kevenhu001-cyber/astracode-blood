import subprocess,time,re,json,os,sys
from pathlib import Path
subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_hooks_fixture.py'],stdout=subprocess.DEVNULL)
time.sleep(2.0)
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.2)
subprocess.run(['xdotool','key','ctrl+comma'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.7)
out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out)); x=int(vals['X']); y=int(vals['Y'])
def click(lx,ly,delay=.35):
 subprocess.run(['xdotool','mousemove',str(x+lx),str(y+ly),'mousedown','1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 time.sleep(.06); subprocess.run(['xdotool','mouseup','1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(delay)
def type_text(text):
 subprocess.run(['xdotool','type','--delay','8','--',text],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 time.sleep(.15)
def key(k):
 subprocess.run(['xdotool','key',k],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(.15)
def hook_file(name):
 p=Path('/tmp/hooks-probe/home/hooks')/name
 return json.loads(p.read_text()) if p.exists() else None
result={'steps':[]}
click(64,699,1.5)
# Toggle the process row off and back on; verify real persistence each time.
click(1150,326,.55)
d=hook_file('pre-tool.json')
off=d['hooks']['PreToolUse'][0]['hooks'][0].get('enabled') if d else None
click(1150,326,.55)
d=hook_file('pre-tool.json')
on=d['hooks']['PreToolUse'][0]['hooks'][0].get('enabled') if d else None
result['toggle']={'off':off,'on':on,'pass':off is False and on is True}
# Edit the shell-command hook and verify semantic fields survive the rewrite.
click(600,258,1.2)
click(900,270,.25)
key('ctrl+a')
type_text('echo edited-command')
click(1060,455,1.0)
d=hook_file('session-start.json')
h=d['hooks']['SessionStart'][0]['hooks'][0] if d else {}
result['edit']={'command':h.get('command'),'async':h.get('async'),'shell':h.get('shell'),'timeout':h.get('timeout'),'pass':h.get('command')=='echo edited-command' and h.get('async') is True and h.get('shell') is True and h.get('timeout')==12}
# Open delete confirmation; Cancel must preserve the file.
click(600,258,1.2)
click(400,455,.45)
click(650,440,.55)
result['cancelDelete']={'exists':hook_file('session-start.json') is not None}
# Confirm delete; only now the file may disappear.
click(400,455,.45)
click(780,440,1.0)
result['confirmDelete']={'exists':hook_file('session-start.json') is not None}
result['deletePass']=result['cancelDelete']['exists'] is True and result['confirmDelete']['exists'] is False
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/hooks-blood-edit-delete.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
result['pass']=result['toggle']['pass'] and result['edit']['pass'] and result['deletePass']
print(json.dumps(result,indent=2))
sys.exit(0 if result['pass'] else 1)
