#!/usr/bin/env python3
"""Compare measured Blood provider-model dialog geometry with AST-extracted ZCode geometry."""
import json
import sys
from pathlib import Path


def close(name, actual, expected, tolerance=0.75):
    return {
        'name': name,
        'actual': actual,
        'expected': expected,
        'tolerance': tolerance,
        'delta': actual - expected,
        'ok': abs(actual - expected) <= tolerance,
    }


def main():
    if len(sys.argv) != 4:
        raise SystemExit('usage: compare_provider_model_dialog_measurement.py MEASUREMENT.json REPORT.json OUT.json')
    measurement = json.loads(Path(sys.argv[1]).read_text())
    report = json.loads(Path(sys.argv[2]).read_text())
    spec = report['extractedSpec']
    panel = measurement['panel']
    first = measurement['first_input']
    checks = [
        close('dialog shell border-box width matches extracted max-w-2xl', panel['width_logical'], spec['dialogMaxWidth'], 0.75),
        close('dialog left content padding matches extracted p-4', first['panel_left_padding_logical'], spec['panelPadding'], 0.75),
        close('dialog right content inset matches panel padding plus body padding and negative margin', first['panel_right_inset_logical'], spec['panelPadding'] + spec['bodyPaddingRight'] + spec['bodyNegativeMarginRight'], 0.75),
        close('large input height matches ZCode input lg 32px', first['height_logical'], 32.0, 1.0),
        {
            'name': 'dialog shell fill is exact ZCode popover rgb(43,43,43)',
            'actual': panel['fill_rgb'],
            'expected': [43, 43, 43],
            'ok': panel['fill_rgb'] == [43, 43, 43],
        },
    ]
    result = {
        'measurement': sys.argv[1],
        'report': sys.argv[2],
        'checks': checks,
        'passed': sum(1 for check in checks if check['ok']),
        'total': len(checks),
    }
    out = Path(sys.argv[3])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))
    if result['passed'] != result['total']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
