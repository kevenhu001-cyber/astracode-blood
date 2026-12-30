// Browser CSS-contract probe for the ZCode TaskOutput summary row and expanded output panel.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 260 });
const font = 'ui-sans-serif,system-ui,sans-serif';
const mono = 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace';
const outputText = process.argv[4] ?? 'bg-long-ready';
const icon = '<svg id="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.226 20.925A2 2 0 0 0 6 22h12a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v3.127"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="m5 11-3 3"/><path d="m5 17-3-3h10"/></svg>';
const chevron = '<svg id="chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
const row = `<div id="row" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-family:${font};font-size:14px;line-height:1.5"><span id="icon-slot" style="flex-shrink:0;color:rgba(212,212,212,.6)">${icon}</span><span id="kind" style="font-weight:400;white-space:nowrap;flex-shrink:0;color:rgba(212,212,212,.6)">Task output</span><div id="content" style="min-width:0;display:flex;max-width:100%;align-items:center;gap:8px;font-weight:400;color:rgba(212,212,212,.6)"><code id="primary" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:${mono};font-size:14px">0123456789ab</code><span id="status" style="white-space:nowrap">Task running</span></div><span id="chevron-slot" style="flex-shrink:0;color:rgba(212,212,212,.3)">${chevron}</span></div>`;
const detail = `<div id="detail" style="padding-top:8px;width:968px"><div id="panel" style="box-sizing:border-box;border-radius:8px;border:1px solid rgba(212,212,212,.12);background:#202020;padding:12px 16px;width:968px"><pre id="output" style="margin:0;max-height:100px;overflow:auto;white-space:pre-wrap;overflow-wrap:break-word;font-family:${mono};font-size:14px;line-height:21px;color:rgba(212,212,212,.6)">${outputText}</pre></div></div>`;
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:${font};font-size:14px;line-height:1.5"><div style="padding-left:24px;padding-top:24px;width:968px">${row}${detail}</div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-task-output.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {
    row: rect('row'), icon: rect('icon'), kind: rect('kind'), content: rect('content'), primary: rect('primary'), status: rect('status'), chevron: rect('chevron'), detail: rect('detail'), panel: rect('panel'), output: rect('output'),
    gaps: {
      iconToKind: rect('kind').x - (rect('icon').x + rect('icon').width),
      kindToContent: rect('content').x - (rect('kind').x + rect('kind').width),
      primaryToStatus: rect('status').x - (rect('primary').x + rect('primary').width),
    },
  };
}), null, 2));
await page.close();
await browser.close();
