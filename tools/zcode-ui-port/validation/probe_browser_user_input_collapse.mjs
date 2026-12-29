// Probe browser box geometry for the exact ZCode user-input collapse CSS contract.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 900, height: 420 });
const first = 'this opening line is intentionally long enough to force the user bubble to its maximum width while we validate the native collapsing behavior with exact geometry';
const text = [first, 'line two', 'line three', 'line four', 'line five', 'line six', 'line seven'].join('<br>');
const bubble = 'box-sizing:border-box;width:576px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:12px;border-top-right-radius:2px;padding:12px 16px;font-size:14px;color:white;line-height:inherit';
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif">`
  + `<div id="collapsed" style="${bubble};margin:20px"><div style="position:relative;min-width:0;flex:1"><div data-collapsible style="max-height:120px;min-width:0;overflow:hidden;white-space:pre-wrap;overflow-wrap:break-word">${text}</div><div style="position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center"><button id="collapsedButton" style="height:24px;padding:0 8px;border-radius:9999px;border:1px solid rgba(255,255,255,.1);background:rgb(22,22,22);color:white;display:inline-flex;align-items:center;justify-content:center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></button></div></div></div>`
  + `<div id="expanded" style="${bubble};margin:20px"><div style="position:relative;min-width:0;flex:1"><div data-collapsible style="min-width:0;overflow:hidden;white-space:pre-wrap;overflow-wrap:break-word">${text}</div><div style="display:flex;justify-content:center;width:100%;padding-top:8px"><button id="expandedButton" style="height:24px;padding:0 8px;border-radius:9999px;border:1px solid rgba(255,255,255,.1);background:rgb(22,22,22);color:white;display:inline-flex;align-items:center;justify-content:center"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m18 15-6-6-6 6"/></svg></button></div></div></div>`
  + `</body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-user-input-collapse-probe.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const content = (id) => document.querySelector(`#${id} [data-collapsible]`).getBoundingClientRect().toJSON();
  const button = (id) => document.querySelector(`#${id} button`).getBoundingClientRect().toJSON();
  return {
    collapsed: { bubble: rect('collapsed'), contentViewport: content('collapsed'), toggle: button('collapsed') },
    expanded: { bubble: rect('expanded'), contentViewport: content('expanded'), toggle: button('expanded') },
    lineHeight: getComputedStyle(document.querySelector('#collapsed [data-collapsible]')).lineHeight,
  };
}), null, 2));
await page.close();
await browser.close();
