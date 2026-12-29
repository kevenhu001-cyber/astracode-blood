#!/usr/bin/env python3
"""Measure the real Blood user-message bubble in a Linux window capture."""
import json
import sys
from PIL import Image

FILL = (33, 33, 33)
BORDER = (55, 55, 55)


def longest_run(im, y, x0, x1, color):
    best = (0, 0, 0)
    start = x0
    length = 0
    for x in range(x0, x1):
        if im.getpixel((x, y)) == color:
            if length == 0:
                start = x
            length += 1
        else:
            if length > best[0]:
                best = (length, start, x - 1)
            length = 0
    if length > best[0]:
        best = (length, start, x1 - 1)
    return best


def borderish(rgb):
    return rgb[0] == rgb[1] == rgb[2] and 45 <= rgb[0] <= 60


def longest_run_pred(im, y, x0, x1, pred):
    best = (0, 0, 0)
    start = x0
    length = 0
    for x in range(x0, x1):
        if pred(im.getpixel((x, y))):
            if length == 0:
                start = x
            length += 1
        else:
            if length > best[0]:
                best = (length, start, x - 1)
            length = 0
    if length > best[0]:
        best = (length, start, x1 - 1)
    return best


def measure(path):
    im = Image.open(path).convert("RGB")
    scale = im.width / 1280.0
    x0 = int(430 * scale)
    x1 = int(1265 * scale)
    rows = []
    for y in range(int(45 * scale), int(430 * scale)):
        width, left, right = longest_run_pred(im, y, x0, x1, borderish)
        if width > int(20 * scale):
            rows.append({"y": y, "width": width, "left": left, "right": right})
    if len(rows) < 2:
        return {"capture": path, "scale": scale, "error": "user-message horizontal border rows not found", "border_rows": rows}

    top = rows[0]
    bottom = rows[-1]
    # The first interior rows below the top border are vertical padding, so the fill is continuous.
    fill_width = 0
    fill_left = fill_right = 0
    fill_row = top["y"] + max(1, round(1 * scale))
    for y in range(top["y"] + 1, min(bottom["y"], top["y"] + int(14 * scale))):
        width, left, right = longest_run(im, y, x0, x1, FILL)
        if width > fill_width:
            fill_width, fill_left, fill_right, fill_row = width, left, right, y
    sample_x = fill_left + max(2, round(12 * scale))
    sample_y = fill_row
    border_sample_x = top["left"] + max(0, round(2 * scale))
    return {
        "capture": path,
        "scale": scale,
        "top_border": top,
        "bottom_border": bottom,
        "fill_row": fill_row,
        "fill_run": {"width": fill_width, "left": fill_left, "right": fill_right},
        "outer_width_logical": (fill_width / scale + 2.0) if fill_width else None,
        "outer_height_logical": (bottom["y"] - top["y"] + 1) / scale,
        "fill_sample": {"x": sample_x, "y": sample_y, "color": list(im.getpixel((sample_x, sample_y)))},
        "border_sample": {"x": border_sample_x, "y": top["y"], "color": list(im.getpixel((border_sample_x, top["y"])))},
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: measure_blood_user_message.py capture.png")
    print(json.dumps(measure(sys.argv[1]), indent=2))
