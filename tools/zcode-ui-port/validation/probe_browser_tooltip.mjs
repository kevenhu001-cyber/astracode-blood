// Probe browser box geometry for the exact ZCode tooltip CSS contract.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 420, height: 140 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif">`
  + `<div id="tooltip" style="box-sizing:border-box;display:inline-flex;width:fit-content;max-width:320px;align-items:center;gap:6px;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgb(43,43,43);color:rgb(248,248,248);padding:6px 12px;font-size:12px;line-height:18px"><span id="text">Close sidebar</span></div>`
  + `</body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-tooltip-probe.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const tip = document.getElementById('tooltip');
  const cs = getComputedStyle(tip);
  return {
    tooltip: rect('tooltip'),
    text: rect('text'),
    style: {
      paddingLeft: cs.paddingLeft,
      paddingRight: cs.paddingRight,
      paddingTop: cs.paddingTop,
      paddingBottom: cs.paddingBottom,
      borderRadius: cs.borderRadius,
      borderWidth: cs.borderTopWidth,
      fontSize: cs.fontSize,
      lineHeight: cs.lineHeight,
      backgroundColor: cs.backgroundColor,
      borderColor: cs.borderTopColor,
      maxWidth: cs.maxWidth,
      gap: cs.gap,
    },
  };
}), null, 2));
await page.close();
await browser.close();
