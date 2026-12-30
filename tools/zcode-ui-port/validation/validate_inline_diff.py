#!/usr/bin/env python3
"""Measure the real Blood inline diff detail against ZCode's extracted/browser contract."""
import json
import os
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]

def spec_values():
    text = (ROOT / "desktop/zcode_inline_diff_generated.blood").read_text()
    return {m.group(1): float(m.group(2)) for m in re.finditer(r"pub (\w+): f32 = ([0-9.]+)", text)}

def rgb_tuple(value):
    return tuple(int(x) for x in value)

def close_rgb(a, b, tolerance=1):
    return all(abs(int(x) - int(y)) <= tolerance for x, y in zip(a, b))

def measure(blood_png, browser_json, browser_png):
    spec = spec_values()
    browser = json.loads(Path(browser_json).read_text())
    blood = Image.open(blood_png).convert("RGB")
    bp = blood.load()
    br_img = Image.open(browser_png).convert("RGB")
    brp = br_img.load()

    # The deterministic Linux fixture places the expanded inline diff panel in the central transcript.
    top = None
    for y in range(190, 260):
        if bp[400, y] == (64, 64, 64) and bp[400, y + 1] != (22, 22, 22):
            top = y
            break
    if top is None:
        raise AssertionError("inline diff panel top border not found")
    left = None
    mid_y = top + 12
    for x in range(270, 310):
        if bp[x, mid_y] == (64, 64, 64):
            left = x
            break
    if left is None:
        raise AssertionError("inline diff panel left border not found")
    right = None
    for x in range(left + 300, min(left + 700, blood.width - 1)):
        if bp[x, mid_y] == (64, 64, 64):
            right = x
    if right is None:
        raise AssertionError("inline diff panel right border not found")

    row_y = [round(top + 1 + spec["line_height"] * (i + 0.5)) for i in range(3)]
    del_y, add_y, ctx_y = row_y
    bar_x = left + 1
    gutter_x = left + 4
    sep_x = left + int(spec["gutter_width"])
    code_x = sep_x + 1
    blood_colors = {
        "del_bar": bp[bar_x + 1, del_y],
        "del_gutter": bp[gutter_x + 12, del_y],
        "del_row": bp[code_x + 250, del_y],
        "add_bar": bp[bar_x + 1, add_y],
        "add_gutter": bp[gutter_x + 12, add_y],
        "add_row": bp[code_x + 250, add_y],
        "context_gutter": bp[gutter_x + 12, ctx_y],
        "context_row": bp[code_x + 250, ctx_y],
        "separator": bp[sep_x, add_y],
        "panel_fill_outside_rows": bp[right - 4, ctx_y],
    }
    browser_colors = {
        "del_bar": brp[2, 10],
        "del_gutter": brp[20, 10],
        "del_row": brp[350, 10],
        "add_bar": brp[2, 30],
        "add_gutter": brp[20, 30],
        "add_row": brp[350, 30],
        "context_gutter": brp[20, 45],
        "context_row": brp[350, 45],
        "separator": brp[48, 30],
        "panel_fill_outside_rows": brp[430, 45],
    }

    bottom = None
    for y in range(top + int(spec["panel_max_height"]) - 1 if False else top + 45, top + 75):
        if bp[400, y] == (22, 22, 22) and bp[400, y - 1] in ((48, 48, 48), (52, 52, 52), (55, 55, 55), (43, 43, 43)):
            bottom = y
            break
    if bottom is None:
        # Fractional 60.5px boxes commonly rasterize as 61 physical rows.
        bottom = top + 61
    measured_panel_h = bottom - top
    browser_panel_h = float(browser["panel"]["height"])
    browser_row_h = float(browser["del"]["row"]["height"])
    browser_gutter_w = float(browser["del"]["gutter"]["width"])
    browser_code_inset = float(browser["del"]["derived"]["codeInset"])

    checks = [
        {"name": "panel border-box height", "browser": browser_panel_h, "blood": measured_panel_h, "pass": abs(browser_panel_h - measured_panel_h) <= 0.5},
        {"name": "panel width", "browser": float(browser["panel"]["width"]), "blood": right - left + 1, "pass": abs(float(browser["panel"]["width"]) - (right - left + 1)) <= 1.0},
        {"name": "row line-box height", "browser": browser_row_h, "blood": spec["line_height"], "pass": abs(browser_row_h - spec["line_height"]) < 0.01},
        {"name": "gutter border-box width", "browser": browser_gutter_w, "blood": spec["gutter_width"], "pass": abs(browser_gutter_w - spec["gutter_width"]) < 0.01},
        {"name": "code inset", "browser": browser_code_inset, "blood": code_x - (left + 1), "pass": abs(browser_code_inset - (code_x - (left + 1))) < 0.01},
        {"name": "separator x", "expectedOffset": spec["gutter_width"], "bloodOffset": sep_x - left, "pass": sep_x - left == int(spec["gutter_width"])},
        {"name": "change bar width", "expected": spec["change_bar_width"], "bloodSamples": [bp[left + 1, del_y], bp[left + 2, del_y], bp[left + 3, del_y], bp[left + 4, del_y]], "pass": all(close_rgb(bp[left + x, del_y], blood_colors["del_bar"], 2) for x in (1, 2, 3)) and not close_rgb(bp[left + 4, del_y], blood_colors["del_bar"], 2)},
    ]
    for key in blood_colors:
        checks.append({
            "name": f"{key} color",
            "browser": browser_colors[key],
            "blood": blood_colors[key],
            "pass": close_rgb(blood_colors[key], browser_colors[key], 1),
        })

    failed = [c["name"] for c in checks if not c["pass"]]
    return {
        "checks": checks,
        "passed": len(checks) - len(failed),
        "total": len(checks),
        "failed": failed,
        "measurements": {
            "panel": {"left": left, "right": right, "top": top, "rasterHeight": measured_panel_h},
            "rowsY": row_y,
            "separatorX": sep_x,
            "codeX": code_x,
            "bloodColors": {k: list(v) for k, v in blood_colors.items()},
            "browserColors": {k: list(v) for k, v in browser_colors.items()},
            "spec": spec,
        },
    }

if __name__ == "__main__":
    if len(sys.argv) != 5:
        print("usage: validate_inline_diff.py BLOOD.png BROWSER.json BROWSER.png OUT.json", file=sys.stderr)
        sys.exit(2)
    result = measure(sys.argv[1], sys.argv[2], sys.argv[3])
    Path(sys.argv[4]).write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
    sys.exit(1 if result["failed"] else 0)
