#!/usr/bin/env python3
"""Compare measured Blood provider-model table geometry with the generated ZCode spec."""
import json
import sys
from pathlib import Path


def check(checks, name, actual, expected, tolerance=0.5):
    ok = actual is not None and abs(actual - expected) <= tolerance
    checks.append({'name': name, 'actual': actual, 'expected': expected, 'tolerance': tolerance, 'ok': ok})


def main():
    if len(sys.argv) != 3:
        print('usage: compare_provider_models_measurement.py measurement.json out.json', file=sys.stderr)
        return 2
    data = json.loads(Path(sys.argv[1]).read_text())
    checks = []
    check(checks, 'list outer border-box height equals one extracted row plus two borders', data.get('outerBorderBoxHeight'), 38.0, 0.6)
    check(checks, 'row text starts at extracted 12px horizontal padding', data.get('textPaddingLeft'), 12.0, 0.6)
    badge = data.get('contextBadge') or {}
    check(checks, 'context badge interior height matches extracted 20px border box', badge.get('height'), 18.0, 1.0)
    fill_ok = badge.get('fill') == [54, 54, 54]
    checks.append({'name': 'context badge surface is browser-compatible white5-over-input rgb(54,54,54)', 'actual': badge.get('fill'), 'expected': [54, 54, 54], 'ok': fill_ok})
    passed = sum(1 for item in checks if item['ok'])
    out = {'passed': passed, 'total': len(checks), 'ok': passed == len(checks), 'checks': checks}
    Path(sys.argv[2]).write_text(json.dumps(out, indent=2) + '\n')
    print(f"{passed}/{len(checks)} provider-model measurement checks passed")
    return 0 if out['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
