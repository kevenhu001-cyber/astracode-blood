#!/usr/bin/env node
// Browser CSS-contract probe for the generated ZCode Todo renderer.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const outPath = path.resolve(process.argv[2] ?? '/tmp/browser-todo.png');
const themeName = process.argv[4] ?? 'dark';
const c = themeName === 'light' ? {
  background: '#f8f8f8', surface: 'rgba(13,13,13,.03)', foreground: '#171717', subtle: 'rgba(23,23,23,.7)', subtlest: 'rgba(23,23,23,.4)', success: '#1e8a3e',
} : {
  background: '#161616', surface: 'rgba(255,255,255,.05)', foreground: '#f5f5f5', subtle: 'rgba(212,212,212,.6)', subtlest: 'rgba(212,212,212,.3)', success: '#46bf72',
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const browser = await chromium.connectOverCDP('http://localhost:29229');
const context = browser.contexts()[0] ?? await browser.newContext();
const page = await context.newPage();
await page.setViewportSize({ width: 1280, height: 800 });
const svg = (inner) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const listTodo = svg('<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><rect x="3" y="4" width="6" height="6" rx="1"/>');
const circleCheck = svg('<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>').replace('width="16" height="16"', 'width="14" height="14"');
const arrowRight = svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>').replace('width="16" height="16"', 'width="14" height="14"');
const circle = svg('<circle cx="12" cy="12" r="10"/>').replace('width="16" height="16"', 'width="14" height="14"');
const html = `<html style="line-height:1.5"><body style="margin:0;background:${c.background};color:${c.foreground};font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;line-height:1.5"><div style="padding-left:24px;padding-top:24px;width:968px">
<div id="row" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-size:14px;line-height:1.5;height:21px">
<span id="icon" style="display:inline-flex;width:16px;height:16px;flex-shrink:0;color:${c.subtle}">${listTodo}</span>
<span id="kind" style="font-weight:400;white-space:nowrap;flex-shrink:0;color:${c.subtle}">Todo</span>
<span id="primary" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${c.subtlest}">Implement native todo renderer</span>
<span id="secondary" style="flex-shrink:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:14px;color:${c.subtlest}">1/3</span>
<svg id="chevron" width="16" height="16" style="opacity:0;flex-shrink:0"></svg>
</div>
<div id="content" style="padding-top:8px;width:968px;box-sizing:border-box">
<div id="panel" style="border-radius:12px;background:${c.surface};padding:8px 12px;width:968px;box-sizing:border-box">
<div id="row0" class="todo-row" style="display:flex;min-width:0;align-items:center;gap:8px;padding:4px 0"><span id="status0" style="display:inline-flex;width:14px;height:14px;flex-shrink:0;color:${c.success}">${circleCheck}</span><span id="text0" style="min-width:0;overflow-wrap:break-word;color:${c.subtlest};text-decoration-line:line-through">Inspect repository</span></div>
<div id="row1" class="todo-row" style="display:flex;min-width:0;align-items:center;gap:8px;padding:4px 0;margin-top:4px"><span id="status1" style="display:inline-flex;width:14px;height:14px;flex-shrink:0;color:${c.foreground}">${arrowRight}</span><span id="text1" style="min-width:0;overflow-wrap:break-word;color:${c.foreground}">Implement native todo renderer</span></div>
<div id="row2" class="todo-row" style="display:flex;min-width:0;align-items:center;gap:8px;padding:4px 0;margin-top:4px"><span id="status2" style="display:inline-flex;width:14px;height:14px;flex-shrink:0;color:${c.subtlest}">${circle}</span><span id="text2" style="min-width:0;overflow-wrap:break-word;color:${c.subtle}">Verify pixel parity</span></div>
</div></div></div></body></html>`;
await page.goto('data:text/html,' + encodeURIComponent(html));
await page.waitForTimeout(100);
const facts = await page.evaluate((themeName) => {
  const rect = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x:r.x,y:r.y,width:r.width,height:r.height,top:r.top,right:r.right,bottom:r.bottom,left:r.left }; };
  const cs = (id) => { const c = getComputedStyle(document.getElementById(id)); return { color:c.color, font:c.font, lineHeight:c.lineHeight, textDecoration:c.textDecorationLine || c.textDecoration }; };
  return {
    theme: themeName,
    row:rect('row'), icon:rect('icon'), kind:rect('kind'), primary:rect('primary'), secondary:rect('secondary'), chevron:rect('chevron'), content:rect('content'), panel:rect('panel'),
    rows:[rect('row0'),rect('row1'),rect('row2')], statuses:[rect('status0'),rect('status1'),rect('status2')], texts:[rect('text0'),rect('text1'),rect('text2')],
    computed:{ rowGap:getComputedStyle(document.getElementById('row')).columnGap, panelPadding:getComputedStyle(document.getElementById('panel')).padding, row0Gap:getComputedStyle(document.getElementById('row0')).columnGap, kind:cs('kind'), primary:cs('primary'), secondary:cs('secondary'), text0:cs('text0'), text1:cs('text1'), text2:cs('text2') },
    gaps:{
      iconToKind: rect('kind').left - rect('icon').right,
      kindToPrimary: rect('primary').left - rect('kind').right,
      primaryToSecondary: rect('secondary').left - rect('primary').right,
      rowToPanel: rect('panel').top - rect('row').bottom,
      statusToText0: rect('text0').left - rect('status0').right,
      row0ToRow1: rect('row1').top - rect('row0').bottom,
      row1ToRow2: rect('row2').top - rect('row1').bottom,
    }
  };
}, themeName);
await page.screenshot({ path: outPath, fullPage: false });
console.log(JSON.stringify(facts, null, 2));
await page.close();
await browser.close();
