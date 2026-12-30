// Browser CSS-contract probe for the compact ZCode MCP tool detail.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 240 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5">
<div id="outer" data-testid="mcp-expanded-content" style="width:968px;margin-bottom:8px;padding-top:4px;padding-bottom:4px;box-sizing:border-box">
<p id="result" data-testid="mcp-result-surface" style="margin:0;overflow-wrap:break-word;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:#2b2b2b;padding:8px 12px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5;color:rgba(212,212,212,.6);box-sizing:border-box">echo:hello mcp</p>
<button id="details" style="display:inline-flex;height:24px;align-items:center;justify-content:center;gap:4px;margin:12px 0 0 -8px;border:1px solid transparent;border-radius:6px;background:transparent;padding:0 8px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.625;font-weight:500;color:rgba(212,212,212,.3);box-sizing:border-box;white-space:nowrap"><svg id="chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg><span id="details-label">View call details</span></button>
</div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-mcp-detail.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {
    outer: rect('outer'),
    result: rect('result'),
    details: rect('details'),
    chevron: rect('chevron'),
    detailsLabel: rect('details-label'),
    computed: {
      resultBackground: getComputedStyle(document.getElementById('result')).backgroundColor,
      resultBorder: getComputedStyle(document.getElementById('result')).borderTopColor,
      resultColor: getComputedStyle(document.getElementById('result')).color,
      detailsColor: getComputedStyle(document.getElementById('details')).color,
    },
  };
}), null, 2));
await page.close();
await browser.close();
