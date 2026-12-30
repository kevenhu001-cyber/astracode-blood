#!/usr/bin/env python3
"""Measure the real ZCode Skills settings reference through desktop CDP.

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
  const search = document.querySelector('input[placeholder="Search skills..."]');
  const cards = Array.from(document.querySelectorAll('div')).filter((el) => typeof el.className === 'string' && el.className.includes('grid-cols-[auto_minmax(0,1fr)_auto]'));
  const card = cards.find((el) => (el.innerText || '').includes('review-helper')) || cards[0];
  const h3s = Array.from(document.querySelectorAll('h3'));
  const installed = h3s.find((h) => (h.innerText || '').includes('Installed'));
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    heading: rect(exact('Skills', 'h2') || exact('Skills', 'h1')),
    scope: rect(scope), search: rect(search), installed: rect(installed),
    refresh: rect(buttons.find((b) => b.querySelector('svg.lucide-refresh-ccw'))),
    newButton: rect(buttons.find((b) => (b.innerText || '').trim() === 'New')),
    importButton: rect(buttons.find((b) => b.querySelector('svg.lucide-import'))),
    more: rect(buttons.find((b) => b.querySelector('svg.lucide-ellipsis'))),
    card: rect(card), cardChildren: card ? Array.from(card.children).map(rect) : [],
    clickable: rect(card?.querySelector('[role="button"]')),
    switch: rect(card?.querySelector('button[role="switch"]')),
    deleteButton: rect(Array.from(card?.querySelectorAll('button') ?? []).find((b) => b.querySelector('svg.lucide-trash-2'))),
    icon: rect(card?.querySelector('svg.lucide-wand-sparkles') || card?.querySelector('svg')),
    title: rect(Array.from(card?.querySelectorAll('span') ?? []).find((el) => (el.innerText || '').includes('review-helper'))),
    desc: rect(Array.from(card?.querySelectorAll('div') ?? []).find((el) => (el.innerText || '').trim() === 'Measure skill visuals')),
    content: rect(document.querySelector('.max-w-4xl')),
    navItem: rect(document.querySelector('[data-settings-section-nav="skill"]')),
    allCards: cards.map(rect),
    sections: Array.from(document.querySelectorAll('section')).filter((sec) => sec.querySelector(':scope > h3, :scope > [data-skills-plugin-direct-actions] h3')).map((sec) => ({
      header: rect(sec.querySelector('h3')),
      list: rect(sec.querySelector('.overflow-hidden.rounded-xl.bg-surface')),
      rows: Array.from(sec.querySelectorAll('div')).filter((el) => typeof el.className === 'string' && el.className.includes('grid-cols-[auto_minmax(0,1fr)_auto]')).map((row) => ({
        row: rect(row),
        iconBox: rect(row.children[0]),
        iconImage: rect(row.children[0]?.querySelector('img')),
        iconSvg: rect(row.children[0]?.querySelector('svg')),
        clickable: rect(row.querySelector('[role="button"]')),
        title: rect(row.querySelector('span.truncate')),
        description: rect(Array.from(row.querySelectorAll('div')).find((el) => typeof el.className === 'string' && el.className.includes('mt-0.5'))),
        actions: rect(row.children[2]),
      })),
    })),
  };
})()
;})()"""

