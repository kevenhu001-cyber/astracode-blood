#!/usr/bin/env python3
"""Rasterize the OpenAI Apps SDK UI and Lucide SVG icons used by Astracode.

The generated `.rgba` files are raw RGBA8 at 48x48 so the Blood app can upload
runtime assets without depending on an image decoder. Apps SDK UI sources are
MIT licensed; Lucide sources use the license recorded in `LUCIDE-LICENSE.txt`.
"""
import io
import re
from pathlib import Path

import cairosvg
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'icons'
SRC = OUT / 'source'
LUCIDE_SRC = OUT / 'lucide-source'
SIZE = 48

ICONS = {
    'plus': 'Plus.tsx',
    'search': 'Search.tsx',
    'sidebar': 'Sidebar.tsx',
    'compose': 'ChatCompose.tsx',
    'folder': 'Folder.tsx',
    'chevron_down': 'ChevronDown.tsx',
    'chevron_right': 'ChevronRight.tsx',
    'chevron_up': 'ChevronUp.tsx',
    'copy': 'Copy.tsx',
    'settings': 'Settings.tsx',
    'send': 'ArrowUp.tsx',
    'mic': 'Mic.tsx',
    'stop': 'Stop.tsx',
    'close': 'X.tsx',
    'terminal': 'Terminal.tsx',
    'check': 'Check.tsx',
    'file_code': 'FileCode.tsx',
    'error': 'Error.tsx',
    'hand_front': 'HandFront.tsx',
    'shield_lock': 'ShieldLock.tsx',
    'back_to_app': 'BackToApp.tsx',
    'pencil': 'Pencil.tsx',
    'download': 'Download.tsx',
    'branch': 'Branch.tsx',
    'trash': 'Trash.tsx',
    'brain': 'Brain.tsx',
    'api_key': 'ApiKey.tsx',
    'sun': 'Sun.tsx',
    'moon': 'Moon.tsx',
    'plugin_puzzle': 'PluginPuzzle.tsx',
    'tools_skills': 'ToolsSkills.tsx',
    'pin': 'Pin.tsx',
    'clock': 'Clock.tsx',
    'open_in_app': 'ArrowUpRight.tsx',
    'commit': 'Commit.tsx',
    'play': 'Play.tsx',
    'paperclip': 'Paperclip.tsx',
    'refresh': 'ArrowRotateCw.tsx',
}

LUCIDE_ICONS = {
    'panel_right': 'panel-right.svg',
    'folder_open': 'folder-open.svg',
    'message_square_plus': 'message-square-plus.svg',
    'globe': 'globe.svg',
    'list_tree': 'list-tree.svg',
    'blocks': 'blocks.svg',
    'calendar_clock': 'calendar-clock.svg',
    'package': 'package.svg',
    'wand_sparkles': 'wand-sparkles.svg',
    'wrench': 'wrench.svg',
    'plug': 'plug.svg',
    'file_output': 'file-output.svg',
    'circle_stop': 'circle-stop.svg',
    'notepad_text': 'notepad-text.svg',
    'arrow_right': 'arrow-right.svg',
    'user': 'user.svg',
    'save': 'save.svg',
    'rotate_ccw': 'rotate-ccw.svg',
    'undo_2': 'undo-2.svg',
    'file_search': 'file-search.svg',
    'lucide_plus': 'plus.svg',
    'lucide_refresh_ccw': 'refresh-ccw.svg',
    'lucide_trash_2': 'trash-2.svg',
    'lucide_terminal': 'terminal.svg',
    'lucide_search': 'search.svg',
    'lucide_chevron_down': 'chevron-down.svg',
    'lucide_chevron_up': 'chevron-up.svg',
    'lucide_grip_vertical': 'grip-vertical.svg',
    'lucide_loader_circle': 'loader-circle.svg',
    'lucide_maximize_2': 'maximize-2.svg',
    'lucide_message_circle': 'message-circle.svg',
    'lucide_minus': 'minus.svg',
    'lucide_chevron_right': 'chevron-right.svg',
    'lucide_check': 'check.svg',
    'lucide_folders': 'folders.svg',
    'lucide_monitor': 'monitor.svg',
    'lucide_folder': 'folder.svg',
    'lucide_circle_user_round': 'circle-user-round.svg',
    'lucide_x': 'x.svg',
    'lucide_external_link': 'external-link.svg',
    'lucide_ellipsis': 'ellipsis.svg',
    'lucide_square_arrow_right_enter': 'square-arrow-right-enter.svg',
    'lucide_import': 'import.svg',
    'lucide_anchor': 'anchor.svg',
    'lucide_sliders_horizontal': 'sliders-horizontal.svg',
    'lucide_list_todo': 'list-todo.svg',
    'lucide_circle': 'circle.svg',
    'lucide_circle_check': 'circle-check.svg',
    'lucide_cable': 'cable.svg',
    'lucide_keyboard': 'keyboard.svg',
    'lucide_pencil': 'pencil.svg',
}

