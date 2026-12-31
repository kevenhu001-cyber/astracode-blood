import json, os, shutil, signal, subprocess, time
from pathlib import Path
ROOT=Path('/home/ubuntu/repos/astracode-blood'); out=Path('/tmp/hooks-probe'); shutil.rmtree(out,ignore_errors=True); repo=out/'repo'; home=out/'home'; repo.mkdir(parents=True); home.mkdir()
(home/'hooks').mkdir(parents=True)
(repo/'.astra/hooks').mkdir(parents=True)
(home/'hooks/session-start.json').write_text(json.dumps({'hooks':{'SessionStart':[{'matcher':'','hooks':[{'type':'command','command':'echo session-start','async':True,'shell':True,'timeout':12,'enabled':False}]}]}},indent=2))
(home/'hooks/pre-tool.json').write_text(json.dumps({'hooks':{'PreToolUse':[{'matcher':'Write|Edit','hooks':[{'type':'process','command':'python3','args':['scripts/check.py','--fast'],'timeoutMs':4500,'enabled':True,'statusMessage':'Checking workspace'}]}]}},indent=2))
(repo/'.astra/hooks/project-hook.json').write_text(json.dumps({'hooks':{'PostToolUse':[{'matcher':'shell','hooks':[{'type':'command','command':'echo project-hook','timeout':7,'enabled':True}]}]}},indent=2))
config={'providers': [], 'models': [], 'default_model': '', 'theme':'dark','permission_mode':'always-approve','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':True,'side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo)]}
(home/'config.json').write_text(json.dumps(config))
for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
 p=line.strip().split(None,1)
 if len(p)==2 and p[1].split()[0].startswith('/tmp/astracode-hooks'):
  try: os.kill(int(p[0]),signal.SIGTERM)
  except: pass
time.sleep(.2)
binary=Path('/tmp/astracode-hooks'); shutil.copy2(ROOT/'desktop/desktop',binary); binary.chmod(0o755)
Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
for src in (ROOT/'assets/fonts').iterdir():
 if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)
bindir=out/'bin'; bindir.mkdir()
fake_open=bindir/'xdg-open'
fake_open.write_text('#!/bin/sh\nprintf "%s\\n" "$@" >> /tmp/hooks-probe/opened.txt\n')
fake_open.chmod(0o755)
env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':':0','XDG_SESSION_TYPE':'x11','PATH':str(bindir)+':'+os.environ.get('PATH','')})
log=open(out/'app.log','w'); proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
print(proc.pid,repo,home)
