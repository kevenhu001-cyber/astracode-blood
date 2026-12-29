// Probe browser-composited user-bubble colors, Tailwind preflight line boxes, and flex max-content clamping.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 900, height: 360 });
const longText = 'measure this user bubble alignment with a long prompt that should reach the maximum width in the conversation panel and verify exact zcode geometry';
const bubbleStyle = 'box-sizing:border-box;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:12px;border-top-right-radius:2px;padding:12px 16px;font-size:14px;color:white;line-height:inherit;white-space:pre-wrap;overflow-wrap:break-word';
const html = `<html style="line-height:1.5"><body style="margin:0;background:rgb(22,22,22);font-family:ui-sans-serif,system-ui,sans-serif">`
  + `<div id="lines" style="width:576px;margin:20px;${bubbleStyle}">one<br>two<br>three</div>`
  + `<div style="display:flex;flex-direction:column;align-items:flex-end;width:800px">`
  + `<div id="natural" style="max-width:576px;${bubbleStyle}">${longText}</div>`
  + `</div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-user-message-probe.png' });
console.log(JSON.stringify(await page.evaluate(() => ({
  forcedThreeLines: {
    rect: document.getElementById('lines').getBoundingClientRect().toJSON(),
    lineHeight: getComputedStyle(document.getElementById('lines')).lineHeight,
    background: getComputedStyle(document.getElementById('lines')).backgroundColor,
    border: getComputedStyle(document.getElementById('lines')).borderTopColor,
  },
  naturalLongFlexItem: {
    rect: document.getElementById('natural').getBoundingClientRect().toJSON(),
    lineHeight: getComputedStyle(document.getElementById('natural')).lineHeight,
  },
})), null, 2));
await page.close();
await browser.close();
