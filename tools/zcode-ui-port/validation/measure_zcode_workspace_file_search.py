#!/usr/bin/env python3
"""Capture/measure the real ZCode Workspace File Search reference through CDP.

Upstream currently keeps this section hidden in settingsNavigation.ts. For a
measurement run this script can temporarily remove only that hidden-marker line
and restores the byte-exact source before exiting; the ZCode app and component
under measurement remain the real upstream implementation.
"""
import argparse
import asyncio
import base64
import json
from pathlib import Path
import urllib.request

import websockets

HIDDEN_FILE = 'packages/ui/src/lib/settingsNavigation.ts'
HIDDEN_LINE = '  "workspaceFileSearch",\n]);'
TEMP_LINE = '  // ASTRACODE_MEASUREMENT_TEMP_UNHIDE_WORKSPACE_FILE_SEARCH\n]);'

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
      display: cs.display, gap: cs.gap,
      text: (el.innerText || el.value || '').trim().slice(0, 180),
    };
  };
  const editor = document.querySelector('[data-testid="workspace-file-search-ignore-editor"]');
  const inner = editor?.parentElement;
  const card = inner?.parentElement?.parentElement;
  const root = card?.parentElement;
  const save = document.querySelector('[data-testid="workspace-file-search-ignore-save"]');
  const resync = document.querySelector('[data-testid="workspace-file-search-ignore-resync"]');
  const restore = document.querySelector('[data-testid="workspace-file-search-ignore-restore-defaults"]');
  const reveal = document.querySelector('[data-testid="workspace-file-search-ignore-reveal"]');
  const svgRect = (button) => {
    const svg = button?.querySelector('svg');
    return svg ? rectOf(svg) : null;
  };
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    root: rectOf(root),
    description: rectOf(root?.firstElementChild),
    card: rectOf(card),
    inner: rectOf(inner),
    hint: rectOf(inner?.firstElementChild),
    editor: rectOf(editor),
    editorLineCount: (editor?.value || '').split('\n').length,
    actions: rectOf(save?.parentElement),
    save: rectOf(save), saveIcon: svgRect(save),
    resync: rectOf(resync), resyncIcon: svgRect(resync),
    restore: rectOf(restore), restoreIcon: svgRect(restore),
    reveal: rectOf(reveal), revealIcon: svgRect(reveal),
    navItem: rectOf(document.querySelector('[data-settings-section-nav="workspaceFileSearch"]')),
    contentColumn: rectOf(document.querySelector('.max-w-4xl')),
  };
})()
"""


def patch_reference(checkout, enable):
    path = Path(checkout) / HIDDEN_FILE
    text = path.read_text()
    if enable:
        if TEMP_LINE in text:
            return False
        if HIDDEN_LINE not in text:
            raise RuntimeError('upstream hidden workspaceFileSearch marker not found')
        path.write_text(text.replace(HIDDEN_LINE, TEMP_LINE, 1))
        return True
    if TEMP_LINE in text:
        path.write_text(text.replace(TEMP_LINE, HIDDEN_LINE, 1))
    return True


async def measure_async(args):
    patched = False
    if args.zcode_checkout:
        patched = patch_reference(args.zcode_checkout, True)
    try:
        with urllib.request.urlopen(args.cdp.rstrip('/') + '/json/list') as response:
            targets = json.load(response)
        page = next((item for item in targets if item.get('type') == 'page' and args.url_substring in item.get('url', '')), None)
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
            async def eval_value(expression):
                result = await call('Runtime.evaluate', {'expression': expression, 'returnByValue': True, 'awaitPromise': True})
                return result.get('result', {}).get('value')
            async def wait_for(expression, timeout=6.0):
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

            await call('Page.enable')
            await call('Runtime.enable')
            await call('Emulation.setDeviceMetricsOverride', {'width': args.width, 'height': args.height, 'deviceScaleFactor': 1, 'mobile': False})
            await call('Page.bringToFront')
            await asyncio.sleep(1.0)
            await click_exact_button('Use API key')
            await wait_for("""!!Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === 'Skip for now')""", 3.0)
            await click_exact_button('Skip for now')
            await wait_for("""!!document.querySelector('[data-testid="task-settings-button"]') || !!document.querySelector('[data-testid="settings-page"]')""", 8.0)
            await eval_value("""if (!document.querySelector('[data-testid="settings-page"]')) document.querySelector('[data-testid="task-settings-button"]')?.click(); true""")
            if not await wait_for("""!!document.querySelector('[data-settings-section-nav="workspaceFileSearch"]')""", 6.0):
                raise SystemExit('workspaceFileSearch reference nav unavailable')
            await eval_value("""document.querySelector('[data-settings-section-nav="workspaceFileSearch"]')?.click(); true""")
            if not await wait_for("""!!document.querySelector('[data-testid="workspace-file-search-ignore-editor"]')""", 5.0):
                raise SystemExit('workspace file search editor unavailable')
            await asyncio.sleep(args.wait_seconds)
            async def capture(path):
                data = await eval_value(PROBE)
                shot = await call('Page.captureScreenshot', {'format': 'png', 'fromSurface': True})
                Path(path).parent.mkdir(parents=True, exist_ok=True)
                Path(path).write_bytes(base64.b64decode(shot['data']))
                return data
            top = await capture(args.top_screenshot)
            scroll_top = await eval_value("""(() => {
              const main = Array.from(document.querySelectorAll('main')).find((el) => el.scrollHeight > el.clientHeight);
              if (!main) return -1;
              main.scrollTop = main.scrollHeight;
              return main.scrollTop;
            })()""")
            await asyncio.sleep(0.5)
            bottom = await capture(args.bottom_screenshot)
            result = {'top': top, 'bottom': bottom, 'scrollTop': scroll_top, 'temporaryReferenceUnhide': patched}
            out = Path(args.out_json)
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(json.dumps(result, indent=2) + '\n')
            print(str(out))
    finally:
        if args.zcode_checkout:
            patch_reference(args.zcode_checkout, False)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('out_json')
    parser.add_argument('top_screenshot')
    parser.add_argument('bottom_screenshot')
    parser.add_argument('--cdp', default='http://localhost:9229')
    parser.add_argument('--url-substring', default='localhost:5174')
    parser.add_argument('--zcode-checkout', default='/home/ubuntu/repos/zcode')
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--height', type=int, default=800)
    parser.add_argument('--wait-seconds', type=float, default=0.8)
    asyncio.run(measure_async(parser.parse_args()))


if __name__ == '__main__':
    main()
