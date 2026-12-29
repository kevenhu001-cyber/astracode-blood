#!/usr/bin/env python3
"""Measure provider-detail input geometry in a real Blood Linux window capture."""
import json
import sys
from collections import Counter
from PIL import Image


def borderish(pixel):
    r, g, b = pixel[:3]
    return r == g == b and 45 <= r <= 90


def measure(path):
    im = Image.open(path).convert("RGB")
    scale = im.width / 1280.0
    rows = []
    # Provider detail inputs live in the right half of the standard 1280x800 logical window.
    x0 = int(590 * scale)
    x1 = int(1190 * scale)
    for y in range(int(180 * scale), int(620 * scale)):
        colors = Counter()
        count = 0
        for x in range(x0, x1):
            px = im.getpixel((x, y))
            if borderish(px):
                count += 1
                colors[px] += 1
        if count > int(300 * scale):
            rows.append({"y": y, "count": count, "dominant": colors.most_common(1)[0][0]})

    clusters = []
    for row in rows:
        if not clusters or row["y"] > clusters[-1][-1]["y"] + 1:
            clusters.append([])
        clusters[-1].append(row)
    edges = []
    for cluster in clusters:
        exact = [r["y"] for r in cluster if r["dominant"] == (64, 64, 64)]
        edges.append({
            "top": cluster[0]["y"],
            "bottom": cluster[-1]["y"],
            "exact64": exact,
            "dominant_colors": sorted({r["dominant"] for r in cluster}),
        })

    # Input rectangles produce paired top/bottom edge clusters. The first four pairs are the
    # provider kind, base URL, env var, and API key controls; later edges belong to the model list.
    inputs = []
    for i in range(0, min(8, len(edges)), 2):
        if i + 1 >= len(edges):
            break
        top = edges[i]
        bottom = edges[i + 1]
        inputs.append({
            "edge_top": top["top"],
            "edge_bottom": bottom["bottom"],
            "height_logical": (bottom["bottom"] - top["top"] + 1) / scale,
            "exact64_rows": top["exact64"] + bottom["exact64"],
            "top_exact64_rows": top["exact64"],
            "edge_colors": sorted(set(top["dominant_colors"] + bottom["dominant_colors"])),
        })

    rhythm = None
    exact_tops = [item["top_exact64_rows"][0] for item in inputs[:3] if item["top_exact64_rows"]]
    if len(exact_tops) >= 2:
        rhythm = (exact_tops[1] - exact_tops[0]) / scale

    return {
        "capture": path,
        "scale": scale,
        "inputs": inputs,
        "standard_input_heights": [item["height_logical"] for item in inputs[:3]],
        "api_key_height": inputs[3]["height_logical"] if len(inputs) > 3 else None,
        "vertical_rhythm": rhythm,
        "border_exact64_row_count": sum(len(item["exact64_rows"]) for item in inputs[:4]),
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: measure_blood_provider_detail.py capture.png")
    print(json.dumps(measure(sys.argv[1]), indent=2))
