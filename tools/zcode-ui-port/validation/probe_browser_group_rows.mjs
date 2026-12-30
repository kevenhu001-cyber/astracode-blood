// Browser CSS-contract probe for ZCode consecutive summary group indentation and pitch.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 520, height: 180 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font:14px/1.5 sans-serif"><div id="root" style="padding:0">
<div id="header" style="display:flex;align-items:center;gap:8px;height:21px"><span id="header-icon" style="display:block;width:16px;height:16px"></span><span>Explore 3 items</span></div>
<div id="scroll" style="margin-top:8px;max-height:456px;overflow-y:auto">
<div id="inner" style="position:relative;margin-left:8px;padding-left:16px;display:flex;flex-direction:column;gap:8px"><div id="guide" style="position:absolute;left:0;top:0;bottom:0;width:0;border-left:1px solid rgb(45,45,45)"></div>
<div class="child" id="child0" style="height:21px;display:flex;align-items:center;gap:8px"><span class="icon" style="width:16px;height:16px"></span><span>Read hello.txt</span></div>
<div class="child" id="child1" style="height:21px;display:flex;align-items:center;gap:8px"><span class="icon" style="width:16px;height:16px"></span><span>Run command</span></div>
<div class="child" id="child2" style="height:21px;display:flex;align-items:center;gap:8px"><span class="icon" style="width:16px;height:16px"></span><span>Write file</span></div>
</div></div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-group-rows.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const header = rect('header');
  const inner = rect('inner');
  const children = [rect('child0'), rect('child1'), rect('child2')];
  return {
    header,
    scroll: rect('scroll'),
    inner,
    guide: rect('guide'),
    children,
    derived: {
      guideMinusHeaderX: rect('guide').left - header.left,
      childMinusGuideX: children[0].left - rect('guide').left,
      headerToFirstChildY: children[0].top - header.top,
      firstChildPitch: children[1].top - children[0].top,
      secondChildPitch: children[2].top - children[1].top,
      innerContentHeight: inner.height,
    },
  };
}), null, 2));
await page.close();
await browser.close();
