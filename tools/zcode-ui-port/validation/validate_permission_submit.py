#!/usr/bin/env python3
"""Validate direct-submit permission captures."""
import json
import sys
from pathlib import Path
from PIL import Image

ROOT = (22, 22, 22)
ROWS = [500, 541, 582]


def main():
    if len(sys.argv) != 4:
        raise SystemExit('usage: validate_permission_submit.py mode probe_dir out.json')
    mode, root, out_path = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    im = Image.open(root / 'after-submit.png').convert('RGB')
    states = [im.getpixel((1000, y)) for y in ROWS]
    real_write = (root / 'real-write.txt').read_text().strip() if (root / 'real-write.txt').exists() else ''
    checks = [
        {'name': f'{mode} dismisses permission card', 'actual': states, 'expected': [ROOT, ROOT, ROOT], 'pass': states == [ROOT, ROOT, ROOT]},
        {'name': f'{mode} ran real write_file', 'actual': real_write, 'expected': f'{mode} submitted real write_file', 'pass': real_write == f'{mode} submitted real write_file'},
    ]
    passed = sum(1 for c in checks if c['pass'])
    out = {'passed': passed, 'total': len(checks), 'checks': checks}
    out_path.write_text(json.dumps(out, indent=2) + '\n')
    print(f'permission {mode}: {passed}/{len(checks)} checks passed')
    return 0 if passed == len(checks) else 1


if __name__ == '__main__':
    raise SystemExit(main())
