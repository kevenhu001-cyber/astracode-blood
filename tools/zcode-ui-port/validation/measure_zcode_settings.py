#!/usr/bin/env python3
"""Measure real ZCode settings layout through the existing Chrome CDP page.

The measurements are validation references only; ZCode remains a source/UI
reference and is not part of the AstraCode runtime.
"""
import argparse
import asyncio
import base64
import json
from pathlib import Path
import urllib.request

import websockets

PROBE = r"""
(() => {
  const rectOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      x: r.x, y: r.y, width: r.width, height: r.height,
      right: r.right, bottom: r.bottom,
      color: cs.color, backgroundColor: cs.backgroundColor,
      borderColor: cs.borderColor, borderRadius: cs.borderRadius,
      fontSize: cs.fontSize, fontWeight: cs.fontWeight,
      paddingLeft: cs.paddingLeft, paddingRight: cs.paddingRight,
      paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom,
      tag: el.tagName.toLowerCase(), testid: el.getAttribute('data-testid'),
      text: (el.innerText || '').trim().slice(0, 120),
    };
  };
  const q = (selector) => rectOf(document.querySelector(selector));
  const page = document.querySelector('[data-testid="settings-page"]');
  const panel = document.querySelector('[data-settings-panel-frame="true"]');
  const contentColumn = document.querySelector('.max-w-4xl');
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    settingsPage: rectOf(page),
    sidebar: rectOf(page?.querySelector('aside')),
    backButton: q('[data-testid="settings-back-button"]'),
    searchControl: q('[data-testid="settings-search-open"]'),
    modelNavItem: q('[data-testid="settings-section-nav-modelProvider"]'),
    contentOuter: q('[data-settings-content-frame="true"]'),
    panel: rectOf(panel),
    headerStrip: rectOf(panel?.querySelector('.flex.h-12.shrink-0')),
    contentColumn: rectOf(contentColumn),
    title: rectOf(contentColumn?.querySelector('h2')),
    addProvider: q('[data-testid="model-provider-add-provider-button"]'),
    providerNavFirst: rectOf(document.querySelector('[data-testid^="model-provider-nav-item-"]')),
  };
})()
"""


async def main_async():
    parser = argparse.ArgumentParser()
    parser.add_argument("out_json")
    parser.add_argument("--screenshot")
    parser.add_argument("--cdp", default="http://localhost:29229")
    parser.add_argument("--url-substring", default="localhost:5173")
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--height", type=int, default=800)
    parser.add_argument("--wait-seconds", type=float, default=0.8)
    args = parser.parse_args()

    with urllib.request.urlopen(args.cdp.rstrip('/') + '/json/list') as response:
        targets = json.load(response)
    page = next((item for item in targets if item.get('type') == 'page' and args.url_substring in item.get('url', '') and not item.get('url', '').startswith('http://httpe')), None)
    if page is None:
        raise SystemExit(f"no CDP page containing {args.url_substring!r}")

    async with websockets.connect(page['webSocketDebuggerUrl'], max_size=64 * 1024 * 1024) as ws:
        counter = 0
        async def call(method, params=None):
            nonlocal counter
            counter += 1
            ident = counter
            await ws.send(json.dumps({'id': ident, 'method': method, 'params': params or {}}))
            while True:
                message = json.loads(await ws.recv())
                if message.get('id') == ident:
                    if 'error' in message:
                        raise RuntimeError(message['error'])
                    return message.get('result', {})

        await call('Page.enable')
        await call('Runtime.enable')
        await call('Emulation.setDeviceMetricsOverride', {
            'width': args.width, 'height': args.height, 'deviceScaleFactor': 1, 'mobile': False,
        })
        await call('Page.bringToFront')
        await call('Runtime.evaluate', {'expression': """
          if (!document.querySelector('[data-testid="settings-page"]')) {
            document.querySelector('[data-testid="task-settings-button"]')?.click();
          }
        """, 'awaitPromise': True})
        await asyncio.sleep(0.4)
        await call('Runtime.evaluate', {'expression': """
          document.querySelector('[data-testid="settings-section-nav-modelProvider"]')?.click();
        """, 'awaitPromise': True})
        await asyncio.sleep(args.wait_seconds)
        result = await call('Runtime.evaluate', {'expression': PROBE, 'returnByValue': True})
        data = result.get('result', {}).get('value')
        if data is None:
            raise SystemExit('measurement probe returned no object')
        if args.screenshot:
            shot = await call('Page.captureScreenshot', {'format': 'png', 'fromSurface': True})
            shot_path = Path(args.screenshot)
            shot_path.parent.mkdir(parents=True, exist_ok=True)
            shot_path.write_bytes(base64.b64decode(shot['data']))
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + '\n')
    print(str(out))


def main():
    asyncio.run(main_async())


if __name__ == '__main__':
    main()
