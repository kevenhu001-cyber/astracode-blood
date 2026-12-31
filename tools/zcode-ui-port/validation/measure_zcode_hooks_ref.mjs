import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';
const browser=await chromium.connectOverCDP('http://localhost:9229');
const page=browser.contexts()[0].pages()[0];
const data=await page.evaluate(() => {
 function rect(el){if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}}
 function css(el){if(!el)return null;const cs=getComputedStyle(el);return {color:cs.color,backgroundColor:cs.backgroundColor,borderColor:cs.borderColor,borderRadius:cs.borderRadius,fontFamily:cs.fontFamily,fontSize:cs.fontSize,fontWeight:cs.fontWeight,lineHeight:cs.lineHeight,padding:[cs.paddingLeft,cs.paddingTop,cs.paddingRight,cs.paddingBottom],gap:cs.gap,display:cs.display}}
 function pack(el){if(!el)return null;return {rect:rect(el),css:css(el),tag:el.tagName,cls:String(el.className),text:el.textContent.trim()}}
 const buttons=[...document.querySelectorAll('button')];
 const scope=buttons.find(b=>b.textContent.includes('This computer'));
 const search=document.querySelector('input[placeholder="Search hooks..."]');
 const installed=[...document.querySelectorAll('h3')].find(x=>x.textContent.trim().startsWith('Installed'));
 const header=installed?.closest('div.flex');
 const refresh=buttons.find(b=>b.getAttribute('aria-label')?.includes('Refresh') || b.querySelector('svg.lucide-refresh-ccw'));
 const newButton=buttons.filter(b=>/^New/.test(b.textContent.trim())).at(-1);
 const rows=[...document.querySelectorAll('[data-testid="configured-hook-row"]')];
 const list=rows[0]?.parentElement?.parentElement;
 const sep=list ? [...list.children].map(x=>x.querySelector(':scope > .h-px')).find(Boolean) : null;
 const rowData=rows.map(row=>{
   const iconBox=row.querySelector(':scope > .size-9');
   const svg=iconBox?.querySelector('svg');
   const copy=row.querySelector(':scope > .min-w-0');
   const title=copy?.querySelector('span.truncate');
   const command=copy?.querySelector('p');
   const actions=row.querySelector(':scope > div.col-start-2, :scope > div.flex.shrink-0');
   const sw=row.querySelector('[role="switch"],button[aria-checked],button[data-state]');
   return {row:pack(row),iconBox:pack(iconBox),svg:pack(svg),copy:pack(copy),title:pack(title),command:pack(command),actions:pack(actions),switch:pack(sw)};
 });
 return {viewport:{w:innerWidth,h:innerHeight},scope:pack(scope),search:pack(search),installed:pack(installed),header:pack(header),refresh:pack(refresh),newButton:pack(newButton),list:pack(list),separator:pack(sep),rows:rowData,body:document.body.innerText};
});
console.log(JSON.stringify(data,null,2));
await browser.close();
