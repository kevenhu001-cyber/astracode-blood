// Probe browser box geometry for the exact ZCode user-row message-actions CSS contract.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 700, height: 220 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif">`
  + `<div id="row" style="display:flex;flex-direction:column;align-items:flex-end;width:620px;padding:20px;box-sizing:border-box">`
  + `<div id="bubble" style="box-sizing:border-box;width:300px;height:40px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:12px"></div>`
  + `<div id="actions" style="margin-top:4px;display:flex;align-items:center;gap:4px;opacity:1;transition-property:opacity;transition-duration:150ms">`
  + `<button id="copy" style="width:24px;height:24px;padding:0;border:0;border-radius:6px;background:rgba(255,255,255,.05);color:rgb(245,245,245);display:inline-flex;align-items:center;justify-content:center"><svg id="icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>`
  + `</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-user-row-actions-probe.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const actions = document.getElementById('actions');
  const button = document.getElementById('copy');
  return {
    row: rect('row'),
    bubble: rect('bubble'),
    actions: rect('actions'),
    button: rect('copy'),
    icon: rect('icon'),
    actionsStyle: {
      marginTop: getComputedStyle(actions).marginTop,
      gap: getComputedStyle(actions).gap,
      opacity: getComputedStyle(actions).opacity,
      transitionDuration: getComputedStyle(actions).transitionDuration,
    },
    buttonStyle: {
      borderRadius: getComputedStyle(button).borderRadius,
      backgroundColor: getComputedStyle(button).backgroundColor,
    },
  };
}), null, 2));
await page.close();
await browser.close();
