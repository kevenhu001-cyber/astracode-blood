#!/usr/bin/env python3
"""Measure the real ZCode MCP settings reference through desktop CDP.

The live ZCode desktop app is only a measurement oracle. AstraCode's final UI
remains native Blood and does not embed Chromium/Electron/WebView.
"""
import argparse
import asyncio
import base64
import json
from pathlib import Path
import urllib.request

import websockets

RECT_HELPERS = r"""
const rect = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom,
    tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '',
    text: (el.innerText || el.value || el.placeholder || '').trim().slice(0, 180),
    fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontWeight: cs.fontWeight,
    color: cs.color, backgroundColor: cs.backgroundColor, borderColor: cs.borderColor,
    padding: cs.padding, gap: cs.gap, display: cs.display, borderRadius: cs.borderRadius,
    marginTop: cs.marginTop, marginBottom: cs.marginBottom,
  };
};
const exact = (txt, tag = '') => Array.from(document.querySelectorAll(tag || 'body *')).find((el) => (el.innerText || '').trim() === txt);
"""

LIST_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const buttons = Array.from(document.querySelectorAll('button'));
  const scope = buttons.find((b) => (b.innerText || '').includes('This computer'));
  const search = document.querySelector('input[placeholder="Search MCP servers…"]');
  const cards = Array.from(document.querySelectorAll('div')).filter((el) => typeof el.className === 'string' && el.className.includes('grid-cols-[auto_minmax(0,1fr)_auto]'));
  const card = cards.find((el) => (el.innerText || '').includes('measure-http')) || cards[0];
  const h3s = Array.from(document.querySelectorAll('h3'));
  const installed = h3s.find((h) => (h.innerText || '').includes('Installed'));
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    heading: rect(exact('MCP Servers', 'h2') || exact('MCP Servers', 'h1')),
    scope: rect(scope), search: rect(search), installed: rect(installed),
    refresh: rect(buttons.find((b) => b.querySelector('svg.lucide-refresh-ccw'))),
    newButton: rect(document.querySelector('[data-settings-create-action="settings.mcp.create.open"]')),
    more: rect(buttons.find((b) => b.querySelector('svg.lucide-ellipsis'))),
    card: rect(card), cardChildren: card ? Array.from(card.children).map(rect) : [],
    switch: rect(card?.querySelector('button[role="switch"]')),
    icon: rect(card?.querySelector('svg')),
    title: rect(Array.from(card?.querySelectorAll('span') ?? []).find((el) => (el.innerText || '').includes('measure-http'))),
    desc: rect(card?.querySelector('div.mt-1')),
    content: rect(document.querySelector('.max-w-4xl')),
    navItem: rect(document.querySelector('[data-settings-section-nav="mcp"]')),
    allCards: cards.map(rect),
    sections: Array.from(document.querySelectorAll('section')).filter((sec) => sec.querySelector(':scope > h3')).map((sec) => ({
      header: rect(sec.querySelector(':scope > h3')),
      list: rect(sec.querySelector(':scope > .overflow-hidden.rounded-xl.bg-surface')),
      rows: Array.from(sec.querySelectorAll('div')).filter((el) => typeof el.className === 'string' && el.className.includes('grid-cols-[auto_minmax(0,1fr)_auto]')).map((row) => ({
        row: rect(row),
        iconBox: rect(row.children[0]),
        iconImage: rect(row.children[0]?.querySelector('img')),
        iconSvg: rect(row.children[0]?.querySelector('svg')),
        title: rect(row.querySelector('span.truncate')),
        hint: rect(Array.from(row.querySelectorAll('span')).find((el) => el !== row.querySelector('span.truncate') && (el.innerText || '').includes('['))),
        description: rect(row.querySelector('p')),
        actions: rect(row.children[2]),
      })),
    })),
  };
})()
;})()"""

FORM_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const saveButton = document.querySelector('[data-testid="mcp-form-save-button"]');
  const form = saveButton?.closest('div.rounded-xl.border');
  const labelNamed = (name) => Array.from(form?.querySelectorAll('label') ?? []).find((el) => (el.innerText || '').trim() === name);
  const fieldFor = (name) => labelNamed(name)?.parentElement;
  const controlFor = (name) => fieldFor(name)?.querySelector('input,textarea,button');
  const buttons = Array.from(form?.querySelectorAll('button') ?? []);
  const scope = buttons.find((b) => (b.innerText || '').includes('This computer'));
  const cancel = buttons.find((b) => (b.innerText || '').trim() === 'Cancel');
  const envToggle = buttons.find((b) => (b.innerText || '').includes('Environment variables'));
  const shareLabel = Array.from(form?.querySelectorAll('label') ?? []).find((el) => (el.innerText || '').includes('Share process across sessions'));
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    heading: rect(exact('New MCP server', 'h3') || exact('New MCP server', 'h2') || exact('Edit MCP server', 'h3') || exact('Edit MCP server', 'h2')),
    headingBlock: rect(form?.previousElementSibling),
    form: rect(form),
    inner: rect(form?.firstElementChild),
    topRow: rect(form?.firstElementChild?.firstElementChild),
    nameField: rect(fieldFor('Name')), nameInput: rect(controlFor('Name')),
    typeField: rect(fieldFor('Type')), typeTrigger: rect(controlFor('Type')),
    timeoutField: rect(fieldFor('Timeout MS')), timeoutInput: rect(controlFor('Timeout MS')),
    protocolField: rect(fieldFor('Protocol version')), protocolTrigger: rect(controlFor('Protocol version')),
    shareRow: rect(shareLabel?.parentElement), shareLabel: rect(shareLabel), shareSwitch: rect(shareLabel?.querySelector('button[role="switch"]')),
    commandField: rect(fieldFor('Command')), commandInput: rect(controlFor('Command')),
    argsField: rect(fieldFor('Arguments (space separated)')), argsInput: rect(controlFor('Arguments (space separated)')),
    scope: rect(scope), envToggle: rect(envToggle), actions: rect(form?.lastElementChild), save: rect(saveButton), cancel: rect(cancel),
    labels: Array.from(form?.querySelectorAll('label') ?? []).map(rect),
    content: rect(document.querySelector('.max-w-4xl')),
  };
})()
;})()"""


