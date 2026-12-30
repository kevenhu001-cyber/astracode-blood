#!/usr/bin/env node
// Browser CSS-contract probe for the ZCode fallback summary row semantics.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const outPath = path.resolve(process.argv[2] ?? '/tmp/browser-fallback-summary.png');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const browser = await chromium.connectOverCDP('http://localhost:29229');
const context = browser.contexts()[0] ?? await browser.newContext();
const page = await context.newPage();
await page.setViewportSize({ width: 1280, height: 800 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5"><div style="padding-left:24px;padding-top:190px">
<div id="row" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5">
<span id="icon" style="display:inline-flex;width:16px;height:16px;flex-shrink:0;color:rgba(212,212,212,.6)"><svg width="16" height="16"></svg></span>
<span id="kind" style="font-weight:400;white-space:nowrap;flex-shrink:0;color:rgba(212,212,212,.6)">Background_list</span>
<div id="content" style="min-width:0;display:flex;max-width:100%;align-items:center;gap:8px;font-weight:400;color:rgba(212,212,212,.6)"><span id="primary">background_list</span><span id="secondary">Completed</span></div>
<svg id="chevron" width="16" height="16" style="opacity:0;flex-shrink:0"></svg>
</div></div></body></html>`;
await page.goto('data:text/html,' + encodeURIComponent(html));
await page.waitForTimeout(100);
const facts = await page.evaluate(() => {
  const rect = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,right:r.right,bottom:r.bottom,left:r.left }; };
  return { row:rect('row'), icon:rect('icon'), kind:rect('kind'), content:rect('content'), primary:rect('primary'), secondary:rect('secondary'), chevron:rect('chevron'),
    computed:{ rowFont:getComputedStyle(document.getElementById('row')).font, rowGap:getComputedStyle(document.getElementById('row')).columnGap, contentGap:getComputedStyle(document.getElementById('content')).columnGap } };
});
await page.screenshot({ path: outPath, fullPage: false });
console.log(JSON.stringify(facts, null, 2));
await page.close();
await browser.close();
