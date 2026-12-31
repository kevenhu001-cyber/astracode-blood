import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const browser = await chromium.connectOverCDP('http://localhost:9229');
const page = browser.contexts()[0].pages()[0];
await page.evaluate(() => { document.querySelector('main').scrollTop = 0; });
await page.waitForTimeout(150);
const measureRect = (e) => {
  if (!e) return null;
  const r = e.getBoundingClientRect();
  const cs = getComputedStyle(e);
  return {
    x: r.x, y: r.y, w: r.width, h: r.height,
    color: cs.color, bg: cs.backgroundColor, border: cs.borderColor,
    fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontWeight: cs.fontWeight,
    padding: cs.padding, radius: cs.borderRadius, text: e.textContent.trim(),
  };
};
const data = await page.evaluate(() => {
  const measureRect = (e) => {
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return {
      x: r.x, y: r.y, w: r.width, h: r.height,
      color: cs.color, bg: cs.backgroundColor, border: cs.borderColor,
      fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontWeight: cs.fontWeight,
      padding: cs.padding, radius: cs.borderRadius, text: e.textContent.trim(),
    };
  };
  const rows = {};
  for (const row of document.querySelectorAll('main .border-t, main .border-t-0')) {
    const label = row.querySelector('.text-ui-base.font-medium')?.textContent.trim();
    if (!label || rows[label]) continue;
    rows[label] = {
      row: measureRect(row),
      copy: measureRect(row.querySelector('.compact-web\\:flex-\\[999_1_10rem\\]')),
      control: measureRect(row.querySelector('.justify-end')),
      label: measureRect(row.querySelector('.text-ui-base.font-medium')),
      description: measureRect(row.querySelector('.text-foreground-subtle')),
      trigger: measureRect(row.querySelector('button[role=combobox]')),
      input: measureRect(row.querySelector('input')),
      switch: measureRect(row.querySelector('button[role=switch]')),
    };
  }
  return {
    viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
    headings: Object.fromEntries([...document.querySelectorAll('main h3')].map((e) => [e.textContent.trim(), measureRect(e)])),
    cards: [...document.querySelectorAll('main .rounded-xl.border')].map(measureRect).filter((r) => r && r.w > 300),
    rows,
    selects: [...document.querySelectorAll('button[role=combobox]')].map(measureRect),
    inputs: [...document.querySelectorAll('main input[type=number]')].map(measureRect),
    switches: [...document.querySelectorAll('main button[role=switch]')].map(measureRect),
  };
});
await page.screenshot({ path: '/tmp/appearance-zcode-full.png' });
fs.writeFileSync('/tmp/appearance-zcode-dom.json', JSON.stringify(data, null, 2));
console.log(JSON.stringify({ viewport: data.viewport, cards: data.cards.map(({x,y,w,h})=>({x,y,w,h})), selects: data.selects.map(({x,y,w,h})=>({x,y,w,h})), inputs: data.inputs.map(({x,y,w,h})=>({x,y,w,h})), switches: data.switches.map(({x,y,w,h})=>({x,y,w,h})) }, null, 2));
await browser.close();
