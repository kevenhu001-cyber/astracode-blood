import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const zcodeRoot=path.resolve(process.env.ZCODE_ROOT ?? '/home/ubuntu/repos/zcode');
const { chromium } = await import(pathToFileURL(path.join(zcodeRoot, 'node_modules/playwright-core/index.mjs')).href);
const out=process.argv[2] ?? '/tmp/radix-popper-measure.json';
const base=process.env.ZCODE_VITE_URL ?? 'http://127.0.0.1:5174';
const browser=await chromium.launch({executablePath:process.env.ZCODE_CHROME_BIN ?? '/home/ubuntu/.local/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:1280,height:800}});
page.on('pageerror',e=>console.error('[pageerror]',e.message));
await page.route(`**/radix-fixture*`,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html><body><div id="root"></div><script type="module">
import React from '/@fs${zcodeRoot}/packages/desktop/node_modules/.vite/deps/react.js';
import ReactDOMClient from '/@fs${zcodeRoot}/packages/desktop/node_modules/.vite/deps/react-dom_client.js';
import * as DropdownMenu from '/@fs${zcodeRoot}/node_modules/@radix-ui/react-dropdown-menu/dist/index.mjs';
const h=React.createElement;
function Fixture(){
 const q=new URLSearchParams(location.search);
 const x=Number(q.get('x')??'1200'), y=Number(q.get('y')??'300');
 const vw=Number(q.get('vw')??'1280'), vh=Number(q.get('vh')??'800');
 return h(DropdownMenu.Root,{open:true,modal:false},
  h(DropdownMenu.Trigger,{asChild:true},h('button',{style:{position:'fixed',left:x+'px',top:y+'px',width:'24px',height:'24px',padding:0,margin:0},id:'trigger'},'g')),
  h(DropdownMenu.Portal,null,h(DropdownMenu.Content,{side:'top',align:'end',sideOffset:2,style:{width:'208px',padding:'4px',border:'1px solid #ddd',borderRadius:'8px',background:'white',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:'2px'}},
   h(DropdownMenu.Item,{style:{height:'30.75px',boxSizing:'border-box'}},'Open in full view'),
   h(DropdownMenu.Item,{style:{height:'30.75px',boxSizing:'border-box'}},'Minimize')
  ))
 );
}
ReactDOMClient.createRoot(document.getElementById('root')).render(h(Fixture));
</script></body></html>`}));
const scenarios=[
 ['ample',{x:1200,y:300}],
 ['top-edge',{x:1200,y:10}],
 ['top-tight',{x:1200,y:70}],
 ['left-edge',{x:4,y:300}],
 ['right-edge',{x:1250,y:300}],
 ['bottom-edge',{x:1200,y:780}],
 ['right-outside',{x:1270,y:300}],
 ['top-exact-ish',{x:1200,y:76}],
 ['top-one-clear',{x:1200,y:77}],
 ['small-top',{x:1200,y:10,vw:1280,vh:100}],
 ['small-middle',{x:1200,y:50,vw:1280,vh:100}],
 ['small-bottom',{x:1200,y:80,vw:1280,vh:100}],
];
const results={};
for(const [name,p] of scenarios){
 await page.setViewportSize({width:p.vw??1280,height:p.vh??800});
 await page.goto(`${base}/radix-fixture?x=${p.x}&y=${p.y}`);
 await page.waitForSelector('[data-radix-popper-content-wrapper] [data-side]',{timeout:5000});
 await page.waitForTimeout(100);
 results[name]=await page.evaluate(()=>{
  const content=document.querySelector('[data-radix-popper-content-wrapper] [data-side]');
  const wrapper=document.querySelector('[data-radix-popper-content-wrapper]');
  const trigger=document.querySelector('#trigger');
  const rect=(el)=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
  return {trigger:rect(trigger),wrapper:rect(wrapper),content:rect(content),side:content.dataset.side,align:content.dataset.align,wrapperTransform:getComputedStyle(wrapper).transform,contentTransform:getComputedStyle(content).transform};
 });
}
fs.writeFileSync(out,JSON.stringify(results,null,2));
console.log(`wrote ${out}`);
await browser.close();
