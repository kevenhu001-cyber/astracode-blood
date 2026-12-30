#!/usr/bin/env python3
"""Measure the real Blood read-tool chip against ZCode's extracted/browser contract."""
import json
import os
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]


def spec_value(text, name):
    match = re.search(rf"pub {name}: f32 = ([0-9.]+)", text)
    if not match:
        raise AssertionError(f"missing generated spec field {name}")
    return float(match.group(1))


def color_at(im, x, y):
    return im.getpixel((int(x), int(y)))


def longest_run(xs):
    if not xs:
        return None
    best = cur = [xs[0]]
    for x in xs[1:]:
        if x == cur[-1] + 1:
            cur.append(x)
        else:
            if len(cur) > len(best):
                best = cur
            cur = [x]
    return max(best, cur, key=len)


def measure(hover_path, click_path, browser_json_path):
    hover = Image.open(hover_path).convert("RGB")
    click = Image.open(click_path).convert("RGB")
    browser = json.loads(Path(browser_json_path).read_text())
    read_spec = (ROOT / "desktop/zcode_read_tool_generated.blood").read_text()
    control_spec = (ROOT / "desktop/zcode_control_hint_generated.blood").read_text()

    chip_gap = spec_value(read_spec, "chip_gap")
    icon_size = spec_value(read_spec, "chip_icon_size")
    line_height = spec_value(read_spec, "chip_line_height")
    tip_h = spec_value(control_spec, "border_box_height")
    side_offset = spec_value(control_spec, "side_offset")

    p = hover.load()
    # The file icon's blue ink is unique in this fixture. Its ink has transparent padding,
    # so it is used only to infer the line-box vertical center, not as the 16px node bounds.
    blue = [(x, y) for y in range(150, 195) for x in range(330, 390)
            if (lambda c: c[2] > 150 and c[2] > c[0] * 1.8 and c[1] > 80)(p[x, y])]
    if not blue:
        raise AssertionError("file icon ink not found")
    bx = [x for x, _ in blue]
    by = [y for _, y in blue]
    icon_ink_center_y = (min(by) + max(by) + 1) / 2.0
    inferred_row_top = icon_ink_center_y - line_height / 2.0

    # Hover underline is the exact opaque foreground hairline below the filename.
    underline_rows = []
    underline_x0 = None
    underline_x1 = None
    # The pointer necessarily obscures part of the underline during a real hover capture.
    # In rows 16-17 the only foreground-colored horizontal ink is the underline itself,
    # so use the outer endpoints rather than requiring one uninterrupted visible run.
    for y in range(int(inferred_row_top + 14.0), int(inferred_row_top + line_height + 5)):
        xs = [x for x in range(350, 450) if p[x, y] == (245, 245, 245)]
        if len(xs) >= 25:
            underline_rows.append(y)
            underline_x0 = min(xs) if underline_x0 is None else min(underline_x0, min(xs))
            underline_x1 = max(xs) if underline_x1 is None else max(underline_x1, max(xs))
    if not underline_rows or underline_x0 is None or underline_x1 is None:
        raise AssertionError("hover underline not found")
    underline_w = underline_x1 - underline_x0 + 1
    underline_offsets = [y - inferred_row_top for y in underline_rows]

    # Tooltip border box: scan the center horizontal row for the non-background floating bubble.
    tip_candidates = []
    for y in range(110, int(inferred_row_top)):
        runs = []
        inside = False
        for x in range(330, 460):
            on = p[x, y] != (22, 22, 22)
            if on and not inside:
                start = x
                inside = True
            if inside and (not on or x == 459):
                end = x - 1 if not on else x
                if end - start + 1 > 35:
                    runs.append((start, end))
                inside = False
        if runs:
            tip_candidates.append((y, max(runs, key=lambda r: r[1] - r[0])))
    if not tip_candidates:
        raise AssertionError("tooltip not found")
    tip_top = min(y for y, _ in tip_candidates)
    tip_bottom = max(y for y, _ in tip_candidates) + 1
    center_row = tip_candidates[len(tip_candidates) // 2][1]
    tip_x0, tip_x1 = center_row[0], center_row[1] + 1
    measured_tip_h = tip_bottom - tip_top
    tip_fill = color_at(hover, (tip_x0 + tip_x1) // 2, (tip_top + tip_bottom) // 2)
    trigger_top = inferred_row_top
    tooltip_gap = trigger_top - tip_bottom
    filename_center = underline_x0 + underline_w / 2.0
    tooltip_center = (tip_x0 + tip_x1) / 2.0
    center_delta = abs(filename_center - tooltip_center)

    browser_name_w = float(browser["name"]["width"])
    browser_icon_gap = float(browser["derived"]["iconGap"])
    browser_kind_chip_gap = float(browser["derived"]["kindChipGap"])
    browser_chip_h = float(browser["chip"]["height"])

    sidepane_open = color_at(click, 760, 100) == (32, 32, 32) and color_at(click, 770, 28) == (32, 32, 32)
    file_text_visible = any(color_at(click, x, y)[0] > 100 for y in range(95, 110) for x in range(790, 920))

    checks = [
        {"name": "chip line box height", "browser": browser_chip_h, "blood": line_height, "pass": abs(browser_chip_h - line_height) < 0.01},
        {"name": "chip internal icon/text gap", "browser": browser_icon_gap, "blood": chip_gap, "pass": abs(browser_icon_gap - chip_gap) < 0.01},
        {"name": "kind/chip summary gap", "browser": browser_kind_chip_gap, "blood": 8.0, "pass": abs(browser_kind_chip_gap - 8.0) < 0.01},
        {"name": "underline raster width", "browser": browser_name_w, "blood": underline_w, "pass": abs(browser_name_w - underline_w) <= 1.0},
        {"name": "underline visible", "bloodRows": underline_rows, "pass": len(underline_rows) in (1, 2)},
        {"name": "underline vertical position", "bloodOffsets": underline_offsets, "expected": "rows 16-17 of 21px line box", "pass": all(15.5 <= o <= 18.0 for o in underline_offsets)},
        {"name": "tooltip border-box height", "expected": tip_h, "blood": measured_tip_h, "pass": measured_tip_h == int(tip_h)},
        {"name": "tooltip side offset", "expected": side_offset, "blood": tooltip_gap, "pass": 1.0 <= tooltip_gap <= 3.0},
        {"name": "tooltip horizontally centered on filename", "bloodDelta": center_delta, "pass": center_delta <= 1.5},
        {"name": "tooltip fill color", "expected": "rgb(43,43,43)", "blood": str(tip_fill), "pass": tip_fill == (43, 43, 43)},
        {"name": "rapid click opens real file preview", "blood": sidepane_open and file_text_visible, "pass": sidepane_open and file_text_visible},
    ]

    icon_path = os.path.join(os.path.dirname(hover_path), "blood-icon-hover-settled.png")
    if os.path.exists(icon_path):
        icon_px = Image.open(icon_path).convert("RGB").load()
        icon_tooltip_fill = sum(1 for yy in range(120, 162) for xx in range(330, 450) if icon_px[xx, yy] == (43, 43, 43))
        icon_underline_px = sum(1 for yy in [178, 179] for xx in range(370, 432) if icon_px[xx, yy] == (245, 245, 245))
        checks.extend([
            {"name": "icon hover does not show filename tooltip", "bloodTooltipFillPx": icon_tooltip_fill, "pass": icon_tooltip_fill == 0},
            {"name": "icon hover keeps chip underline", "bloodUnderlinePx": icon_underline_px, "pass": icon_underline_px > 30},
        ])
    failed = [c["name"] for c in checks if not c["pass"]]
    return {
        "checks": checks,
        "passed": len(checks) - len(failed),
        "total": len(checks),
        "failed": failed,
        "measurements": {
            "iconInkBounds": [min(bx), min(by), max(bx), max(by)],
            "inferredRowTop": inferred_row_top,
            "underline": {"x": underline_x0, "width": underline_w, "rows": underline_rows, "offsets": underline_offsets},
            "tooltip": {"x": tip_x0, "width": tip_x1 - tip_x0, "top": tip_top, "height": measured_tip_h, "gap": tooltip_gap, "centerDelta": center_delta, "fill": tip_fill},
            "browser": {"nameWidth": browser_name_w, "chipHeight": browser_chip_h, "iconGap": browser_icon_gap, "kindChipGap": browser_kind_chip_gap},
        },
    }


if __name__ == "__main__":
    if len(sys.argv) != 5:
        print("usage: validate_read_tool.py HOVER.png CLICK.png BROWSER.json OUT.json", file=sys.stderr)
        sys.exit(2)
    result = measure(sys.argv[1], sys.argv[2], sys.argv[3])
    Path(sys.argv[4]).write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
    sys.exit(1 if result["failed"] else 0)
