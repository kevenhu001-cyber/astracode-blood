#!/usr/bin/env python3
"""Drive the real Blood Commands settings page on X11 and verify persistence."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import stat
import subprocess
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
    time.sleep(0.06)
    xdo('mouseup', 1)
    time.sleep(0.28)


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
    parser.add_argument('--out', default='/tmp/commands-blood-probe')
    parser.add_argument('--functional', action='store_true')
    args = parser.parse_args()

    out = Path(args.out)
    fixture = out / 'fixture'
    repo = fixture / 'repo'
    home = fixture / 'home'
    shutil.rmtree(fixture, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    repo.mkdir(parents=True)
    home.mkdir(parents=True)
    (repo / '.astra/commands').mkdir(parents=True)
    (home / 'commands').mkdir()
    user_command = home / 'commands/zvisual-review.md'
    user_command.write_text('---\nname: zvisual-review\ndescription: Measure command visuals\nargument-hint: "[path]"\n---\nMeasure the command visuals carefully.')
    workspace_command = repo / '.astra/commands/deploy.md'
    workspace_command.write_text('---\nname: deploy\ndescription: Deploy workspace\nargument-hint: "[env]"\n---\nDeploy carefully.')

    binary = Path('/tmp/astracode-commands')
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
        click(wx + 95, wy + 626)
        time.sleep(1.0)
        capture(out / 'list.png')
        check('initial user command file exists', user_command.exists())

        if args.functional:
            # Real switch persistence off/on.
            click(wx + 1151, wy + 258)
            time.sleep(0.6)
            override_path = home / 'command-overrides.json'
            override_text = override_path.read_text() if override_path.exists() else ''
            check('switch writes disabled override', str(user_command) in override_text and 'false' in override_text, override_text)
            capture(out / 'list-disabled.png')
            click(wx + 1151, wy + 258)
            time.sleep(0.6)
            override_text = override_path.read_text() if override_path.exists() else ''
            check('switch re-enable removes disabled override', str(user_command) not in override_text or 'false' not in override_text, override_text)

            # Real search filtering. This is a UI interaction; underlying file remains unchanged.
            click(wx + 1000, wy + 139)
            xdo('type', '--delay', '8', 'zz-no-match')
            time.sleep(0.4)
            capture(out / 'list-search-empty.png')
            xdo('key', 'ctrl+a')
            xdo('key', 'BackSpace')
            time.sleep(0.35)

            # Open the row, edit description, save, and inspect real markdown.
            click(wx + 700, wy + 258)
            time.sleep(0.8)
            capture(out / 'edit-form.png')
            click(wx + 700, wy + 276)
            xdo('key', 'ctrl+a')
            xdo('type', '--delay', '5', 'Edited command visuals')
            click(wx + 1067, wy + 542)
            time.sleep(0.9)
            edited = user_command.read_text() if user_command.exists() else ''
            check('edit save persists description', 'description: Edited command visuals' in edited, edited)

            # Current adaptation uses a two-step destructive control rather than upstream modal dialog.
            click(wx + 700, wy + 258)
            time.sleep(0.8)
            click(wx + 390, wy + 542)
            time.sleep(0.25)
            click(wx + 390, wy + 542)
            time.sleep(0.9)
            check('delete removes command markdown', not user_command.exists())
            capture(out / 'empty.png')

            # Create through the real multiline form, cycle scope to workspace, save, inspect bytes.
            click(wx + 1150, wy + 195)
            time.sleep(0.8)
            capture(out / 'form-empty.png')
            click(wx + 466, wy + 207)
            xdo('type', '--delay', '5', 'create-check')
            click(wx + 700, wy + 276)
            xdo('type', '--delay', '5', 'Created command visuals')
            click(wx + 700, wy + 345)
            xdo('type', '--delay', '5', '[path]')
            click(wx + 1075, wy + 180)
            time.sleep(0.2)
            click(wx + 700, wy + 420)
            xdo('type', '--delay', '5', 'First line')
            xdo('key', 'Return')
            xdo('type', '--delay', '5', 'Second line')
            capture(out / 'form-filled.png')
            click(wx + 1067, wy + 542)
            time.sleep(1.0)
            created = repo / '.astra/commands/create-check.md'
            created_text = created.read_text() if created.exists() else ''
            check('create save writes workspace command', created.exists(), str(created))
            check('created markdown preserves description hint and multiline prompt', 'description: Created command visuals' in created_text and 'argument-hint: [path]' in created_text and 'First line\nSecond line' in created_text, created_text)
            capture(out / 'after-create.png')
            result['createdMarkdown'] = created_text
        else:
            # New form capture used by the visual comparator.
            click(wx + 1150, wy + 195)
            time.sleep(0.8)
            capture(out / 'form.png')

        result.update({'repo': str(repo), 'home': str(home), 'functional': args.functional})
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
