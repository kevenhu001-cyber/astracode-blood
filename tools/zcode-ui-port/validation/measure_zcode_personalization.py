#!/usr/bin/env python3
"""Measure the real ZCode Personalization settings page through Chrome CDP.

ZCode is used only as the upstream visual/layout reference harness. It is not
part of the AstraCode runtime.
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
      fontSize: cs.fontSize, fontWeight: cs.fontWeight, lineHeight: cs.lineHeight,
      paddingLeft: cs.paddingLeft, paddingRight: cs.paddingRight,
      paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom,
      display: cs.display, gap: cs.gap, justifyContent: cs.justifyContent,
      alignItems: cs.alignItems, opacity: cs.opacity,
      disabled: el.disabled === true,
      tag: el.tagName.toLowerCase(), testid: el.getAttribute('data-testid'),
      text: (el.innerText || el.value || el.placeholder || '').trim().slice(0, 180),
    };
  };
  const editor = document.querySelector('[data-testid="settings-personalization-editor"]');
  const root = editor?.closest('.space-y-4');
  const children = root ? Array.from(root.children).filter((el) => el instanceof HTMLElement) : [];
  const description = root?.querySelector(':scope > p');
  const countRow = editor?.parentElement === root ? editor.nextElementSibling : null;
  const countText = countRow?.lastElementChild;
  const actions = countRow?.nextElementSibling;
  const actionButtons = actions?.querySelector(':scope > div');
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    root: rectOf(root),
    rootChildCount: children.length,
    description: rectOf(description),
    editor: rectOf(editor),
    countRow: rectOf(countRow),
    countText: rectOf(countText),
    actions: rectOf(actions),
    actionButtons: rectOf(actionButtons),
    save: rectOf(document.querySelector('[data-testid="settings-personalization-save"]')),
    cancel: rectOf(document.querySelector('[data-testid="settings-personalization-cancel"]')),
    unsaved: rectOf(actionButtons?.querySelector('span')),
    navItem: rectOf(document.querySelector('[data-settings-section-nav="personalization"]')),
    contentColumn: rectOf(document.querySelector('.max-w-4xl')),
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
    parser.add_argument("--wait-seconds", type=float, default=1.0)
    parser.add_argument("--dirty", action="store_true")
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
        async def eval_value(expression):
            result = await call('Runtime.evaluate', {'expression': expression, 'returnByValue': True, 'awaitPromise': True})
            return result.get('result', {}).get('value')

        async def wait_for(expression, timeout=5.0):
            deadline = asyncio.get_running_loop().time() + timeout
            while asyncio.get_running_loop().time() < deadline:
                if await eval_value(expression):
                    return True
                await asyncio.sleep(0.2)
            return False

        async def click_exact_button(label):
            return await eval_value("""(() => {
              const button = Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === %s);
              if (!button) return false;
              button.click();
              return true;
            })()""" % json.dumps(label))

        await click_exact_button('Use API key')
        await wait_for("""!!Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === 'Skip for now')""", 4.0)
        await click_exact_button('Skip for now')
        await wait_for("""!!document.querySelector('[data-testid="task-settings-button"]') || !!document.querySelector('[data-testid="settings-page"]')""", 8.0)
        await eval_value("""
          if (!document.querySelector('[data-testid="settings-page"]')) {
            document.querySelector('[data-testid="task-settings-button"]')?.click();
          }
        """)
        await wait_for("""!!document.querySelector('[data-testid="settings-page"]')""", 4.0)
        await eval_value("""
          document.querySelector('[data-settings-section-nav="personalization"]')?.click();
        """)
        await wait_for("""!!document.querySelector('[data-testid="settings-personalization-editor"]')""", 4.0)
        await asyncio.sleep(args.wait_seconds)
        if args.dirty:
            await call('Runtime.evaluate', {'expression': """
              (() => {
                const el = document.querySelector('[data-testid="settings-personalization-editor"]');
                if (!el) return false;
                const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
                setter.call(el, 'alpha instructions\\nbeta instructions');
                el.dispatchEvent(new Event('input', { bubbles: true }));
                return true;
              })()
            """, 'awaitPromise': True})
            await asyncio.sleep(3.0)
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
