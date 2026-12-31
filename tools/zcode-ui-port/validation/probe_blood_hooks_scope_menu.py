#!/usr/bin/env python3
"""Drive the real Blood Hooks scope menu on X11 and capture visual evidence."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
OUT = Path('/tmp/hooks-scope-probe')
OUT.mkdir(parents=True, exist_ok=True)
FIXTURE = ROOT / 'tools/zcode-ui-port/validation/probe_blood_hooks_fixture.py'


def run(cmd, **kwargs):
    return subprocess.run(cmd, text=True, capture_output=True, **kwargs)


def xdo(*args):
    subprocess.run(['xdotool', *map(str, args)], check=True, env={**os.environ, 'DISPLAY': ':0'}, stdout=subprocess.DEVNULL)


def window():
    out = run(['xdotool', 'search', '--name', 'Astracode', 'getwindowgeometry', '--shell']).stdout
    vals = dict(re.findall(r'(X|Y|WIDTH|HEIGHT)=(\d+)', out))
    wid = run(['xdotool', 'search', '--name', 'Astracode']).stdout.strip().splitlines()[-1]
    return wid, int(vals['X']), int(vals['Y'])


def click(wx, wy, lx, ly, wait=.35):
    xdo('mousemove', wx + lx, wy + ly, 'mousedown', '1')
    time.sleep(.06)
    xdo('mouseup', '1')
    time.sleep(wait)


def move(wx, wy, lx, ly, wait=.35):
    xdo('mousemove', wx + lx, wy + ly)
    time.sleep(wait)


def capture(wid, name):
    path = OUT / name
    subprocess.run(['import', '-window', wid, str(path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return Image.open(path).convert('RGB')


def main():
    subprocess.run(['python3', str(FIXTURE)], stdout=subprocess.DEVNULL, check=True)
    time.sleep(2.0)
    subprocess.run(['xdotool', 'search', '--name', 'Astracode', 'windowactivate', '--sync'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(.2)
    subprocess.run(['xdotool', 'key', 'ctrl+comma'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(.7)
    wid, wx, wy = window()
    click(wx, wy, 64, 699, .75)

    # Open the upstream-style scope menu from the list trigger.
    click(wx, wy, 430, 138, .45)
    menu_img = capture(wid, 'scope-menu.png')
    checks = []
    def check(name, ok, detail=''):
        checks.append({'name': name, 'pass': bool(ok), 'detail': detail})
    check('scope menu opens with menu fill at source-aligned center', menu_img.getpixel((480, 170)) == (43, 43, 43), str(menu_img.getpixel((480, 170))))

    # Outside click dismisses the menu.
    click(wx, wy, 760, 500, .4)
    closed_img = capture(wid, 'scope-menu-closed.png')
    check('outside click closes scope menu', closed_img.getpixel((480, 170)) != (43, 43, 43), str(closed_img.getpixel((480, 170))))

    # Reopen, hover Projects, and verify the real submenu appears to the right.
    click(wx, wy, 430, 138, .4)
    click(wx, wy, 420, 246, .45)
    projects_img = capture(wid, 'scope-menu-projects.png')
    check('projects row opens real Projects submenu', projects_img.getpixel((700, 240)) == (43, 43, 43), str(projects_img.getpixel((700, 240))))
    check('projects submenu has source-extracted border', projects_img.getpixel((700, 225)) == (64, 64, 64), str(projects_img.getpixel((700, 225))))

    # Select the only real workspace entry. The workspace is intentionally untrusted
    # in this fixture, so the trust notice appearing is observable semantic proof.
    click(wx, wy, 700, 245, 1.2)
    selected_img = capture(wid, 'scope-menu-workspace-selected.png')
    notice_samples = [selected_img.getpixel((x, y)) for x, y in [(360, 230), (500, 235), (700, 240), (1170, 240)]]
    check('workspace selection leaves menu and changes hooks content', selected_img.getpixel((700, 240)) != (43, 43, 43), str(notice_samples))
    bright_below = 0
    for py in range(250, 360):
        for px in range(351, 1183):
            if max(selected_img.getpixel((px, py))) > 100:
                bright_below += 1
    check('untrusted workspace selection leaves no stale hook row ink', bright_below < 20, str(bright_below))

    result = {
        'status': 'ok' if all(item['pass'] for item in checks) else 'fail',
        'checks': checks,
        'window': {'id': wid, 'x': wx, 'y': wy},
    }
    (OUT / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))
    return 0 if result['status'] == 'ok' else 1


if __name__ == '__main__':
    sys.exit(main())
