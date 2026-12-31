import subprocess,time,re,json,sys
from pathlib import Path
subprocess.run(['python3','/home/ubuntu/repos/astracode-blood/tools/zcode-ui-port/validation/probe_blood_behavior_fixture.py'],stdout=subprocess.DEVNULL)
time.sleep(2.0)
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.2)
subprocess.run(['xdotool','key','ctrl+comma'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(.8)
out=subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'],text=True,capture_output=True).stdout
vals=dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)',out))
if not vals:
 print(json.dumps({'pass':False,'error':'no window'})); sys.exit(1)
x=int(vals['X']); y=int(vals['Y'])
def click(lx,ly,delay=.45):
 subprocess.run(['xdotool','mousemove',str(x+lx),str(y+ly),'mousedown','1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 time.sleep(.06); subprocess.run(['xdotool','mouseup','1'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(delay)
def key(k,delay=.18):
 subprocess.run(['xdotool','key',k],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(delay)
def type_text(text):
 subprocess.run(['xdotool','type','--delay','10','--',text],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(.2)
def config():
 return json.loads(Path('/tmp/behavior-probe/home/config.json').read_text())
# Open Behavior nav row in the current Astracode IA.
click(64,411,.8)
# Toggle all three implemented switches.
click(1150,181,.55)
click(1150,407,.55)
click(1150,495,.55)
c=config()
checks={
 'token_on':c.get('total_tokens_reminder_enabled') is True,
 'reasoning_off':c.get('message_stream_show_reasoning') is False,
 'todos_on':c.get('message_stream_show_todos') is True,
}
# Commit reply language with Enter.
click(1000,308,.35)
type_text('English')
key('Return',.5)
c=config(); checks['enter_commit']=c.get('reply_language')=='English'
# Blur commits an uncommitted draft; the same click also toggles the token row back off.
click(1000,308,.25)
key('ctrl+a',.15)
type_text('French')
click(1150,181,.65)
c=config()
checks['blur_commit']=c.get('reply_language')=='French'
checks['token_toggle_back']=c.get('total_tokens_reminder_enabled') is False
# Whitespace commits as the empty follow-conversation-language value.
click(1000,308,.25)
key('ctrl+a',.15)
type_text('   ')
key('Return',.5)
c=config(); checks['trim_commit_empty']=c.get('reply_language')==''
# Escape reverts an uncommitted draft (and may close settings afterward).
click(1000,308,.25)
key('ctrl+a',.15)
type_text('EscapeDraft')
key('Escape',.45)
c=config(); checks['escape_revert']=c.get('reply_language')==''
wid=subprocess.run(['xdotool','search','--name','Astracode'],text=True,capture_output=True).stdout.strip().splitlines()[-1]
subprocess.run(['import','-window',wid,'/tmp/behavior-blood-interactions.png'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
result={'pass':all(checks.values()),'checks':checks,'config':{k:c.get(k) for k in ['total_tokens_reminder_enabled','message_stream_show_reasoning','message_stream_show_todos','reply_language']}}
Path('/tmp/behavior-probe-result.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result,indent=2))
sys.exit(0 if result['pass'] else 1)
