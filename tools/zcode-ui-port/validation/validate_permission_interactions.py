#!/usr/bin/env python3
"""Validate selection, keyboard wrap, and submission evidence captures for the permission probe."""
import json
import sys
from pathlib import Path
from PIL import Image

SELECTED = (64, 64, 64)
UNSELECTED = (43, 43, 43)
HOVER = (53, 53, 53)
ROOT = (22, 22, 22)
ROWS = [500, 541, 582]


def states(path):
    im = Image.open(path).convert('RGB')
    return [im.getpixel((1000, y)) for y in ROWS]


def main():
    if len(sys.argv) != 3:
        raise SystemExit('usage: validate_permission_interactions.py probe_dir out.json')
    root = Path(sys.argv[1])
    checks = []
    def check(name, actual, expected):
        checks.append({'name': name, 'actual': actual, 'expected': expected, 'pass': actual == expected})

    initial = states(root / 'permission.png')
    check('initial selects first option only', initial, [SELECTED, UNSELECTED, UNSELECTED])
    hovered = states(root / 'hover2.png')
    check('hovering second unselected option uses browser five percent fill', hovered, [SELECTED, HOVER, UNSELECTED])
    second = states(root / 'selected2.png')
    check('clicking second unselected option selects without submitting', second, [UNSELECTED, SELECTED, UNSELECTED])
    third = states(root / 'selected3.png')
    check('clicking third unselected option selects without submitting', third, [UNSELECTED, UNSELECTED, SELECTED])
    wrapped = states(root / 'keywrap.png')
    check('arrow down wraps third option back to first and roves focus', wrapped, [SELECTED, UNSELECTED, UNSELECTED])
    after = states(root / 'after-enter.png')
    check('enter submits and dismisses permission card', after, [ROOT, ROOT, ROOT])
    real_write = (root / 'real-write.txt').read_text().strip() if (root / 'real-write.txt').exists() else ''
    check('selected allow response ran real write_file', real_write, 'real permission approval wrote hello.txt')

    passed = sum(1 for c in checks if c['pass'])
    out = {'passed': passed, 'total': len(checks), 'checks': checks}
    Path(sys.argv[2]).write_text(json.dumps(out, indent=2) + '\n')
    print(f'permission interactions: {passed}/{len(checks)} checks passed')
    for c in checks:
        if not c['pass']:
            print('FAIL', c)
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    raise SystemExit(main())
