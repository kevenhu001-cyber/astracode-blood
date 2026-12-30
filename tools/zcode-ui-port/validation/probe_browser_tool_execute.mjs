// Browser CSS-contract probe for ZCode's execute-tool detail geometry.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const command = 'echo alpha\necho beta\necho gamma\necho delta\necho epsilon\necho zeta';
const output = 'alpha\nbeta\ngamma\ndelta\nepsilon\nzeta';
const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 900, height: 320 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;color:rgb(245,245,245)">`
  + `<div style="width:800px">`
  + `<div id="summaryRow" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-size:14px">`
  + `<svg id="summaryIcon" width="16" height="16" viewBox="0 0 16 16" style="flex-shrink:0;color:rgb(212,212,212)"><rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor"/></svg>`
  + `<span>Ran</span><svg id="summaryChevron" width="16" height="16" viewBox="0 0 16 16"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor"/></svg>`
  + `</div>`
  + `<div style="padding-top:8px">`
  + `<div id="panel" style="box-sizing:border-box;display:flex;flex-direction:column;gap:12px;margin-bottom:8px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgb(32,32,32);padding:12px 16px">`
  + `<div style="display:flex;flex-direction:column;gap:4px">`
  + `<div id="commandGrid" style="min-width:0;flex:1 1 0%;display:grid;grid-template-columns:1ch minmax(0,1fr);column-gap:8px;row-gap:4px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace">`
  + `<div id="commandViewport" style="grid-column:span 2;margin-right:-12px;padding-right:12px;min-width:0;line-height:20px;max-height:3lh;overflow:hidden">`
  + `<div style="display:flex;align-items:flex-start;gap:8px"><span style="flex-shrink:0;color:rgb(212,212,212)">$</span><pre style="min-width:0;flex:1 1 0%;white-space:pre-wrap;overflow-wrap:break-word;margin:0;font:inherit">${command}</pre></div>`
  + `</div>`
  + `<button id="toggle" style="grid-column-start:2;justify-self:start;border:0;padding:0;height:28px;display:inline-flex;align-items:center;gap:4px;background:transparent;color:rgb(212,212,212);font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;font-weight:400;line-height:18px">Show full command<span style="width:12px;height:12px;display:inline-block">⌄</span></button>`
  + `</div></div>`
  + `<div id="outputViewport" style="min-width:0;max-width:100%;max-height:5lh;flex:none;overflow:auto;line-height:20px"><pre id="outputPre" style="white-space:pre-wrap;overflow-wrap:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:14px;line-height:20px;color:rgb(212,212,212);margin:0">${output}</pre></div>`
  + `</div></div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-tool-execute-probe.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const style = (id) => {
    const cs = getComputedStyle(document.getElementById(id));
    return {
      paddingLeft: cs.paddingLeft,
      paddingRight: cs.paddingRight,
      paddingTop: cs.paddingTop,
      paddingBottom: cs.paddingBottom,
      borderRadius: cs.borderRadius,
      borderWidth: cs.borderTopWidth,
      fontSize: cs.fontSize,
      lineHeight: cs.lineHeight,
      backgroundColor: cs.backgroundColor,
      borderColor: cs.borderTopColor,
      maxHeight: cs.maxHeight,
      gap: cs.gap,
      columnGap: cs.columnGap,
      rowGap: cs.rowGap,
      height: cs.height,
    };
  };
  return {
    summaryRow: rect('summaryRow'),
    summaryIcon: rect('summaryIcon'),
    panel: rect('panel'),
    commandGrid: rect('commandGrid'),
    commandViewport: rect('commandViewport'),
    toggle: rect('toggle'),
    outputViewport: rect('outputViewport'),
    outputPre: rect('outputPre'),
    panelStyle: style('panel'),
    commandGridStyle: style('commandGrid'),
    commandViewportStyle: style('commandViewport'),
    toggleStyle: style('toggle'),
    outputViewportStyle: style('outputViewport'),
    outputPreStyle: style('outputPre'),
  };
}), null, 2));
await page.close();
await browser.close();