DELETE_DIALOG_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const overlay = document.querySelector('[data-slot="dialog-overlay"]');
  const content = document.querySelector('[data-slot="dialog-content"]');
  if (!overlay || !content) return { open: false };
  const header = content.querySelector('[data-slot="dialog-header"]');
  const title = content.querySelector('[data-slot="dialog-title"]');
  const description = content.querySelector('[data-slot="dialog-description"]');
  const footer = content.querySelector('[data-slot="dialog-footer"]');
  const buttons = Array.from(content.querySelectorAll('button'));
  const cancel = buttons.find((b) => (b.innerText || '').includes('Cancel'));
  const confirm = buttons.find((b) => (b.innerText || '').trim() === 'Delete');
  return {
    open: true,
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    overlay: rect(overlay),
    content: rect(content),
    header: rect(header),
    title: rect(title),
    description: rect(description),
    footer: rect(footer),
    cancel: rect(cancel),
    confirm: rect(confirm),
    cancelText: rect(cancel?.querySelector('span')),
    cancelHint: rect(cancel?.querySelectorAll('span')?.[1]),
    confirmText: rect(confirm?.querySelector('span')),
  };
})()
;})()"""

SCOPE_MENU_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const content = document.querySelector('[data-slot="dropdown-menu-content"]');
  if (!content) return { open: false };
  const userItems = Array.from(document.querySelectorAll('[data-plugin-scope-key="user"]'));
  const userItem = userItems.find((el) => (el.innerText || '').trim() === 'User');
  return {
    open: true,
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    trigger: rect(document.querySelector('[data-plugin-scope-trigger]')),
    menu: rect(content),
    label: rect(content.querySelector('[data-scope-device-heading="true"]')),
    userItem: rect(userItem),
    projectsTrigger: rect(content.querySelector('[data-scope-projects-trigger="true"]')),
    submenu: rect(document.querySelector('[data-slot="dropdown-menu-sub-content"]')),
  };
})()
;})()"""


