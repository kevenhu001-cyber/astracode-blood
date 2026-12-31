import subprocess,time,re,sys,json
from pathlib import Path
from PIL import Image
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
checks=[]
def check(name,ok,detail=''):
 checks.append({'name':name,'pass':bool(ok),'detail':detail})
home=Path('/tmp/hooks-probe/home')
trust_path=home/'trusted-folders.json'
check('fixture starts without trusted folder record',not trust_path.exists(),str(trust_path.exists()))
click(64,699,1.5)
click(430,138,.45)
click(420,246,.45)
click(700,245,1.2)
# The untrusted notice's real Trust workspace button.
click(1103,213,1.2)
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/hooks-blood-trusted.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
trusted=[]
if trust_path.exists():
 try: trusted=json.loads(trust_path.read_text())
 except Exception: trusted=[]
check('trust click writes real workspace trust record','/tmp/hooks-probe/repo' in trusted,json.dumps(trusted))
im=Image.open('/tmp/hooks-blood-trusted.png').convert('RGB')
row_samples=[im.getpixel((px,py)) for px,py in [(500,230),(500,260),(900,260),(500,292)]]
check('trusted workspace renders real hook list surface',any(tuple(c)==(33,33,33) for c in row_samples),str(row_samples))
bright_row=0
for py in range(220,330):
 for px in range(360,1120):
  if max(im.getpixel((px,py)))>140: bright_row+=1
check('trusted workspace row text ink appears',bright_row>100,str(bright_row))
# Original Astracode trust control is reversible; verify Untrust really revokes the record.
click(1108,331,1.2)
untrusted=[]
if trust_path.exists():
 try: untrusted=json.loads(trust_path.read_text())
 except Exception: untrusted=[]
check('untrust click removes workspace trust record','/tmp/hooks-probe/repo' not in untrusted,json.dumps(untrusted))
subprocess.run(['import','-window',wid,'/tmp/hooks-blood-untrusted-after-revoke.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
im2=Image.open('/tmp/hooks-blood-untrusted-after-revoke.png').convert('RGB')
notice_samples=[im2.getpixel((px,py)) for px,py in [(500,190),(500,240),(900,240)]]
check('untrust restores blocked workspace notice',any(tuple(c)==(34,34,34) for c in notice_samples),str(notice_samples))
result={'pass':all(c['pass'] for c in checks),'passed':sum(c['pass'] for c in checks),'total':len(checks),'checks':checks,'trusted':trusted,'afterUntrust':untrusted}
print(json.dumps(result,indent=2))
sys.exit(0 if result['pass'] else 1)
