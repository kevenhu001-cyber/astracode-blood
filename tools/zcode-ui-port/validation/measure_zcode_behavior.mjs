import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const browser = await chromium.connectOverCDP('http://localhost:9229');
const page = browser.contexts()[0].pages()[0];
const data = await page.evaluate(() => {
  function rect(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      x: r.x, y: r.y, w: r.width, h: r.height,
      color: cs.color, background: cs.backgroundColor, borderColor: cs.borderColor,
      fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontFamily: cs.fontFamily,
      display: cs.display, gridTemplateColumns: cs.gridTemplateColumns,
      padding: cs.padding, borderTopWidth: cs.borderTopWidth, borderBottomWidth: cs.borderBottomWidth,
    };
  }
  function textDiv(text) {
    return [...document.querySelectorAll('div')].find((e) => e.textContent.trim() === text);
  }
  function lineRects(el) {
    if (!el) return [];
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height }));
  }
  const out = { viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio }, rows: {} };
  for (const label of ['Token budget reminder', 'Reply language', 'Show reasoning', 'Show todos']) {
    const labelEl = textDiv(label);
    if (!labelEl) { out.rows[label] = { missing: true }; continue; }
    const copy = labelEl.parentElement;
    const grid = copy?.parentElement;
    const outer = grid?.parentElement;
    const control = grid ? [...grid.children].find((child) => child !== copy) : null;
    const description = copy?.children?.[1] ?? null;
    const interactive = control?.querySelector?.('button,input,[role="switch"]') ?? control?.lastElementChild ?? null;
    out.rows[label] = {
      outer: rect(outer), grid: rect(grid), copy: rect(copy), label: rect(labelEl), description: rect(description),
      descriptionLines: lineRects(description), control: rect(control), interactive: rect(interactive),
      outerClass: outer?.className ?? '', gridClass: grid?.className ?? '', controlClass: control?.className ?? '',
    };
  }
  const cards = [...document.querySelectorAll('div')].filter((el) => typeof el.className === 'string' && el.className.includes('overflow-hidden') && el.className.includes('rounded-xl') && el.className.includes('bg-card'));
  out.cards = cards.slice(0, 2).map(rect);
  return out;
});
fs.writeFileSync(process.argv[2] ?? '/tmp/zcode-behavior-measure.json', JSON.stringify(data, null, 2));
await browser.close();
