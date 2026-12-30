// Browser CSS-contract probe for the ZCode MCP summary row.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 520, height: 120 });
const font = 'ui-sans-serif,system-ui,sans-serif';
const plug = '<svg id="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M15 8V2"/><path d="M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z"/><path d="M9 8V2"/></svg>';
const chevron = '<svg id="chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:${font};font-size:14px;line-height:1.5"><div style="padding-left:24px;padding-top:24px">
<div id="row" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-family:${font};font-size:14px;line-height:1.5">
<span id="icon-slot" style="flex-shrink:0;color:rgba(212,212,212,.6)">${plug}</span>
<span id="kind" style="font-weight:400;white-space:nowrap;flex-shrink:0;color:rgba(212,212,212,.6)">MCP</span>
<span id="server" style="min-width:0;flex-shrink:0;color:rgba(212,212,212,.6)">Validation mcp</span>
<div id="content" style="min-width:0;display:flex;max-width:100%;align-items:center;gap:8px;font-weight:400;color:rgba(212,212,212,.6)"><span id="primary">Echo</span></div>
<span id="chevron-slot" style="flex-shrink:0;color:rgba(212,212,212,.3)">${chevron}</span>
</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-mcp-summary.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {
    row: rect('row'), icon: rect('icon'), kind: rect('kind'), server: rect('server'), content: rect('content'), primary: rect('primary'), chevron: rect('chevron'),
    gaps: {
      iconToKind: rect('kind').x - (rect('icon').x + rect('icon').width),
      kindToServer: rect('server').x - (rect('kind').x + rect('kind').width),
      serverToContent: rect('content').x - (rect('server').x + rect('server').width),
    },
  };
}), null, 2));
await page.close();
await browser.close();
