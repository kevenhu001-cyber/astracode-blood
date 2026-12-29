#!/usr/bin/env python3
"""Measure the rendered Blood settings frame from a Linux window screenshot.

Coordinates are reported in Blood logical units. The default Astracode validation
window is 1280x800 logical units; the capture may be larger because the Linux
backend renders at an integral display scale.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


def nearest_transition(rows, background, chrome):
    hits = []
    for row in rows:
        # Prefer exact colors but tolerate one channel step for GPU rounding.
        bg = np.all(np.abs(row.astype(int) - np.array(background)) <= 1, axis=1)
        ch = np.all(np.abs(row.astype(int) - np.array(chrome)) <= 1, axis=1)
        hits.append((bg, ch))
    return hits


def color_runs(mask):
    runs = []
    start = None
    for index, value in enumerate(mask):
        if value and start is None:
            start = index
        elif not value and start is not None:
            runs.append((start, index - 1))
            start = None
    if start is not None:
        runs.append((start, len(mask) - 1))
    return runs


def fill_candidates(arr, target, scale, x_max, y_max, min_width=80):
    roi = arr[:y_max, :x_max, :]
    diff = np.abs(roi.astype(int) - np.array(target))
    mask = np.all(diff <= 3, axis=2)
    min_count = int(min_width * scale)
    rows = []
    for y in range(mask.shape[0]):
        xs = np.where(mask[y])[0]
        if len(xs) >= min_count:
            rows.append((y, int(xs[0]), int(xs[-1]), len(xs)))
    groups = []
    for y, x0, x1, count in rows:
        if not groups or y > groups[-1][-1][0] + 1:
            groups.append([])
        groups[-1].append((y, x0, x1, count))
    out = []
    for group in groups:
        y0 = group[0][0]
        y1 = group[-1][0]
        x0 = min(item[1] for item in group)
        x1 = max(item[2] for item in group)
        width = max(item[3] for item in group)
        out.append({
            'x': x0 / scale, 'y': y0 / scale,
            'width': (x1 - x0 + 1) / scale, 'height': (y1 - y0 + 1) / scale,
            'sampledPixels': width,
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
    scale = (sx + sy) / 2.0
    background = np.array([22, 22, 22])
    chrome = np.array([43, 43, 43])

    # Measure the large independent content panel on rows/columns that are mostly empty.
    probe_rows = [int(y * sy) for y in (120.0, 500.0, 760.0)]
    lefts = []
    rights = []
    for py in probe_rows:
        row = arr[py]
        bg = np.all(np.abs(row.astype(int) - background) <= 1, axis=1)
        ch = np.all(np.abs(row.astype(int) - chrome) <= 1, axis=1)
        for run0, run1 in color_runs(bg):
            if run0 > 200 * sx and (run1 - run0) > 300 * sx:
                lefts.append(run0)
                rights.append(run1)
                break
    probe_x = int((args.logical_width - 24.0) * sx)
    col = arr[:, probe_x, :]
    col_bg = np.all(np.abs(col.astype(int) - background) <= 1, axis=1)
    vertical_runs = color_runs(col_bg)
    main_vertical = max(vertical_runs, key=lambda r: r[1] - r[0]) if vertical_runs else (0, 0)

    panel = None
    if lefts and rights:
        panel = {
            'interiorX': min(lefts) / sx,
            'interiorRight': max(rights) / sx,
            'interiorY': main_vertical[0] / sy,
            'interiorBottom': main_vertical[1] / sy,
            'interiorWidth': (max(rights) - min(lefts) + 1) / sx,
            'interiorHeight': (main_vertical[1] - main_vertical[0] + 1) / sy,
        }

    # White-at-5%/10% surfaces over the dark #2b window chrome. These are the
    # exact active Zai alpha tokens used by ZCode settings navigation.
    surface_target = tuple(int(43 + (255 - 43) * 0.05) for _ in range(3))
    surface_hover_target = tuple(int(43 + (255 - 43) * 0.10) for _ in range(3))
    nav_x_max = int(268.0 * sx)
    nav_y_max = int(380.0 * sy)

    # First large #202020 card run after the sidebar approximates the inner
    # content-column left edge and content width on settings pages with cards.
    card_edges = []
    for logical_y in range(90, min(700, int(args.logical_height - 20))):
        py = int(logical_y * sy)
        row = arr[py]
        card = np.all(np.abs(row.astype(int) - np.array([32, 32, 32])) <= 1, axis=1)
        for run0, run1 in color_runs(card):
            if run0 > nav_x_max and (run1 - run0) > 300 * sx:
                card_edges.append({'logicalY': logical_y, 'x': run0 / sx, 'right': run1 / sx, 'width': (run1 - run0 + 1) / sx})
                break

    data = {
        'screenshot': str(Path(args.screenshot).name),
        'physicalSize': {'width': width, 'height': height},
        'logicalSize': {'width': args.logical_width, 'height': args.logical_height},
        'scale': {'x': sx, 'y': sy, 'used': scale},
        'panel': panel,
        'surfaceTargetRgb': surface_target,
        'surfaceHoverTargetRgb': surface_hover_target,
        'surfaceCandidates': fill_candidates(arr, surface_target, scale, nav_x_max, nav_y_max),
        'surfaceHoverCandidates': fill_candidates(arr, surface_hover_target, scale, nav_x_max, nav_y_max),
        'firstCardEdges': card_edges[:20],
    }
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + '\n')
    print(str(out))


if __name__ == '__main__':
    main()
