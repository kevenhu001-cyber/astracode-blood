// Browser CSS-contract probe for ZCode web-fetch/read rows inside an explore group.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 620, height: 160 });
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font:14px/1.5 sans-serif"><div id="root" style="padding:0">
<div id="header" style="display:flex;align-items:center;gap:8px;height:21px"><span id="header-icon" style="display:block;width:16px;height:16px"></span><span id="header-label">Explore 3 items</span></div>
<div id="scroll" style="margin-top:8px;max-height:456px;overflow-y:auto">
<div id="inner" style="position:relative;margin-left:8px;padding-left:16px;display:flex;flex-direction:column;gap:8px"><div id="guide" style="position:absolute;left:0;top:0;bottom:0;width:0;border-left:1px solid rgb(45,45,45)"></div>
<div class="child" id="child0" style="height:21px;display:flex;align-items:center;gap:8px"><span class="icon" id="icon0" style="width:16px;height:16px"></span><span id="label0">Fetch http://127.0.0.1:18235/hello.txt</span></div>
<div class="child" id="child1" style="height:21px;display:flex;align-items:center;gap:8px"><span class="icon" id="icon1" style="width:16px;height:16px"></span><span id="label1">Searched Find blood language</span></div>
<div class="child" id="child2" style="height:21px;display:flex;align-items:center;gap:8px"><span class="icon" id="icon2" style="width:16px;height:16px"></span><span id="label2">Read hello.txt</span></div>
</div></div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-web-rows.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  const header = rect('header');
  const headerLabel = rect('header-label');
  const guide = rect('guide');
  const children = [rect('child0'), rect('child1'), rect('child2')];
  const labels = [rect('label0'), rect('label1'), rect('label2')];
  return {
    header,
    headerLabel,
    scroll: rect('scroll'),
    inner: rect('inner'),
    guide,
    children,
    labels,
    derived: {
      guideMinusHeaderX: guide.left - header.left,
      childMinusGuideX: children[0].left - guide.left,
      headerLabelToChildLabelX: labels[0].left - headerLabel.left,
      childLabelAlignment: labels[1].left - labels[0].left,
      firstChildPitch: children[1].top - children[0].top,
      secondChildPitch: children[2].top - children[1].top,
      guideHeight: guide.height,
    },
  };
}), null, 2));
await page.close();
await browser.close();
