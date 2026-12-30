#!/usr/bin/env python3
"""Measure rest vs hover visibility of the ZCode tool-summary chevron in real window captures."""
import json
import sys

from PIL import Image

# In the fixed 1280x800 scale-1 execute fixture, the shell summary chevron slot is
# horizontally separated from the summary text. These bounds contain only chevron pixels.
X0, X1 = 446, 464
Y0, Y1 = 190, 225
THRESHOLD = 55


def count_visible(path):
    im = Image.open(path).convert('RGB')
    pts = []
    for y in range(Y0, Y1):
        for x in range(X0, X1):
            value = max(im.getpixel((x, y)))
            if value > THRESHOLD:
                pts.append(value)
    return {
        'count': len(pts),
        'mean': (sum(pts) / len(pts)) if pts else 0.0,
        'bounds': [X0, Y0, X1, Y1],
        'threshold': THRESHOLD,
    }


def main():
    rest = count_visible(sys.argv[1])
    hover = count_visible(sys.argv[2])
    checks = [
        {
            'name': 'rest_chevron_hidden',
            'actual': rest['count'],
            'expected_max': 2,
            'pass': rest['count'] <= 2,
        },
        {
            'name': 'hover_chevron_visible',
            'actual': hover['count'],
            'expected_min': 12,
            'pass': hover['count'] >= 12,
        },
        {
            'name': 'hover_chevron_brighter_than_rest',
            'actual': hover['count'] - rest['count'],
            'expected_min': 10,
            'pass': hover['count'] - rest['count'] >= 10,
        },
    ]
    result = {
        'rest': rest,
        'hover': hover,
        'checks': checks,
        'passed': sum(1 for item in checks if item['pass']),
        'total': len(checks),
    }
    json.dump(result, sys.stdout, indent=2)
    sys.stdout.write('\n')
    return 0 if result['passed'] == result['total'] else 1


if __name__ == '__main__':
    sys.exit(main())
