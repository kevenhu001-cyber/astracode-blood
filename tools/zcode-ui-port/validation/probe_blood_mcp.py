#!/usr/bin/env python3
"""Launch the real Blood MCP settings page on X11 and capture measurement frames."""
import argparse, json, os, shutil, signal, subprocess, time
from pathlib import Path
ROOT=Path('/home/ubuntu/repos/astracode-blood')
CAPTURE=ROOT/'tools/zcode-ui-port/validation/capture-linux-window.sh'

def run(cmd,**kw): return subprocess.run(cmd,check=True,text=True,capture_output=True,**kw)
def xdo(*a): subprocess.run(['xdotool',*map(str,a)],check=True,env={**os.environ,'DISPLAY':':0'},stdout=subprocess.DEVNULL)
def click(x,y):
 xdo('mousemove',int(round(x)),int(round(y))); time.sleep(.06); xdo('mousedown',1); time.sleep(.04); xdo('mouseup',1); time.sleep(.3)
def type_text(text):
 xdo('type','--delay','8',text); time.sleep(.12)
def capture(out): subprocess.run([str(CAPTURE),str(out)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
def window():
 out=run(['xdotool','search','--name','^Astracode$'],env={**os.environ,'DISPLAY':':0'}).stdout.strip().splitlines()
 if not out: raise RuntimeError('Astracode window not found')
 wid=out[0]; xdo('windowactivate','--sync',wid)
 geom=run(['xdotool','getwindowgeometry',wid],env={**os.environ,'DISPLAY':':0'}).stdout
 pos=next(l for l in geom.splitlines() if 'Position:' in l)
 xy=pos.split('Position:')[1].strip().split('(')[0].strip(); x,y=map(int,xy.split(','))
 return wid,x,y
def kill_old():
 for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines()[1:]:
  p=line.strip().split(None,1)
  if len(p)==2 and p[1].split(' ',1)[0].startswith('/tmp/astracode-mcp'):
   try: os.kill(int(p[0]),signal.SIGTERM)
   except ProcessLookupError: pass

def main():
 ap=argparse.ArgumentParser(); ap.add_argument('--binary',default=str(ROOT/'desktop/desktop')); ap.add_argument('--out',default='/tmp/mcp-blood-probe'); a=ap.parse_args()
 out=Path(a.out); fixture=out/'fixture'; repo=fixture/'repo'; home=fixture/'home'
 shutil.rmtree(fixture,ignore_errors=True); repo.mkdir(parents=True); home.mkdir(parents=True); out.mkdir(parents=True,exist_ok=True)
 stdio_mock=fixture/'stdio-mock.py'
 stdio_mock.write_text('''#!/usr/bin/env python3\nimport json,sys\nfor line in sys.stdin:\n    try: req=json.loads(line)\n    except Exception: continue\n    method=req.get("method")\n    rid=req.get("id")\n    if method=="initialize" and rid is not None:\n        requested=req.get("params",{}).get("protocolVersion","2025-06-18")\n        print(json.dumps({"jsonrpc":"2.0","id":rid,"result":{"protocolVersion":requested,"capabilities":{"tools":{}},"serverInfo":{"name":"stdio-probe","version":"1.0"}}}),flush=True)\n    elif method=="tools/list" and rid is not None:\n        print(json.dumps({"jsonrpc":"2.0","id":rid,"result":{"tools":[{"name":"echo","description":"probe","inputSchema":{"type":"object"}}]}}),flush=True)\n    elif method=="tools/call" and rid is not None:\n        print(json.dumps({"jsonrpc":"2.0","id":rid,"result":{"content":[{"type":"text","text":"ok"}]}}),flush=True)\n''')
 stdio_mock.chmod(0o755)
 server={'id':'measure-http','kind':'http','url':'http://127.0.0.1:18234/mcp','command':'','args':[],'token_env':'','env_names':[],'env_values':[],'header_names':[],'header_values':[],'timeout_ms':5000,'enabled':True}
 config={'providers':[],'models':[],'default_model':'','theme':'dark','permission_mode':'always-approve','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':True,'side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[server],'workspaces':[str(repo)]}
 (home/'config.json').write_text(json.dumps(config))
 binary=Path('/tmp/astracode-mcp'); kill_old(); time.sleep(.2); shutil.copy2(a.binary,binary); binary.chmod(0o755)
 Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
 for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
 for src in (ROOT/'assets/fonts').iterdir():
  if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)
 env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':':0','XDG_SESSION_TYPE':'x11'})
 log=open(out/'app.log','w'); proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
 result={'status':'ok'}
 try:
  time.sleep(3); wid,wx,wy=window(); result['window']={'id':wid,'x':wx,'y':wy}
  xdo('key','ctrl+comma'); time.sleep(.8)
  click(wx+95,wy+594); time.sleep(.9)
  click(wx+1090,wy+190); time.sleep(1.2)
  capture(out/'list.png')
  click(wx+1155,wy+190); time.sleep(.7)
  capture(out/'form.png')
  checks=[]
  def check(name, ok, detail=''):
   checks.append({'name':name,'pass':bool(ok),'detail':detail})
  # Create a real stdio server through the form, including the workspace
  # share-process switch. Positions are logical window coordinates converted
  # to desktop coordinates.
  click(wx+430,wy+210); type_text('probe-stdio')
  click(wx+430,wy+348); xdo('key','ctrl+a'); type_text('5000')
  click(wx+384,wy+456); time.sleep(.25)
  click(wx+700,wy+542); type_text('/usr/bin/python3')
  click(wx+700,wy+611); type_text(str(stdio_mock))
  click(wx+450,wy+418); time.sleep(.25)
  click(wx+450,wy+515); time.sleep(.25)
  click(wx+1060,wy+696); time.sleep(.8)
  try:
   cfg=json.loads((home/'config.json').read_text())
   created=[x for x in cfg.get('mcp_servers',[]) if x.get('id')=='probe-stdio']
   check('form create writes real stdio server',len(created)==1,json.dumps(created[0] if created else {},sort_keys=True))
   if created:
    item=created[0]
    check('form persists command args timeout and protocol pin',item.get('command')=='/usr/bin/python3' and item.get('args')==[str(stdio_mock)] and item.get('timeout_ms')==5000 and item.get('protocol_version')=='2026-07-28',json.dumps(item,sort_keys=True))
    check('share process switch persists workspace isolation',item.get('isolation')=='workspace',json.dumps(item,sort_keys=True))
  except Exception as e:
   check('form create writes real stdio server',False,str(e))
  capture(out/'after-create.png')
  # Create an HTTP server through JSON mode using a bare single-server object.
  click(wx+1155,wy+190); time.sleep(.55)
  click(wx+1145,wy+124); time.sleep(.3)
  click(wx+700,wy+256); xdo('key','ctrl+a')
  type_text('{"json-probe":{"type":"http","url":"http://127.0.0.1:18234/mcp","timeoutMs":5000,"protocolVersion":"legacy"}}')
  xdo('key','ctrl+s'); time.sleep(.8)
  try:
   cfg=json.loads((home/'config.json').read_text())
   created=[x for x in cfg.get('mcp_servers',[]) if x.get('id')=='json-probe']
   check('json mode writes real HTTP server',len(created)==1,json.dumps(created[0] if created else {},sort_keys=True))
   if created:
    item=created[0]
    check('json mode preserves url timeout and legacy protocol',item.get('url')=='http://127.0.0.1:18234/mcp' and item.get('timeout_ms')==5000 and item.get('protocol_version')=='legacy',json.dumps(item,sort_keys=True))
  except Exception as e:
   check('json mode writes real HTTP server',False,str(e))
  capture(out/'after-json.png')
  result['checks']=checks
  result['behavior_passed']=sum(1 for c in checks if c['pass'])
  result['behavior_total']=len(checks)
  result['status']='ok' if all(c['pass'] for c in checks) else 'behavior-failed'
  (out/'result.json').write_text(json.dumps(result,indent=2))
 finally:
  proc.terminate()
  try: proc.wait(timeout=2)
  except subprocess.TimeoutExpired: proc.kill()
 print(out)
if __name__=='__main__': main()
