#!/usr/bin/env python3
"""Measure the real Blood provider-model dialog from a captured Linux window frame."""
import json
import sys
from pathlib import Path

from PIL import Image


def grayish(pixel):
    r, g, b = pixel[:3]
    return max(r, g, b) - min(r, g, b) <= 3


def bright_border(pixel, lo=60, hi=180):
    r, g, b = pixel[:3]
    return grayish(pixel) and lo <= r <= hi and lo <= g <= hi and lo <= b <= hi


def measure(path, scale=1.6):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    # The dialog shell is the only wide rounded rectangle in the upper-middle band.
    # Its border is a browser-compatible white10 composite over the scrim, while the
    # interior is exact ZCode popover rgb(43,43,43).
    best = None
    # Scan only the upper shell band before the first input. At these rows the
    # outermost grayish vertical edges inside the central window are the modal
    # border; text strokes are interior and cannot extend beyond them.
    band_start = max(0, h // 6)
    band_end = min(h, h // 3)
    for y in range(band_start, band_end):
        xs = []
        for x in range(max(0, w // 5), min(w, (w * 4) // 5)):
            if bright_border(im.getpixel((x, y)), lo=55, hi=180):
                xs.append(x)
        if len(xs) < 2:
            continue
        left = xs[0]
        right = xs[-1]
        width = right - left
        if width < 900 or width > 1200:
            continue
        score = abs(width - 672.0 * scale)
        if best is None or score < best[0]:
            best = (score, left, right, y)
    if best is None:
        raise SystemExit('could not find provider-model dialog shell border')
    _, panel_left, panel_right, panel_y = best

    # First input border rows have long continuous bright runs. Restrict x to the
    # measured shell so provider-form inputs behind the modal cannot leak in.
    x0 = panel_left + int(8 * scale)
    x1 = panel_right - int(8 * scale)
    clusters = []
    active = []
    for y in range(panel_y + int(35 * scale), min(h, panel_y + int(260 * scale))):
        count = 0
        for x in range(x0, x1):
            if bright_border(im.getpixel((x, y)), lo=55, hi=180):
                count += 1
        if count > int(360 * scale):
            active.append(y)
        elif active:
            clusters.append(active)
            active = []
    if active:
        clusters.append(active)
    if len(clusters) < 2:
        raise SystemExit(f'could not find first input horizontal borders: {clusters}')
    input_top = clusters[0][0]
    input_bottom = clusters[1][-1]
    input_mid = (input_top + input_bottom) // 2

    verticals = []
    # Ignore the modal shell edge itself; the input is inset by panel padding on
    # the left and panel+body padding on the right.
    edge_margin = max(2, int(12 * scale))
    for x in range(panel_left + edge_margin, panel_right - edge_margin + 1):
        if bright_border(im.getpixel((x, input_mid)), lo=55, hi=180):
            verticals.append(x)
    if len(verticals) < 2:
        raise SystemExit('could not find first input vertical borders')
    input_left = verticals[0]
    input_right = verticals[-1]

    center = im.getpixel(((panel_left + panel_right) // 2, panel_y + int(8 * scale)))
    return {
        'screenshot': str(path),
        'scale': scale,
        'panel': {
            'left': panel_left,
            'right': panel_right,
            'width_logical': (panel_right - panel_left) / scale,
            'sample_y': panel_y,
            'fill_rgb': list(center),
        },
        'first_input': {
            'left': input_left,
            'right': input_right,
            'top': input_top,
            'bottom': input_bottom,
            'height_logical': (input_bottom - input_top) / scale,
            'panel_left_padding_logical': (input_left - panel_left) / scale,
            'panel_right_inset_logical': (panel_right - input_right) / scale,
        },
    }


def main():
    if len(sys.argv) < 3:
        raise SystemExit('usage: measure_blood_provider_model_dialog.py SCREENSHOT OUT.json [SCALE]')
    scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.6
    result = measure(Path(sys.argv[1]), scale)
    out = Path(sys.argv[2])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
