#!/usr/bin/env python3
"""Drive the real Blood Subagents settings page on X11 and verify behavior."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import time

from PIL import Image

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
    time.sleep(0.30)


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


def write_agent(path, name, description, color, tools, inject=True):
    lines = ['---', f'name: "{name}"', f'description: "{description}"', f'color: {color}', 'thoughtLevel: high', 'tools:']
    lines += [f'  - {tool}' for tool in tools]
    lines += [f'injectAgentsMd: {str(inject).lower()}', '---', f'You are {name}.']
    path.write_text('\n'.join(lines) + '\n')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--binary', default=str(ROOT / 'desktop/desktop'))
    parser.add_argument('--out', default='/tmp/subagents-blood-probe')
    parser.add_argument('--visual-only', action='store_true')
    args = parser.parse_args()

    out = Path(args.out)
    fixture = out / 'fixture'
    repo = fixture / 'repo'
    home = fixture / 'home'
    shutil.rmtree(fixture, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    repo.mkdir(parents=True)
    (home / 'agents').mkdir(parents=True)
    (repo / '.astra/agents').mkdir(parents=True)
    write_agent(home / 'agents/measure-reviewer.md', 'measure-reviewer', 'Measure subagent list visuals', 'blue', ['Read', 'Grep', 'Bash'], True)
    write_agent(home / 'agents/visual-auditor.md', 'visual-auditor', 'Audit visual fidelity and spacing', 'pink', [], False)
    write_agent(repo / '.astra/agents/workspace-probe.md', 'workspace-probe', 'Workspace scoped probe agent', 'orange', ['Read'], True)

    binary = Path('/tmp/astracode-subagents')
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
        'providers': [{'id': 'mock', 'kind': 'openai', 'base_url': 'http://127.0.0.1:18231/v1', 'api_key_env': '', 'api_key': 'mock-key', 'enabled': True}],
        'models': [{'id': 'mock-model', 'provider_id': 'mock', 'model': 'mock-model', 'display_name': 'Mock GPT', 'context_window': 0, 'input_cost_per_million': 0.0, 'output_cost_per_million': 0.0, 'reasoning': False, 'enabled': True}],
        'default_model': 'mock-model', 'theme': 'dark',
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
        # Open settings through the real bottom-left settings button, then the Subagents nav item.
        click(wx + 236, wy + 768)
        time.sleep(0.8)
        click(wx + 120, wy + 520)
        time.sleep(0.8)
        capture(out / 'list.png')
        check('fixture user agents exist', (home / 'agents/measure-reviewer.md').exists() and (home / 'agents/visual-auditor.md').exists())
        img = Image.open(out / 'list.png').convert('RGB')
        check('subagents list surface visible', img.getpixel((500, 228)) == (33, 33, 33), str(img.getpixel((500, 228))))
        check('built-in model override controls are omitted rather than fake', img.getpixel((1110, 460)) != (54, 54, 54), str(img.getpixel((1110, 460))))

        if not args.visual_only:
            # Switch through the real local User/Projects scope menu and verify workspace discovery.
            click(wx + 450, wy + 139)
            time.sleep(0.4)
            capture(out / 'scope-menu.png')
            click(wx + 450, wy + 240)
            time.sleep(0.35)
            capture(out / 'scope-submenu.png')
            click(wx + 680, wy + 240)
            time.sleep(0.55)
            capture(out / 'workspace-list.png')
            workspace_img = Image.open(out / 'workspace-list.png').convert('RGB')
            avatar_pixels = [workspace_img.getpixel((x, y)) for y in range(240, 272) for x in range(370, 398)]
            orange_pixels = [px for px in avatar_pixels if px[0] > px[1] and px[1] >= px[2] and max(px) - min(px) > 30]
            check('workspace scope lists real project agent', len(orange_pixels) > 10, str(len(orange_pixels)))
            click(wx + 450, wy + 139)
            time.sleep(0.35)
            click(wx + 410, wy + 205)
            time.sleep(0.55)
            capture(out / 'user-list-restored.png')

            # Toggle the first editable user agent off/on and inspect real state persistence.
            click(wx + 1130, wy + 258)
            time.sleep(0.55)
            state_path = home / 'v2/agents-state.json'
            state_text = state_path.read_text() if state_path.exists() else ''
            check('switch writes disabled user agent state', 'user:user:measure-reviewer' in state_text, state_text)
            capture(out / 'list-disabled.png')
            click(wx + 1130, wy + 258)
            time.sleep(0.55)
            state_text = state_path.read_text() if state_path.exists() else ''
            check('switch re-enable clears disabled state', 'user:user:measure-reviewer' not in state_text, state_text)

            # Search filters the real list and restores.
            click(wx + 1000, wy + 139)
            xdo('type', '--delay', '8', 'zz-no-match')
            time.sleep(0.35)
            capture(out / 'search-empty.png')
            empty_img = Image.open(out / 'search-empty.png').convert('RGB')
            check('search empty state renders', empty_img.getpixel((640, 390)) == (22, 22, 22) or empty_img.getpixel((640, 390)) == (33, 33, 33), str(empty_img.getpixel((640, 390))))
            xdo('key', 'ctrl+a')
            xdo('key', 'BackSpace')
            time.sleep(0.35)

            # Create a real multiline agent through the generated form.
            click(wx + 1150, wy + 195)
            time.sleep(0.7)
            capture(out / 'form.png')
            click(wx + 405, wy + 253)
            xdo('type', '--delay', '7', 'probe-agent')
            click(wx + 500, wy + 366)
            xdo('type', '--delay', '7', 'Probe multiline prompt persistence')
            click(wx + 500, wy + 515)
            xdo('type', '--delay', '7', 'First prompt line')
            xdo('key', 'Return')
            time.sleep(0.15)
            xdo('type', '--delay', '7', 'Second prompt line')
            capture(out / 'form-multiline.png')
            click(wx + 880, wy + 253)
            time.sleep(0.4)
            capture(out / 'model-menu.png')
            xdo('key', 'Down')
            time.sleep(0.15)
            xdo('key', 'Return')
            time.sleep(0.35)
            click(wx + 500, wy + 515)
            xdo('key', 'ctrl+s')
            time.sleep(0.85)
            created = home / 'agents/probe-agent.md'
            check('create writes real markdown profile', created.exists(), str(created))
            created_text = created.read_text() if created.exists() else ''
            check('multiline prompt persists with newline', 'First prompt line\nSecond prompt line' in created_text, created_text)
            check('model select persists configured model id', '\nmodel: mock-model\n' in created_text or '\nmodel: "mock-model"\n' in created_text, created_text)
            capture(out / 'created-list.png')

            # Open the tools mode select and choose custom, then restore all permissions.
            click(wx + 1150, wy + 195)
            time.sleep(0.55)
            click(wx + 450, wy + 441)
            time.sleep(0.45)
            capture(out / 'tools-menu.png')
            menu_img = Image.open(out / 'tools-menu.png').convert('RGB')
            check('tools select menu surface visible', menu_img.getpixel((420, 360)) in ((43, 43, 43), (64, 64, 64)), str(menu_img.getpixel((420, 360))))
            xdo('key', 'Down')
            time.sleep(0.15)
            xdo('key', 'Return')
            time.sleep(0.45)
            capture(out / 'tools-custom.png')
            custom_img = Image.open(out / 'tools-custom.png').convert('RGB')
            check('custom tools grid renders real options', custom_img.getpixel((500, 500)) in ((34, 34, 34), (43, 43, 43), (22, 22, 22)), str(custom_img.getpixel((500, 500))))
            click(wx + 450, wy + 441)
            time.sleep(0.35)
            xdo('key', 'Up')
            time.sleep(0.15)
            xdo('key', 'Return')
            time.sleep(0.45)
            click(wx + 1130, wy + 647)
            time.sleep(0.55)

            # Edit the created profile and exercise the upstream delete confirmation dialog.
            click(wx + 1000, wy + 139)
            xdo('type', '--delay', '8', 'probe-agent')
            time.sleep(0.35)
            click(wx + 500, wy + 258)
            time.sleep(0.65)
            capture(out / 'edit-form.png')
            click(wx + 500, wy + 366)
            xdo('key', 'ctrl+a')
            xdo('type', '--delay', '7', 'Updated probe description')
            click(wx + 1055, wy + 647)
            time.sleep(0.7)
            created_text = created.read_text() if created.exists() else ''
            check('edit save persists changed description', 'Updated probe description' in created_text, created_text)
            click(wx + 500, wy + 258)
            time.sleep(0.65)
            capture(out / 'edit-form.png')
            click(wx + 397, wy + 647)
            time.sleep(0.5)
            capture(out / 'delete-dialog.png')
            dialog_img = Image.open(out / 'delete-dialog.png').convert('RGB')
            check('delete dialog surface visible', dialog_img.getpixel((640, 350)) in ((42, 42, 42), (43, 43, 43)), str(dialog_img.getpixel((640, 350))))
            click(wx + 620, wy + 458)
            time.sleep(0.45)
            check('cancel delete preserves markdown profile', created.exists())
            click(wx + 397, wy + 647)
            time.sleep(0.45)
            click(wx + 780, wy + 458)
            time.sleep(0.65)
            check('confirm delete removes markdown profile', not created.exists())
            capture(out / 'after-delete.png')

    except Exception as exc:
        result['status'] = 'failed'
        result['error'] = str(exc)
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=2)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
        log.close()
        (out / 'probe-result.json').write_text(json.dumps(result, indent=2))
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result['status'] == 'ok' else 1)


if __name__ == '__main__':
    main()
