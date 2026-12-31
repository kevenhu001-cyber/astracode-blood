import os, re, subprocess, time
from pathlib import Path

os.environ['DISPLAY'] = os.environ.get('ASTRACODE_XDISPLAY', os.environ.get('DISPLAY', ':0'))
ROOT = Path('/home/ubuntu/repos/astracode-blood')
OUT = Path('/tmp/shortcuts-static')
OUT.mkdir(exist_ok=True)

def run(args):
    return subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def cap(args):
    return subprocess.run(args, text=True, capture_output=True)

def window():
    wid = cap(['xdotool', 'search', '--name', 'Astracode']).stdout.strip().splitlines()[-1]
    out = cap(['xdotool', 'search', '--name', 'Astracode', 'getwindowgeometry', '--shell']).stdout
    vals = dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)', out))
    return wid, int(vals['X']), int(vals['Y'])

subprocess.run(['python3', str(ROOT / 'tools/zcode-ui-port/validation/probe_blood_shortcuts_fixture.py')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(2.0)
wid, wx, wy = window()
run(['xdotool', 'windowsize', wid, '1280', '1400'])
run(['xdotool', 'windowmove', wid, '0', '0'])
run(['xdotool', 'windowactivate', wid])
run(['xdotool', 'windowfocus', wid])
time.sleep(0.8)
wid, wx, wy = window()
run(['xdotool', 'key', 'ctrl+comma'])
time.sleep(1.0)
run(['xdotool', 'mousemove', str(wx + 129), str(wy + 300), 'mousedown', '1'])
time.sleep(0.05)
run(['xdotool', 'mouseup', '1'])
time.sleep(1.2)
run(['import', '-window', wid, str(OUT / 'blood-shortcuts.png')])
print(OUT / 'blood-shortcuts.png')
