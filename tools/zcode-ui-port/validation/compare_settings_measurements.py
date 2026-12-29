#!/usr/bin/env python3
"""Compare measured ZCode DOM geometry with measured Blood window geometry.

ZCode is launched at 1280x800 CSS pixels. The Blood validation window is also
1280x800 logical units, so all comparisons here are in logical pixels. Desktop
frame-only values are adjusted from the ZCode web measurement using the exact
Linux desktop insets extracted from ZCode source.
"""
import argparse
import json
from pathlib import Path


def close(name, actual, expected, tolerance=1.0, unit='px'):
    delta = actual - expected
    return {
        'name': name,
        'actual': round(actual, 3),
        'expected': round(expected, 3),
        'delta': round(delta, 3),
        'tolerance': tolerance,
        'unit': unit,
        'pass': abs(delta) <= tolerance,
    }


def pick_fill(candidates):
    matches = [item for item in candidates if item['height'] > 20 and item['width'] > 200]
    return max(matches, key=lambda item: item['width'] * item['height']) if matches else None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('zcode_json')
    parser.add_argument('blood_json')
    parser.add_argument('out_json')
    args = parser.parse_args()

    z = json.loads(Path(args.zcode_json).read_text())
    b = json.loads(Path(args.blood_json).read_text())
    checks = []

    viewport_w = b['logicalSize']['width']
    viewport_h = b['logicalSize']['height']
    sidebar_w = 268.0
    inset_top = inset_right = inset_bottom = 4.0
    border = 1.0
    panel = b['panel']
    expected_panel = {
        'x': sidebar_w + border,
        'y': inset_top + border,
        'right': viewport_w - inset_right - border,
        'bottom': viewport_h - inset_bottom - border,
    }
    for key, actual_key, expected_key in [
        ('panel interior x', 'interiorX', 'x'),
        ('panel interior y', 'interiorY', 'y'),
        ('panel interior right', 'interiorRight', 'right'),
        ('panel interior bottom', 'interiorBottom', 'bottom'),
    ]:
        checks.append(close(key, panel[actual_key], expected_panel[expected_key]))

    inner_panel_w = viewport_w - sidebar_w - inset_right - border * 2
    content_outer_margin = max(0.0, (inner_panel_w - 896.0) / 2.0)
    content_inner_x = sidebar_w + border + content_outer_margin + 32.0
    content_inner_w = 896.0 - 64.0
    stable_card = max(b['firstCardEdges'], key=lambda item: item['width'])
    checks.append(close('settings content inner x', stable_card['x'], content_inner_x))
    checks.append(close('settings content inner width', stable_card['width'], content_inner_w))

    back = pick_fill(b['surfaceCandidates'])
    active_nav = pick_fill(b['surfaceHoverCandidates'])
    if back:
        zb = z['backButton']
        for key, actual_key, expected_key in [
            ('back button x', 'x', 'x'),
            ('back button y', 'y', 'y'),
            ('back button width', 'width', 'width'),
            ('back button height', 'height', 'height'),
        ]:
            checks.append(close(key, back[actual_key], zb[expected_key], tolerance=1.0))
    else:
        checks.append({'name': 'back button fill detected', 'pass': False, 'actual': None, 'expected': True})

    if active_nav:
        zn = z['modelNavItem']
        # Y is intentionally not compared yet: AstraCode's information architecture
        # is still being migrated, so Model settings is not in the same ordinal row.
        for key, actual_key, expected_key in [
            ('active nav item x', 'x', 'x'),
            ('active nav item width', 'width', 'width'),
            ('active nav item height', 'height', 'height'),
        ]:
            checks.append(close(key, active_nav[actual_key], zn[expected_key], tolerance=1.0))
    else:
        checks.append({'name': 'active nav fill detected', 'pass': False, 'actual': None, 'expected': True})

    # Exact sRGB color acceptance. These values come from real ZCode screenshot
    # samples and browser-computed rgba tokens over the fixed #2b Linux chrome.
    checks.append({
        'name': 'surface uses browser-composited sRGB color',
        'actual': b['surfaceTargetRgb'],
        'expected': [53, 53, 53],
        'pass': b['surfaceTargetRgb'] == [53, 53, 53] and bool(back),
    })
    checks.append({
        'name': 'surface hover uses browser-composited sRGB color',
        'actual': b['surfaceHoverTargetRgb'],
        'expected': [64, 64, 64],
        'pass': b['surfaceHoverTargetRgb'] == [64, 64, 64] and bool(active_nav),
    })

    passed = sum(1 for item in checks if item['pass'])
    result = {
        'summary': {'passed': passed, 'total': len(checks), 'allPass': passed == len(checks)},
        'zcodeReference': {
            'viewport': z['viewport'],
            'backButton': z['backButton'],
            'modelNavItem': z['modelNavItem'],
        },
        'notes': [
            'ZCode was measured through its real DOM at 1280x800 CSS pixels; Blood was measured from a real X11 window capture divided by its physical scale factor.',
            'Desktop frame expectations apply the Linux pr-1/pb-1/h-1 insets extracted from ZCode source because the validation reference is running the web build.',
            'Active nav Y is not compared until the settings information architecture reaches parity; ordinal positions currently differ.',
        ],
        'checks': checks,
    }
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    print(f"{passed}/{len(checks)} checks passed -> {out}")
    if passed != len(checks):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