DETAIL_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const overlay = document.querySelector('[data-slot="dialog-overlay"]');
  const content = document.querySelector('[data-slot="dialog-content"]');
  if (!overlay || !content) return { open: false };
  const header = content.querySelector('[data-slot="dialog-header"]');
  const title = content.querySelector('[data-slot="dialog-title"]');
  const close = Array.from(content.querySelectorAll('button')).find((b) => b.querySelector('svg.lucide-x'));
  const labels = Array.from(content.querySelectorAll('div')).filter((el) => ['Description','Scope','Status','File path'].includes((el.innerText || '').trim()));
  const pathButton = Array.from(content.querySelectorAll('button')).find((b) => (b.innerText || '').includes('/SKILL.md'));
  const body = Array.from(content.querySelectorAll('div')).find((el) => typeof el.className === 'string' && el.className.includes('overflow-auto') && el.className.includes('px-4'));
  const grid = Array.from(content.querySelectorAll('div')).find((el) => typeof el.className === 'string' && el.className.includes('grid-cols-2'));
  return {
    open: true,
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    overlay: rect(overlay), content: rect(content), header: rect(header), title: rect(title), close: rect(close),
    body: rect(body), grid: rect(grid), pathButton: rect(pathButton),
    labels: labels.map(rect),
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
    overlay: rect(overlay), content: rect(content), header: rect(header), title: rect(title),
    description: rect(description), footer: rect(footer), cancel: rect(cancel), confirm: rect(confirm),
    cancelText: rect(cancel?.querySelector('span')), cancelHint: rect(cancel?.querySelectorAll('span')?.[1]), confirmText: rect(confirm?.querySelector('span')),
  };
})()
;})()"""


EMPTY_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const title = exact('No skills installed', 'div');
  let panel = title;
  while (panel && !(typeof panel.className === 'string' && panel.className.includes('rounded-xl') && panel.className.includes('border-dashed'))) panel = panel.parentElement;
  const description = exact('Create a skill or import one from an external agent.', 'div');
  const buttons = Array.from(panel?.querySelectorAll('button') ?? []);
  const newButton = buttons.find((b) => (b.innerText || '').trim() === 'New skill');
  const importButton = buttons.find((b) => (b.innerText || '').trim() === 'Import');
  const actions = newButton?.parentElement;
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    panel: rect(panel), title: rect(title), description: rect(description), actions: rect(actions),
    newButton: rect(newButton), importButton: rect(importButton),
    newIcon: rect(newButton?.querySelector('svg')), importIcon: rect(importButton?.querySelector('svg')),
  };
})()
;})()"""

IMPORT_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const overlay = document.querySelector('[data-slot="dialog-overlay"]');
  const content = document.querySelector('[data-slot="dialog-content"]');
  if (!overlay || !content) return { open: false };
  const header = content.querySelector('[data-slot="dialog-header"]');
  const title = content.querySelector('[data-slot="dialog-title"]');
  const browser = Array.from(content.querySelectorAll('div')).find((el) => typeof el.className === 'string' && el.className.includes('rounded-xl') && el.className.includes('bg-card'));
  const scroll = browser?.firstElementChild;
  const textOf = (el) => (el?.innerText || '').trim();
  const sourceRow = Array.from(content.querySelectorAll('div')).find((el) => typeof el.className === 'string' && el.className.includes('px-2') && el.className.includes('py-2') && textOf(el).includes('Claude Code') && textOf(el).includes('.claude'));
  const sourceMainButton = Array.from(sourceRow?.querySelectorAll('button') ?? []).find((el) => textOf(el).includes('Claude Code'));
  const sourceChevronButton = Array.from(sourceRow?.querySelectorAll('button') ?? []).find((el) => el.querySelector('svg.lucide-chevron-right, svg.lucide-chevron-down'));
  const sourceCheckboxButton = sourceRow?.querySelector('button');
  const summaryText = Array.from(content.querySelectorAll('div,span,p')).reverse().find((el) => textOf(el).startsWith('Found ') && textOf(el).includes('importable skills'));
  const itemButton = Array.from(content.querySelectorAll('button')).find((el) => textOf(el).includes('zvisual-import'));
  const selectAll = Array.from(content.querySelectorAll('button')).find((el) => textOf(el).includes('Select all') || textOf(el).includes('Clear all'));
  const buttons = Array.from(content.querySelectorAll('button'));
  const importButton = buttons.find((el) => textOf(el).includes('Import to'));
  const modeTrigger = buttons.find((el) => textOf(el) === 'Symlink' || textOf(el) === 'Copy');
  const sourceScopeTrigger = buttons.find((el) => textOf(el) === 'Global' || textOf(el) === 'Project');
  const closeButton = buttons.find((el) => el.querySelector('svg.lucide-x'));
  const targetMenuButton = importButton?.nextElementSibling;
  const footer = importButton?.parentElement?.parentElement;
  return {
    open: true,
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    overlay: rect(overlay), content: rect(content), header: rect(header), title: rect(title),
    browser: rect(browser), scroll: rect(scroll), sourceRow: rect(sourceRow), sourceMainButton: rect(sourceMainButton), sourceChevronButton: rect(sourceChevronButton), sourceCheckboxButton: rect(sourceCheckboxButton), sourceCheckboxBox: rect(sourceCheckboxButton?.querySelector('span')), selectAllCheckboxBox: rect(selectAll?.querySelector('span')), summaryText: rect(summaryText), itemButton: rect(itemButton), itemName: rect(itemButton?.querySelector('span span')), itemBadge: rect(itemButton?.querySelector('[data-slot=badge]')),
    selectAll: rect(selectAll), modeTrigger: rect(modeTrigger), sourceScopeTrigger: rect(sourceScopeTrigger), closeButton: rect(closeButton), importButton: rect(importButton), targetMenuButton: rect(targetMenuButton), footer: rect(footer),
    sourceText: textOf(sourceRow), itemText: textOf(itemButton), footerText: textOf(footer),
  };
})()
;})()"""

IMPORT_MENU_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const selectContent = document.querySelector('[data-slot="select-content"]');
  const dropdownContent = document.querySelector('[data-slot="dropdown-menu-content"]');
  const content = selectContent || dropdownContent;
  if (!content) return { open: false };
  const items = Array.from(content.querySelectorAll('[data-slot="select-item"], [data-slot="dropdown-menu-item"]'));
  return {
    open: true,
    kind: selectContent ? 'select' : 'dropdown',
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    menu: rect(content), viewportBox: rect(content.querySelector('[data-radix-select-viewport]') || content.firstElementChild),
    items: items.map(rect),
  };
})()
;})()"""

