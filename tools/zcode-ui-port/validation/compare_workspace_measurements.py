#!/usr/bin/env python3
"""Compare measured ZCode and Blood draft workspace geometry."""
import argparse
import json
from pathlib import Path


def close(name, actual, expected, tolerance=1.0):
    return {
        'name': name,
        'actual': round(actual, 3),
        'expected': round(expected, 3),
        'delta': round(actual - expected, 3),
        'tolerance': tolerance,
        'unit': 'logical px',
        'pass': abs(actual - expected) <= tolerance,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('zcode_json')
    parser.add_argument('blood_json')
    parser.add_argument('out_json')
    args = parser.parse_args()
    z = json.loads(Path(args.zcode_json).read_text())
    b = json.loads(Path(args.blood_json).read_text())

    checks = []
    frame = b['conversationFrameAtY100']
    # Web reference frame: x=268,width=1012. Linux desktop adds right/bottom 4px
    # insets but keeps the same left edge, so interior becomes x=269,width=1006.
    checks.append(close('conversation frame interior x', frame['x'], 269.0))
    checks.append(close('conversation frame interior width', frame['width'], 1006.0))

    if len(b['surface33Candidates']) < 2 or not b['composerSurfaceCandidates']:
        checks.append({'name': 'composer surfaces detected', 'actual': False, 'expected': True, 'pass': False})
    else:
        banner = b['surface33Candidates'][0]
        outer_strip = b['surface33Candidates'][1]
        shell = b['composerSurfaceCandidates'][0]
        shell_box_height = shell['height'] + 1.0  # exact-fill detection misses half-pixel top and bottom border rows
        outer_height = (shell['bottom'] + 0.5) - outer_strip['y']
        # Horizontal desktop adjustment: the reference web frame is 4px wider on
        # the right, so centered 672px content moves 2px left in the real Linux frame.
        zouter = z['composerChildren'][2]
        zbanner = z['composerChildren'][1]
        zshell = z['composerLayout']
        desktop_x_adjust = -2.0
        desktop_y_adjust = 4.0
        for name, actual, expected in [
            ('missing model banner x', banner['x'], zbanner['x'] + desktop_x_adjust),
            ('missing model banner y', banner['y'], zbanner['y'] + desktop_y_adjust),
            ('composer outer surface x', outer_strip['x'], zouter['x'] + desktop_x_adjust),
            ('composer outer surface y', outer_strip['y'], zouter['y'] + desktop_y_adjust),
            ('composer outer surface width', outer_strip['width'], zouter['width']),
            ('composer outer surface height', outer_height, zouter['height']),
            ('composer input shell x', shell['x'], zshell['x'] + desktop_x_adjust),
            ('composer input shell y', shell['y'], zshell['y'] + desktop_y_adjust),
            ('composer input shell width', shell['width'], zshell['width']),
            ('composer input shell height', shell_box_height, zshell['height']),
        ]:
            checks.append(close(name, actual, expected, tolerance=1.0))

    for probe_name in ['sidebarCenter', 'conversationFrame', 'composerOuterSurface', 'composerInputShell', 'composerShellVerticalBorder']:
        zprobe = z.get('pixelProbes', {}).get(probe_name)
        bprobe = b.get('pixelProbes', {}).get(probe_name)
        if zprobe is None or bprobe is None:
            checks.append({'name': f'{probe_name} color', 'actual': bprobe, 'expected': zprobe, 'pass': False})
        else:
            delta = max(abs(int(a) - int(e)) for a, e in zip(bprobe, zprobe))
            checks.append({'name': f'{probe_name} color', 'actual': bprobe, 'expected': zprobe, 'delta': delta, 'tolerance': 1, 'unit': '8-bit channel', 'pass': delta <= 1})

    passed = sum(1 for item in checks if item['pass'])
    result = {
        'summary': {'passed': passed, 'total': len(checks), 'allPass': passed == len(checks)},
        'notes': [
            'ZCode reference is the real web DOM at 1280x800; expected coordinates are adjusted by the Linux desktop insets extracted from ZCode source.',
            'This state uses a missing-model banner in both applications. The vendor Upgrade action remains intentionally absent in Astracode BYOK mode.',
            'Suggested prompt row and project identity are not compared here because the underlying feature/state sets are still being migrated.',
        ],
        'checks': checks,
    }
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + '\n')
    print(f'{passed}/{len(checks)} checks passed -> {out}')
    if passed != len(checks):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