VARIANTS = {
    # Apps SDK UI dark primary text is effectively white; light primary is near-black.
    'dark': '#ededed',
    'light': '#181818',
    # Glyph colors for the inverted circular send/stop button.
    'on_light': '#0d0d0d',
    'on_dark': '#ffffff',
}


def svg_from_tsx(path: Path, color: str) -> str:
    text = path.read_text()
    match = re.search(r'<svg[\s\S]*?</svg>', text)
    if not match:
        raise ValueError(f'no svg in {path}')
    svg = match.group(0)
    replacements = {
        '{...props}': '',
        'fillRule': 'fill-rule',
        'clipRule': 'clip-rule',
        'strokeWidth': 'stroke-width',
        'strokeLinecap': 'stroke-linecap',
        'strokeLinejoin': 'stroke-linejoin',
        'strokeDasharray': 'stroke-dasharray',
        'strokeDashoffset': 'stroke-dashoffset',
        'stopColor': 'stop-color',
        'stopOpacity': 'stop-opacity',
    }
    for old, new in replacements.items():
        svg = svg.replace(old, new)
    svg = svg.replace('fill="currentColor"', f'fill="{color}"')
    svg = re.sub(r'width="1em"', f'width="{SIZE}"', svg, count=1)
    svg = re.sub(r'height="1em"', f'height="{SIZE}"', svg, count=1)
    return svg


def svg_from_lucide(path: Path, color: str) -> str:
    svg = path.read_text()
    svg = svg.replace('stroke="currentColor"', f'stroke="{color}"')
    svg = re.sub(r'width="24"', f'width="{SIZE}"', svg, count=1)
    svg = re.sub(r'height="24"', f'height="{SIZE}"', svg, count=1)
    return svg


def write_icon(stem: str, variant: str, svg: str) -> None:
    png = cairosvg.svg2png(bytestring=svg.encode(), output_width=SIZE, output_height=SIZE)
    image = Image.open(io.BytesIO(png)).convert('RGBA')
    if image.size != (SIZE, SIZE):
        raise ValueError((stem, variant, image.size))
    (OUT / f'{stem}-{variant}.rgba').write_bytes(image.tobytes())


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for stem, filename in ICONS.items():
        source = SRC / filename
        for variant, color in VARIANTS.items():
            svg = svg_from_tsx(source, color)
            write_icon(stem, variant, svg)
    for stem, filename in LUCIDE_ICONS.items():
        source = LUCIDE_SRC / filename
        for variant, color in VARIANTS.items():
            write_icon(stem, variant, svg_from_lucide(source, color))
    trash_source = LUCIDE_SRC / LUCIDE_ICONS['lucide_trash_2']
    write_icon('lucide_trash_2_destructive', 'dark', svg_from_lucide(trash_source, '#ff5c5c'))
    write_icon('lucide_trash_2_destructive', 'light', svg_from_lucide(trash_source, '#e03131'))
    check_source = LUCIDE_SRC / LUCIDE_ICONS['lucide_circle_check']
    write_icon('lucide_circle_check_success', 'dark', svg_from_lucide(check_source, '#46bf72'))
    write_icon('lucide_circle_check_success', 'light', svg_from_lucide(check_source, '#1e8a3e'))
    arrow_source = LUCIDE_SRC / 'arrow-right.svg'
    write_icon('lucide_arrow_right_foreground', 'dark', svg_from_lucide(arrow_source, '#f5f5f5'))
    write_icon('lucide_arrow_right_foreground', 'light', svg_from_lucide(arrow_source, '#0d0d0d'))
    circle_source = LUCIDE_SRC / LUCIDE_ICONS['lucide_circle']
    write_icon('lucide_circle', 'dark', svg_from_lucide(circle_source, '#d4d4d4'))
    write_icon('lucide_circle', 'light', svg_from_lucide(circle_source, '#171717'))
    print(f'wrote {(len(ICONS) + len(LUCIDE_ICONS)) * len(VARIANTS) + 8} icons to {OUT}')

if __name__ == '__main__':
    main()