FORM_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const form = document.querySelector('form.rounded-xl.border');
  const inputs = Array.from(form?.querySelectorAll('input') ?? []);
  const textarea = form?.querySelector('textarea');
  const buttons = Array.from(form?.querySelectorAll('button') ?? []);
  const scope = buttons.find((b) => (b.innerText || '').includes('This computer'));
  const save = buttons.find((b) => (b.innerText || '').trim() === 'Save');
  const cancel = buttons.find((b) => (b.innerText || '').trim() === 'Cancel');
  return {
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    heading: rect(exact('New command', 'h3') || exact('Edit command', 'h3')),
    headingBlock: rect(form?.previousElementSibling),
    form: rect(form),
    topRow: rect(form?.firstElementChild),
    nameInput: rect(inputs[0]), descInput: rect(inputs[1]), hintInput: rect(inputs[2]), textarea: rect(textarea),
    scope: rect(scope), save: rect(save), cancel: rect(cancel),
    labels: Array.from(form?.querySelectorAll('label') ?? []).map(rect),
    actions: rect(form?.lastElementChild),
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

ACTIONS_MENU_PROBE = "(() => {\n" + RECT_HELPERS + r"""
return (() => {
  const content = document.querySelector('[data-slot="dropdown-menu-content"]');
  if (!content) return { open: false };
  const item = content.querySelector('[data-slot="dropdown-menu-item"]');
  const buttons = Array.from(document.querySelectorAll('button'));
  const trigger = buttons.find((b) => b.querySelector('svg.lucide-ellipsis'));
  return {
    open: true,
    viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    trigger: rect(trigger), menu: rect(content), item: rect(item),
    icon: rect(item?.querySelector('svg')), text: rect(item?.querySelector('span') || item),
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
        if not await wait_for("""!!document.querySelector('[data-settings-section-nav="skill"]')""", 6.0):
            raise SystemExit('skills reference nav unavailable')
        await eval_value("""document.querySelector('[data-settings-section-nav="skill"]')?.click(); true""")
        if not await wait_for("""!!document.querySelector('input[placeholder="Search skills..."]')""", 5.0):
            raise SystemExit('skills reference search unavailable')
        await asyncio.sleep(args.wait_seconds)
        if args.mode == 'detail':
            clicked = await eval_value("""(() => {
              const row = Array.from(document.querySelectorAll('div.grid')).find((el) => (el.innerText || '').includes('review-helper'));
              const target = row?.querySelector('[role="button"]');
              if (!target) return false;
              target.click();
              return true;
            })()""")
            if not clicked:
                raise SystemExit('skills reference review-helper row unavailable')
            if not await wait_for("""!!document.querySelector('[data-slot=dialog-content]')""", 5.0):
                raise SystemExit('skills reference detail dialog unavailable')
            await asyncio.sleep(0.4)
        if args.mode == 'delete-dialog':
            clicked = await eval_value("""(() => {
              const row = Array.from(document.querySelectorAll('div.grid')).find((el) => (el.innerText || '').includes('review-helper'));
              const target = Array.from(row?.querySelectorAll('button') ?? []).find((b) => b.querySelector('svg.lucide-trash-2'));
              if (!target) return false;
              target.click();
              return true;
            })()""")
            if not clicked:
                raise SystemExit('skills reference delete button unavailable')
            if not await wait_for("""!!document.querySelector('[data-slot=dialog-content]')""", 5.0):
                raise SystemExit('skills reference delete confirmation unavailable')
            await asyncio.sleep(0.4)
        if args.mode == 'actions-menu':
            pos = await eval_value("""(() => {
              const more = Array.from(document.querySelectorAll('button')).find((b) => b.querySelector('svg.lucide-ellipsis'));
              if (!more) return null;
              const r = more.getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            if pos is None:
                raise SystemExit('skills reference more button unavailable')
            for event_type in ['mouseMoved', 'mousePressed', 'mouseReleased']:
                params = {'type': event_type, 'x': pos['x'], 'y': pos['y'], 'button': 'left', 'clickCount': 1}
                if event_type == 'mouseMoved':
                    params.pop('clickCount')
                await call('Input.dispatchMouseEvent', params)
                await asyncio.sleep(0.08)
            if not await wait_for("""!!document.querySelector('[data-slot="dropdown-menu-content"] [data-settings-import-action]')""", 4.0):
                raise SystemExit('skills reference actions menu unavailable')
            await asyncio.sleep(0.4)
        if args.mode in ('import-dialog', 'import-expanded', 'import-scope-menu', 'import-mode-menu', 'import-target-menu'):
            pos = await eval_value("""(() => {
              const more = Array.from(document.querySelectorAll('button')).find((b) => b.querySelector('svg.lucide-ellipsis'));
              if (!more) return null;
              const r = more.getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            if pos is None:
                raise SystemExit('skills reference more button unavailable')
            for event_type in ['mouseMoved', 'mousePressed', 'mouseReleased']:
                params = {'type': event_type, 'x': pos['x'], 'y': pos['y'], 'button': 'left', 'clickCount': 1}
                if event_type == 'mouseMoved':
                    params.pop('clickCount')
                await call('Input.dispatchMouseEvent', params)
                await asyncio.sleep(0.08)
            if not await wait_for("""!!document.querySelector('[data-settings-import-action]')""", 4.0):
                raise SystemExit('skills reference import overflow item unavailable')
            await eval_value("""document.querySelector('[data-settings-import-action]')?.click(); true""")
            if not await wait_for("""!!document.querySelector('[data-slot=dialog-content]')""", 5.0):
                raise SystemExit('skills reference import dialog unavailable')
            if not await wait_for("""!!Array.from(document.querySelectorAll('div')).find((b) => (b.innerText || '').includes('Claude Code'))""", 8.0):
                raise SystemExit('skills reference external source row unavailable')
            if args.mode == 'import-expanded':
                expanded = await eval_value("""(() => {
                  const row = Array.from(document.querySelectorAll('div')).find((el) => typeof el.className === 'string' && el.className.includes('px-2') && el.className.includes('py-2') && (el.innerText || '').includes('Claude Code'));
                  const button = Array.from(row?.querySelectorAll('button') ?? []).find((el) => (el.innerText || '').includes('Claude Code'));
                  if (!button) return false;
                  button.click();
                  return true;
                })()""")
                if not expanded:
                    raise SystemExit('skills reference source expansion button unavailable')
                if not await wait_for("""!!Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').includes('zvisual-import'))""", 4.0):
                    raise SystemExit('skills reference expanded external item unavailable')
            if args.mode == 'import-target-menu':
                await eval_value("""Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === 'Select all')?.click(); true""")
                await asyncio.sleep(0.15)
            if args.mode in ('import-scope-menu', 'import-mode-menu', 'import-target-menu'):
                trigger_expr = {
                    'import-scope-menu': """Array.from(document.querySelectorAll('[data-slot=dialog-content] button')).find((b) => (b.innerText || '').trim() === 'Global' || (b.innerText || '').trim() === 'Project')""",
                    'import-mode-menu': """Array.from(document.querySelectorAll('[data-slot=dialog-content] button')).find((b) => (b.innerText || '').trim() === 'Symlink' || (b.innerText || '').trim() === 'Copy')""",
                    'import-target-menu': """Array.from(document.querySelectorAll('[data-slot=dialog-content] button')).find((b) => b.querySelector('svg.lucide-chevron-down') && !(b.innerText || '').trim())""",
                }[args.mode]
                pos = await eval_value("""(() => {
                  const el = %s;
                  if (!el) return null;
                  const r = el.getBoundingClientRect();
                  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
                })()""" % trigger_expr)
                if pos is None:
                    buttons = await eval_value("""Array.from(document.querySelectorAll('[data-slot=dialog-content] button')).map((b) => ({ text: (b.innerText || '').trim(), cls: String(b.className || ''), slot: b.getAttribute('data-slot') }))""")
                    print('dialog buttons:', buttons)
                    raise SystemExit('skills reference import menu trigger unavailable')
                for event_type in ['mouseMoved', 'mousePressed', 'mouseReleased']:
                    params = {'type': event_type, 'x': pos['x'], 'y': pos['y'], 'button': 'left', 'clickCount': 1}
                    if event_type == 'mouseMoved':
                        params.pop('clickCount')
                    await call('Input.dispatchMouseEvent', params)
                    await asyncio.sleep(0.08)
                if not await wait_for("""!!document.querySelector('[data-slot="select-content"], [data-slot="dropdown-menu-content"]')""", 1.0):
                    await eval_value("""(() => { const el = %s; el?.click(); return true; })()""" % trigger_expr)
                if not await wait_for("""!!document.querySelector('[data-slot="select-content"], [data-slot="dropdown-menu-content"]')""", 4.0):
                    state = await eval_value("""({ selects: Array.from(document.querySelectorAll('[data-slot]')).map((el) => el.getAttribute('data-slot')).filter(Boolean), body: document.body.innerText.slice(-500) })""")
                    print('menu debug:', state)
                    raise SystemExit('skills reference import menu unavailable')
            await asyncio.sleep(0.4)
        if args.mode in ('scope-menu', 'form-scope-menu'):
            pos = await eval_value("""(() => {
              const el = document.querySelector('[data-plugin-scope-trigger]');
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            })()""")
            if pos is None:
                raise SystemExit('skills reference scope trigger unavailable')
            for event_type in ['mouseMoved', 'mousePressed', 'mouseReleased']:
                params = {'type': event_type, 'x': pos['x'], 'y': pos['y'], 'button': 'left', 'clickCount': 1}
                if event_type == 'mouseMoved':
                    params.pop('clickCount')
                await call('Input.dispatchMouseEvent', params)
                await asyncio.sleep(0.08)
            if not await wait_for("""!!document.querySelector('[data-slot="dropdown-menu-content"]')""", 4.0):
                raise SystemExit('skills reference scope menu unavailable')
            await asyncio.sleep(0.4)
        probe = DETAIL_PROBE if args.mode == 'detail' else DELETE_DIALOG_PROBE if args.mode == 'delete-dialog' else EMPTY_PROBE if args.mode == 'empty' else ACTIONS_MENU_PROBE if args.mode == 'actions-menu' else IMPORT_MENU_PROBE if args.mode in ('import-scope-menu', 'import-mode-menu', 'import-target-menu') else IMPORT_PROBE if args.mode in ('import-dialog', 'import-expanded') else LIST_PROBE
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
    parser.add_argument('--mode', choices=['list', 'detail', 'delete-dialog', 'empty', 'actions-menu', 'import-dialog', 'import-expanded', 'import-scope-menu', 'import-mode-menu', 'import-target-menu'], default='list')
    parser.add_argument('--cdp', default='http://localhost:9229')
    parser.add_argument('--url-substring', default='localhost:5174')
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--height', type=int, default=800)
    parser.add_argument('--wait-seconds', type=float, default=0.8)
    asyncio.run(measure_async(parser.parse_args()))


if __name__ == '__main__':
    main()
