import json, re, subprocess, sys, time
from pathlib import Path
from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
OUT = Path('/tmp/hooks-probe')
subprocess.run(['python3', str(ROOT/'tools/zcode-ui-port/validation/probe_blood_hooks_fixture.py')], stdout=subprocess.DEVNULL)
time.sleep(2.0)
subprocess.run(['xdotool','search','--name','Astracode','windowactivate','--sync'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(.2)
subprocess.run(['xdotool','key','ctrl+comma'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(.7)
out = subprocess.run(['xdotool','search','--name','Astracode','getwindowgeometry','--shell'], text=True, capture_output=True).stdout
vals = dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)', out))
wx, wy = int(vals['X']), int(vals['Y'])

def click(lx, ly, delay=.35):
    subprocess.run(['xdotool','mousemove',str(wx+lx),str(wy+ly),'mousedown','1'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(.06)
    subprocess.run(['xdotool','mouseup','1'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(delay)

def move(lx, ly, delay=.5):
    subprocess.run(['xdotool','mousemove',str(wx+lx),str(wy+ly)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(delay)

def shot(path):
    wid = subprocess.run(['xdotool','search','--name','Astracode'], text=True, capture_output=True).stdout.strip().splitlines()[-1]
    subprocess.run(['import','-window',wid,path], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def clipboard_text():
    try:
        from Xlib import X, display
    except Exception as e:
        return {'error': 'python-xlib unavailable: '+str(e)}
    d = display.Display()
    screen = d.screen()
    win = screen.root.create_window(0, 0, 1, 1, 0, X.CopyFromParent)
    selection = d.intern_atom('CLIPBOARD')
    prop = d.intern_atom('ASTRACODE_CLIPBOARD_PROBE')

    def convert(target):
        import select as selmod
        win.convert_selection(selection, target, prop, X.CurrentTime)
        d.flush()
        end = time.time() + 1.5
        while time.time() < end:
            remaining = end - time.time()
            ready, _, _ = selmod.select([d], [], [], max(0.0, remaining))
            if not ready:
                break
            while d.pending_events():
                ev = d.next_event()
                if ev.type != X.SelectionNotify:
                    continue
                if ev.property == X.NONE:
                    return {'error': 'selection conversion refused'}
                return win.get_full_property(prop, X.AnyPropertyType)
        return {'error': 'selection timeout'}

    targets_atom = d.intern_atom('TARGETS')
    data = convert(targets_atom)
    if isinstance(data, dict):
        win.destroy(); d.close(); data['phase'] = 'targets'; return data
    atoms = list(data.value) if data and data.value else []
    names = []
    for atom in atoms:
        try: names.append(d.get_atom_name(atom))
        except Exception: pass
    target = None
    for name in ('UTF8_STRING', 'text/plain;charset=utf-8', 'text/plain', 'STRING'):
        if name in names:
            target = d.intern_atom(name)
            break
    if target is None:
        win.destroy(); d.close(); return {'error': 'no text target', 'targets': names}
    data = convert(target)
    if isinstance(data, dict):
        win.destroy(); d.close(); data['phase'] = 'text'; data['targets'] = names; return data
    if data and data.value:
        raw = data.value
        if isinstance(raw, bytes): text = raw.decode('utf-8', 'replace')
        else: text = bytes(raw).decode('utf-8', 'replace')
        result = {'text': text, 'targets': names}
    else:
        result = {'error': 'empty clipboard property', 'targets': names}
    win.destroy()
    d.close()
    return result

click(64, 699, 1.5)
move(700, 252, .8)
shot('/tmp/hooks-quick-actions-hover.png')
im = Image.open('/tmp/hooks-quick-actions-hover.png').convert('RGB')
checks = []
# Copy/open icon-sm buttons are expected immediately left of the 32px switch with an 8px gap.
for name, cx in [('copyIcon', 1083), ('openIcon', 1115)]:
    count = sum(1 for yy in range(244, 263) for xx in range(cx-8, cx+9) if min(im.getpixel((xx, yy))) > 100)
    checks.append((name, count >= 4, count))
# The quick-action cluster ends 8px before the switch.
row_bg = im.getpixel((1000,252))
gap_pixels = [im.getpixel((xx,252)) for xx in range(1128,1138)]
gap_count = 0
for px in gap_pixels:
    if px != row_bg:
        break
    gap_count += 1
# The generated ghost buttons retain a 1px fully transparent CSS border. The raster gap is therefore
# 9px: the upstream-equivalent 8px visual gap plus one transparent border edge pixel.
checks.append(('copyOpenSwitchGap', im.getpixel((1126,252)) != row_bg and gap_count == 9, [row_bg, im.getpixel((1126,252)), gap_pixels, gap_count]))

click(1083, 252, .7)
clip = clipboard_text()
checks.append(('copyClipboardExact', clip.get('text') == 'echo session-start', clip))
shot('/tmp/hooks-after-copy.png')
# Copy must not bubble into row edit form: the row surface still occupies the second row area.
im2 = Image.open('/tmp/hooks-after-copy.png').convert('RGB')
checks.append(('copyDoesNotOpenEditor', im2.getpixel((500,320)) == (33,33,33), im2.getpixel((500,320))))

move(700, 252, .4)
click(1115, 252, .8)
opened = (OUT/'opened.txt').read_text().splitlines() if (OUT/'opened.txt').exists() else []
expected_open = '/tmp/hooks-probe/home/hooks/session-start.json'
checks.append(('openSourceExact', expected_open in opened, opened))
shot('/tmp/hooks-after-open.png')
im3 = Image.open('/tmp/hooks-after-open.png').convert('RGB')
checks.append(('openDoesNotOpenEditor', im3.getpixel((500,320)) == (33,33,33), im3.getpixel((500,320))))

passed = sum(1 for _, ok, _ in checks if ok)
result = {'pass': passed == len(checks), 'passed': passed, 'total': len(checks), 'checks': [{'name':n,'pass':ok,'detail':d} for n,ok,d in checks]}
print(json.dumps(result, indent=2))
sys.exit(0 if result['pass'] else 1)
