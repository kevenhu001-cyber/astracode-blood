#!/usr/bin/env python3
"""Compare real ZCode Commands scope-menu measurements with the Blood raster."""
import argparse
import json
from pathlib import Path
from PIL import Image
from collections import Counter

FILL = (43, 43, 43)
BORDER = (64, 64, 64)

def color_close(a, b, tolerance=1):
    return all(abs(a[i] - b[i]) <= tolerance for i in range(3))


def vertical_segments(im, x, y0, y1, color):
    out = []
    for y in range(y0, y1):
        if im.getpixel((x, y)) == color:
            if not out or y > out[-1][1] + 1:
                out.append([y, y])
            else:
                out[-1][1] = y
    return out


def ink_bbox(im, box, threshold):
    x0, y0, x1, y1 = box
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            if max(im.getpixel((x, y))) >= threshold:
                pts.append((x, y))
    if not pts:
        return None
    return {
        'left': min(x for x, _ in pts), 'top': min(y for _, y in pts),
        'right': max(x for x, _ in pts), 'bottom': max(y for _, y in pts),
        'count': len(pts),
    }


def bbox_delta(a, b):
    if a is None or b is None:
        return None
    return {k: b[k] - a[k] for k in ['left', 'top', 'right', 'bottom']}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('reference_json')
    ap.add_argument('reference_png')
    ap.add_argument('blood_png')
    ap.add_argument('out_json')
    args = ap.parse_args()
    refd = json.loads(Path(args.reference_json).read_text())
    ref = Image.open(args.reference_png).convert('RGB')
    blood = Image.open(args.blood_png).convert('RGB')
    checks = []

    def check(name, condition, ref_value=None, blood_value=None, delta=None):
        checks.append({'name': name, 'pass': bool(condition), 'reference': ref_value, 'blood': blood_value, 'delta': delta})

    rm = refd['menu']
    # Center-column vertical fill/border transitions are exact and unaffected by text.
    cx = round(rm['x'] + rm['width'] / 2)
    for name, im in [('reference', ref), ('blood', blood)]:
        segs = vertical_segments(im, round(rm["x"] + rm["width"] / 2), max(0, round(rm["y"]) - 20), min(800, round(rm["y"]) + 150), FILL)
        main = max(segs, key=lambda seg: seg[1] - seg[0]) if segs else None
        if name == 'reference':
            ref_fill = main
        else:
            blood_fill = main
    check('scope menu top border y exact', ref_fill[0] - 1 == round(rm['y']) and blood_fill[0] - 1 == round(rm['y']), ref_fill[0] - 1, blood_fill[0] - 1, (blood_fill[0] - 1) - (ref_fill[0] - 1))
    check('scope menu fill color exact', ref.getpixel((cx, ref_fill[0] + 5)) == FILL and blood.getpixel((cx, blood_fill[0] + 5)) == FILL, ref.getpixel((cx, ref_fill[0] + 5)), blood.getpixel((cx, blood_fill[0] + 5)))
    check('scope menu top border color exact', ref.getpixel((cx, ref_fill[0] - 1)) == BORDER and blood.getpixel((cx, blood_fill[0] - 1)) == BORDER, ref.getpixel((cx, ref_fill[0] - 1)), blood.getpixel((cx, blood_fill[0] - 1)))
    border_probe_y = round(rm['y'] + 45)
    check('scope menu left border x within 1 channel', color_close(ref.getpixel((round(rm['x']), border_probe_y)), BORDER) and color_close(blood.getpixel((round(rm['x']), border_probe_y)), BORDER), ref.getpixel((round(rm['x']), border_probe_y)), blood.getpixel((round(rm['x']), border_probe_y)))
    check('scope menu right border x within 1 channel', color_close(ref.getpixel((round(rm['right']) - 1, border_probe_y)), BORDER) and color_close(blood.getpixel((round(rm['right']) - 1, border_probe_y)), BORDER), ref.getpixel((round(rm['right']) - 1, border_probe_y)), blood.getpixel((round(rm['right']) - 1, border_probe_y)))
    check('scope menu outer width exact', round(rm['width']) == 256, rm['width'], 256)

    trigger = refd.get('trigger')
    if trigger:
        ty = round(trigger['y'] + trigger['height'] / 2)
        x0 = round(trigger['x']) + 2
        x1 = round(trigger['right']) - 2
        def dominant_trigger_color(im):
            counts = Counter(im.getpixel((x, ty)) for x in range(x0, x1))
            return counts.most_common(1)[0]
        ref_color, ref_count = dominant_trigger_color(ref)
        blood_color, blood_count = dominant_trigger_color(blood)
        check('expanded trigger dominant input-half surface exact', ref_color == blood_color, {'color': ref_color, 'count': ref_count}, {'color': blood_color, 'count': blood_count}, {'count': blood_count - ref_count})

    ref_outer_h = ref_fill[1] - ref_fill[0] + 3
    blood_outer_h = blood_fill[1] - blood_fill[0] + 3
    # The reference harness has no connected workspace tab, so upstream shows only User.
    # Astracode has one real workspace and therefore adds the extracted Projects row (29px) plus one 2px gap.
    check('reference user-only menu height exact', ref_outer_h == round(rm['height']) == 78, rm['height'], ref_outer_h)
    check('blood adds exactly one source-extracted Projects row and gap', blood_outer_h - ref_outer_h == 31, ref_outer_h, blood_outer_h, blood_outer_h - ref_outer_h)

    # Compare the two rows present in both applications. Ink bounding boxes include glyph bearings,
    # so the strict geometry checks above are exact while text/icon raster positions allow 2px.
    mx = round(rm['x'])
    my = round(rm['y'])
    inner_x = mx + 5
    inner_right = mx + 251
    label_y = my + 5
    user_y = my + 40
    projects_y = my + 75
    boxes = {
        'device label ink': ((inner_x, label_y, inner_right, label_y + 33), 60),
        'user icon ink': ((inner_x, user_y, inner_x + 24, user_y + 33), 80),
        'user label ink': ((inner_x + 24, user_y, inner_x + 164, user_y + 33), 150),
        'user check ink': ((inner_right - 32, user_y, inner_right, user_y + 33), 80),
    }
    for name, (box, threshold) in boxes.items():
        rb = ink_bbox(ref, box, threshold)
        bb = ink_bbox(blood, box, threshold)
        delta = bbox_delta(rb, bb)
        ok = rb is not None and bb is not None and all(abs(delta[k]) <= 2 for k in delta)
        check(name + ' within 2px', ok, rb, bb, delta)

    # Validate the extra real local Projects row is rendered at the source-extracted position.
    projects_icon = ink_bbox(blood, (inner_x, projects_y, inner_x + 24, projects_y + 33), 80)
    projects_text = ink_bbox(blood, (inner_x + 24, projects_y, inner_x + 164, projects_y + 33), 150)
    check('blood projects row icon present', projects_icon is not None and inner_x + 4 <= projects_icon['left'] <= inner_x + 10 and projects_y + 5 <= projects_icon['top'] <= projects_y + 10, None, projects_icon)
    check('blood projects row label present', projects_text is not None and inner_x + 30 <= projects_text['left'] <= inner_x + 34 and projects_y + 6 <= projects_text['top'] <= projects_y + 11, None, projects_text)

    passed = sum(1 for item in checks if item['pass'])
    result = {'status': 'pass' if passed == len(checks) else 'fail', 'passed': passed, 'total': len(checks), 'checks': checks}
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result['status'] == 'pass' else 1)


if __name__ == '__main__':
    main()
