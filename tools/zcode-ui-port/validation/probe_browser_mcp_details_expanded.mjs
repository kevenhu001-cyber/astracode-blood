// Browser CSS-contract probe for the expanded ZCode MCP call-details section.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 320 });
const code = `{
  "text": "hello mcp"
}`;
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5">
<div id="outer" data-testid="mcp-expanded-content" style="width:968px;margin-bottom:8px;padding-top:4px;padding-bottom:4px;box-sizing:border-box">
<p id="result" data-testid="mcp-result-surface" style="margin:0;overflow-wrap:break-word;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:#2b2b2b;padding:8px 12px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5;color:rgba(212,212,212,.6);box-sizing:border-box">echo:hello mcp</p>
<div id="details-root" style="margin-top:12px">
<button id="details" aria-expanded="true" style="display:inline-flex;height:24px;align-items:center;justify-content:center;gap:4px;margin:0 0 0 -8px;border:1px solid transparent;border-radius:6px;background:transparent;padding:0 8px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.625;font-weight:500;color:#f5f5f5;box-sizing:border-box;white-space:nowrap"><svg id="chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg><span id="details-label">View call details</span></button>
<div id="details-content" style="padding-top:8px">
<section id="parameters-section">
<h4 id="parameters-label" style="margin:0;font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;line-height:1.5;font-weight:500;color:rgba(212,212,212,.3)">Parameters</h4>
<div id="parameters-surface" style="max-height:288px;overflow:auto;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:#2b2b2b;margin-top:6px;box-sizing:border-box"><div id="parameters-code" style="padding:8px 8px 20px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;line-height:20px;white-space:pre-wrap">${code}</div></div>
</section>
</div>
</div>
</div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-mcp-details-expanded.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {
    outer: rect('outer'),
    result: rect('result'),
    detailsRoot: rect('details-root'),
    details: rect('details'),
    detailsContent: rect('details-content'),
    parametersSection: rect('parameters-section'),
    parametersLabel: rect('parameters-label'),
    parametersSurface: rect('parameters-surface'),
    parametersCode: rect('parameters-code'),
  };
}), null, 2));
await page.close();
await browser.close();
