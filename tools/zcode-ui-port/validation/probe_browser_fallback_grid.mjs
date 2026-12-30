// Browser CSS-contract probe for the ZCode fallback tool detail geometry.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 260 });
const html = `<html style="line-height:1.5"><head><style>
#panel > section + section { margin-top:12px;border-top:1px solid rgba(255,255,255,.1);padding-top:12px }
section > div[data-content] { margin-top:8px }
dl,dt,dd { margin:0;padding:0 }
</style></head><body style="margin:0;background:#161616;color:#f5f5f5;font:14px/1.5 sans-serif"><div id="outer" style="width:968px;padding-top:8px;box-sizing:border-box">
<div id="panel" data-fallback-details style="min-width:0;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.02);padding:12px;box-sizing:border-box">
<section id="parameters-section" style="min-width:0">
<header id="parameters-header" style="display:flex;min-height:24px;align-items:center;justify-content:space-between;gap:8px;font:12px/1.5 sans-serif;color:rgba(212,212,212,.6)"><h4 id="parameters-label" style="margin:0;font:inherit">Parameters</h4><button id="parameters-copy" style="display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:#f5f5f5;padding:0;box-sizing:border-box"><svg id="parameters-copy-icon" width="14" height="14"></svg></button></header>
<div id="parameters-content" data-content data-fallback-scroll style="max-height:240px;min-width:0;overflow:auto;font:14px/1.5 sans-serif;color:rgba(212,212,212,.6)"><dl id="parameter-grid" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);column-gap:12px;row-gap:6px">
<div id="row-0" style="display:contents"><dt id="key-0" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;color:rgba(212,212,212,.3)">text</dt><dd id="value-0" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere">hello</dd></div>
<div id="row-1" style="display:contents"><dt id="key-1" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;color:rgba(212,212,212,.3)">count</dt><dd id="value-1" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere">2</dd></div>
<div id="row-2" style="display:contents"><dt id="key-2" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;color:rgba(212,212,212,.3)">flag</dt><dd id="value-2" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere">true</dd></div>
<div id="row-3" style="display:contents"><dt id="key-3" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;color:rgba(212,212,212,.3)">none</dt><dd id="value-3" style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere">null</dd></div>
</dl></div>
</section>
<section id="result-section" style="min-width:0">
<header id="result-header" style="display:flex;min-height:24px;align-items:center;justify-content:space-between;gap:8px;font:12px/1.5 sans-serif;color:rgba(212,212,212,.6)"><h4 id="result-label" style="margin:0;font:inherit">Result</h4><button id="result-copy" style="display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:#f5f5f5;padding:0;box-sizing:border-box"><svg id="result-copy-icon" width="14" height="14"></svg></button></header>
<div id="result-content" data-content data-fallback-scroll style="max-height:240px;min-width:0;overflow:auto;font:14px/1.5 sans-serif;color:rgba(212,212,212,.6)"><pre id="result-value" style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 ui-monospace,monospace">[]</pre></div>
</section>
</div></div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-fallback-grid.png' });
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
    parameterGrid: rect('parameter-grid'),
    key0: rect('key-0'),
    value0: rect('value-0'),
    key1: rect('key-1'),
    value1: rect('value-1'),
    key3: rect('key-3'),
    value3: rect('value-3'),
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
