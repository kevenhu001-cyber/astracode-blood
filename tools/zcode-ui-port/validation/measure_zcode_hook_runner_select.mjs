import fs from 'node:fs';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';
const out='/home/ubuntu/repos/astracode-blood/evidence/zcode-hooks-settings/reference/hook-runner-select-dom.json';
const browser=await chromium.connectOverCDP('http://localhost:9229');
const page=browser.contexts()[0].pages()[0];
await page.keyboard.press('Escape').catch(()=>{});
await page.waitForTimeout(120);
const trigger=page.locator('[role="combobox"]').filter({hasText:'Shell command'}).first();
await trigger.click();
await page.waitForTimeout(450);
const data=await page.evaluate(() => {
 function rect(el){if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}}
 function css(el){if(!el)return null;const cs=getComputedStyle(el);return {color:cs.color,backgroundColor:cs.backgroundColor,borderColor:cs.borderColor,borderRadius:cs.borderRadius,fontFamily:cs.fontFamily,fontSize:cs.fontSize,fontWeight:cs.fontWeight,lineHeight:cs.lineHeight,padding:[cs.paddingLeft,cs.paddingTop,cs.paddingRight,cs.paddingBottom],gap:cs.gap,display:cs.display,transform:cs.transform}}
 function pack(el){if(!el)return null;return {rect:rect(el),css:css(el),tag:el.tagName,cls:String(el.className),text:el.textContent.trim()}}
 const triggers=[...document.querySelectorAll('[role="combobox"]')];
 const trigger=triggers.find(x=>x.textContent.includes('Shell command'));
 const content=document.querySelector('[data-radix-select-content], [role="listbox"]')?.closest('div') || document.querySelector('[role="listbox"]')?.parentElement;
 const viewport=content?.querySelector('[data-radix-select-viewport]') || content?.querySelector('[data-radix-select-viewport], .p-1') || content?.firstElementChild;
 const items=[...document.querySelectorAll('[role="option"]')].map((item,index)=>({
   index,
   text:item.textContent.trim(),
   selected:item.getAttribute('aria-selected'),
   highlighted:item.getAttribute('data-highlighted') !== null,
   state:item.getAttribute('data-state'),
   item:pack(item),
   label:pack(item.querySelector('[data-radix-select-item-text]') || item.firstElementChild),
   indicator:pack(item.querySelector('[data-radix-select-item-indicator]') || item.querySelector('svg')?.parentElement),
   check:pack(item.querySelector('svg'))
 }));
 return {viewport:{w:innerWidth,h:innerHeight},trigger:pack(trigger),content:pack(content),menuViewport:pack(viewport),items,body:document.body.innerText};
});
fs.writeFileSync(out,JSON.stringify(data,null,2));
await page.keyboard.press('Escape');
await browser.close();
