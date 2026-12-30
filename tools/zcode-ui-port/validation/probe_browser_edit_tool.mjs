// Browser CSS-contract probe for ZCode's edit-tool summary row geometry.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 520, height: 90 });
const mono = 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,Liberation Mono,Courier New,monospace';
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;color:rgb(245,245,245)">`
  + `<div id="summaryRow" style="display:inline-flex;min-width:0;max-width:100%;align-items:center;gap:8px;font-size:14px;text-align:left">`
  + `<span id="toolIcon" style="width:16px;height:16px;flex-shrink:0;display:inline-block;background:rgb(128,128,128)"></span>`
  + `<span id="kind" style="color:rgba(245,245,245,.6)">Edited</span>`
  + `<button id="chip" style="display:inline-flex;min-width:0;max-width:100%;cursor:pointer;align-items:center;gap:6px;border:0;padding:0;background:transparent;color:rgb(245,245,245);font:inherit;text-align:left">`
  + `<span id="fileIcon" style="width:16px;height:16px;flex-shrink:0;display:inline-block;background:rgb(128,128,128)"></span>`
  + `<span id="name" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">hello.txt</span>`
  + `</button>`
  + `<span id="diffCount" style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap;font-family:${mono};line-height:1;font-variant-numeric:tabular-nums"><span id="added" style="color:rgb(70,191,114)">+1</span><span id="removed" style="color:rgb(255,92,92)">-1</span></span>`
  + `<span id="chevron" style="width:16px;height:16px;flex-shrink:0;display:inline-block;opacity:0;background:rgb(128,128,128)"></span>`
  + `</div><style>#chip:hover{text-decoration:underline}</style></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-edit-row.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const style = (id) => {
    const cs = getComputedStyle(document.getElementById(id));
    return { fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontFamily: cs.fontFamily, gap: cs.gap, color: cs.color, height: cs.height, fontVariantNumeric: cs.fontVariantNumeric };
  };
  return {
    row: rect('summaryRow'),
    toolIcon: rect('toolIcon'),
    kind: rect('kind'),
    chip: rect('chip'),
    fileIcon: rect('fileIcon'),
    name: rect('name'),
    diffCount: rect('diffCount'),
    added: rect('added'),
    removed: rect('removed'),
    chevron: rect('chevron'),
    rowStyle: style('summaryRow'),
    kindStyle: style('kind'),
    chipStyle: style('chip'),
    diffStyle: style('diffCount'),
    derived: {
      iconKindGap: rect('kind').left - rect('toolIcon').right,
      kindChipGap: rect('chip').left - rect('kind').right,
      chipIconGap: rect('name').left - rect('fileIcon').right,
      chipDiffGap: rect('diffCount').left - rect('chip').right,
      diffInternalGap: rect('removed').left - rect('added').right,
      diffChevronGap: rect('chevron').left - rect('diffCount').right,
      toolIconCenterInset: rect('toolIcon').top + rect('toolIcon').height / 2 - rect('summaryRow').top,
      fileIconCenterInset: rect('fileIcon').top + rect('fileIcon').height / 2 - rect('chip').top,
    },
  };
}), null, 2));
await page.close();
await browser.close();
