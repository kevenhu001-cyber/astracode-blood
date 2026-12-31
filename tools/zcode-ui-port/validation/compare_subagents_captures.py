#!/usr/bin/env python3
"""Compare real ZCode and Blood Subagents raster measurements in logical pixels."""
import argparse
import json
from pathlib import Path

from compare_commands_captures import (
    BG, SURFACE, BORDER,
    load, exact_fill, bordered_box, connected_exact, bright_fill, ink_bbox,
    pill_box, close, add_box_checks,
)


def saturated_centers(im, region):
    x0, y0, x1, y1 = region
    counts = []
    for x in range(x0, x1):
        count = 0
        for y in range(y0, y1):
            r, g, b = im.getpixel((x, y))
            if max(r, g, b) - min(r, g, b) > 35 and max(r, g, b) > 90:
                count += 1
        counts.append((x, count))
    active = [x for x, count in counts if count >= 2]
    if not active:
        raise ValueError('no saturated color centers found')
    runs = []
    start = prev = active[0]
    for x in active[1:]:
        if x > prev + 1:
            runs.append((start, prev))
            start = x
        prev = x
    runs.append((start, prev))
    return [(a + b) / 2.0 for a, b in runs]


def bright_ink_box(im, region, threshold=100):
    x0, y0, x1, y1 = region
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            px = im.getpixel((x, y))
            if min(px) > threshold:
                pts.append((x, y))
    if not pts:
        raise ValueError('bright ink not found')
    xs = [pt[0] for pt in pts]
    ys = [pt[1] for pt in pts]
    return {'x': float(min(xs)), 'y': float(min(ys)), 'right': float(max(xs) + 1), 'bottom': float(max(ys) + 1), 'width': float(max(xs) - min(xs) + 1), 'height': float(max(ys) - min(ys) + 1)}


def dark_ink_box(im, region, threshold=100):
    x0, y0, x1, y1 = region
    pts = []
    for y in range(y0, y1):
        for x in range(x0, x1):
            px = im.getpixel((x, y))
            if max(px) < threshold:
                pts.append((x, y))
    if not pts:
        raise ValueError('dark ink not found')
    xs = [pt[0] for pt in pts]
    ys = [pt[1] for pt in pts]
    return {'x': float(min(xs)), 'y': float(min(ys)), 'right': float(max(xs) + 1), 'bottom': float(max(ys) + 1), 'width': float(max(xs) - min(xs) + 1), 'height': float(max(ys) - min(ys) + 1)}


def select_visual_width(im, region):
    x0, y0, x1, y1 = region
    y = (y0 + y1) // 2
    bg = (22, 22, 22)
    start = None
    for x in range(x0, x1):
        if im.getpixel((x, y)) != bg:
            start = x
            break
    if start is None:
        raise ValueError('select visual start not found')
    right = start
    x = start
    while x < x1:
        if im.getpixel((x, y)) == bg and im.getpixel((min(x + 1, x1 - 1), y)) == bg:
            break
        if im.getpixel((x, y)) != bg:
            right = x
        x += 1
    return float(right - start + 1)


