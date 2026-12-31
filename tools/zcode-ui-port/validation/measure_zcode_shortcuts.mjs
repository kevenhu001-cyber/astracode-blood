import fs from 'node:fs';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const outJson = process.argv[2] ?? '/tmp/shortcuts-zcode-dom.json';
const outPng = process.argv[3] ?? '/tmp/shortcuts-zcode-full.png';
const browser = await chromium.connectOverCDP('http://localhost:9229');
const page = browser.contexts()[0].pages()[0];
await page.locator('[data-settings-section-nav="shortcuts"]').click();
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
      fontSize: c.fontSize,
      lineHeight: c.lineHeight,
      color: c.color,
      background: c.backgroundColor,
      borderColor: c.borderColor,
      borderWidth: c.borderWidth,
      borderRadius: c.borderRadius,
      padding: c.padding,
      fontFamily: c.fontFamily,
      fontWeight: c.fontWeight,
      display: c.display,
      gridTemplateColumns: c.gridTemplateColumns,
      gap: c.gap,
      opacity: c.opacity,
    };
  };
  const section = document.querySelector('[data-testid="settings-shortcuts-section"]');
  const table = [...section.querySelectorAll('div')].find((el) => el.className.includes('min-w-0 rounded-xl border border-card-border'));
  const header = table?.firstElementChild;
  const search = document.querySelector('[data-testid="settings-shortcut-search-input"]');
  const keySearch = document.querySelector('[data-testid="settings-shortcut-key-search"]');
  const reset = document.querySelector('[data-testid="settings-shortcut-reset-all"]');
  const rows = [...document.querySelectorAll('[data-testid^="settings-shortcut-row-"]')].map((row) => {
    const id = row.getAttribute('data-testid').replace('settings-shortcut-row-', '');
    const label = row.querySelector('.order-1 span span') || row.querySelector('.order-1');
    const bindings = [...row.querySelectorAll('[data-testid^="settings-shortcut-bind-"]')].map((bind) => ({
      rect: rect(bind),
      css: css(bind),
      kbdRects: [...bind.querySelectorAll('kbd')].map((kbd) => ({ rect: rect(kbd), css: css(kbd), text: kbd.textContent })),
    }));
    const edit = row.querySelector('[data-testid^="settings-shortcut-edit-"]');
    const scope = row.querySelector(`[data-testid="settings-shortcut-scope-${id}"]`);
    const clear = row.querySelector(`[data-testid="settings-shortcut-clear-${id}"]`);
    return {
      id,
      rect: rect(row),
      css: css(row),
      text: row.innerText,
      labelRect: rect(label),
      labelCss: css(label),
      bindings,
      editRect: rect(edit),
      editCss: css(edit),
      scopeRect: rect(scope),
      scopeCss: css(scope),
      clearRect: rect(clear),
      clearCss: css(clear),
    };
  });
  return {
    section: { rect: rect(section), css: css(section) },
    table: { rect: rect(table), css: css(table) },
    header: { rect: rect(header), css: css(header), text: header?.innerText },
    search: { rect: rect(search), css: css(search), placeholder: search?.placeholder, readOnly: search?.readOnly },
    keySearch: { rect: rect(keySearch), css: css(keySearch) },
    reset: { rect: rect(reset), css: css(reset), text: reset?.textContent?.trim(), disabled: reset?.disabled },
    rows,
    rowCount: rows.length,
  };
});
fs.writeFileSync(outJson, JSON.stringify(data, null, 2));
await page.screenshot({ path: outPng });
await browser.close();
console.log(JSON.stringify({ rows: data.rowCount, section: data.section.rect, table: data.table.rect, first: data.rows[0]?.rect, second: data.rows[1]?.rect }));
