import fs from 'node:fs';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP('http://localhost:9229');
const page = browser.contexts()[0].pages()[0];
await page.getByText('General', { exact: true }).first().click();
await page.waitForTimeout(700);
const data = await page.evaluate(() => {
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  };
  const css = (el) => {
    if (!el) return null;
    const c = getComputedStyle(el);
    return {
      fontSize: c.fontSize, lineHeight: c.lineHeight, color: c.color, background: c.backgroundColor,
      borderColor: c.borderColor, borderRadius: c.borderRadius, padding: c.padding, fontFamily: c.fontFamily, fontWeight: c.fontWeight,
    };
  };
  const profile = document.querySelector('[data-settings-search-id="settings.terminalProfile"]');
  const font = document.querySelector('[data-settings-search-id="settings.terminalFontFamily"]');
  const card = profile?.closest('[data-slot="card"]');
  const normalize = (r, base) => r ? { ...r, dx: r.x - base.x, dy: r.y - base.y } : null;
  const base = rect(card);
  const rows = [profile, font].map((row) => ({
    id: row?.getAttribute('data-settings-search-id'),
    rect: normalize(rect(row), base),
    css: css(row),
    label: normalize(rect(row?.querySelector('.text-ui-base.font-medium')), base),
    description: normalize(rect(row?.querySelector('.text-ui-base.leading-6')), base),
  }));
  const input = font?.querySelector('input');
  const button = font?.querySelector('button');
  const switchButton = profile?.querySelector('[role="switch"]');
  return {
    card: { rect: base, css: css(card) },
    rows,
    switch: { rect: normalize(rect(switchButton), base), css: css(switchButton), checked: switchButton?.getAttribute('aria-checked') },
    save: { rect: normalize(rect(button), base), css: css(button), disabled: button?.disabled ?? null, text: button?.textContent?.trim() },
    input: { rect: normalize(rect(input), base), css: css(input), value: input?.value ?? null, placeholder: input?.getAttribute('placeholder') },
  };
});
fs.writeFileSync('/tmp/terminal-zcode-dom.json', JSON.stringify(data, null, 2));
await page.screenshot({ path: '/tmp/terminal-zcode-full.png' });
await browser.close();
console.log('wrote /tmp/terminal-zcode-dom.json /tmp/terminal-zcode-full.png');
