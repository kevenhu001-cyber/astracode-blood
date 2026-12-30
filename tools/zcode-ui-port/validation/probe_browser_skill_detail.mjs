// Browser CSS-contract probe for the ZCode skill tool detail geometry.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 220 });
const longOutput = Array.from({ length: 8 }, (_, index) => `Long skill line ${['one','two','three','four','five','six','seven','eight'][index]}.`).join('\n');
const output = process.argv[3] === 'long' ? longOutput : 'Review validation skill.\nUse deterministic skill output.';
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font:14px/1.5 sans-serif"><div id="outer" style="width:968px;padding-top:8px;padding-bottom:8px;box-sizing:border-box">
<div id="panel" style="display:flex;flex-direction:column;gap:12px;padding:12px 16px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:#202020;box-sizing:border-box">
<div id="header" style="display:flex;flex-direction:column;gap:4px">
<div id="skill-row" style="display:flex;align-items:center;gap:8px;font:14px/1.5 sans-serif;color:#f5f5f5"><span id="skill-label" style="color:rgba(212,212,212,.6)">Skill</span><code id="skill-chip" style="display:block;padding:4px 8px;border-radius:6px;background:rgba(255,255,255,.05);font:14px/1.5 ui-monospace,monospace;color:#f5f5f5"><span id="skill-name">validation-skill</span></code></div>
</div>
<pre id="output" style="margin:0;max-height:100px;overflow:auto;white-space:pre-wrap;overflow-wrap:break-word;font:14px/1.5 ui-monospace,monospace;color:rgba(212,212,212,.6)">${output}</pre>
</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-skill-detail.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const output = rect('output');
  return {
    outer: rect('outer'),
    panel: rect('panel'),
    header: rect('header'),
    skillRow: rect('skill-row'),
    skillLabel: rect('skill-label'),
    skillChip: rect('skill-chip'),
    skillName: rect('skill-name'),
    output,
    derived: {
      outputLines: output.height / 21,
      panelContentWidth: rect('panel').width - 34,
      panelHeight: rect('panel').height,
      outerHeight: rect('outer').height,
      chipHeight: rect('skill-chip').height,
    },
  };
}), null, 2));
await page.close();
await browser.close();
