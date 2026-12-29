#!/usr/bin/env python3
"""Screenshot comparison utility for the ZCode-to-Blood UI port.

Computes pixel RMSE/MAE, luminance SSIM, color-channel deltas, and a compact
changed-region summary. It intentionally does not mask broad regions or hide
font rasterization differences; callers decide acceptable thresholds per case.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter


def load(path):
    im = Image.open(path).convert("RGB")
    return np.asarray(im, dtype=np.float32)


def ssim_luminance(a, b):
    lum_a = a[:, :, 0] * 0.2126 + a[:, :, 1] * 0.7152 + a[:, :, 2] * 0.0722
    lum_b = b[:, :, 0] * 0.2126 + b[:, :, 1] * 0.7152 + b[:, :, 2] * 0.0722
    c1 = (0.01 * 255.0) ** 2
    c2 = (0.03 * 255.0) ** 2
    mu_a = uniform_filter(lum_a, 8)
    mu_b = uniform_filter(lum_b, 8)
    var_a = uniform_filter(lum_a * lum_a, 8) - mu_a * mu_a
    var_b = uniform_filter(lum_b * lum_b, 8) - mu_b * mu_b
    cov = uniform_filter(lum_a * lum_b, 8) - mu_a * mu_b
    den = (mu_a * mu_a + mu_b * mu_b + c1) * (var_a + var_b + c2)
    num = (2 * mu_a * mu_b + c1) * (2 * cov + c2)
    return float(np.mean(num / den))


def region_summary(diff):
    mask = diff > 8.0
    if not np.any(mask):
        return {"changed_pixels_over_8": 0, "changed_ratio_over_8": 0.0}
    ys, xs = np.where(mask)
    # 16x16 grid occupancy gives a useful layout signal without pretending to
    # identify semantic components.
    grid_y = min(16, diff.shape[0])
    grid_x = min(16, diff.shape[1])
    cells = []
    for gy in range(grid_y):
        row = []
        y0 = gy * diff.shape[0] // grid_y
        y1 = (gy + 1) * diff.shape[0] // grid_y
        for gx in range(grid_x):
            x0 = gx * diff.shape[1] // grid_x
            x1 = (gx + 1) * diff.shape[1] // grid_x
            row.append(round(float(np.mean(mask[y0:y1, x0:x1])), 4))
        cells.append(row)
    return {
        "changed_pixels_over_8": int(mask.sum()),
        "changed_ratio_over_8": float(mask.mean()),
        "bbox_xywh": [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)],
        "grid_16x16_changed_ratio": cells,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("reference")
    parser.add_argument("candidate")
    parser.add_argument("--out")
    args = parser.parse_args()
    ref = load(args.reference)
    cand = load(args.candidate)
    if ref.shape != cand.shape:
        raise SystemExit(f"dimension mismatch: reference {ref.shape}, candidate {cand.shape}")
    delta = cand - ref
    per_pixel = np.sqrt(np.mean(delta * delta, axis=2))
    result = {
        "reference": str(Path(args.reference)),
        "candidate": str(Path(args.candidate)),
        "width": int(ref.shape[1]),
        "height": int(ref.shape[0]),
        "mae": float(np.mean(np.abs(delta))),
        "rmse": float(np.sqrt(np.mean(delta * delta))),
        "ssim_luminance": ssim_luminance(ref, cand),
        "channel_mean_abs_delta": {
            "r": float(np.mean(np.abs(delta[:, :, 0]))),
            "g": float(np.mean(np.abs(delta[:, :, 1]))),
            "b": float(np.mean(np.abs(delta[:, :, 2]))),
        },
        **region_summary(per_pixel),
    }
    text = json.dumps(result, indent=2) + "\n"
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(text)
    print(text, end="")


if __name__ == "__main__":
    main()
