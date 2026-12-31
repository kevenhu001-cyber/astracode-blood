#!/usr/bin/env node
// Browser CSS-contract probe for a wrapped generated ZCode Todo row.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const outPath = path.resolve(process.argv[2] ?? '/tmp/browser-todo-wrap.png');
const jsonPath = path.resolve(process.argv[3] ?? '/tmp/browser-todo-wrap.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const browser = await chromium.connectOverCDP('http://localhost:29229');
const context = browser.contexts()[0] ?? await browser.newContext();
const page = await context.newPage();
await page.setViewportSize({ width: 1280, height: 800 });
const svg = (inner, size=16) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const circleCheck = svg('<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>', 14);
const arrowRight = svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', 14);
const circle = svg('<circle cx="12" cy="12" r="10"/>', 14);
const longTodo = 'Implement the native renderer with a deliberately long todo title that wraps across multiple lines and includes supercalifragilisticexpialidocioussupercalifragilisticexpialidocious as an unbreakable tail';
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5"><div style="padding-left:24px;padding-top:24px;width:968px">
<div id="row" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-size:14px;line-height:1.5;height:21px"><span id="summary-icon" style="display:inline-flex;width:16px;height:16px;flex-shrink:0"></span><span id="summary-kind" style="font-weight:400;white-space:nowrap;flex-shrink:0">Todo</span><div id="summary-content" style="min-width:0;display:flex;max-width:100%;align-items:center;gap:8px;font-weight:400"><span id="summary-primary" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${longTodo}</span><span id="summary-count" style="flex-shrink:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px">1/3</span></div><svg id="summary-chevron" width="16" height="16" style="opacity:0;flex-shrink:0"></svg></div>
<div id="content" style="padding-top:8px;width:968px;box-sizing:border-box">
<div id="panel" style="border-radius:12px;background:rgba(255,255,255,.05);padding:8px 12px;width:968px;box-sizing:border-box">
<div id="row0" class="todo-row" style="display:flex;min-width:0;align-items:center;gap:8px;padding:4px 0"><span id="status0" style="display:inline-flex;width:14px;height:14px;flex-shrink:0;color:#46bf72">${circleCheck}</span><span id="text0" style="min-width:0;overflow-wrap:break-word;color:rgba(212,212,212,.3);text-decoration-line:line-through">Inspect repository</span></div>
<div id="row1" class="todo-row" style="display:flex;min-width:0;align-items:center;gap:8px;padding:4px 0;margin-top:4px"><span id="status1" style="display:inline-flex;width:14px;height:14px;flex-shrink:0;color:#f5f5f5">${arrowRight}</span><span id="text1" style="min-width:0;overflow-wrap:break-word;color:#f5f5f5">${longTodo}</span></div>
<div id="row2" class="todo-row" style="display:flex;min-width:0;align-items:center;gap:8px;padding:4px 0;margin-top:4px"><span id="status2" style="display:inline-flex;width:14px;height:14px;flex-shrink:0;color:rgba(212,212,212,.3)">${circle}</span><span id="text2" style="min-width:0;overflow-wrap:break-word;color:rgba(212,212,212,.6)">Verify pixel parity</span></div>
</div></div></div></body></html>`;
await page.goto('data:text/html,' + encodeURIComponent(html));
await page.waitForTimeout(100);
const facts = await page.evaluate(() => {
  const rect = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,right:r.right,bottom:r.bottom,left:r.left }; };
  const rangeLines = (id) => {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById(id));
    return Array.from(range.getClientRects()).map((r) => ({ x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,bottom:r.bottom,left:r.left,right:r.right }));
  };
  return {
    panel:rect('panel'), summary:rect('row'), summaryContent:rect('summary-content'), summaryIcon:rect('summary-icon'), summaryKind:rect('summary-kind'), summaryPrimary:rect('summary-primary'), summaryCount:rect('summary-count'), summaryChevron:rect('summary-chevron'), row0:rect('row0'), row1:rect('row1'), row2:rect('row2'), text1:rect('text1'), status1:rect('status1'),
    lines: rangeLines('text1'),
    gaps:{ row0ToRow1:rect('row1').top-rect('row0').bottom, row1ToRow2:rect('row2').top-rect('row1').bottom, statusToText1:rect('text1').left-rect('status1').right },
  };
});
await page.screenshot({ path: outPath, fullPage: false });
fs.writeFileSync(jsonPath, JSON.stringify(facts, null, 2));
console.log(JSON.stringify(facts, null, 2));
await page.close();
await browser.close();
