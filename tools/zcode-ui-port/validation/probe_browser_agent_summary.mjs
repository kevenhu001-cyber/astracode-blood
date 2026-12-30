// Browser CSS/SVG contract probe for the ZCode Agent summary row in its completed base state.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 520, height: 120 });
const font = 'ui-sans-serif,system-ui,sans-serif';
const color = '#5bc67a';
const face = `<svg id="face" width="16" height="16" viewBox="0 0 20 20" style="overflow:visible">
<rect id="face-body" fill="${color}" height="20" rx="7" width="20"/>
<g fill="#fff">
<path id="eye-left" transform="translate(7 0)" d="M0 11 V8 A2 2 0 0 1 4 8 V11 Z"/>
<path id="eye-right" transform="translate(13 0)" d="M0 11 V8 A2 2 0 0 1 4 8 V11 Z"/>
<g id="badge"><circle cx="3" cy="17" r="5.5" fill="#161616"/><circle cx="3" cy="17" r="5.5" fill="#46bf72" stroke="#161616" stroke-width="1.5"/><path d="m0.5 17 1.7 1.7 3.3-3.4" fill="none" stroke="#000000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g>
</g></svg>`;
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:${font};font-size:14px;line-height:1.5"><div style="padding-left:24px;padding-top:24px">
<div id="row" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-family:${font};font-size:14px;line-height:1.5">
<span id="agent-detail" style="display:flex;align-items:center;gap:8px">${face}<span id="agent-name" style="display:inline-flex;max-width:144px;align-items:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:400;line-height:1.5;color:${color}">Plan</span></span>
<div id="content" style="min-width:0;display:flex;max-width:100%;align-items:center;gap:8px;font-weight:400;color:rgba(212,212,212,.3)"><span id="primary">plan child task</span></div>
</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-agent-summary.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {
    row: rect('row'), face: rect('face'), detail: rect('agent-detail'), name: rect('agent-name'), content: rect('content'), primary: rect('primary'),
    gaps: {
      faceToName: rect('agent-name').x - (rect('face').x + rect('face').width),
      nameToPrimary: rect('primary').x - (rect('agent-name').x + rect('agent-name').width),
    },
  };
}), null, 2));
await page.close();
await browser.close();
