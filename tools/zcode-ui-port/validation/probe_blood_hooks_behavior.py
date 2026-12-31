import subprocess,time,re,json,glob,os,sys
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
 time.sleep(.12)
def key(k):
 subprocess.run(['xdotool','key',k],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(.12)
click(64,699,1.5)
click(1150,195,1.2)
# Command input in new-hook form
click(950,270,.25)
type_text('/bin/echo')
# Args textarea: two lines with whitespace and an empty line
click(600,370,.25)
type_text('--first')
key('Return')
type_text('value with spaces')
key('Return')
key('Return')
type_text('--last')
# Open Advanced and prove non-object custom JSON gates Save before entering valid JSON.
click(420,520,.45)
click(500,670,.25)
type_text('[1]')
click(1060,770,.55)
home=Path('/tmp/hooks-probe/home/hooks')
blocked_count=len(list(home.glob('pretooluse-hook*.json')))
click(500,670,.2)
key('BackSpace')
key('BackSpace')
key('BackSpace')
type_text('{"customKey":"created"}')
# Save in the expanded form.
click(1060,770,1.0)
created=[]
for p in home.glob('pretooluse-hook*.json'):
 try: created.append((p,json.loads(p.read_text())))
 except Exception: pass
result={'createdCount':len(created),'invalidCustomBlocked':blocked_count==0}
if created:
 p,d=created[0];h=d['hooks']['PreToolUse'][0]['hooks'][0]
 result.update({'file':p.name,'type':h.get('type'),'command':h.get('command'),'args':h.get('args'),'timeoutMs':h.get('timeoutMs'),'enabled':h.get('enabled'),'customKey':h.get('customKey')})
 result['pass']=result['invalidCustomBlocked'] and len(created)==1 and h.get('type')=='process' and h.get('command')=='/bin/echo' and h.get('args')==['--first','value with spaces','--last'] and h.get('timeoutMs')==60000 and h.get('enabled') is True and h.get('customKey')=='created'
else:
 result['pass']=False
# reopen list and test search
click(1005,139,.25)
type_text('value with spaces')
time.sleep(.5)
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/hooks-blood-created.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
# crude ink/count evidence: file existence and JSON correctness are authoritative here
print(json.dumps(result,indent=2))
sys.exit(0 if result.get('pass') else 1)
