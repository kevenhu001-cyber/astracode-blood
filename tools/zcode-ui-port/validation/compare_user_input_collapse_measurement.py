#!/usr/bin/env python3
"""Compare collapsed/expanded/recollapsed Blood user-message measurements with ZCode collapse geometry."""
import json
import sys


def load(path):
    with open(path) as fh:
        return json.load(fh)


def check(name, actual, expected, tolerance=0.0):
    delta = None if actual is None else actual - expected
    return {"name": name, "actual": actual, "expected": expected, "delta": delta, "ok": actual is not None and abs(delta) <= tolerance}


def main():
    if len(sys.argv) != 4:
        raise SystemExit("usage: compare_user_input_collapse_measurement.py collapsed.json expanded.json recollapsed.json")
    collapsed = load(sys.argv[1])
    expanded = load(sys.argv[2])
    recollapsed = load(sys.argv[3])
    checks = []
    checks.append(check("collapsed long user bubble width reaches ZCode max-w-xl cap", collapsed.get("outer_width_logical"), 576.0))
    checks.append(check("collapsed long user bubble height is 120px content plus 26px padding and border", collapsed.get("outer_height_logical"), 146.0))
    checks.append({
        "name": "bubble fill is browser-composited rgb(33,33,33)",
        "actual": collapsed.get("fill_sample", {}).get("color"),
        "expected": [33, 33, 33],
        "ok": collapsed.get("fill_sample", {}).get("color") == [33, 33, 33],
    })
    checks.append({
        "name": "bubble border is browser-composited rgb(55,55,55)",
        "actual": collapsed.get("border_sample", {}).get("color"),
        "expected": [55, 55, 55],
        "ok": collapsed.get("border_sample", {}).get("color") == [55, 55, 55],
    })
    checks.append(check("expanded long user bubble height matches the browser-computed 247px ZCode layout", expanded.get("outer_height_logical"), 247.0))
    checks.append(check("collapsing again restores the exact 146px collapsed bubble height", recollapsed.get("outer_height_logical"), 146.0))
    ok = all(item["ok"] for item in checks)
    print(json.dumps(checks, indent=2))
    print(f"user-input-collapse measurement: {'PASS' if ok else 'FAIL'} ({sum(1 for item in checks if item['ok'])}/{len(checks)} checks passed)")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
