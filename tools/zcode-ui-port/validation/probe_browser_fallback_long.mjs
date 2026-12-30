// Browser CSS-contract probe for the ZCode fallback tool detail geometry.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 260 });
const html = `<html style="line-height:1.5"><head><style>
#panel > section + section { margin-top:12px;border-top:1px solid rgba(255,255,255,.1);padding-top:12px }
section > div[data-content] { margin-top:8px }
</style></head><body style="margin:0;background:#161616;color:#f5f5f5;font:14px/1.5 sans-serif"><div id="outer" style="width:968px;padding-top:8px;box-sizing:border-box">
<div id="panel" data-fallback-details style="min-width:0;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.02);padding:12px;box-sizing:border-box">
<section id="parameters-section" style="min-width:0">
<header id="parameters-header" style="display:flex;min-height:24px;align-items:center;justify-content:space-between;gap:8px;font:12px/1.5 sans-serif;color:rgba(212,212,212,.6)"><h4 id="parameters-label" style="margin:0;font:inherit">Parameters</h4><button id="parameters-copy" style="display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:#f5f5f5;padding:0;box-sizing:border-box"><svg id="parameters-copy-icon" width="14" height="14"></svg></button></header>
<div id="parameters-content" data-content data-fallback-scroll style="max-height:240px;min-width:0;overflow:auto;font:14px/1.5 sans-serif;color:rgba(212,212,212,.6)"><p id="no-parameters" style="margin:0">No parameters</p></div>
</section>
<section id="result-section" style="min-width:0">
<header id="result-header" style="display:flex;min-height:24px;align-items:center;justify-content:space-between;gap:8px;font:12px/1.5 sans-serif;color:rgba(212,212,212,.6)"><h4 id="result-label" style="margin:0;font:inherit">Result</h4><button id="result-copy" style="display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:#f5f5f5;padding:0;box-sizing:border-box"><svg id="result-copy-icon" width="14" height="14"></svg></button></header>
<div id="result-content" data-content data-fallback-scroll style="max-height:240px;min-width:0;overflow:auto;font:14px/1.5 sans-serif;color:rgba(212,212,212,.6)"><pre id="result-value" style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 ui-monospace,monospace">[\n  "task0",\n  "task1",\n  "task2",\n  "task3",\n  "task4",\n  "task5",\n  "task6",\n  "task7",\n  "task8",\n  "task9",\n  "task10",\n  "task11",\n  "task12",\n  "task13",\n  "task14",\n  "task15",\n  "task16",\n  "task17",\n  "task18",\n  "task19",\n  "task20",\n  "task21",\n  "task22",\n  "task23",\n  "task24",\n  "task25",\n  "task26",\n  "task27",\n  "task28",\n  "task29"\n]</pre></div>
</section>
</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-fallback-long.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {
    outer: rect('outer'),
    panel: rect('panel'),
    parametersSection: rect('parameters-section'),
    parametersHeader: rect('parameters-header'),
    parametersLabel: rect('parameters-label'),
    parametersCopy: rect('parameters-copy'),
    parametersContent: rect('parameters-content'),
    noParameters: rect('no-parameters'),
    resultSection: rect('result-section'),
    resultHeader: rect('result-header'),
    resultCopy: rect('result-copy'),
    resultContent: rect('result-content'),
    resultValue: rect('result-value'),
    computed: {
      panelBackground: getComputedStyle(document.getElementById('panel')).backgroundColor,
      panelBorder: getComputedStyle(document.getElementById('panel')).borderTopColor,
      resultSectionBorder: getComputedStyle(document.getElementById('result-section')).borderTopColor,
    },
  };
}), null, 2));
await page.close();
await browser.close();
