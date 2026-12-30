#!/usr/bin/env python3
"""Drive the real Blood Skills settings page on X11 and verify persistence."""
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
    env = {**os.environ, 'DISPLAY': ':0'}
    ids = subprocess.run(['xdotool', 'search', '--name', '^Astracode$'], text=True, capture_output=True, env=env).stdout.strip().splitlines()
    if ids:
        subprocess.run(['xdotool', 'windowactivate', '--sync', ids[0]], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(0.05)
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


def different_image(path_a, path_b, crop):
    return Image.open(path_a).convert('RGB').crop(crop) != Image.open(path_b).convert('RGB').crop(crop)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--binary', default=str(ROOT / 'desktop/desktop'))
    parser.add_argument('--out', default='/tmp/skills-blood-probe')
    args = parser.parse_args()

    out = Path(args.out)
    fixture = out / 'fixture'
    repo = fixture / 'repo'
    # Keep the isolated config root short enough that the detail path exercises
    # the same one-line layout as the upstream reference fixture.
    home = Path('/tmp/ash')
    shutil.rmtree(fixture, ignore_errors=True)
    shutil.rmtree(home, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    repo.mkdir(parents=True)
    home.mkdir(parents=True)
    user_skill = home / 'skills/review-helper/SKILL.md'
    user_skill.parent.mkdir(parents=True)
    user_skill.write_text('---\nname: review-helper\ndescription: Measure skill visuals\n---\nMeasure the skill visuals carefully. skillbodytoken\n')
    plugin_root = home / 'plugins/zcode-skills-fixture'
    plugin_skill = plugin_root / 'skills/fixture-reviewer/SKILL.md'
    plugin_skill.parent.mkdir(parents=True)
    (plugin_root / 'plugin.json').write_text(json.dumps({
        'name': 'zcode-skills-fixture',
        'version': '0.1.0',
        'description': 'Measurement fixture plugin for grouped skills',
        'skills': 'skills',
    }))
    plugin_skill.write_text('---\nname: fixture-reviewer\ndescription: Plugin fixture review skill\n---\nUse the plugin fixture review workflow.\n')
    workspace_skill = repo / '.astra/skills/workspace-helper/SKILL.md'
    workspace_skill.parent.mkdir(parents=True)
    workspace_skill.write_text('---\nname: workspace-helper\ndescription: Workspace fixture skill\n---\nUse the workspace fixture workflow.\n')
    external_skill = home / '.claude/skills/zvisual-import/SKILL.md'
    external_skill.parent.mkdir(parents=True)
    external_skill.write_text('---\nname: zvisual-import\ndescription: External import fixture\nversion: 1\n---\nUse the external import fixture workflow.\n')
    project_external_skill = repo / '.claude/skills/project-review/SKILL.md'
    project_external_skill.parent.mkdir(parents=True)
    project_external_skill.write_text('---\nname: project-review\ndescription: Project external import fixture\nversion: 1.0\n---\nUse the project external import fixture workflow.\n')

    binary = Path('/tmp/astracode-skills')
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
    env.update({'ASTRACODE_HOME': str(home), 'HOME': str(home), 'XAUTHORITY': '/home/ubuntu/.Xauthority', 'ASTRACODE_UI_SCALE': '1.0', 'DISPLAY': ':0', 'XDG_SESSION_TYPE': 'x11'})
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
        click(wx + 95, wy + 590)
        time.sleep(1.0)
        capture(out / 'list.png')
        check('initial user skill file exists', user_skill.exists())
        list_img = Image.open(out / 'list.png').convert('RGB')
        check('skills list surface is rendered at measured list origin', list_img.getpixel((500, 228)) != list_img.getpixel((500, 200)), f"row={list_img.getpixel((500, 228))} above={list_img.getpixel((500, 200))}")

        before_detail = out / 'list.png'
        click(wx + 600, wy + 257)
        time.sleep(0.45)
        move(wx + 1010, wy + 650)
        time.sleep(0.2)
        capture(out / 'detail.png')
        check('clicking row copy opens skill detail dialog', different_image(before_detail, out / 'detail.png', (330, 160, 950, 620)))
        detail_img = Image.open(out / 'detail.png').convert('RGB')
        check('skill detail dialog surface is visible', detail_img.getpixel((640, 400)) in {(43, 43, 43), (44, 44, 44), (45, 45, 45)}, str(detail_img.getpixel((640, 400))))
        xdo('key', 'Escape')
        time.sleep(0.45)
        capture(out / 'detail-closed.png')
        check('escape closes skill detail dialog', detail_img.getpixel((640, 400)) != Image.open(out / 'detail-closed.png').convert('RGB').getpixel((640, 400)))

        config_before = (home / 'config.json').read_text()
        click(wx + 1115, wy + 257)
        time.sleep(0.65)
        capture(out / 'after-disable.png')
        config_after = (home / 'config.json').read_text()
        normalized_path = str(user_skill).replace('\\', '/')
        check('skill switch persists disabled normalized path', normalized_path in config_after and 'disabled_skill_paths' in config_after, config_after[-500:])
        check('skill switch writes a distinct config state', config_before != config_after)
        # Only close the detail dialog if the first switch click regressed into the row detail target.
        if Image.open(out / 'after-disable.png').convert('RGB').getpixel((640, 400)) == (43, 43, 43):
            xdo('key', 'Escape')
            time.sleep(0.25)
        capture(out / 'after-first-switch.png')
        move(wx + 700, wy + 500)
        click(wx + 1115, wy + 257)
        time.sleep(0.5)
        config_enabled = (home / 'config.json').read_text()
        capture(out / 'after-second-switch.png')
        check('second skill switch removes disabled override', normalized_path not in config_enabled, config_enabled[-500:])
        if Image.open(out / 'after-second-switch.png').convert('RGB').getpixel((640, 400)) == (43, 43, 43):
            xdo('key', 'Escape')
            time.sleep(0.25)

        capture(out / 'before-plugin-search.png')
        click(wx + 1000, wy + 139)
        xdo('type', '--delay', '8', 'zcode-skills-fixture')
        time.sleep(0.45)
        capture(out / 'plugin-name-search.png')
        check('plugin name search changes the visible installed/plugin grouping', different_image(out / 'before-plugin-search.png', out / 'plugin-name-search.png', (351, 181, 1183, 520)))
        xdo('key', 'ctrl+a')
        xdo('key', 'BackSpace')
        time.sleep(0.35)
        capture(out / 'search-restored.png')

        click(wx + 450, wy + 139)
        time.sleep(0.35)
        capture(out / 'scope-menu.png')
        check('scope trigger opens real scope menu', different_image(out / 'search-restored.png', out / 'scope-menu.png', (340, 130, 700, 360)))
        xdo('key', 'Escape')
        time.sleep(0.3)

        click(wx + 1155, wy + 257)
        time.sleep(0.55)
        capture(out / 'delete-dialog.png')
        delete_img = Image.open(out / 'delete-dialog.png').convert('RGB')
        if delete_img.getpixel((640, 400)) not in {(42, 42, 42), (43, 43, 43), (44, 44, 44), (45, 45, 45)}:
            click(wx + 1155, wy + 257)
            time.sleep(0.55)
            capture(out / 'delete-dialog.png')
            delete_img = Image.open(out / 'delete-dialog.png').convert('RGB')
        check('delete button opens confirmation dialog surface', delete_img.getpixel((640, 400)) in {(42, 42, 42), (43, 43, 43), (44, 44, 44), (45, 45, 45)}, str(delete_img.getpixel((640, 400))))
        click(wx + 705, wy + 462)
        time.sleep(0.45)
        capture(out / 'delete-cancelled.png')
        check('cancel keeps the user skill on disk', user_skill.exists())
        click(wx + 1155, wy + 257)
        time.sleep(0.5)
        capture(out / 'delete-dialog-again.png')
        click(wx + 805, wy + 462)
        time.sleep(0.7)
        capture(out / 'after-delete.png')
        check('confirm really deletes the user skill folder', not user_skill.exists())
        check('plugin skill remains after deleting local skill', plugin_skill.exists())

        click(wx + 820, wy + 338)
        time.sleep(0.7)
        capture(out / 'empty-import-dialog.png')
        empty_import_img = Image.open(out / 'empty-import-dialog.png').convert('RGB')
        check('empty-state import button opens real dialog', empty_import_img.getpixel((640, 400)) in {(43, 43, 43), (44, 44, 44), (45, 45, 45)}, str(empty_import_img.getpixel((640, 400))))
        xdo('key', 'Escape')
        time.sleep(0.45)
        capture(out / 'empty-import-closed.png')

        click(wx + 1060, wy + 195)
        time.sleep(0.35)
        capture(out / 'actions-menu.png')
        check('more button opens real overflow menu', different_image(out / 'after-delete.png', out / 'actions-menu.png', (930, 170, 1100, 260)))
        click(wx + 1010, wy + 226)
        time.sleep(0.7)
        capture(out / 'import-dialog.png')
        import_img = Image.open(out / 'import-dialog.png').convert('RGB')
        check('overflow import opens dialog surface', import_img.getpixel((640, 400)) in {(43, 43, 43), (44, 44, 44), (45, 45, 45)}, str(import_img.getpixel((640, 400))))
        click(wx + 850, wy + 110)
        time.sleep(0.35)
        move(wx + 925, wy + 98)
        capture(out / 'import-scope-menu.png')
        check('import source scope select opens real menu', different_image(out / 'import-dialog.png', out / 'import-scope-menu.png', (790, 85, 945, 170)))
        xdo('key', 'Down')
        time.sleep(0.12)
        xdo('key', 'Enter')
        time.sleep(0.35)
        capture(out / 'import-project-scope.png')
        check('selecting project scope switches the visible import source', different_image(out / 'import-dialog.png', out / 'import-project-scope.png', (330, 145, 950, 640)))
        click(wx + 850, wy + 110)
        time.sleep(0.3)
        click(wx + 850, wy + 77)
        time.sleep(0.35)
        capture(out / 'import-global-scope.png')
        click(wx + 600, wy + 210)
        time.sleep(0.35)
        move(wx + 20, wy + 20)
        capture(out / 'import-expanded.png')
        check('expanding import source reveals nested skill rows', different_image(out / 'import-global-scope.png', out / 'import-expanded.png', (330, 220, 950, 330)))
        click(wx + 560, wy + 683)
        time.sleep(0.35)
        move(wx + 625, wy + 670)
        capture(out / 'import-mode-menu.png')
        check('import mode select opens real menu', different_image(out / 'import-global-scope.png', out / 'import-mode-menu.png', (500, 650, 650, 745)))
        xdo('key', 'Down')
        time.sleep(0.12)
        xdo('key', 'Enter')
        time.sleep(0.3)
        capture(out / 'import-copy-mode.png')
        click(wx + 380, wy + 167)
        time.sleep(0.3)
        capture(out / 'import-selected.png')
        click(wx + 940, wy + 683)
        time.sleep(0.35)
        move(wx + 20, wy + 20)
        capture(out / 'import-target-menu.png')
        check('import target split button opens real menu', different_image(out / 'import-selected.png', out / 'import-target-menu.png', (770, 690, 965, 780)))
        click(wx + 860, wy + 754)
        time.sleep(0.3)
        capture(out / 'import-project-target.png')
        click(wx + 850, wy + 682)
        time.sleep(0.8)
        capture(out / 'import-complete.png')
        imported_link = repo / '.astra/skills/zvisual-import'
        check('external skill copy import creates a real project directory target', imported_link.is_dir() and not imported_link.is_symlink())
        check('external skill content is discoverable after copy import', (imported_link / 'SKILL.md').exists() and 'zvisual-import' in (imported_link / 'SKILL.md').read_text())
        xdo('key', 'Escape')
        time.sleep(0.45)

        click(wx + 720, wy + 338)
        time.sleep(0.8)
        capture(out / 'after-new-skill.png')
        creator_skill = home / 'plugins/skill-creator/skills/skill-creator/SKILL.md'
        check('new skill action installs real skill-creator source', creator_skill.exists())
        if creator_skill.exists():
            creator_text = creator_skill.read_text()
            check('installed skill-creator is the adapted upstream workflow source', 'Skill Creator' in creator_text and '.astra/skills' in creator_text)
        check('empty-state new skill action returns to the draft composer', different_image(out / 'after-delete.png', out / 'after-new-skill.png', (400, 300, 900, 560)))
        xdo('key', 'ctrl+a')
        xdo('key', 'ctrl+c')
        time.sleep(0.25)
        clip = subprocess.run(['/tmp/xcb_clipread'], capture_output=True, text=True)
        expected_mention = '[$skill-creator](' + str(creator_skill) + ')'
        check('new skill action inserts real skill-creator mention markdown', clip.returncode == 0 and expected_mention in clip.stdout, clip.stdout[-300:] if clip.stdout else clip.stderr[-300:])
    finally:
        result['process_exit'] = proc.poll()
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
        log.close()
        (out / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
