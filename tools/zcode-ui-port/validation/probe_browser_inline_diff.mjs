// Browser CSS-contract probe for ZCode inline diff row/panel geometry and composited colors.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 520, height: 140 });
const added = '#46bf72';
const removed = '#ff5c5c';
const background = '#161616';
const card = '#2b2b2b';
const border = 'color-mix(in oklab, rgb(245,245,245) 10%, transparent)';
const rowCss = (color) => `background-color:color-mix(in srgb, ${color} 14%, transparent);box-shadow:inset 3px 0 0 ${color};`;
const gutterCss = (color) => `background:color-mix(in srgb, ${color} 18%, ${background});box-shadow:inset 3px 0 0 ${color};color:${color};`;
const html = `<html style="line-height:1.5"><body style="margin:0;background:${background}"><div id="panel" style="width:448px;max-height:240px;overflow:auto;border:1px solid ${border};border-radius:12px;background:${card};box-sizing:border-box">`
  + `<div id="content" style="min-width:100%;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;line-height:1.625;font-size:12px;color:rgb(245,245,245)">`
  + `<div id="row-del" class="row" style="display:flex;min-width:100%;width:100%;${rowCss(removed)}"><span id="gutter-del" style="width:48px;flex-shrink:0;border-right:1px solid ${border};padding:0 8px;text-align:right;font-variant-numeric:tabular-nums;box-sizing:border-box;${gutterCss(removed)}">1</span><code id="code-del" style="display:block;flex:1;padding:0 12px;white-space:pre">hello read chip</code></div>`
  + `<div id="row-add" class="row" style="display:flex;min-width:100%;width:100%;${rowCss(added)}"><span id="gutter-add" style="width:48px;flex-shrink:0;border-right:1px solid ${border};padding:0 8px;text-align:right;font-variant-numeric:tabular-nums;box-sizing:border-box;${gutterCss(added)}">2</span><code id="code-add" style="display:block;flex:1;padding:0 12px;white-space:pre">hello from integration</code></div>`
  + `<div id="row-context" class="row" style="display:flex;min-width:100%;width:100%"><span id="gutter-context" style="width:48px;flex-shrink:0;border-right:1px solid ${border};padding:0 8px;text-align:right;font-variant-numeric:tabular-nums;box-sizing:border-box;background:${background};color:rgba(212,212,212,.3)">3</span><code id="code-context" style="display:block;flex:1;padding:0 12px;white-space:pre">\\ No newline at end of file</code></div>`
  + `</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-inline-diff.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const out = { panel: rect('panel'), content: rect('content') };
  for (const kind of ['del', 'add', 'context']) {
    out[kind] = { row: rect(`row-${kind}`), gutter: rect(`gutter-${kind}`), code: rect(`code-${kind}`) };
    out[kind].derived = {
      gutterOuterWidth: rect(`gutter-${kind}`).width,
      codeInset: rect(`code-${kind}`).left - rect(`row-${kind}`).left,
      rowPitch: kind === 'del' ? 0 : rect(`row-${kind}`).top - rect(`row-${kind === 'add' ? 'del' : 'add'}`).top,
    };
  }
  return out;
}), null, 2));
await page.close();
await browser.close();
