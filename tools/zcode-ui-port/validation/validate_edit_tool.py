#!/usr/bin/env python3
"""Measure the real Blood edit/write summary row against ZCode's browser CSS contract."""
import json
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
BG = (22, 22, 22)


def generated_spec():
    text = (ROOT / "desktop/zcode_edit_tool_generated.blood").read_text()
    return {m.group(1): float(m.group(2)) for m in re.finditer(r"pub (\w+): f32 = ([0-9.]+)", text)}, text


def bbox(points):
    xs = [x for x, _ in points]
    ys = [y for _, y in points]
    return (min(xs), min(ys), max(xs), max(ys))


def gray_ink(im, x0, x1, y0=196, y1=220, low=35):
    p = im.load()
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            c = p[x, y]
            if max(c) > low and abs(c[0] - c[1]) <= 5 and abs(c[1] - c[2]) <= 5:
                pts.append((x, y))
    return bbox(pts) if pts else None


def color_ink(im, x0, x1, pred, y0=196, y1=220):
    p = im.load()
    pts = [(x, y) for y in range(y0, y1) for x in range(x0, x1) if pred(p[x, y])]
    return bbox(pts) if pts else None


def exact_pixel_run_lengths(im, y, x0, x1, color):
    p = im.load()
    xs = [x for x in range(x0, x1) if p[x, y] == color]
    return (min(xs), max(xs), max(xs) - min(xs) + 1, len(xs)) if xs else None


def row_tint_extent(im, y0=220, y1=252):
    p = im.load()
    pts = []
    for y in range(y0, y1):
        for x in range(270, 1265):
            c = p[x, y]
            if c[0] > 65 and 45 < c[1] < 60 and 45 < c[2] < 60:
                pts.append((x, y))
    return bbox(pts) if pts else None


