#!/usr/bin/env python3
"""Compare real ZCode DOM/raster measurements with Blood X11 personalization measurements."""
import json
import sys

from PIL import Image


def close(a, b, tolerance=1.0):
    return abs(float(a) - float(b)) <= tolerance


def ink_groups(image_path, x0, x1, y0, y1, threshold, min_count):
    im = Image.open(image_path).convert('RGB')
    rows = []
    for y in range(y0, y1):
        count = 0
        for x in range(x0, x1):
            if all(channel > threshold for channel in im.getpixel((x, y))):
                count += 1
        if count > min_count:
            rows.append(y)
    groups = []
    for y in rows:
        if not groups or y > groups[-1][-1] + 2:
            groups.append([])
        groups[-1].append(y)
    return groups


def dominant_text_color(image_path, x0, x1, y0, y1, excluded):
    im = Image.open(image_path).convert('RGB')
    counts = {}
    for y in range(y0, y1):
        for x in range(x0, x1):
            pixel = im.getpixel((x, y))
            if pixel not in excluded:
                counts[pixel] = counts.get(pixel, 0) + 1
    if not counts:
        return None
    return list(max(counts.items(), key=lambda item: item[1])[0])


def pixel_metrics(image_path):
    im = Image.open(image_path).convert('RGB')
    description = ink_groups(image_path, 351, 1183, 115, 175, 80, 3)
    editor = ink_groups(image_path, 400, 470, 180, 245, 150, 0)
    excluded_panel = {(22, 22, 22)}
    return {
        'descriptionFirstInkY': float(description[0][0]) if description else None,
        'descriptionPitch': float(description[1][0] - description[0][0]) if len(description) > 1 else None,
        'editorFirstInkY': float(editor[0][0]) if editor else None,
        'editorPitch': float(editor[1][0] - editor[0][0]) if len(editor) > 1 else None,
        'editorFill': list(im.getpixel((400, 200))),
        'descriptionColor': dominant_text_color(image_path, 351, 1183, 120, 165, excluded_panel),
        'countColor': dominant_text_color(image_path, 1090, 1185, 450, 470, excluded_panel),
        'unsavedColor': dominant_text_color(image_path, 1055, 1185, 493, 516, excluded_panel | {(255, 255, 255)}),
    }


def main():
    if len(sys.argv) not in (4, 6):
        raise SystemExit('usage: compare_personalization_measurement.py browser.json blood.json report.json [browser.png blood.png]')
    browser = json.load(open(sys.argv[1]))
    blood = json.load(open(sys.argv[2]))
    checks = []

    def check(name, actual, expected, tolerance=1.0):
        checks.append({
            'name': name,
            'browser': actual,
            'blood': expected,
            'delta': round(float(expected) - float(actual), 4),
            'tolerance': tolerance,
            'pass': close(actual, expected, tolerance),
        })

    be = browser.get('editor') or {}
    check('editor x', be.get('x', 1e9), blood.get('x', -1e9))
    check('editor y', be.get('y', 1e9), blood.get('y', -1e9))
    check('editor width', be.get('width', 1e9), blood.get('width', -1e9))
    check('editor height', be.get('height', 1e9), blood.get('height', -1e9))

    if len(sys.argv) == 6:
        bm = pixel_metrics(sys.argv[4])
        sm = pixel_metrics(sys.argv[5])
        # The textarea top border row differs by the same one-pixel raster offset as the editor.
        # Compare the fill itself exactly and compare text line positions/pitches independently.
        for name in ('descriptionFirstInkY', 'descriptionPitch', 'editorFirstInkY', 'editorPitch'):
            check(name, bm[name], sm[name])
        checks.append({
            'name': 'editor fill color',
            'browser': bm['editorFill'],
            'blood': sm['editorFill'],
            'delta': 0 if bm['editorFill'] == sm['editorFill'] else None,
            'tolerance': 0,
            'pass': bm['editorFill'] == sm['editorFill'],
        })
        # Dominant glyph color is affected by font raster coverage and subpixel antialiasing;
        # use a strict one-channel tolerance while still catching linear-space alpha wash-out
        # (which is tens of channels too bright).
        for key, label in (
            ('descriptionColor', 'description dominant text color'),
            ('countColor', 'count dominant text color'),
            ('unsavedColor', 'unsaved dominant text color'),
        ):
            delta = None if bm[key] is None or sm[key] is None else max(abs(a - b) for a, b in zip(bm[key], sm[key]))
            checks.append({
                'name': label,
                'browser': bm[key],
                'blood': sm[key],
                'delta': delta,
                'tolerance': 1,
                'pass': delta is not None and delta <= 1,
            })

    passed = sum(1 for item in checks if item['pass'])
    report = {
        'passed': passed,
        'total': len(checks),
        'checks': checks,
        'method': 'real ZCode desktop DOM/computed layout at deviceScaleFactor=1 plus same-text raster ink positions vs Blood X11 window capture; positions are logical CSS pixels in a 1280x800 client',
    }
    with open(sys.argv[3], 'w') as fh:
        json.dump(report, fh, indent=2)
        fh.write('\n')
    print(f'{passed}/{len(checks)} personalization measurements passed')
    if passed != len(checks):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
