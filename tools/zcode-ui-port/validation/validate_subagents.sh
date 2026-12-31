#!/usr/bin/env bash
set -euo pipefail

ROOT=/home/ubuntu/repos/astracode-blood
OUT=${1:-$ROOT/evidence/zcode-subagents-settings}
mkdir -p "$OUT"

python3 "$ROOT/tools/zcode-ui-port/validation/probe_blood_subagents.py" --out "$OUT" >"$OUT/probe-stdout.json"
python3 "$ROOT/tools/zcode-ui-port/validation/compare_subagents_captures.py" \
  --ref-list "$OUT/zcode-reference-list.png" \
  --blood-list "$OUT/list.png" \
  --ref-form "$OUT/zcode-reference-form.png" \
  --blood-form "$OUT/form.png" \
  --ref-dialog "$OUT/zcode-reference-delete-dialog.png" \
  --blood-dialog "$OUT/delete-dialog.png" \
  --out "$OUT/zcode-vs-blood-measurements.json" >"$OUT/compare-stdout.txt" || true

python3 - "$OUT" <<'PY'
import json
import sys
from pathlib import Path

out = Path(sys.argv[1])
probe = json.loads((out / 'probe-result.json').read_text())
comparison = json.loads((out / 'zcode-vs-blood-measurements.json').read_text())
probe_checks = probe.get('checks', [])
probe_passed = sum(1 for check in probe_checks if check.get('pass'))
probe_total = len(probe_checks)
lines = [
    'ZCode Subagents settings validation',
    '',
    f'Real X11 behavior probe: {probe_passed}/{probe_total} passed',
]
for check in probe_checks:
    status = 'PASS' if check.get('pass') else 'FAIL'
    detail = f" — {check.get('detail')}" if check.get('detail') else ''
    lines.append(f"{status} behavior {check.get('name')}{detail}")
lines.extend([
    '',
    f"Browser-vs-Blood real-machine measurements: {comparison['passed']}/{comparison['total']} passed",
])
for check in comparison['checks']:
    status = 'PASS' if check.get('pass') else 'FAIL'
    lines.append(f"{status} {check.get('surface')} {check.get('name')}: browser={check.get('browser')} blood={check.get('blood')} delta={check.get('delta')} tolerance={check.get('tolerance')}")
lines.extend([
    '',
    'Method: real pinned ZCode desktop DOM/screenshot fixture versus the Blood desktop running on Linux X11, both normalized to the same 1280x800 logical window. Behavior uses a real temporary workspace/home, real markdown profile files, canonical agents-state.json, keyboard and mouse input, and a mock OpenAI provider only for configured-model selection.',
    '',
    'Recorded boundaries: built-in/plugin structured model override controls are omitted rather than faked; remote-device scopes, plugin marketplace artwork, browser-native textarea resize/scroll and exact browser line-clamp behavior remain adapter boundaries in tools/zcode-ui-port/reports/subagents-report.json.',
])
(out / 'validation.txt').write_text('\n'.join(lines) + '\n')
print('\n'.join(lines[:4]))
if probe_passed != probe_total or comparison['passed'] != comparison['total']:
    raise SystemExit(1)
PY
