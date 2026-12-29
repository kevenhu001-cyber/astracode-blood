#!/usr/bin/env python3
"""Measure the rendered Blood draft workspace from a Linux window screenshot."""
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


def close_false_gaps(row, max_gap):
    # Bridge short false runs caused by text/icons so rectangular surface rows remain contiguous.
    out = row.copy()
    i = 0
    n = len(row)
    while i < n:
        if row[i]:
            i += 1
            continue
        start = i
        while i < n and not row[i]:
            i += 1
        end = i - 1
        if start > 0 and i < n and (end - start + 1) <= max_gap:
            out[start:end + 1] = True
    return out



def pixel_probe(arr, scale, x_logical, y_logical):
    x = min(arr.shape[1] - 1, max(0, round(x_logical * scale)))
    y = min(arr.shape[0] - 1, max(0, round(y_logical * scale)))
    return [int(v) for v in arr[y, x, :]]

def color_components(arr, rgb, scale, x_min_logical, x_max_logical, y_min_logical=0, y_max_logical=800, min_width_logical=300):
    x0 = int(x_min_logical * scale)
    x1 = int(x_max_logical * scale)
    y0 = int(y_min_logical * scale)
    y1 = min(arr.shape[0], int(y_max_logical * scale))
    roi = arr[y0:y1, x0:x1, :]
    mask = np.all(np.abs(roi.astype(int) - np.array(rgb)) <= 1, axis=2)
    min_count = int(min_width_logical * scale)
    row_hits = []
    close_gap = max(8, int(36 * scale))
    for yy in range(mask.shape[0]):
        row_runs = runs(close_false_gaps(mask[yy], close_gap))
        if not row_runs:
            continue
        run0, run1 = max(row_runs, key=lambda item: item[1] - item[0])
        count = run1 - run0 + 1
        if count >= min_count:
            row_hits.append((yy + y0, int(run0) + x0, int(run1) + x0, count))
    groups = []
    for hit in row_hits:
        if not groups or hit[0] > groups[-1][-1][0] + 1:
            groups.append([])
        groups[-1].append(hit)
    out = []
    for group in groups:
        # Ignore isolated anti-aliased rows.
        if len(group) < 3:
            continue
        ys = [item[0] for item in group]
        # Use the widest central row so rounded corners do not shrink the measurement.
        widest = max(group, key=lambda item: item[3])
        out.append({
            'x': widest[1] / scale,
            'y': min(ys) / scale,
            'right': (widest[2] + 1) / scale,
            'bottom': (max(ys) + 1) / scale,
            'width': (widest[2] - widest[1] + 1) / scale,
            'height': (max(ys) - min(ys) + 1) / scale,
            'rows': len(group),
        })
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('screenshot')
    parser.add_argument('out_json')
    parser.add_argument('--logical-width', type=float, default=1280.0)
    parser.add_argument('--logical-height', type=float, default=800.0)
    args = parser.parse_args()

    im = Image.open(args.screenshot).convert('RGB')
    arr = np.array(im)
    height, width = arr.shape[:2]
    sx = width / args.logical_width
    sy = height / args.logical_height
    scale = (sx + sy) / 2

    # At a top row outside the composer, the sidebar/window chrome is #2b and the
    # conversation frame is #161616. Measure the first long dark-content run.
    probe_y = int(700 * sy)
    row = arr[probe_y]
    chrome = np.all(np.abs(row.astype(int) - np.array([43, 43, 43])) <= 1, axis=1)
    bg = np.all(np.abs(row.astype(int) - np.array([22, 22, 22])) <= 1, axis=1)
    chrome_runs = runs(chrome)
    bg_runs = runs(bg)
    sidebar_run = max((r for r in chrome_runs if r[0] == 0), default=(0, 0), key=lambda r: r[1] - r[0])
    content_run = max((r for r in bg_runs if r[0] > 200 * sx), default=(0, 0), key=lambda r: r[1] - r[0])

    composer_candidates = color_components(arr, (43, 43, 43), scale, 268, 1280, 180, 650)
    strip_candidates = color_components(arr, (33, 33, 33), scale, 268, 1280, 180, 650)
    data = {
        'screenshot': str(Path(args.screenshot).name),
        'physicalSize': {'width': width, 'height': height},
        'logicalSize': {'width': args.logical_width, 'height': args.logical_height},
        'scale': {'x': sx, 'y': sy, 'used': scale},
        'sidebar': {
            'x': sidebar_run[0] / sx,
            'right': (sidebar_run[1] + 1) / sx,
            'width': (sidebar_run[1] - sidebar_run[0] + 1) / sx,
        },
        'conversationFrameAtY100': {
            'x': content_run[0] / sx,
            'right': (content_run[1] + 1) / sx,
            'width': (content_run[1] - content_run[0] + 1) / sx,
        },
        'composerSurfaceCandidates': composer_candidates,
        'surface33Candidates': strip_candidates,
        # Logical-pixel probes in Linux desktop coordinates. Centered composer
        # probes are 2px left and 4px down from the web reference because the
        # real desktop frame insets change the containing box.
        'pixelProbes': {
            'sidebarCenter': pixel_probe(arr, scale, 100, 100),
            'conversationFrame': pixel_probe(arr, scale, 300, 100),
            'composerOuterSurface': pixel_probe(arr, scale, 500, 394),
            'composerInputShell': pixel_probe(arr, scale, 500, 434),
            'composerShellVerticalBorder': pixel_probe(arr, scale, 436, 484),
        },
    }
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + '\n')
    print(str(out))


if __name__ == '__main__':
    main()
