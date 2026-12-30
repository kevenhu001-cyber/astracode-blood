#!/usr/bin/env python3
"""Drive the real Blood Workspace File Search settings page on X11."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import stat
import subprocess
import sys
import time

ROOT = Path('/home/ubuntu/repos/astracode-blood')
CAPTURE = ROOT / 'tools/zcode-ui-port/validation/capture-linux-window.sh'


def run(cmd, **kwargs):
    return subprocess.run(cmd, check=True, text=True, capture_output=True, **kwargs)


def xdo(*args):
    subprocess.run(['xdotool', *map(str, args)], check=True, env={**os.environ, 'DISPLAY': ':0'}, stdout=subprocess.DEVNULL)


def click(x, y):
    xdo('mousemove', int(round(x)), int(round(y)))
    time.sleep(0.07)
    xdo('mousedown', 1)
    time.sleep(0.07)
    xdo('mouseup', 1)
    time.sleep(0.2)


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


def kill_old():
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
    parser.add_argument('--out', default='/tmp/workspace-file-search-blood-probe')
    args = parser.parse_args()

    out = Path(args.out)
    fixture = out / 'fixture'
    repo = fixture / 'repo'
    home = fixture / 'home'
    shutil.rmtree(fixture, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    repo.mkdir(parents=True)
    home.mkdir(parents=True)
    (repo / 'visible.txt').write_text('visible fixture\n')
    (repo / 'custom-ignored').mkdir()
    (repo / 'custom-ignored' / 'secret.txt').write_text('ignored fixture\n')

    binary = Path('/tmp/astracode-workspace-file-search')
    kill_old()
    time.sleep(0.25)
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
    env = os.environ.copy()
    env.update({'ASTRACODE_HOME': str(home), 'ASTRACODE_UI_SCALE': '1.0', 'DISPLAY': ':0', 'XDG_SESSION_TYPE': 'x11'})
    log = open(out / 'app.log', 'w')
    proc = subprocess.Popen([str(binary)], cwd=repo, env=env, stdout=log, stderr=subprocess.STDOUT)
    ignore_path = repo / '.astracodeignore'
    result = {'status': 'ok', 'checks': []}

    def check(name, condition, detail=''):
        result['checks'].append({'name': name, 'pass': bool(condition), 'detail': detail})
        if not condition:
            raise RuntimeError(f'{name}: {detail}')

    try:
        time.sleep(3.0)
        wid, wx, wy = window()
        result['window'] = {'id': wid, 'x': wx, 'y': wy}
        xdo('key', 'ctrl+comma')
        time.sleep(0.8)
        click(wx + 95, wy + 305)
        time.sleep(1.0)
        capture(out / 'top.png')
        check('template does not prewrite ignore file', not ignore_path.exists())

        # Insert a real first rule in the multiline editor and save with Ctrl+S.
        click(wx + 450, wy + 266)
        time.sleep(0.15)
        xdo('key', 'Home')
        xdo('type', '--delay', '5', 'custom-ignored/')
        xdo('key', 'Return')
        time.sleep(0.25)
        capture(out / 'dirty.png')
        xdo('key', 'ctrl+s')
        time.sleep(0.8)
        capture(out / 'saved.png')
        check('ctrl+s writes .astracodeignore', ignore_path.exists())
        saved = ignore_path.read_text() if ignore_path.exists() else ''
        check('saved content begins with typed rule', saved.startswith('custom-ignored/\n# Astracode '), saved[:100])
        check('saved file is private', stat.S_IMODE(ignore_path.stat().st_mode) == 0o600, oct(stat.S_IMODE(ignore_path.stat().st_mode)) if ignore_path.exists() else 'missing')

        # Scroll the settings content to the action row.
        xdo('mousemove', wx + 700, wy + 500)
        for _ in range(45):
            xdo('click', '5')
            time.sleep(0.018)
        time.sleep(0.7)
        capture(out / 'bottom.png')

        # Sync fills the draft from the newly created .gitignore but does not save by itself.
        (repo / '.gitignore').write_text('dist/\n')
        click(wx + 538, wy + 729)
        time.sleep(0.45)
        before_sync_save = ignore_path.read_text()
        check('sync transform does not write before save', before_sync_save.startswith('custom-ignored/'), before_sync_save[:80])
        click(wx + 390, wy + 300)
        time.sleep(0.15)
        xdo('key', 'ctrl+s')
        time.sleep(0.7)
        synced = ignore_path.read_text()
        check('sync save uses real .gitignore', 'dist/' in synced, synced[:160])
        check('sync rewrites synchronized section', not synced.startswith('custom-ignored/'), synced[:80])

        # Remove a default externally, reload the section, restore defaults, and save.
        without_default = synced.replace('node_modules/\n', '', 1)
        ignore_path.write_text(without_default)
        click(wx + 95, wy + 232)
        time.sleep(0.45)
        click(wx + 95, wy + 305)
        time.sleep(0.7)
        xdo('mousemove', wx + 700, wy + 500)
        for _ in range(45):
            xdo('click', '5')
            time.sleep(0.012)
        time.sleep(0.5)
        click(wx + 728, wy + 729)
        time.sleep(0.45)
        check('restore transform does not write before save', 'node_modules/' not in ignore_path.read_text())
        click(wx + 390, wy + 300)
        time.sleep(0.15)
        xdo('key', 'ctrl+s')
        time.sleep(0.7)
        restored = ignore_path.read_text()
        check('restore defaults save reinstates node_modules', 'node_modules/' in restored)
        capture(out / 'final.png')

        result.update({
            'repo': str(repo),
            'home': str(home),
            'ignoreFile': str(ignore_path),
            'savedPrefix': saved[:120],
            'syncedHasDist': 'dist/' in synced,
            'restoredHasNodeModules': 'node_modules/' in restored,
            'mode': oct(stat.S_IMODE(ignore_path.stat().st_mode)),
        })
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
