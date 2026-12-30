// Browser CSS-contract probe for ZCode's read-tool file chip geometry and hover underline.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 500, height: 120 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;color:rgb(245,245,245)">`
  + `<div id="summaryRow" style="display:inline-flex;min-width:0;max-width:100%;align-items:center;gap:8px;font-size:14px;text-align:left">`
  + `<span id="toolIcon" style="width:16px;height:16px;flex-shrink:0;display:inline-block;background:rgb(128,128,128)"></span>`
  + `<span id="kind">Read</span>`
  + `<button id="chip" style="display:inline-flex;min-width:0;max-width:100%;cursor:pointer;align-items:center;gap:6px;border:0;padding:0;background:transparent;color:rgb(245,245,245);font:inherit;text-align:left">`
  + `<span id="icon" style="width:16px;height:16px;flex-shrink:0;display:inline-block;background:rgb(128,128,128)"></span>`
  + `<span id="name" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">hello.txt</span>`
  + `</button></div>`
  + `<style>#chip:hover{text-decoration:underline}</style>`
  + `</body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-read-chip-rest.png' });
await page.hover('#chip');
await page.screenshot({ path: process.argv[3] ?? '/tmp/browser-read-chip-hover.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const style = (id) => {
    const cs = getComputedStyle(document.getElementById(id));
    return {
      fontSize: cs.fontSize,
      lineHeight: cs.lineHeight,
      gap: cs.gap,
      color: cs.color,
      textDecorationLine: cs.textDecorationLine,
      textDecorationThickness: cs.textDecorationThickness,
      textUnderlineOffset: cs.textUnderlineOffset,
      height: cs.height,
    };
  };
  return {
    summaryRow: rect('summaryRow'),
    toolIcon: rect('toolIcon'),
    kind: rect('kind'),
    chip: rect('chip'),
    icon: rect('icon'),
    name: rect('name'),
    chipStyle: style('chip'),
    nameStyle: style('name'),
    derived: {
      kindChipGap: rect('chip').left - rect('kind').right,
      iconGap: rect('name').left - rect('icon').right,
      iconTopInset: rect('icon').top - rect('chip').top,
      textTopInset: rect('name').top - rect('chip').top,
    },
  };
}), null, 2));
await page.close();
await browser.close();
