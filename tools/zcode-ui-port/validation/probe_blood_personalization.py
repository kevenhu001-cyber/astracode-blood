#!/usr/bin/env python3
"""Drive the real Linux desktop Personalization page and verify persistence."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import time

sys.path.insert(0, str(Path(__file__).parent))
from measure_blood_personalization import measure  # noqa: E402

ROOT = Path('/home/ubuntu/repos/astracode-blood')
CAPTURE = ROOT / 'tools/zcode-ui-port/validation/capture-linux-window.sh'


def run(cmd, **kwargs):
    return subprocess.run(cmd, check=True, text=True, capture_output=True, **kwargs)


def xdo(*args):
    env = os.environ.copy()
    env['DISPLAY'] = ':0'
    subprocess.run(['xdotool', *map(str, args)], check=True, env=env, stdout=subprocess.DEVNULL)


def capture(out):
    subprocess.run([str(CAPTURE), str(out)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def window():
    out = run(['xdotool', 'search', '--name', '^Astracode$'], env={**os.environ, 'DISPLAY': ':0'}).stdout.strip().splitlines()
    if not out:
        raise RuntimeError('Astracode window not found')
    wid = out[0]
    xdo('windowactivate', '--sync', wid)
    geom = run(['xdotool', 'getwindowgeometry', wid], env={**os.environ, 'DISPLAY': ':0'}).stdout
    pos = next(line for line in geom.splitlines() if 'Position:' in line)
    xy = pos.split('Position:')[1].strip().split('(')[0].strip()
    x, y = [int(part) for part in xy.split(',')]
    return wid, x, y


def click(x, y):
    xdo('mousemove', int(round(x)), int(round(y)))
    time.sleep(0.08)
    xdo('mousedown', 1)
    time.sleep(0.08)
    xdo('mouseup', 1)
    time.sleep(0.15)


def kill_old(binary):
    if not binary.exists():
        return
    for line in subprocess.run(['ps', '-eo', 'pid,args'], text=True, capture_output=True).stdout.splitlines()[1:]:
        parts = line.strip().split(None, 1)
        if len(parts) == 2 and parts[1].split(' ', 1)[0].startswith('/tmp/astracode'):
            try:
                os.kill(int(parts[0]), signal.SIGTERM)
            except ProcessLookupError:
                pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--binary', default=str(ROOT / 'desktop/desktop'))
    parser.add_argument('--out', default='/tmp/personalization-blood-probe')
    parser.add_argument('--browser-json', default='/tmp/personalization-browser-measure.json')
    args = parser.parse_args()

    out = Path(args.out)
    fixture = out / 'fixture'
    repo = fixture / 'repo'
    home = fixture / 'home'
    shutil.rmtree(fixture, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    repo.mkdir(parents=True)
    home.mkdir(parents=True)
    (repo / 'hello.txt').write_text('personalization fixture\n')

    binary = Path('/tmp/astracode-personalization')
    shutil.copy2(args.binary, binary)
    binary.chmod(0o755)
    Path('/tmp/icons').mkdir(exist_ok=True)
    Path('/tmp/assets/fonts').mkdir(parents=True, exist_ok=True)
    for src in (ROOT / 'assets/icons').glob('*.rgba'):
        shutil.copy2(src, Path('/tmp/icons') / src.name)
    for src in (ROOT / 'assets/fonts').iterdir():
        if src.is_file():
            shutil.copy2(src, Path('/tmp/assets/fonts') / src.name)

    config = {
        'providers': [], 'models': [], 'default_model': '', 'theme': 'dark',
        'permission_mode': 'always-approve', 'permission_allow': [], 'permission_deny': [],
        'reasoning_effort': 'xhigh', 'terminal_inherit_profile': True,
        'side_pane_width': 520.0, 'sidebar_width': 264.0, 'sidebar_view': 'projects',
        'file_nav_width': 240.0, 'mcp_servers': [], 'workspaces': [str(repo)],
    }
    (home / 'config.json').write_text(json.dumps(config))

    kill_old(binary)
    time.sleep(0.3)
    env = os.environ.copy()
    env.update({
        'ASTRACODE_HOME': str(home),
        'ASTRACODE_UI_SCALE': '1.0',
        'DISPLAY': ':0',
        'XDG_SESSION_TYPE': 'x11',
    })
    log = open(out / 'app.log', 'w')
    proc = subprocess.Popen([str(binary)], cwd=repo, env=env, stdout=log, stderr=subprocess.STDOUT)
    try:
        time.sleep(3.0)
        wid, wx, wy = window()
        (out / 'window.txt').write_text(f'{wid} {wx},{wy}\n')

        xdo('key', 'ctrl+comma')
        time.sleep(0.7)
        click(wx + 134, wy + 128)
        time.sleep(0.35)
        xdo('type', '--delay', '5', 'personalization')
        time.sleep(0.2)
        xdo('key', 'Return')
        time.sleep(0.9)
        capture(out / 'page.png')
        try:
            editor = measure(out / 'page.png')
        except SystemExit:
            click(wx + 130, wy + 488)
            time.sleep(0.7)
            capture(out / 'page.png')
            editor = measure(out / 'page.png')
        (out / 'editor-measure.json').write_text(json.dumps(editor, indent=2) + '\n')

        click(wx + editor['x'] + 24, wy + editor['y'] + 18)
        xdo('type', '--delay', '5', 'alpha instructions')
        xdo('key', 'Return')
        xdo('type', '--delay', '5', 'beta instructions')
        time.sleep(0.35)
        capture(out / 'dirty.png')

        browser = json.loads(Path(args.browser_json).read_text()) if Path(args.browser_json).exists() else {}
        save_rect = browser.get('save') or {'x': 917.140625, 'y': 489, 'width': 56.375, 'height': 32}
        cancel_rect = browser.get('cancel') or {'x': 981.515625, 'y': 489, 'width': 69.4375, 'height': 32}
        save_center = (wx + save_rect['x'] + save_rect['width'] / 2, wy + save_rect['y'] + save_rect['height'] / 2)
        cancel_center = (wx + cancel_rect['x'] + cancel_rect['width'] / 2, wy + cancel_rect['y'] + cancel_rect['height'] / 2)

        click(*save_center)
        time.sleep(0.8)
        capture(out / 'saved-click.png')
        instructions = home / 'AGENTS.md'
        first = instructions.read_text() if instructions.exists() else '<missing>'
        if first != 'alpha instructions\nbeta instructions':
            raise RuntimeError(f'click-save content mismatch: {first!r}')

        click(wx + editor['x'] + 80, wy + editor['y'] + 40)
        xdo('type', '--delay', '5', ' gamma')
        time.sleep(0.25)
        click(*save_center)
        time.sleep(0.7)
        capture(out / 'saved-second.png')
        second = instructions.read_text()
        if 'gamma' not in second:
            raise RuntimeError(f'second click-save did not persist gamma: {second!r}')

        click(wx + editor['x'] + 80, wy + editor['y'] + 40)
        xdo('type', '--delay', '5', ' cancel-me')
        time.sleep(0.25)
        click(*cancel_center)
        time.sleep(0.35)
        xdo('key', 'ctrl+s')
        time.sleep(0.7)
        capture(out / 'cancelled.png')
        third = instructions.read_text()
        if 'cancel-me' in third:
            raise RuntimeError(f'cancel failed; ctrl+s persisted cancelled draft: {third!r}')

        result = {
            'status': 'ok',
            'window': {'id': wid, 'x': wx, 'y': wy},
            'editor': editor,
            'initialSaved': first,
            'secondSaved': second,
            'afterCancel': third,
            'clickSave': True,
            'ctrlSSave': True,
            'cancel': True,
            'file': str(instructions),
        }
        (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
        print(json.dumps(result, indent=2))
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            proc.kill()
        log.close()


if __name__ == '__main__':
    main()
