// Probe browser box geometry for ZCode's compact ControlHintTooltip contract.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 500, height: 140 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif">`
  + `<div id="tooltip" style="box-sizing:border-box;display:inline-flex;width:fit-content;max-width:min(448px,calc(100vw - 16px));align-items:center;gap:8px;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgb(43,43,43);color:rgb(248,248,248);padding:4px 4px 4px 10px;font-size:12px;line-height:18px;text-align:left">`
  + `<span id="title" style="font-size:12px;font-weight:500;white-space:pre-line;overflow-wrap:break-word;color:rgb(248,248,248)">New chat</span>`
  + `<kbd id="kbd" style="box-sizing:border-box;border-radius:6px;height:16px;display:inline-flex;flex-shrink:0;align-items:center;background:rgb(54,54,54);padding:0 6px;font-size:10px;font-weight:500;color:rgb(173,173,173);font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;line-height:15px">Ctrl+N</kbd>`
  + `</div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-control-hint-probe.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const tip = document.getElementById('tooltip');
  const kbd = document.getElementById('kbd');
  const cs = getComputedStyle(tip);
  const ks = getComputedStyle(kbd);
  return {
    tooltip: rect('tooltip'),
    title: rect('title'),
    kbd: rect('kbd'),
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
    kbdStyle: {
      height: ks.height,
      borderRadius: ks.borderRadius,
      paddingLeft: ks.paddingLeft,
      paddingRight: ks.paddingRight,
      fontSize: ks.fontSize,
      lineHeight: ks.lineHeight,
      backgroundColor: ks.backgroundColor,
      color: ks.color,
    },
  };
}), null, 2));
await page.close();
await browser.close();
