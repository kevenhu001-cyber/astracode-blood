#!/usr/bin/env python3
"""Measure ZCode tool-summary row/icon to detail-panel spacing in browser and Blood captures."""
import json
import sys

from PIL import Image


def browser_spacing(probe):
    panel = probe['panel']
    icon = probe['summaryIcon']
    return panel['y'] - (icon['y'] + icon['height'] / 2.0)


def blood_spacing(capture_path, measurement):
    im = Image.open(capture_path).convert('RGB')
    panel = measurement['panel']
    left = int(panel['left'])
    top = int(panel['top'])
    pts = []
    # The leading tool icon occupies the first 16 CSS pixels of the summary row.
    # Restricting x to that slot keeps text glyphs out of the measurement.
    for y in range(max(0, top - 45), top):
        for x in range(left, left + 16):
            r, g, b = im.getpixel((x, y))
            if max(r, g, b) > 55:
                pts.append((x, y))
    if not pts:
        raise SystemExit('no tool summary icon pixels found')
    min_y = min(y for _, y in pts)
    max_y = max(y for _, y in pts)
    center_y = (min_y + max_y + 1) / 2.0
    return {
        'icon_bbox': {
            'left': min(x for x, _ in pts),
            'top': min_y,
            'right': max(x for x, _ in pts),
            'bottom': max_y,
            'pixel_count': len(pts),
        },
        'icon_center_y': center_y,
        'panel_top': float(top),
        'spacing': float(top) - center_y,
    }


def main():
    probe_path, capture_path, blood_measurement_path = sys.argv[1:4]
    probe = json.load(open(probe_path))
    measurement = json.load(open(blood_measurement_path))
    expected = 21.0 / 2.0 + 8.0
    browser = browser_spacing(probe)
    blood = blood_spacing(capture_path, measurement)
    blood_delta = blood['spacing'] - expected
    browser_delta = browser - expected
    result = {
        'expected_spacing': expected,
        'browser_spacing': browser,
        'browser_delta': browser_delta,
        'blood': blood,
        'blood_delta': blood_delta,
        'checks': [
            {
                'name': 'browser_summary_icon_panel_spacing',
                'actual': browser,
                'expected': expected,
                'diff': browser_delta,
                'pass': abs(browser_delta) <= 0.25,
            },
            {
                'name': 'blood_summary_icon_panel_spacing',
                'actual': blood['spacing'],
                'expected': expected,
                'diff': blood_delta,
                'pass': abs(blood_delta) <= 0.75,
            },
        ],
    }
    result['passed'] = sum(1 for item in result['checks'] if item['pass'])
    result['total'] = len(result['checks'])
    json.dump(result, sys.stdout, indent=2)
    sys.stdout.write('\n')
    return 0 if result['passed'] == result['total'] else 1


if __name__ == '__main__':
    sys.exit(main())
