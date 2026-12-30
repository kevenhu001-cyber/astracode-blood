// Browser CSS-contract probe for the ZCode switch-mode plan card.
// The DOM and styles mirror packages/ui/src/ToolCallBlocks/renderers/switch-mode.tsx,
// button.tsx, markdown-list.tsx and MessageResponse's markdown wrapper for the fixture.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
const width = Number(process.env.PROBE_CARD_WIDTH ?? 448);
await page.setViewportSize({ width: width + 80, height: 430 });
const font = 'ui-sans-serif,system-ui,sans-serif';
const subtle = 'rgba(212,212,212,.6)';
const subtlest = 'rgba(212,212,212,.3)';
const notepad = '<svg id="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M12 2v4"/><path d="M16 2v4"/><rect width="16" height="18" x="4" y="4" rx="2"/><path d="M8 10h6"/><path d="M8 14h8"/><path d="M8 18h5"/></svg>';
const copy = '<svg id="copy-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
const arrow = '<svg id="arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
const lines = [
  'Inspect the current workspace and identify the smallest safe change.',
  'Patch the implementation behind the existing architecture.',
  'Run focused tests, then broader regression checks.',
  'Review the diff before committing.',
];
const items = lines.map((line, i) => `<li id="item-${i + 1}" style="padding-left:4px;color:${subtle};font-size:14px">${line}</li>`).join('');
const html = `<html style="line-height:1.5"><head><style>
  *{box-sizing:border-box;margin:0;padding:0}
  #list{list-style-position:inside;list-style-type:decimal;margin:12px 0 0;padding:0}
  #list li{padding-left:4px}
  #list li+li{margin-top:6px}
  #list li::marker{color:${subtlest}}
</style></head><body style="background:#161616;color:#f5f5f5;font-family:${font};font-size:14px;line-height:1.5"><div style="padding:24px">
<section id="card" role="button" aria-label="Open plan in side pane" style="width:${width}px;min-width:0;overflow:hidden;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:#2b2b2b;color:#f5f5f5;box-shadow:0 1px 2px rgba(0,0,0,.05)">
<header id="header" style="display:flex;height:40px;min-width:0;align-items:flex-start;gap:8px;padding:16px 16px 0">
  <div id="title-row" style="display:flex;flex-shrink:0;align-items:center;gap:8px;color:${subtle}">${notepad}<h3 id="title" style="font-size:14px;line-height:21px;font-weight:500;color:${subtle}">Plan</h3></div>
  <div style="margin-left:auto;display:flex;flex-shrink:0;align-items:center;gap:4px"><button id="copy" aria-label="Copy plan" style="display:inline-flex;width:24px;height:24px;align-items:center;justify-content:center;border:0;border-radius:6px;background:transparent;color:#f5f5f5;padding:0">${copy}</button></div>
</header>
<div id="content-shell" style="position:relative;overflow:hidden">
  <div id="content-viewport" style="max-height:256px;overflow:hidden;padding:8px 16px 48px;mask-image:linear-gradient(to bottom,black 0%,black 30%,transparent 100%);-webkit-mask-image:linear-gradient(to bottom,black 0%,black 30%,transparent 100%)">
    <div id="message" style="width:100%;min-width:0;overflow-wrap:break-word;font-size:14px;line-height:1.75;letter-spacing:.025em;color:#f5f5f5">
      <h2 id="heading" style="margin:0 0 16px;font-size:16px;font-weight:600;line-height:1.75;color:#f5f5f5">Implementation plan</h2>
      <ol id="list">${items}</ol>
    </div>
  </div>
  <button id="view-full" style="position:absolute;bottom:24px;left:50%;transform:translateX(-50%);display:inline-flex;height:40px;align-items:center;justify-content:center;gap:4px;border:0;border-radius:9999px;background:#fff;color:#000;padding:0 18px 0 24px;font-family:${font};font-size:14px;line-height:22.75px;box-shadow:0 1px 2px rgba(0,0,0,.05)"><span id="view-label">View full plan</span>${arrow}</button>
</div>
</section>
</div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-switch-mode.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id)?.getBoundingClientRect().toJSON() ?? null;
  const style = (id) => {
    const cs = getComputedStyle(document.getElementById(id) ?? document.body);
    return { color: cs.color, backgroundColor: cs.backgroundColor, fontSize: cs.fontSize, lineHeight: cs.lineHeight, fontWeight: cs.fontWeight, letterSpacing: cs.letterSpacing };
  };
  return {
    card: rect('card'), header: rect('header'), titleRow: rect('title-row'), icon: rect('icon'), title: rect('title'), copy: rect('copy'), copyIcon: rect('copy-icon'),
    contentShell: rect('content-shell'), contentViewport: rect('content-viewport'), message: rect('message'), heading: rect('heading'), list: rect('list'),
    item1: rect('item-1'), item2: rect('item-2'), item3: rect('item-3'), item4: rect('item-4'),
    viewFull: rect('view-full'), viewLabel: rect('view-label'), arrow: rect('arrow'),
    styles: { card: style('card'), title: style('title'), heading: style('heading'), item: style('item-1'), viewFull: style('view-full') },
    gaps: {
      iconToTitle: rect('title').x - (rect('icon').x + rect('icon').width),
      headerToContent: rect('content-viewport').y - (rect('header').y + rect('header').height),
      headingToList: rect('list').y - (rect('heading').y + rect('heading').height),
      item1To2: rect('item-2').y - (rect('item-1').y + rect('item-1').height),
      item2To3: rect('item-3').y - (rect('item-2').y + rect('item-2').height),
      buttonBottom: (rect('content-shell').y + rect('content-shell').height) - (rect('view-full').y + rect('view-full').height),
      cardBottom: (rect('card').y + rect('card').height) - (rect('content-shell').y + rect('content-shell').height),
      labelToArrow: rect('arrow').x - (rect('view-label').x + rect('view-label').width),
    },
  };
}), null, 2));
await page.close();
await browser.close();