async def measure_async(args):
    with urllib.request.urlopen(args.cdp.rstrip('/') + '/json/list') as response:
        targets = json.load(response)
    page = next((item for item in targets if item.get('type') == 'page' and args.url_substring in item.get('url', '')), None)
    if page is None:
        raise SystemExit(f'no CDP page containing {args.url_substring!r}')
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
        async def wait_for(expression, timeout=8.0):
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
        await call('Page.reload', {'ignoreCache': False})
        await asyncio.sleep(2.0)
        await call('Emulation.setDeviceMetricsOverride', {'width': args.width, 'height': args.height, 'deviceScaleFactor': 1, 'mobile': False})
        await call('Page.bringToFront')
        await asyncio.sleep(0.7)
        if await wait_for("""!!Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === 'Use API key')""", 10.0):
            await click_exact_button('Use API key')
        await wait_for("""!!Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === 'Skip for now')""", 8.0)
        await click_exact_button('Skip for now')
        await wait_for("""!!document.querySelector('[data-testid="task-settings-button"]') || !!document.querySelector('[data-testid="settings-page"]')""", 8.0)
        # A restored command palette can remain mounted/open after login. Escape is harmless otherwise.
        await call('Input.dispatchKeyEvent', {'type': 'keyDown', 'key': 'Escape', 'code': 'Escape', 'windowsVirtualKeyCode': 27})
        await call('Input.dispatchKeyEvent', {'type': 'keyUp', 'key': 'Escape', 'code': 'Escape', 'windowsVirtualKeyCode': 27})
        await asyncio.sleep(0.25)
        await eval_value("""if (!document.querySelector('[data-testid="settings-page"]')) document.querySelector('[data-testid="task-settings-button"]')?.click(); true""")
        if not await wait_for("""!!document.querySelector('[data-settings-section-nav="mcp"]')""", 6.0):
            raise SystemExit('mcp reference nav unavailable')
        await eval_value("""document.querySelector('[data-settings-section-nav="mcp"]')?.click(); true""")
        if not await wait_for("""!!document.querySelector('input[placeholder="Search MCP servers…"]')""", 5.0):
            raise SystemExit('mcp reference search unavailable')
        await asyncio.sleep(args.wait_seconds)
        if args.mode == 'list':
            await eval_value("""document.querySelector('[data-testid="mcp-settings-refresh"]')?.click(); true""")
            await wait_for("""!!document.querySelector('[data-mcp-status="connected"]')""", 8.0)
            await asyncio.sleep(0.35)
        if args.mode in ('form', 'form-scope-menu'):
            clicked = await eval_value("""(() => {
              const button = document.querySelector('[data-settings-create-action="settings.mcp.create.open"]') || Array.from(document.querySelectorAll('button')).filter((b) => (b.innerText || '').includes('New MCP server')).at(-1);
              if (!button) return false;
              button.click();
              return true;
            })()""")
            if not clicked:
                raise SystemExit('mcp reference New button unavailable')
            if not await wait_for("""!!document.querySelector('[data-testid="mcp-form-save-button"]')""", 5.0):
                raise SystemExit('mcp reference form unavailable')
            await asyncio.sleep(0.4)
        if args.mode == 'delete-dialog':
            clicked = await eval_value("""(() => {
              const row = Array.from(document.querySelectorAll('div.grid.cursor-default')).find((el) => (el.innerText || '').includes('/measure-http'));
              if (!row) return false;
              row.click();
              return true;
            })()""")
            if not clicked:
                raise SystemExit('mcp reference measure-http row unavailable')
            if not await wait_for("""!!document.querySelector('[data-testid="mcp-form-save-button"]')""", 5.0):
                raise SystemExit('mcp reference edit form unavailable')
            await asyncio.sleep(0.35)
            clicked = await eval_value("""(() => {
              const button = Array.from(document.querySelectorAll('[data-testid="mcp-form-save-button"]')?.closest('div.rounded-xl.border')?.querySelectorAll('button') ?? []).find((b) => (b.innerText || '').trim() === 'Delete');
              if (!button) return false;
              button.click();
              return true;
            })()""")
            if not clicked:
                raise SystemExit('mcp reference delete link unavailable')
            if not await wait_for("""!!document.querySelector('[data-slot=dialog-content]')""", 5.0):
                raise SystemExit('mcp reference delete confirmation unavailable')
            await asyncio.sleep(0.35)
        if args.mode in ('scope-menu', 'form-scope-menu'):
            pos = await eval_value("""(() => {
              const el = document.querySelector('[data-plugin-scope-trigger]');
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            if pos is None:
                raise SystemExit('mcp reference scope trigger unavailable')
            for event_type in ['mouseMoved', 'mousePressed', 'mouseReleased']:
                params = {'type': event_type, 'x': pos['x'], 'y': pos['y'], 'button': 'left', 'clickCount': 1}
                if event_type == 'mouseMoved':
                    params.pop('clickCount')
                await call('Input.dispatchMouseEvent', params)
                await asyncio.sleep(0.08)
            if not await wait_for("""!!document.querySelector('[data-slot="dropdown-menu-content"]')""", 4.0):
                raise SystemExit('mcp reference scope menu unavailable')
            await asyncio.sleep(0.4)
        probe = FORM_PROBE if args.mode == 'form' else DELETE_DIALOG_PROBE if args.mode == 'delete-dialog' else SCOPE_MENU_PROBE if args.mode in ('scope-menu', 'form-scope-menu') else LIST_PROBE
        data = await eval_value(probe)
        if data is None:
            raise SystemExit('measurement probe returned no object')
        try:
            await eval_value("(() => { try { reactScan({ enabled: false, showToolbar: false, animationSpeed: 'off' }); } catch (_) {} return true; })()")
            await asyncio.sleep(0.15)
        except Exception:
            pass
        try:
            await call('Overlay.hideHighlight')
            await call('Overlay.disable')
        except Exception:
            pass
        shot = await call('Page.captureScreenshot', {'format': 'png', 'fromSurface': True})
        shot_path = Path(args.screenshot)
        shot_path.parent.mkdir(parents=True, exist_ok=True)
        shot_path.write_bytes(base64.b64decode(shot['data']))
    out = Path(args.out_json)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + '\n')
    print(str(out))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('out_json')
    parser.add_argument('screenshot')
    parser.add_argument('--mode', choices=['list', 'form', 'scope-menu', 'form-scope-menu', 'delete-dialog'], default='list')
    parser.add_argument('--cdp', default='http://localhost:9229')
    parser.add_argument('--url-substring', default='localhost:5174')
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--height', type=int, default=800)
    parser.add_argument('--wait-seconds', type=float, default=0.8)
    asyncio.run(measure_async(parser.parse_args()))


if __name__ == '__main__':
    main()
