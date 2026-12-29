#!/usr/bin/env python3
"""Compare measured Blood provider-detail geometry with extracted ZCode geometry."""
import json
import sys


def check(name, actual, expected, tolerance=1.0):
    delta = None if actual is None else actual - expected
    return {
        "name": name,
        "actual": actual,
        "expected": expected,
        "delta": delta,
        "ok": actual is not None and abs(delta) <= tolerance,
    }


def compare(measurement):
    checks = []
    heights = measurement.get("standard_input_heights", [])
    for index, expected in enumerate((32.0, 32.0, 32.0)):
        checks.append(check(f"standard provider input {index + 1} height matches ZCode input lg", heights[index] if index < len(heights) else None, expected))
    checks.append(check("API key input height matches ZCode min-h-9 override", measurement.get("api_key_height"), 36.0))
    checks.append(check("label/input/section vertical rhythm matches Tailwind preflight 1.5 line-height layout", measurement.get("vertical_rhythm"), 69.0, 0.25))
    inputs = measurement.get("inputs", [])
    standard_exact_rows = sum(len(item.get("exact64_rows", [])) for item in inputs[:3])
    checks.append({
        "name": "standard input border centers use browser-composited rgb(64,64,64)",
        "actual": standard_exact_rows,
        "expected": ">= 3 exact center rows",
        "ok": standard_exact_rows >= 3,
    })
    api_colors = inputs[3].get("edge_colors", []) if len(inputs) > 3 else []
    checks.append({
        "name": "fractionally scaled API key border remains in the same composited dark border range",
        "actual": api_colors,
        "expected": "dominant edge colors between rgb(48,48,48) and rgb(64,64,64)",
        "ok": bool(api_colors) and all(48 <= color[0] <= 64 and color[0] == color[1] == color[2] for color in api_colors),
    })
    return checks


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: compare_provider_detail_measurement.py measurement.json")
    measurement = json.load(open(sys.argv[1]))
    checks = compare(measurement)
    print(json.dumps(checks, indent=2))
    failed = [item for item in checks if not item["ok"]]
    if failed:
        raise SystemExit(f"{len(failed)} provider-detail measurement checks failed")
    print(f"provider-detail measurement: {len(checks)}/{len(checks)} checks passed")
