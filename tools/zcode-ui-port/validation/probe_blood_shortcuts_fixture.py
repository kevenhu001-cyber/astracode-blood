import json, os, shutil, signal, subprocess, time
from pathlib import Path
ROOT=Path('/home/ubuntu/repos/astracode-blood'); out=Path('/tmp/shortcuts-probe'); shutil.rmtree(out,ignore_errors=True); repo=out/'repo'; home=out/'home'; repo.mkdir(parents=True); home.mkdir()
config={'providers': [{'id':'mock','kind':'openai','base_url':'http://127.0.0.1:18231/v1','api_key_env':'','api_key':'mock-key','enabled':True}], 'models': [{'id':'mock-model','provider_id':'mock','model':'mock-model','display_name':'Mock Model','context_window':128000,'input_cost_per_million':1.25,'output_cost_per_million':2.5,'reasoning':True,'enabled':True}], 'default_model': 'mock-model', 'theme':'dark','permission_mode':'always-approve','permission_allow':[],'permission_deny':[],'reasoning_effort':'xhigh','terminal_inherit_profile':False,'terminal_font_family':'','side_pane_width':520.0,'sidebar_width':264.0,'sidebar_view':'projects','file_nav_width':240.0,'mcp_servers':[],'workspaces':[str(repo)],'total_tokens_reminder_enabled':False,'message_stream_show_reasoning':True,'message_stream_show_todos':False,'reply_language':'','ui_font_size_px':14,'code_light_theme':'github-light','code_dark_theme':'github-dark','code_show_line_numbers':True,'code_wrap_long_lines':False,'code_font_size_px':12,'shortcut_bindings':{}}
(home/'config.json').write_text(json.dumps(config))
for line in subprocess.run(['ps','-eo','pid,args'],text=True,capture_output=True).stdout.splitlines():
 p=line.strip().split(None,1)
 if len(p)==2 and p[1].split()[0].startswith('/tmp/astracode-'):
  try: os.kill(int(p[0]),signal.SIGTERM)
  except: pass
time.sleep(.2)
binary=Path('/tmp/astracode-shortcuts'); shutil.copy2(ROOT/'desktop/desktop',binary); binary.chmod(0o755)
Path('/tmp/icons').mkdir(exist_ok=True); Path('/tmp/assets/fonts').mkdir(parents=True,exist_ok=True)
for src in (ROOT/'assets/icons').glob('*.rgba'): shutil.copy2(src,Path('/tmp/icons')/src.name)
for src in (ROOT/'assets/fonts').iterdir():
 if src.is_file(): shutil.copy2(src,Path('/tmp/assets/fonts')/src.name)
env=os.environ.copy(); env.update({'ASTRACODE_HOME':str(home),'HOME':str(home),'XDG_CONFIG_HOME':str(home/'.config'),'ASTRACODE_UI_SCALE':'1.0','DISPLAY':os.environ.get('ASTRACODE_XDISPLAY',os.environ.get('DISPLAY',':0')),'XDG_SESSION_TYPE':'x11','XAUTHORITY':'/home/ubuntu/.Xauthority'})
log=open(out/'app.log','w'); proc=subprocess.Popen([str(binary)],cwd=repo,env=env,stdout=log,stderr=subprocess.STDOUT)
print(proc.pid,repo,home)
