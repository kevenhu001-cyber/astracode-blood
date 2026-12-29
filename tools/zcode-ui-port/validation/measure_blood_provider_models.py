#!/usr/bin/env python3
"""Measure the rendered Blood provider-model table from a Linux window screenshot."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


def runs(mask):
    out = []
    start = None
    for index, value in enumerate(mask):
        if value and start is None:
            start = index
        elif not value and start is not None:
            out.append((start, index - 1))
            start = None
    if start is not None:
        out.append((start, len(mask) - 1))
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('screenshot')
    parser.add_argument('out_json')
    parser.add_argument('--logical-width', type=float, default=1280.0)
    parser.add_argument('--logical-height', type=float, default=800.0)
    args = parser.parse_args()

    arr = np.array(Image.open(args.screenshot).convert('RGB'))
    height, width = arr.shape[:2]
    sx = width / args.logical_width
    sy = height / args.logical_height
    scale = (sx + sy) / 2

    grey = np.all(arr == arr[:, :, :1], axis=2)
    intensity = arr[:, :, 0]
    borderish = grey & (intensity >= 70) & (intensity <= 110)

    # Locate long horizontal border rows in the lower detail pane. Text and icons
    # are much shorter than the provider model list border.
    candidates = []
    for y in range(int(580 * sy), int(700 * sy)):
        row_runs = runs(borderish[y])
        long = max((r for r in row_runs if r[1] - r[0] > 300 * sx), default=None, key=lambda r: r[1] - r[0] if r else 0)
        if long:
            candidates.append((y, long))
    rows = []
    for y, run in candidates:
        if not rows or y > rows[-1][-1][0] + 1:
            rows.append([])
        rows[-1].append((y, run))
    horizontal = []
    for group in rows:
        y, run = max(group, key=lambda item: item[1][1] - item[1][0])
        horizontal.append({'y': y / sy, 'x': run[0] / sx, 'right': (run[1] + 1) / sx, 'width': (run[1] - run[0] + 1) / sx})
    top = horizontal[0] if horizontal else None
    bottom = horizontal[-1] if horizontal else None

    # Locate vertical borders midway through the row.
    vertical = None
    first_text_x = None
    badge = None
    if top and bottom:
        y_mid = int(((top['y'] + bottom['y']) / 2) * sy)
        yv0 = int((top['y'] + 4) * sy)
        yv1 = int((bottom['y'] - 4) * sy)
        column_hits = borderish[yv0:yv1, :].sum(axis=0)
        xsearch0 = int(top['x'] * sx - 12 * sx)
        xsearch1 = int(top['x'] * sx + 24 * sx)
        rsearch0 = int(top['right'] * sx - 24 * sx)
        rsearch1 = int(top['right'] * sx + 12 * sx)
        left_region = column_hits[xsearch0:xsearch1]
        right_region = column_hits[rsearch0:rsearch1]
        if len(left_region) and len(right_region):
            left = xsearch0 + int(left_region.argmax())
            right = rsearch0 + int(right_region.argmax())
            vertical = {'left': left / sx, 'right': (right + 1) / sx, 'width': (right - left + 1) / sx}
            y0 = int((top['y'] + 3) * sy)
            y1 = int((bottom['y'] - 3) * sy)
            x0 = int((vertical['left'] + 2) * sx)
            x1 = int((vertical['left'] + 90) * sx)
            textmask = grey[y0:y1, x0:x1] & (intensity[y0:y1, x0:x1] > 125)
            yy, xx = np.where(textmask)
            if len(xx):
                first_text_x = (x0 + int(xx.min())) / sx
            # In the dark ZCode theme, surface white5 composited over input #2b
            # is exactly rgb(54,54,54). The context badge is the only sizeable
            # rectangle of that color inside the row.
            xb0 = int((vertical['left'] + 30) * sx)
            xb1 = int((vertical['right'] - 90) * sx)
            roi = arr[y0:y1, xb0:xb1, :]
            badgemask = np.all(roi == np.array([54, 54, 54]), axis=2)
            by, bx = np.where(badgemask)
            if len(bx):
                badge = {
                    'x': (xb0 + int(bx.min())) / sx,
                    'right': (xb0 + int(bx.max()) + 1) / sx,
                    'y': (y0 + int(by.min())) / sy,
                    'bottom': (y0 + int(by.max()) + 1) / sy,
                    'width': (int(bx.max()) - int(bx.min()) + 1) / sx,
                    'height': (int(by.max()) - int(by.min()) + 1) / sy,
                    'fill': [54, 54, 54],
                }

    data = {
        'screenshot': str(Path(args.screenshot).name),
        'scale': {'x': sx, 'y': sy, 'used': scale},
        'listTopBorder': top,
        'listBottomBorder': bottom,
        'listVerticalBorders': vertical,
        'outerBorderBoxHeight': None if not (top and bottom) else bottom['y'] - top['y'],
        'firstTextX': first_text_x,
        'textPaddingLeft': None if not (vertical and first_text_x is not None) else first_text_x - vertical['left'],
        'contextBadge': badge,
        'expectedFromGeneratedSpec': {
            'rowContentHeight': 36.0,
            'outerBorderBoxHeight': 38.0,
            'rowPaddingX': 12.0,
            'rowPaddingY': 8.0,
            'contextBadgeHeight': 20.0,
            'contextBadgePaddingX': 6.0,
        },
    }
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + '\n')
    print(str(out))


if __name__ == '__main__':
    main()
