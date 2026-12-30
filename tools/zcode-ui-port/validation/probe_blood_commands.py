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

from PIL import Image

ROOT = Path('/home/ubuntu/repos/astracode-blood')
CAPTURE = ROOT / 'tools/zcode-ui-port/validation/capture-linux-window.sh'


def run(cmd, **kwargs):
    return subprocess.run(cmd, check=True, text=True, capture_output=True, **kwargs)


def xdo(*args):
    subprocess.run(['xdotool', *map(str, args)], check=True, env={**os.environ, 'DISPLAY': ':0'}, stdout=subprocess.DEVNULL)


def move(x, y):
    xdo('mousemove', int(round(x)), int(round(y)))
    time.sleep(0.22)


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
    parser.add_argument('--scope-menu', action='store_true')
    parser.add_argument('--delete-dialog', action='store_true')
    parser.add_argument('--plugin-groups', action='store_true')
    parser.add_argument('--zcode', default='/home/ubuntu/repos/zcode')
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
    user_command.write_text('---\nname: zvisual-review\ndescription: Measure command visuals\nargument-hint: "[path]"\n---\nMeasure the command visuals carefully. promptonlytoken')
    workspace_command = repo / '.astra/commands/deploy.md'
    workspace_command.write_text('---\nname: deploy\ndescription: Deploy workspace\nargument-hint: "[env]"\n---\nDeploy carefully.')

    if args.plugin_groups:
        plugin_root = home / 'plugins/zcode-sites'
        plugin_commands = plugin_root / 'commands'
        plugin_commands.mkdir(parents=True)
        (plugin_root / 'plugin.json').write_text(json.dumps({
            'name': 'zcode-sites',
            'version': '0.1.0',
            'description': 'Measurement fixture plugin for grouped commands',
            'commands': 'commands',
        }))
        source_commands = Path(args.zcode) / 'apps/zcode-cli/packages/zcode-site-plugin/commands'
        if not source_commands.is_dir():
            raise RuntimeError(f'upstream zcode-site command fixture missing: {source_commands}')
        for source in sorted(source_commands.glob('*.md')):
            shutil.copy2(source, plugin_commands / source.name)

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

        if args.plugin_groups:
            before_img = Image.open(out / 'list.png').convert('RGB')
            click(wx + 700, wy + 390)
            time.sleep(0.45)
            capture(out / 'plugin-row-clicked.png')
            after_img = Image.open(out / 'plugin-row-clicked.png').convert('RGB')
            crop = (351, 181, 1183, 343)
            check('plugin command row is read-only and does not open the edit form', before_img.crop(crop) == after_img.crop(crop))
            click(wx + 1000, wy + 139)
            xdo('type', '--delay', '8', 'zcode-sites')
            time.sleep(0.45)
            capture(out / 'plugin-name-search.png')
            xdo('key', 'ctrl+a')
            xdo('key', 'BackSpace')
            time.sleep(0.35)
            capture(out / 'plugin-groups-restored.png')
            click(wx + 1000, wy + 139)
            xdo('type', '--delay', '8', 'promptonlytoken')
            time.sleep(0.45)
            capture(out / 'prompt-body-search.png')
            prompt_img = Image.open(out / 'prompt-body-search.png').convert('RGB')
            restored_img = Image.open(out / 'plugin-groups-restored.png').convert('RGB')
            installed_crop = (351, 181, 1183, 291)
            plugin_crop = (351, 300, 1183, 430)
            check('prompt-body search keeps the matching installed command visible', prompt_img.crop(installed_crop) == restored_img.crop(installed_crop))
            check('prompt-body search hides nonmatching plugin command groups', prompt_img.crop(plugin_crop) != restored_img.crop(plugin_crop))
            xdo('key', 'ctrl+a')
            xdo('key', 'BackSpace')
            time.sleep(0.3)
            xdo('type', '--delay', '8', 'badgeVisible')
            time.sleep(0.45)
            capture(out / 'plugin-prompt-body-search.png')
            plugin_prompt_img = Image.open(out / 'plugin-prompt-body-search.png').convert('RGB')
            list_img = Image.open(out / 'list.png').convert('RGB')
            unfiltered_site_badge = list_img.crop((370, 439, 900, 485))
            filtered_site_badge = plugin_prompt_img.crop((370, 240, 900, 286))
            check('plugin prompt-body search isolates the matching plugin command row', filtered_site_badge == unfiltered_site_badge)
            xdo('key', 'ctrl+a')
            xdo('key', 'BackSpace')
            time.sleep(0.35)
            capture(out / 'plugin-groups-restored.png')
            before_scroll = Image.open(out / 'plugin-groups-restored.png').convert('RGB')
            xdo('mousemove', str(wx + 700), str(wy + 500))
            for _ in range(4):
                xdo('click', '5')
                time.sleep(0.06)
            time.sleep(0.45)
            capture(out / 'plugin-groups-scrolled.png')
            after_scroll = Image.open(out / 'plugin-groups-scrolled.png').convert('RGB')
            scroll_crop = (351, 181, 1183, 520)
            check('plugin command groups scroll natively when taller than the viewport', before_scroll.crop(scroll_crop) != after_scroll.crop(scroll_crop))

        if args.scope_menu:
            click(wx + 452, wy + 139)
            time.sleep(0.55)
            capture(out / 'scope-menu.png')
            menu_img = Image.open(out / 'scope-menu.png').convert('RGB')
            check('scope menu opens with menu fill at source-aligned center', menu_img.getpixel((500, 200)) == (43, 43, 43), str(menu_img.getpixel((500, 200))))
            click(wx + 800, wy + 400)
            time.sleep(0.35)
            capture(out / 'scope-menu-closed.png')
            closed_img = Image.open(out / 'scope-menu-closed.png').convert('RGB')
            check('outside click closes scope menu', closed_img.getpixel((500, 200)) != (43, 43, 43), str(closed_img.getpixel((500, 200))))
            click(wx + 452, wy + 139)
            time.sleep(0.35)
            move(wx + 500, wy + 245)
            time.sleep(0.35)
            capture(out / 'scope-menu-projects.png')
            submenu_img = Image.open(out / 'scope-menu-projects.png').convert('RGB')
            check('hover opens real Projects submenu', submenu_img.getpixel((700, 240)) == (43, 43, 43) and submenu_img.getpixel((850, 240)) == (43, 43, 43), f"{submenu_img.getpixel((700, 240))}/{submenu_img.getpixel((850, 240))}")
            check('projects submenu has source-extracted 256x43 geometry', submenu_img.getpixel((605, 240)) == (64, 64, 64) and submenu_img.getpixel((860, 240)) == (64, 64, 64) and submenu_img.getpixel((730, 225)) == (64, 64, 64) and submenu_img.getpixel((730, 267)) == (64, 64, 64), f"left={submenu_img.getpixel((605, 240))} right={submenu_img.getpixel((860, 240))} top={submenu_img.getpixel((730, 225))} bottom={submenu_img.getpixel((730, 267))}")
            click(wx + 610, wy + 246)
            time.sleep(0.45)
            capture(out / 'scope-menu-workspace-selected.png')

        if args.delete_dialog and not args.functional:
            click(wx + 700, wy + 258)
            time.sleep(0.8)
            click(wx + 390, wy + 542)
            time.sleep(0.55)
            capture(out / 'delete-dialog.png')
            dialog_img = Image.open(out / 'delete-dialog.png').convert('RGB')
            check('delete confirmation dialog surface is visible', dialog_img.getpixel((640, 350)) in ((42, 42, 42), (43, 43, 43)), str(dialog_img.getpixel((640, 350))))
            xdo('key', 'Escape')
            time.sleep(0.35)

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

            # ZCode delete opens a destructive confirmation dialog; cancel keeps the file,
            # and only the dialog's Delete action removes it.
            click(wx + 700, wy + 258)
            time.sleep(0.8)
            click(wx + 390, wy + 542)
            time.sleep(0.55)
            capture(out / 'delete-dialog.png')
            check('opening delete confirmation does not remove command markdown', user_command.exists())
            dialog_img = Image.open(out / 'delete-dialog.png').convert('RGB')
            check('delete confirmation dialog surface is visible', dialog_img.getpixel((640, 350)) in ((42, 42, 42), (43, 43, 43)), str(dialog_img.getpixel((640, 350))))
            xdo('key', 'Return')
            time.sleep(0.55)
            capture(out / 'delete-dialog-cancelled.png')
            check('autofocused cancel Enter keeps command markdown', user_command.exists())
            xdo('key', 'Return')
            time.sleep(0.45)
            capture(out / 'delete-dialog-reopened.png')
            reopened_img = Image.open(out / 'delete-dialog-reopened.png').convert('RGB')
            check('restored delete-link focus Enter reopens confirmation', reopened_img.getpixel((640, 350)) in ((42, 42, 42), (43, 43, 43)), str(reopened_img.getpixel((640, 350))))
            xdo('key', 'Escape')
            time.sleep(0.45)
            capture(out / 'delete-dialog-escape-cancelled.png')
            escape_img = Image.open(out / 'delete-dialog-escape-cancelled.png').convert('RGB')
            check('Escape dismisses confirmation without deleting', user_command.exists() and escape_img.getpixel((640, 350)) != (42, 42, 42), str(escape_img.getpixel((640, 350))))
            xdo('key', 'Return')
            time.sleep(0.45)
            capture(out / 'delete-dialog-reopened-after-escape.png')
            reopened_escape_img = Image.open(out / 'delete-dialog-reopened-after-escape.png').convert('RGB')
            check('Escape-restored delete-link focus Enter reopens confirmation', reopened_escape_img.getpixel((640, 350)) in ((42, 42, 42), (43, 43, 43)), str(reopened_escape_img.getpixel((640, 350))))
            click(wx + 300, wy + 600)
            time.sleep(0.45)
            capture(out / 'delete-dialog-backdrop-cancelled.png')
            backdrop_img = Image.open(out / 'delete-dialog-backdrop-cancelled.png').convert('RGB')
            check('backdrop click dismisses confirmation without deleting', user_command.exists() and backdrop_img.getpixel((640, 350)) != (42, 42, 42), str(backdrop_img.getpixel((640, 350))))
            xdo('key', 'Return')
            time.sleep(0.45)
            capture(out / 'delete-dialog-reopened-after-backdrop.png')
            reopened_backdrop_img = Image.open(out / 'delete-dialog-reopened-after-backdrop.png').convert('RGB')
            check('backdrop-restored delete-link focus Enter reopens confirmation', reopened_backdrop_img.getpixel((640, 350)) in ((42, 42, 42), (43, 43, 43)), str(reopened_backdrop_img.getpixel((640, 350))))
            click(wx + 780, wy + 452)
            time.sleep(0.9)
            check('confirming delete removes command markdown', not user_command.exists())
            capture(out / 'empty.png')

            # Create through the real multiline form, choose workspace scope from the dropdown, save, inspect bytes.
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
            time.sleep(0.3)
            click(wx + 1000, wy + 290)
            time.sleep(0.25)
            click(wx + 780, wy + 292)
            time.sleep(0.3)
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
            if args.scope_menu:
                click(wx + 1075, wy + 180)
                time.sleep(0.55)
                capture(out / 'form-scope-menu.png')
                form_menu_img = Image.open(out / 'form-scope-menu.png').convert('RGB')
                check('form scope menu opens right-aligned with menu fill', form_menu_img.getpixel((1038, 240)) == (43, 43, 43), str(form_menu_img.getpixel((1038, 240))))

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
