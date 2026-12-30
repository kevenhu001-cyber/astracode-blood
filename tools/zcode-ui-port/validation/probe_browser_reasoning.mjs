// Browser CSS-contract probe for ZCode's reasoning detail geometry.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const reasoning = 'First reasoning line for collapse measurement.\nSecond reasoning line uses the generated twenty-one pixel line box.\nThird reasoning line completes the deterministic fixture.';
const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1100, height: 320 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif;font-size:14px;color:rgb(245,245,245)">`
  + `<div style="width:968px">`
  + `<div id="summaryRow" style="display:inline-flex;align-items:center;gap:8px;font-size:14px">`
  + `<span style="width:16px;height:16px;display:inline-block">◇</span><span>Thought</span><span>for a few seconds</span><span style="width:16px;height:16px;display:inline-block">⌄</span>`
  + `</div>`
  + `<div id="topWrapper" style="padding-top:12px">`
  + `<div id="scrollContent" style="max-height:240px;overflow:auto;font-size:14px;color:rgba(212,212,212,.3);margin-left:8px;border-left:1px solid rgba(255,255,255,.1);padding-left:14px">`
  + `<div id="reasoningText" style="min-width:0;white-space:pre-wrap;overflow-wrap:break-word;color:rgba(212,212,212,.3)">${reasoning}</div>`
  + `</div></div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-reasoning-probe.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const style = (id) => {
    const cs = getComputedStyle(document.getElementById(id));
    return {
      fontSize: cs.fontSize,
      lineHeight: cs.lineHeight,
      marginLeft: cs.marginLeft,
      borderLeftWidth: cs.borderLeftWidth,
      paddingLeft: cs.paddingLeft,
      paddingTop: cs.paddingTop,
      maxHeight: cs.maxHeight,
      color: cs.color,
      height: cs.height,
    };
  };
  const text = rect('reasoningText');
  const scroll = rect('scrollContent');
  return {
    summaryRow: rect('summaryRow'),
    topWrapper: rect('topWrapper'),
    scrollContent: scroll,
    reasoningText: text,
    scrollStyle: style('scrollContent'),
    topStyle: style('topWrapper'),
    textStyle: style('reasoningText'),
    derived: {
      contentTopGap: scroll.top - rect('summaryRow').bottom,
      guideX: scroll.left,
      textInset: text.left - scroll.left,
      textHeight: text.height,
      lineCount: text.height / 21,
    },
  };
}), null, 2));
await page.close();
await browser.close();