def compare_list(ref_im, blood_im):
    checks = []
    raw = {}
    for label, start, region in [
        ('measure reviewer row surface', (1000, 228), (320, 210, 1200, 292)),
        ('visual auditor row surface', (1000, 300), (320, 292, 1200, 370)),
        ('general-purpose row surface', (1000, 430), (320, 400, 1200, 505)),
        ('Explore row surface', (1000, 520), (320, 503, 1200, 590)),
    ]:
        ref = connected_exact(ref_im, start, region, SURFACE)
        blood = connected_exact(blood_im, start, region, SURFACE)
        add_box_checks(checks, label, blood, ref)
        raw[label] = {'browser': ref, 'blood': blood}

    ref_search = bordered_box(ref_im, (900, 105, 1200, 175), 150)
    blood_search = bordered_box(blood_im, (900, 105, 1200, 175), 150)
    add_box_checks(checks, 'search border box', blood_search, ref_search)
    raw['search border box'] = {'browser': ref_search, 'blood': blood_search}

    ref_tile = connected_exact(ref_im, (370, 257), (350, 230, 420, 285), BG)
    blood_tile = connected_exact(blood_im, (370, 257), (350, 230, 420, 285), BG)
    add_box_checks(checks, 'subagent avatar tile', blood_tile, ref_tile, tolerance=1.5)
    raw['subagent avatar tile'] = {'browser': ref_tile, 'blood': blood_tile}

    ref_builtin_tile = connected_exact(ref_im, (370, 461), (350, 435, 420, 490), BG)
    blood_builtin_tile = connected_exact(blood_im, (370, 461), (350, 435, 420, 490), BG)
    add_box_checks(checks, 'built-in avatar tile', blood_builtin_tile, ref_builtin_tile, tolerance=1.5)
    raw['built-in avatar tile'] = {'browser': ref_builtin_tile, 'blood': blood_builtin_tile}

    for label, start, region in [
        ('inherit badge', (595, 240), (540, 230, 610, 265)),
        ('tools count badge', (655, 240), (600, 230, 670, 265)),
        ('built-in tools badge', (595, 435), (530, 425, 610, 460)),
    ]:
        ref_badge = connected_exact(ref_im, start, region, (44, 44, 44))
        blood_badge = connected_exact(blood_im, start, region, (44, 44, 44))
        add_box_checks(checks, label, blood_badge, ref_badge)
        raw[label] = {'browser': ref_badge, 'blood': blood_badge}

    # Measure the switch without letting the adjacent delete icon contaminate its bbox.
    ref_switch = bright_fill(ref_im, (760, 238, 1135, 280))
    blood_switch = bright_fill(blood_im, (760, 238, 1135, 280))
    add_box_checks(checks, 'enabled switch bright bbox', blood_switch, ref_switch, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['enabled switch bright bbox'] = {'browser': ref_switch, 'blood': blood_switch}

    def icon_ink(im):
        x0, y0, x1, y1 = (1139, 244, 1167, 272)
        pts = []
        for yy in range(y0, y1):
            for xx in range(x0, x1):
                px = im.getpixel((xx, yy))
                if min(px) > 80:
                    pts.append((xx, yy))
        if not pts:
            raise ValueError('delete icon ink not found')
        xs = [pt[0] for pt in pts]
        ys = [pt[1] for pt in pts]
        return {'x': float(min(xs)), 'y': float(min(ys)), 'right': float(max(xs) + 1), 'bottom': float(max(ys) + 1), 'width': float(max(xs) - min(xs) + 1), 'height': float(max(ys) - min(ys) + 1)}

    ref_delete_icon = icon_ink(ref_im)
    blood_delete_icon = icon_ink(blood_im)
    add_box_checks(checks, 'delete row icon ink bbox', blood_delete_icon, ref_delete_icon, keys=('x', 'right'), tolerance=1.5)
    raw['delete row icon ink bbox'] = {'browser': ref_delete_icon, 'blood': blood_delete_icon}

    ref_new = solid_bright_component(ref_im, (760, 170, 1200, 215))
    blood_new = solid_bright_component(blood_im, (760, 170, 1200, 215))
    add_box_checks(checks, 'new button bright bbox', blood_new, ref_new, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['new button bright bbox'] = {'browser': ref_new, 'blood': blood_new}

    ref_scope = scope_trigger_box(ref_im)
    blood_scope = scope_trigger_box(blood_im)
    add_box_checks(checks, 'scope trigger', blood_scope, ref_scope)
    raw['scope trigger'] = {'browser': ref_scope, 'blood': blood_scope}

    ref_title_ink = ink_bbox(ref_im, (410, 228, 545, 252), SURFACE)
    blood_title_ink = ink_bbox(blood_im, (410, 228, 545, 252), SURFACE)
    checks.append(close('subagent title first ink x', blood_title_ink['x'], ref_title_ink['x'], 1.5))
    checks.append(close('subagent title first ink y', blood_title_ink['y'], ref_title_ink['y'], 1.5))
    raw['subagent title first ink'] = {'browser': ref_title_ink, 'blood': blood_title_ink}

    ref_desc_ink = ink_bbox(ref_im, (410, 252, 720, 282), SURFACE, 45)
    blood_desc_ink = ink_bbox(blood_im, (410, 252, 720, 282), SURFACE, 45)
    checks.append(close('subagent description first ink x', blood_desc_ink['x'], ref_desc_ink['x'], 1.5))
    checks.append(close('subagent description first ink y', blood_desc_ink['y'], ref_desc_ink['y'], 1.5))
    raw['subagent description first ink'] = {'browser': ref_desc_ink, 'blood': blood_desc_ink}

    color_pass = all(ref_im.getpixel(p) == blood_im.getpixel(p) for p in [(500, 228), (300, 228), (500, 350), (300, 350)])
    checks.append({'name': 'list surface and page background exact colors', 'browser': [ref_im.getpixel(p) for p in [(500, 228), (300, 228), (500, 350), (300, 350)]], 'blood': [blood_im.getpixel(p) for p in [(500, 228), (300, 228), (500, 350), (300, 350)]], 'delta': 0 if color_pass else 'different', 'tolerance': 'exact', 'pass': color_pass})
    return checks, raw


def compare_form(ref_im, blood_im):
    checks = []
    raw = {}
    ref_card = form_card_box(ref_im)
    blood_card = form_card_box(blood_im)
    add_box_checks(checks, 'form card border box', blood_card, ref_card)
    raw['form card border box'] = {'browser': ref_card, 'blood': blood_card}

    regions = {
        'name input': ((350, 220, 600, 280), 80),
        'description input': ((350, 330, 1190, 395), 500),
        'tools mode select': ((350, 410, 590, 470), 100),
        'system prompt editor': ((350, 480, 1190, 565), 500),
        'inject agents row': ((350, 565, 1190, 625), 500),
    }
    for label, (region, min_count) in regions.items():
        ref = bordered_box(ref_im, region, min_count)
        blood = bordered_box(blood_im, region, min_count)
        keys = ('x', 'y', 'height') if label == 'tools mode select' else ('x', 'y', 'width', 'height')
        add_box_checks(checks, label, blood, ref, keys=keys)
        raw[label] = {'browser': ref, 'blood': blood}

    # Fractionally-sized select borders are antialiased differently by Chromium and the
    # Blood GPU rasterizer. Measure their visible run at the control center instead of
    # counting only exact rgb(64,64,64) pixels, while retaining exact box position/height above.
    for label, region in [('tools mode select', (350, 410, 590, 470))]:
        ref_w = select_visual_width(ref_im, region)
        blood_w = select_visual_width(blood_im, region)
        checks.append(close(f'{label} visual width', blood_w, ref_w, 1.5))
        raw[label]['browser']['width'] = ref_w
        raw[label]['blood']['width'] = blood_w

    # Scope trigger is a translucent bordered pill rather than an input box. Scan its vertical
    # border center directly so the neighboring label/text cannot widen the measurement.
    ref_scope = form_scope_trigger_box(ref_im)
    blood_scope = form_scope_trigger_box(blood_im)
    add_box_checks(checks, 'form scope trigger', blood_scope, ref_scope)
    raw['form scope trigger'] = {'browser': ref_scope, 'blood': blood_scope}

    ref_color_group = bordered_box(ref_im, (600, 220, 835, 280), 80)
    blood_color_group = bordered_box(blood_im, (600, 220, 835, 280), 80)
    add_box_checks(checks, 'color radio group', blood_color_group, ref_color_group)
    raw['color radio group'] = {'browser': ref_color_group, 'blood': blood_color_group}

    # Model select is the input-bordered Inherit control at x840 in the reference.
    ref_model = bordered_box(ref_im, (835, 220, 960, 280), 40)
    blood_model = bordered_box(blood_im, (835, 220, 960, 280), 40)
    add_box_checks(checks, 'model inherit select', blood_model, ref_model, keys=('x', 'y', 'height'))
    ref_model_w = select_visual_width(ref_im, (835, 220, 960, 280))
    blood_model_w = select_visual_width(blood_im, (835, 220, 960, 280))
    checks.append(close('model inherit select visual width', blood_model_w, ref_model_w, 1.5))
    ref_model['width'] = ref_model_w
    blood_model['width'] = blood_model_w
    raw['model inherit select'] = {'browser': ref_model, 'blood': blood_model}

    ref_color_centers = saturated_centers(ref_im, (600, 235, 820, 270))
    blood_color_centers = saturated_centers(blood_im, (600, 235, 820, 270))
    checks.append({'name': 'color radio option count', 'browser': len(ref_color_centers), 'blood': len(blood_color_centers), 'delta': len(blood_color_centers) - len(ref_color_centers), 'tolerance': 'exact', 'pass': len(blood_color_centers) == len(ref_color_centers)})
    for i, (blood_x, ref_x) in enumerate(zip(blood_color_centers, ref_color_centers)):
        checks.append(close(f'color radio center {i + 1}', blood_x, ref_x, 1.5))
    raw['color radio centers'] = {'browser': ref_color_centers, 'blood': blood_color_centers}

    ref_save = bright_fill(ref_im, (1000, 620, 1095, 670))
    blood_save = bright_fill(blood_im, (1000, 620, 1095, 670))
    add_box_checks(checks, 'save button bright bbox', blood_save, ref_save, keys=('x', 'y', 'right', 'bottom'), tolerance=1.5)
    raw['save button bright bbox'] = {'browser': ref_save, 'blood': blood_save}

    ref_save_ink = dark_ink_box(ref_im, (1040, 636, 1080, 656), 100)
    blood_save_ink = dark_ink_box(blood_im, (1040, 636, 1080, 656), 100)
    add_box_checks(checks, 'save text ink', blood_save_ink, ref_save_ink, keys=('x', 'y'), tolerance=1.5)
    raw['save text ink'] = {'browser': ref_save_ink, 'blood': blood_save_ink}

    ref_cancel_ink = bright_ink_box(ref_im, (1095, 633, 1165, 661), 100)
    blood_cancel_ink = bright_ink_box(blood_im, (1095, 633, 1165, 661), 100)
    add_box_checks(checks, 'cancel text ink', blood_cancel_ink, ref_cancel_ink, keys=('x', 'y'), tolerance=1.5)
    raw['cancel text ink'] = {'browser': ref_cancel_ink, 'blood': blood_cancel_ink}

    ref_tools_ink = bright_ink_box(ref_im, (380, 430, 535, 452), 100)
    blood_tools_ink = bright_ink_box(blood_im, (380, 430, 535, 452), 100)
    add_box_checks(checks, 'tools select text ink', blood_tools_ink, ref_tools_ink, keys=('x', 'y'), tolerance=1.5)
    raw['tools select text ink'] = {'browser': ref_tools_ink, 'blood': blood_tools_ink}

    ref_model_ink = bright_ink_box(ref_im, (850, 242, 895, 264), 100)
    blood_model_ink = bright_ink_box(blood_im, (850, 242, 895, 264), 100)
    add_box_checks(checks, 'model select text ink', blood_model_ink, ref_model_ink, keys=('x', 'y'), tolerance=1.5)
    raw['model select text ink'] = {'browser': ref_model_ink, 'blood': blood_model_ink}

    color_points = [(500, 245), (1150, 360), (1150, 520), (800, 590), (500, 160)]
    color_pass = all(ref_im.getpixel(p) == blood_im.getpixel(p) for p in color_points)
    checks.append({'name': 'form input exact fill/background colors', 'browser': [ref_im.getpixel(p) for p in color_points], 'blood': [blood_im.getpixel(p) for p in color_points], 'delta': 0 if color_pass else 'different', 'tolerance': 'exact', 'pass': color_pass})
    return checks, raw


def form_card_box(im, color=(45, 45, 45)):
    xs = [x for x in range(320, 1220) if im.getpixel((x, 400)) == color]
    ys = [y for y in range(130, 720) if im.getpixel((500, y)) == color]
    if not xs or not ys:
        raise ValueError('form card border scan failed')
    left, right = min(xs), max(xs)
    top, bottom = min(ys), max(ys)
    return {'x': float(left), 'y': float(top), 'right': float(right + 1), 'bottom': float(bottom + 1), 'width': float(right - left + 1), 'height': float(bottom - top + 1)}


def form_scope_trigger_box(im):
    y = 184
    def borderish(px):
        return px[0] == px[1] == px[2] and 35 <= px[0] <= 80
    left = None
    for x in range(955, 975):
        if borderish(im.getpixel((x, y))):
            left = x
            break
    right = None
    for x in range(1170, 1150, -1):
        if borderish(im.getpixel((x, y))):
            right = x
            break
    if left is None or right is None:
        raise ValueError('form scope horizontal border not found')
    probe_x = left + 9
    ys = [yy for yy in range(162, 204) if borderish(im.getpixel((probe_x, yy)))]
    if not ys:
        raise ValueError('form scope vertical border not found')
    top = min(ys)
    bottom = max(ys)
    return {'x': float(left), 'y': float(top), 'right': float(right + 1), 'bottom': float(bottom + 1), 'width': float(right - left + 1), 'height': float(bottom - top + 1)}


def scope_trigger_box(im):
    y = 139
    def borderish(px):
        return px[0] == px[1] == px[2] and 35 <= px[0] <= 80
    left = None
    for x in range(345, 365):
        if borderish(im.getpixel((x, y))):
            left = x
            break
    right = None
    for x in range(560, 535, -1):
        if borderish(im.getpixel((x, y))):
            right = x
            break
    if left is None or right is None:
        raise ValueError('scope horizontal border not found')
    probe_x = left + 9
    ys = [yy for yy in range(118, 158) if borderish(im.getpixel((probe_x, yy)))]
    if not ys:
        raise ValueError('scope vertical border not found')
    top = min(ys)
    bottom = max(ys)
    return {'x': float(left), 'y': float(top), 'right': float(right + 1), 'bottom': float(bottom + 1), 'width': float(right - left + 1), 'height': float(bottom - top + 1)}


def solid_bright_component(im, region):
    x0, y0, x1, y1 = region
    y = (y0 + y1) // 2
    runs = []
    start = None
    for x in range(x0, x1):
        bright = min(im.getpixel((x, y))) > 230
        if bright and start is None:
            start = x
        if start is not None and not bright:
            runs.append((start, x - 1))
            start = None
    if start is not None:
        runs.append((start, x1 - 1))
    if not runs:
        raise ValueError('solid bright run not found')
    left, right = max(runs, key=lambda run: run[1] - run[0])
    seed = ((left + right) // 2, y)
    color = im.getpixel(seed)
    return connected_exact(im, seed, region, color)


def dialog_surface_box(im, color):
    xs = [x for x in range(350, 900) if im.getpixel((x, 350)) == color]
    ys = [y for y in range(270, 540) if im.getpixel((430, y)) == color]
    if not xs or not ys:
        raise ValueError('dialog surface scan failed')
    return {'x': float(min(xs)), 'y': float(min(ys)), 'right': float(max(xs) + 1), 'bottom': float(max(ys) + 1), 'width': float(max(xs) - min(xs) + 1), 'height': float(max(ys) - min(ys) + 1)}


def compare_delete_dialog(ref_im, blood_im):
    checks = []
    raw = {}
    color = ref_im.getpixel((640, 350))
    ref = dialog_surface_box(ref_im, color)
    blood = dialog_surface_box(blood_im, color)
    add_box_checks(checks, 'delete dialog surface', blood, ref)
    raw['delete dialog surface'] = {'browser': ref, 'blood': blood, 'color': color}
    exact = ref_im.getpixel((640, 350)) == blood_im.getpixel((640, 350))
    checks.append({'name': 'delete dialog exact surface color', 'browser': ref_im.getpixel((640, 350)), 'blood': blood_im.getpixel((640, 350)), 'delta': 0 if exact else 'different', 'tolerance': 'exact', 'pass': exact})
    return checks, raw


def compare(ref_list, blood_list, ref_form, blood_form, ref_dialog, blood_dialog):
    rl, bl, rf, bf, rd, bd = map(load, [ref_list, blood_list, ref_form, blood_form, ref_dialog, blood_dialog])
    all_checks = []
    raw = {}
    for label, fn, args in [
        ('list', compare_list, (rl, bl)),
        ('form', compare_form, (rf, bf)),
        ('delete-dialog', compare_delete_dialog, (rd, bd)),
    ]:
        try:
            checks, data = fn(*args)
            for check in checks:
                check['surface'] = label
            all_checks.extend(checks)
            raw[label] = data
        except Exception as exc:
            all_checks.append({'surface': label, 'name': f'{label} measurement extraction', 'pass': False, 'delta': str(exc), 'browser': 'measurable', 'blood': 'error', 'tolerance': 'extraction'})
    passed = sum(1 for check in all_checks if check['pass'])
    return {'status': 'pass' if passed == len(all_checks) else 'fail', 'passed': passed, 'total': len(all_checks), 'checks': all_checks, 'raw': raw}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--ref-list', required=True)
    parser.add_argument('--blood-list', required=True)
    parser.add_argument('--ref-form', required=True)
    parser.add_argument('--blood-form', required=True)
    parser.add_argument('--ref-dialog', required=True)
    parser.add_argument('--blood-dialog', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    result = compare(args.ref_list, args.blood_list, args.ref_form, args.blood_form, args.ref_dialog, args.blood_dialog)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(result, indent=2))
    print(json.dumps({'status': result['status'], 'passed': result['passed'], 'total': result['total']}))
    for check in result['checks']:
        if not check['pass']:
            print('FAIL', check.get('surface'), check['name'], 'browser=', check.get('browser'), 'blood=', check.get('blood'), 'delta=', check.get('delta'))
    raise SystemExit(0 if result['status'] == 'pass' else 1)


if __name__ == '__main__':
    main()