def measure(paths, browser_json_path, out_path):
    spec, bloodgen = generated_spec()
    browser = json.loads(Path(browser_json_path).read_text())
    rest = Image.open(paths["rest"]).convert("RGB")
    hover = Image.open(paths["hover"]).convert("RGB")
    opened = Image.open(paths["open"]).convert("RGB")
    review = Image.open(paths["review"]).convert("RGB")
    closed = Image.open(paths["closed"]).convert("RGB")
    reopened = Image.open(paths["reopened"]).convert("RGB")

    checks = []
    def check(name, ok, **detail):
        checks.append({"name": name, "pass": bool(ok), **detail})

    # Generated conversion contract.
    expected_spec = {
        "icon_size": 16.0,
        "file_icon_size": 16.0,
        "file_chip_gap": 6.0,
        "file_chip_hover_underline": 1.0,
        "diff_count_gap": 4.0,
        "diff_count_leading_none": 1.0,
        "diff_count_tabular": 1.0,
        "multi_margin_left": 8.0,
        "multi_gap": 8.0,
        "multi_padding_left": 14.0,
        "multi_border_width": 1.0,
        "single_content_gap": 12.0,
        "can_toggle": 1.0,
        "force_open": 0.0,
        "clickable_file_chip": 1.0,
        "patch_inline_preview": 1.0,
        "real_file_summaries": 1.0,
        "leaf_file_chip_text": 1.0,
    }
    bad_spec = {k: (spec.get(k), v) for k, v in expected_spec.items() if spec.get(k) != v}
    check("generated edit spec exact", not bad_spec, bad=bad_spec)
    for fn, label in [
        ("zcode_edit_wrote_label", "Wrote"),
        ("zcode_edit_editing_label", "Editing"),
        ("zcode_edit_edited_label", "Edited"),
        ("zcode_edit_multiple_files_label", "{count} files"),
    ]:
        check(f"generated label {label}", f'pub fn {fn}() -> str {{ "{label}" }}' in bloodgen)

    # Browser CSS contract, measured from live Chromium layout.
    d = browser["derived"]
    browser_checks = [
        ("browser summary row height", float(browser["row"]["height"]), 21.0),
        ("browser pencil icon box", float(browser["toolIcon"]["width"]), 16.0),
        ("browser file icon box", float(browser["fileIcon"]["width"]), 16.0),
        ("browser chevron box", float(browser["chevron"]["width"]), 16.0),
        ("browser icon/kind gap", float(d["iconKindGap"]), 8.0),
        ("browser kind/chip gap", float(d["kindChipGap"]), 8.0),
        ("browser chip icon/text gap", float(d["chipIconGap"]), 6.0),
        ("browser chip/diff gap", float(d["chipDiffGap"]), 8.0),
        ("browser diff internal gap", float(d["diffInternalGap"]), 4.0),
        ("browser diff/chevron gap", float(d["diffChevronGap"]), 8.0),
        ("browser diff leading-none height", float(browser["diffCount"]["height"]), 14.0),
    ]
    for name, got, expected in browser_checks:
        check(name, abs(got - expected) < 0.01, browser=got, expected=expected)
    check("browser diff uses tabular numeric setting", "tabular" in browser["diffStyle"]["fontVariantNumeric"], actual=browser["diffStyle"]["fontVariantNumeric"])

    # Blood real-window raster positions. The pencil asset has one pixel of left padding in its 16px box,
    # so its first ink infers the deterministic row start without relying on screen-absolute coordinates.
    pencil = color_ink(rest, 280, 306, lambda c: c != BG and c[0] > 40)
    kind = gray_ink(rest, 300, 356)
    file_icon = color_ink(rest, 340, 380, lambda c: c[2] > 150 and c[2] > c[0] * 1.8 and c[1] > 80)
    filename = gray_ink(rest, 376, 436, low=35)
    added = color_ink(rest, 436, 461, lambda c: c[1] > 120 and c[1] > c[0] * 1.5 and c[1] > c[2] * 1.5)
    removed = color_ink(rest, 459, 483, lambda c: c[0] > 120 and c[0] > c[1] * 1.5 and c[0] > c[2] * 1.5)
    missing = [name for name, value in [("pencil", pencil), ("kind", kind), ("file_icon", file_icon), ("filename", filename), ("added", added), ("removed", removed)] if value is None]
    check("all edit row ink regions found", not missing, missing=missing)
    if not missing:
        row_left = pencil[0] - 1.0
        expected_first = {
            "kind": row_left + float(browser["kind"]["left"]),
            "filename": row_left + float(browser["name"]["left"]),
            "added": row_left + float(browser["added"]["left"]),
            "removed": row_left + float(browser["removed"]["left"]),
        }
        observed_first = {"kind": kind[0], "filename": filename[0], "added": added[0], "removed": removed[0]}
        for name in expected_first:
            delta = abs(observed_first[name] - expected_first[name])
            # First-ink comparison includes glyph side bearings/rasterization; fixed node spacing is already exact in the browser contract.
            check(f"Blood {name} first ink aligned", delta <= 1.25, blood=observed_first[name], expected=expected_first[name], delta=delta)
        kind_w = kind[2] - kind[0] + 1
        name_w = filename[2] - filename[0] + 1
        check("Blood kind raster width matches browser text advance", abs(kind_w - float(browser["kind"]["width"])) <= 2.0, blood=kind_w, browser=float(browser["kind"]["width"]))
        check("Blood filename raster width matches browser text advance", abs(name_w - float(browser["name"]["width"])) <= 1.25, blood=name_w, browser=float(browser["name"]["width"]))
        check("Blood pencil icon ink vertically centered", 203 <= pencil[1] <= 204 and 214 <= pencil[3] <= 216, bbox=pencil)
        check("Blood file icon ink vertically centered", file_icon[1] <= 204 and file_icon[3] >= 214, bbox=file_icon)

    # Hover contract: foreground underline width and position, plus exact ZCode tooltip fill.
    underline_runs = []
    hp = hover.load()
    for y in range(210, 221):
        xs = [x for x in range(374, 438) if hp[x, y] == (245, 245, 245)]
        if len(xs) >= 25:
            underline_runs.append((y, min(xs), max(xs), max(xs) - min(xs) + 1))
    check("file chip hover underline visible", len(underline_runs) in (1, 2), runs=underline_runs)
    if underline_runs:
        widest = max(underline_runs, key=lambda r: r[3])
        check("file chip underline width matches browser filename advance", abs(widest[3] - float(browser["name"]["width"])) <= 1.25, blood=widest[3], browser=float(browser["name"]["width"]))
        check("file chip underline rows are inside the 21px line box", all(215 <= r[0] <= 218 for r in underline_runs), runs=underline_runs)
    tip_fill_count = sum(1 for y in range(165, 198) for x in range(350, 460) if hp[x, y] == (43, 43, 43))
    check("file chip hover shows ZCode tooltip fill", tip_fill_count > 250, exactFillPixels=tip_fill_count)

    # Expansion and real Review-pane interaction.
    tint_open = row_tint_extent(opened)
    tint_review = row_tint_extent(review)
    tint_closed = row_tint_extent(closed)
    tint_reopened = row_tint_extent(reopened)
    check("summary expansion reveals inline diff tint", tint_open is not None, extent=tint_open)
    check("file chip click does not collapse expanded diff", tint_review is not None, extent=tint_review)
    if tint_open and tint_closed:
        open_span = tint_open[2] - tint_open[0] + 1
        closed_span = tint_closed[2] - tint_closed[0] + 1
        check("closing Review expands inline diff transcript width", closed_span > open_span + 400, openSpan=open_span, closedSpan=closed_span)
    cp = closed.load()
    rp = reopened.load()
    closed_pane_absent = cp[800, 100] == BG and cp[1000, 100] == BG
    reopened_pane_visible = rp[800, 100] == (32, 32, 32) or rp[790, 100] == (32, 32, 32)
    check("closing Review removes the side pane", closed_pane_absent)
    check("file chip reopens the real Review side pane", reopened_pane_visible)
    check("reopened Review keeps the edit diff expanded", tint_reopened is not None, extent=tint_reopened)

    failed = [c["name"] for c in checks if not c["pass"]]
    result = {
        "checks": checks,
        "passed": len(checks) - len(failed),
        "total": len(checks),
        "failed": failed,
        "measurements": {
            "ink": {"pencil": pencil, "kind": kind, "fileIcon": file_icon, "filename": filename, "added": added, "removed": removed},
            "underlineRuns": underline_runs,
            "tints": {"open": tint_open, "review": tint_review, "closed": tint_closed, "reopened": tint_reopened},
        },
    }
    Path(out_path).write_text(json.dumps(result, indent=2) + "\n")
    return result


if __name__ == "__main__":
    if len(sys.argv) != 4:
        print("usage: validate_edit_tool.py PROBE_DIR BROWSER.json OUT.json", file=sys.stderr)
        sys.exit(2)
    probe = Path(sys.argv[1])
    paths = {name: probe / f"{name}.png" for name in ["rest", "hover", "open", "review", "closed", "reopened"]}
    result = measure(paths, sys.argv[2], sys.argv[3])
    print(json.dumps(result, indent=2))
    sys.exit(1 if result["failed"] else 0)
