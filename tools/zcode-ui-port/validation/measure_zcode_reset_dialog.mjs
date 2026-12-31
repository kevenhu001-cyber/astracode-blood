import fs from 'node:fs';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';
const browser=await chromium.connectOverCDP('http://localhost:9229');
const page=browser.contexts()[0].pages()[0];
const data=await page.evaluate(()=>{
 const rect=(el)=>{if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};
 const css=(el)=>{if(!el)return null;const c=getComputedStyle(el);return {fontSize:c.fontSize,lineHeight:c.lineHeight,color:c.color,background:c.backgroundColor,borderColor:c.borderColor,borderWidth:c.borderWidth,borderRadius:c.borderRadius,padding:c.padding,fontFamily:c.fontFamily,fontWeight:c.fontWeight,display:c.display,gap:c.gap,opacity:c.opacity,boxShadow:c.boxShadow}};
 const dialog=document.querySelector('[data-slot="dialog-content"]');
 const title=dialog?.querySelector('h2');
 const desc=dialog?.querySelector('p');
 const footer=[...dialog?.querySelectorAll('button')??[]];
 const overlay=[...document.querySelectorAll('[data-slot="dialog-overlay"]')].at(-1);
 return {dialog:{rect:rect(dialog),css:css(dialog),text:dialog?.innerText},title:{rect:rect(title),css:css(title),text:title?.textContent},description:{rect:rect(desc),css:css(desc),text:desc?.textContent},buttons:footer.map(e=>({rect:rect(e),css:css(e),text:e.innerText})),overlay:{rect:rect(overlay),css:css(overlay)}};
});
fs.writeFileSync('/tmp/zcode-reset-dialog-measure.json',JSON.stringify(data,null,2));
console.log(JSON.stringify(data,null,2));
await browser.close();
