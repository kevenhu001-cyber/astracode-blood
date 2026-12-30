// Browser CSS-contract probe for the ZCode TaskStop summary row and expanded detail panel.
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP(process.env.CHROME_CDP ?? 'http://localhost:29229');
const ctx = browser.contexts()[0] ?? await browser.newContext();
const page = await ctx.newPage();
await page.setViewportSize({ width: 1040, height: 340 });
const font = 'ui-sans-serif,system-ui,sans-serif';
const mono = 'ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace';
const icon = '<svg id="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><rect x="9" y="9" width="6" height="6" rx="1"/></svg>';
const chevron = '<svg id="chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
const row = `<div id="row" style="display:inline-flex;max-width:100%;cursor:pointer;align-items:center;gap:8px;text-align:left;font-family:${font};font-size:14px;line-height:1.5"><span id="icon-slot" style="flex-shrink:0;color:rgba(212,212,212,.6)">${icon}</span><span id="kind" style="font-weight:400;white-space:nowrap;flex-shrink:0;color:rgba(212,212,212,.6)">Stop task</span><div id="content" style="min-width:0;display:flex;max-width:100%;align-items:center;gap:8px;font-weight:400;color:rgba(212,212,212,.6)"><code id="primary" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:${mono};font-size:14px">0123456789ab</code></div><span id="chevron-slot" style="flex-shrink:0;color:rgba(212,212,212,.3)">${chevron}</span></div>`;
const field = (id, label, value, valueStyle, extra = '') => `<div id="${id}" style="${extra}"><dt id="${id}-label" style="margin:0;font-family:${font};font-size:14px;line-height:21px;font-weight:500;color:rgba(212,212,212,.6)">${label}</dt><dd id="${id}-value" style="margin:4px 0 0;white-space:pre-wrap;overflow-wrap:break-word;font-size:14px;color:#f5f5f5;${valueStyle}">${value}</dd></div>`;
const command = 'printf &#39;stop-me\\n&#39;; sleep 300';
const detail = `<div id="detail" style="padding-top:8px;width:968px"><div id="panel" style="box-sizing:border-box;border-radius:8px;border:1px solid rgba(212,212,212,.12);background:#202020;padding:12px 16px;width:968px"><dl id="group" style="margin:0;padding:0">${field('type','Task type','background_task',`font-family:${mono};line-height:21px`)}${field('command','Command',command,`font-family:${mono};line-height:21px`,'margin-top:12px')}${field('result','Result','Successfully stopped task: 0123456789ab',`font-family:${font};line-height:20px`,'margin-top:12px')}</dl></div></div>`;
const html = `<html style="line-height:1.5"><body style="margin:0;background:#161616;color:#f5f5f5;font-family:${font};font-size:14px;line-height:1.5"><div style="padding-left:24px;padding-top:24px;width:968px">${row}${detail}</div></body></html>`;
await page.goto(`data:text/html,${encodeURIComponent(html)}`);
await page.screenshot({ path: process.argv[2] ?? '/tmp/browser-task-stop.png' });
console.log(JSON.stringify(await page.evaluate(() => {
  const rect = (id) => document.getElementById(id).getBoundingClientRect().toJSON();
  return {
    row: rect('row'), icon: rect('icon'), kind: rect('kind'), content: rect('content'), primary: rect('primary'), chevron: rect('chevron'),
    detail: rect('detail'), panel: rect('panel'), group: rect('group'),
    type: rect('type'), typeLabel: rect('type-label'), typeValue: rect('type-value'),
    command: rect('command'), commandLabel: rect('command-label'), commandValue: rect('command-value'),
    result: rect('result'), resultLabel: rect('result-label'), resultValue: rect('result-value'),
    gaps: {
      iconToKind: rect('kind').x - (rect('icon').x + rect('icon').width),
      kindToContent: rect('content').x - (rect('kind').x + rect('kind').width),
      labelToTypeValue: rect('type-value').y - (rect('type-label').y + rect('type-label').height),
      typeToCommand: rect('command').y - (rect('type').y + rect('type').height),
      commandToResult: rect('result').y - (rect('command').y + rect('command').height),
    },
  };
}), null, 2));
await page.close();
await browser.close();
