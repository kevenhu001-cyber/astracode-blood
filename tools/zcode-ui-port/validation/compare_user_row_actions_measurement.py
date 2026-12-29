#!/usr/bin/env python3
import json
import sys

if len(sys.argv) != 2:
    raise SystemExit('usage: compare_user_row_actions_measurement.py MEASUREMENT_JSON')
m = json.load(open(sys.argv[1]))
checks = []
def check(name, actual, expected, tolerance=0.0):
    delta = None if actual is None else actual - expected
    checks.append({'name': name, 'actual': actual, 'expected': expected, 'delta': delta, 'ok': actual is not None and abs(delta) <= tolerance})

box = m.get('action_box', {})
check('copy action button width is the ZCode icon-sm 24px square', box.get('width_logical'), 24.0)
check('copy action button height is the ZCode icon-sm 24px square', box.get('height_logical'), 24.0)
check('copy action row is separated from the bubble by mt-1 exact 4px', m.get('margin_top_logical'), 4.0)
check('copy action row is right-aligned to the user bubble edge', m.get('right_alignment_delta_logical'), 0.0)
checks.append({
    'name': 'copy action hover fill is browser-composited rgb(34,34,34)',
    'actual': m.get('target_fill'),
    'expected': [34, 34, 34],
    'ok': m.get('target_fill') == [34, 34, 34] and m.get('component_pixels', 0) > 250,
})
print(json.dumps(checks, indent=2))
failed = [c for c in checks if not c['ok']]
print(f"user-row-actions measurement: {'PASS' if not failed else 'FAIL'} ({len(checks)-len(failed)}/{len(checks)} checks passed)")
sys.exit(1 if failed else 0)
