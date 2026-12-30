// Browser CSS-contract probe for the capped long ZCode MCP result surface.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 380 });
const lines = Array.from({ length: 30 }, (_, i) => `long echo ${String(i + 1).padStart(2, '0')}`).join('\n');
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5">
<div id="outer" style="width:968px;margin-bottom:8px;padding-top:4px;padding-bottom:4px;box-sizing:border-box">
<div id="surface" data-testid="mcp-result-surface" style="max-height:288px;overflow:auto;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:#2b2b2b;box-sizing:border-box">
<div id="header" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 8px 8px 12px;height:37px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5;color:rgba(212,212,212,.6);box-sizing:border-box"><span id="title" style="font-weight:500">Result</span><span id="actions" style="display:inline-flex;gap:4px"><span id="wrap" style="display:inline-block;width:28px;height:28px"></span><span id="copy" style="display:inline-block;width:28px;height:28px"></span></span></div>
<div id="codepad" style="padding:8px 8px 20px"><pre id="code" style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;line-height:20px;white-space:pre-wrap">${lines}</pre></div>
</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-mcp-long.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return { outer: rect('outer'), surface: rect('surface'), header: rect('header'), title: rect('title'), copy: rect('copy'), codepad: rect('codepad'), code: rect('code') };
}), null, 2));
await page.close();
await browser.close();
