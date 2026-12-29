#!/usr/bin/env python3
"""Compare measured Blood user-message geometry with extracted ZCode geometry."""
import json
import sys


def check(name, actual, expected, tolerance=0.75):
    delta = None if actual is None else actual - expected
    return {
        "name": name,
        "actual": actual,
        "expected": expected,
        "delta": delta,
        "ok": actual is not None and abs(delta) <= tolerance,
    }


def compare(measurement, expected_lines=3, mode="all"):
    expected_height = expected_lines * 21.0 + 12.0 * 2.0 + 1.0 * 2.0
    checks = []
    if mode in ("all", "width"):
        checks.append(check("user bubble width reaches ZCode max-w-xl cap", measurement.get("outer_width_logical"), 576.0))
    if mode in ("all", "height"):
        checks.append(check("three-line user bubble height uses ZCode 21px body line box", measurement.get("outer_height_logical"), expected_height, 1.0))
    fill = measurement.get("fill_sample", {}).get("color")
    border = measurement.get("border_sample", {}).get("color")
    checks.append({
        "name": "bubble fill is browser-composited rgb(33,33,33)",
        "actual": fill,
        "expected": [33, 33, 33],
        "ok": fill == [33, 33, 33],
    })
    checks.append({
        "name": "bubble border is browser-composited rgb(55,55,55)",
        "actual": border,
        "expected": [55, 55, 55],
        "ok": border == [55, 55, 55],
    })
    return checks


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3, 4):
        raise SystemExit("usage: compare_user_message_measurement.py measurement.json [expected-lines] [all|width|height]")
    measurement = json.load(open(sys.argv[1]))
    lines = int(sys.argv[2]) if len(sys.argv) >= 3 and sys.argv[2].isdigit() else 3
    mode = sys.argv[3] if len(sys.argv) == 4 else (sys.argv[2] if len(sys.argv) == 3 and not sys.argv[2].isdigit() else "all")
    if mode not in ("all", "width", "height"):
        raise SystemExit("mode must be all, width, or height")
    checks = compare(measurement, lines, mode)
    print(json.dumps(checks, indent=2))
    failed = [item for item in checks if not item["ok"]]
    if failed:
        raise SystemExit(f"{len(failed)} user-message measurement checks failed")
    print(f"user-message measurement: {len(checks)}/{len(checks)} checks passed")
