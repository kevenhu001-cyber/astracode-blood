import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const zcodeRoot = path.resolve(process.env.ZCODE_ROOT ?? '/home/ubuntu/repos/zcode');
const { chromium } = await import(pathToFileURL(path.join(zcodeRoot, 'node_modules/playwright-core/index.mjs')).href);
const outDir = process.argv[2] ?? '/tmp/zcode-command-center-reference';
fs.mkdirSync(outDir, { recursive: true });

const base = new URL(process.env.ZCODE_VITE_URL ?? 'http://127.0.0.1:5174/');
const componentModule = `/@fs${zcodeRoot}/packages/ui/src/command-center/CommandCenterDialog.tsx`;
const stylesModule = `/@fs${zcodeRoot}/packages/ui/src/styles.css`;
const componentUrl = `${base.origin}${componentModule}`;
const componentSource = await (await fetch(componentUrl)).text();
const reactModule = componentSource.match(/import __vite__cjsImport3_react from "([^"]+)"/)?.[1];
const reactDomModule = `/@fs${zcodeRoot}/packages/desktop/node_modules/.vite/deps/react-dom_client.js`;
if (!reactModule) throw new Error('could not discover transformed React module URL');

const messages = {
  'quickPick.title': 'Command palette',
  'quickPick.description': 'Search and run commands available in this workspace.',
  'commandCenter.placeholder': 'Search actions, tasks, or files',
  'commandCenter.noResults': 'No related results',
  'commandCenter.scopeTabs': 'Command center sections',
  'commandCenter.scope.all': 'All',
  'commandCenter.scope.commands': 'Actions',
  'commandCenter.scope.conversations': 'Tasks',
  'commandCenter.scope.files': 'Files',
  'commandCenter.history': 'Search history',
  'commandCenter.clearHistory': 'Clear search history',
  'commandCenter.expandHistory': 'Expand search history',
  'commandCenter.collapseHistory': 'Collapse search history',
  'commandCenter.section.recentChanges': 'Recent changes',
  'commandCenter.section.recentTasks': 'Recent tasks',
  'commandCenter.section.conversations': 'Tasks',
  'commandCenter.section.files': 'Files',
  'commandCenter.empty.recentChanges': 'No recent changes in current task',
  'commandCenter.empty.recentTasks': 'No recent tasks',
  'commandCenter.moreResults': 'Show more results',
  'quickPick.section.suggested': 'Suggested',
  'quickPick.section.chat': 'Chat',
  'quickPick.section.navigation': 'Navigation',
  'quickPick.section.panels': 'Panels',
  'quickPick.section.configure': 'Configure',
  'quickPick.section.app': 'Application',
  'taskList.untitled': 'New task',
  'taskSearch.loading': 'Searching tasks...',
  'sidePane.openFileLoading': 'Loading files...',
  'taskList.justNow': 'now',
  'taskList.minutesAgo': '{minutes}m',
  'taskList.hoursAgo': '{hours}h',
  'taskList.daysAgo': '{days}d',
  'fixture.newChat': 'New chat',
  'fixture.searchChats': 'Search chats',
  'fixture.openFiles': 'Open Files',
  'fixture.chooseModel': 'Choose model',
  'fixture.openSettings': 'Open settings',
  'fixture.copyPath': 'Copy workspace path',
};
const mockUseServices = `export function useServices() {
  return { fileService: {
    listWorkspaceFilesLength: async () => window.__ccFileCount ?? 0,
    listWorkspaceFilesRange: async () => window.__ccPackedFiles ?? '',
  } };
}
export function useOptionalServices() { return useServices(); }
`;
const mockUseGlobalTaskList = `export function useGlobalTaskList(params) {
  const source = params.kind === 'all' ? (window.__ccSearchTasks ?? []) : (window.__ccRecentTasks ?? []);
  const query = String(params.searchQuery ?? '').trim().toLocaleLowerCase();
  const items = query ? source.filter((task) => String(task.title ?? '').toLocaleLowerCase().includes(query) || String(task.searchSnippet ?? '').toLocaleLowerCase().includes(query)) : source;
  return { items, total: items.length, hasMore: false, loading: false, syncingRemoteWorkspaces: false, refresh: async () => {} };
}
`;
const mockIntl = `const messages = ${JSON.stringify(messages)};
export function useZCodeIntl() {
  return { intl: { formatMessage(desc, values = {}) {
    let text = messages[desc.id] ?? desc.id;
    for (const [key, value] of Object.entries(values)) text = text.replaceAll('{' + key + '}', String(value));
    return text;
  } } };
}
`;

const browser = await chromium.launch({
  executablePath: process.env.ZCODE_CHROME_BIN ?? '/home/ubuntu/.local/bin/google-chrome',
  headless: process.env.ZCODE_CHROME_HEADLESS !== '0',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: Number(process.env.ZCODE_REF_WIDTH ?? 1280), height: Number(process.env.ZCODE_REF_HEIGHT ?? 800) } });
page.on('console', (msg) => console.error(`[browser:${msg.type()}]`, msg.text()));
page.on('pageerror', (error) => console.error('[pageerror]', error.message));
await page.route('**/*', async (route) => {
  const url = new URL(route.request().url());
  const pathname = decodeURIComponent(url.pathname);
  if (url.origin === base.origin && pathname === '/@vite/client') {
    return route.fulfill({ contentType: 'text/javascript', body: `export class ErrorOverlay extends HTMLElement {}
export function createHotContext() { return { data:{}, send(){}, on(){}, off(){}, accept(){}, dispose(){}, prune(){}, decline(){}, invalidate(){} }; }
export function injectQuery(url, query) { return url + (url.includes('?') ? '&' : '?') + query; }
export function removeStyle(id) { document.querySelectorAll('style[data-vite-dev-id="' + id + '"]').forEach((el) => el.remove()); }
export function updateStyle(id, content) { removeStyle(id); const style = document.createElement('style'); style.setAttribute('type','text/css'); style.setAttribute('data-vite-dev-id', id); style.textContent = content; document.head.appendChild(style); }` });
  }
  if (pathname.endsWith('/packages/ui/src/hooks/useServices.tsx')) {
    return route.fulfill({ contentType: 'text/javascript', body: mockUseServices });
  }
  if (pathname.endsWith('/packages/ui/src/hooks/useGlobalTaskList.ts')) {
    return route.fulfill({ contentType: 'text/javascript', body: mockUseGlobalTaskList });
  }
  if (pathname.endsWith('/packages/ui/src/i18n/IntlProvider.tsx')) {
    return route.fulfill({ contentType: 'text/javascript', body: mockIntl });
  }
  if (url.origin === base.origin && url.pathname === '/command-center-fixture') {
    const html = `<!doctype html><html class="theme-zai-light"><head><meta charset="utf-8"><script type="module">import { injectIntoGlobalHook } from "/@react-refresh"; injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => (type) => type; window.__vite_plugin_react_preamble_installed__ = true;</script><style>html,body{margin:0;background:#f8f8f8}</style></head><body><div id="root"></div><script type="module">
window.__ccFileCount = 5;
window.__ccPackedFiles = 'file\\tapp.js\\nfile\\talpha-one.txt\\nfile\\talpha-two.txt\\nfile\\talpha-three.txt\\nfile\\tsrc/main.ts';
const historyKey = 'zcode-command-center-search-history:ws';
if (new URLSearchParams(location.search).has('history')) {
  localStorage.setItem(historyKey, JSON.stringify([{ query:'workflow', scope:'conversations', updatedAt:Date.now() }]));
} else {
  localStorage.removeItem(historyKey);
}
window.__ccRecentTasks = [
  { taskId:'active', title:'Active current task', workspacePath:'/repo', workspaceIdentity:'ws', createdAt:Date.now()-100000, updatedAt:Date.now()-1000, mode:'agent' },
  { taskId:'recent-a', title:'Exercise tools workflow', workspacePath:'/repo', workspaceIdentity:'ws', createdAt:Date.now()-200000, updatedAt:Date.now()-120000, mode:'agent' },
  { taskId:'recent-b', title:'Measure command center', workspacePath:'/repo', workspaceIdentity:'ws', createdAt:Date.now()-300000, updatedAt:Date.now()-240000, mode:'agent' },
];
window.__ccSearchTasks = [
  { taskId:'recent-a', title:'Exercise tools workflow', workspacePath:'/repo', workspaceIdentity:'ws', createdAt:Date.now()-200000, updatedAt:Date.now()-120000, mode:'agent', searchSnippet:'exercise tools in the real transcript', searchSnippets:['exercise tools in the real transcript'] },
];
window.__ccStep = 'react-import'; const React = (await import(${JSON.stringify(reactModule)})).default;
window.__ccStep = 'react-dom-import'; const { createRoot } = (await import(${JSON.stringify(reactDomModule)})).default;
window.__ccStep = 'styles-import'; await import(${JSON.stringify(stylesModule)}); const fixtureStyle = document.createElement('style'); fixtureStyle.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(fixtureStyle);
window.__ccStep = 'component-import'; const mod = await import(${JSON.stringify(componentModule)});
const command = (id, sectionId, titleId, icon, shortcut, keywords=[]) => ({ id, sectionId, titleId, icon, shortcut, keywords, run() { window.__ccCommandRun = id; } });
const commands = [
  command('new-chat','suggested','fixture.newChat','message','Ctrl+N',['new','chat']),
  command('search-chats','navigation','fixture.searchChats','browser','',['search','chats']),
  command('open-files','panels','fixture.openFiles','folder','',['files']),
  command('choose-model','configure','fixture.chooseModel','settings','Ctrl+M',['model']),
  command('open-settings','configure','fixture.openSettings','settings','Ctrl+,',['settings']),
  command('copy-path','app','fixture.copyPath','folder','',['copy','workspace','path']),
];
const props = {
  open: true,
  commands,
  workspaceAbsPath: '/repo',
  workspaceIdentity: 'ws',
  activeTaskId: 'active',
  activeTaskChangeSummary: { files: [
    { path:'/repo/app.js', added: 12, removed: 3, lastTurnIndex: 2, writeCount: 1 },
    { path:'/repo/src/main.ts', added: 4, removed: 1, lastTurnIndex: 1, writeCount: 1 },
  ] },
  workspaceTabs: [{ workspacePath:'/repo', workspaceIdentity:'ws', label:'repo' }],
  onOpenChange() {}, onSelectTask() {}, onSearchResultHighlightRequest() {}, onOpenCodeViewer() {},
};
window.__ccStep = 'render'; createRoot(document.getElementById('root')).render(React.createElement(mod.CommandCenterDialog, props));
window.__ccReady = true; document.body.dataset.ccReady = 'true';
</script></body></html>`;
    return route.fulfill({ contentType: 'text/html', body: html });
  }
  return route.continue();
});
await page.goto(`${base.origin}/command-center-fixture`, { waitUntil: 'domcontentloaded', timeout: 15000 });
try {
  await page.waitForSelector('body[data-cc-ready="true"]', { timeout: 60000 });
} catch (error) {
  const state = await page.evaluate(() => ({ step: window.__ccStep, ready: window.__ccReady, root: document.getElementById('root')?.innerHTML.slice(0, 500), body: document.body.innerText.slice(0, 500), resources: performance.getEntriesByType('resource').slice(-20).map((r) => r.name) })).catch((evalError) => ({ evalError: String(evalError) }));
  console.error('fixture did not become ready', JSON.stringify(state, null, 2));
  throw error;
}
await page.waitForSelector('[data-slot="dialog-content"]', { timeout: 15000 });
await page.waitForTimeout(250);

async function measure(name) {
  const result = await page.evaluate(() => {
    const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x:r.x,y:r.y,w:r.width,h:r.height }; };
    const computedOf = (el,names) => { if (!el) return null; const c=getComputedStyle(el); return Object.fromEntries(names.map((name)=>[name,c[name]])); };
    const dialog = document.querySelector('[data-slot="dialog-content"]');
    const command = dialog?.querySelector('[data-slot="command"]');
    const inputWrap = dialog?.querySelector('.border-b input')?.parentElement;
    const input = dialog?.querySelector('input');
    const tabs = [...(dialog?.querySelectorAll('[role="tab"]') ?? [])].map((el)=>({text:el.textContent.trim(),rect:rectOf(el),computed:computedOf(el,['height','paddingLeft','paddingRight','gap','borderRadius','borderWidth','borderColor','backgroundColor','fontSize','fontWeight','fontFamily','color'])}));
    const list = dialog?.querySelector('[data-slot="command-list"]');
    const groups = [...(dialog?.querySelectorAll('[data-slot="command-group"]') ?? [])].map((group)=>({rect:rectOf(group),heading:group.querySelector('[cmdk-group-heading]')?.textContent.trim(),headingRect:rectOf(group.querySelector('[cmdk-group-heading]')),headingComputed:computedOf(group.querySelector('[cmdk-group-heading]'),['height','minHeight','paddingLeft','paddingRight','paddingTop','paddingBottom','fontSize','lineHeight','fontWeight','color','display','alignItems']),computed:computedOf(group,['paddingLeft','paddingRight','paddingTop','paddingBottom'])}));
    const items = [...(dialog?.querySelectorAll('[data-slot="command-item"]') ?? [])].map((item)=>({text:item.textContent.trim(),rect:rectOf(item),computed:computedOf(item,['minHeight','height','paddingLeft','paddingRight','paddingTop','paddingBottom','gap','borderRadius','fontSize','lineHeight','fontFamily','color','backgroundColor'])}));
    const rows = items.map((item,i)=>({i, text:item.text, rect:item.rect}));
    return {
      viewport:{w:innerWidth,h:innerHeight},
      dialog:rectOf(dialog), dialogComputed:computedOf(dialog,['maxWidth','borderRadius','borderWidth','borderColor','backgroundColor','padding','boxShadow','top']),
      command:rectOf(command), commandComputed:computedOf(command,['padding','borderRadius','backgroundColor']),
      inputWrap:rectOf(inputWrap), inputWrapComputed:computedOf(inputWrap,['height','gap','paddingLeft','paddingRight','marginLeft','marginRight','borderRadius','borderWidth','borderColor','backgroundColor']),
      inputAncestors:(()=>{const out=[];let el=inputWrap;while(el&&el!==document.body&&out.length<8){out.push({tag:el.tagName,cls:el.className,slot:el.getAttribute('data-slot'),rect:rectOf(el),computed:computedOf(el,['paddingLeft','paddingRight','marginLeft','marginRight','transform','width'])});el=el.parentElement}return out})(),
      input:rectOf(input), inputComputed:computedOf(input,['fontSize','lineHeight','color']),
      searchIcon:rectOf(inputWrap?.querySelector('svg')), searchIconComputed:computedOf(inputWrap?.querySelector('svg'),['width','height','color']),
      tabs,
      list:rectOf(list), listComputed:computedOf(list,['maxHeight','paddingTop','paddingBottom']),
      groups,
      rows,
      buttons:[...(dialog?.querySelectorAll('button') ?? [])].map((el)=>({text:el.textContent.trim(),aria:el.getAttribute('aria-label'),rect:rectOf(el),computed:computedOf(el,['height','minHeight','paddingLeft','paddingRight','paddingTop','paddingBottom','gap','borderRadius','borderWidth','borderColor','backgroundColor','fontSize','lineHeight','fontWeight','color','display','alignItems'])})),
      marks:[...(dialog?.querySelectorAll('mark') ?? [])].map((el)=>({text:el.textContent,rect:rectOf(el),computed:computedOf(el,['height','lineHeight','fontSize','fontWeight','borderRadius','backgroundColor','color','display','paddingTop','paddingBottom','marginTop','marginBottom'])})),
      itemDetails: items,
      itemCount:items.length,
      bodyText:document.body.innerText,
    };
  });
  fs.writeFileSync(path.join(outDir, `${name}.json`), `${JSON.stringify(result, null, 2)}\n`);
  if (process.env.CAPTURE_SCREENSHOTS === '1') try {
        const cdp = await page.context().newCDPSession(page);
        const shot = await Promise.race([
          cdp.send('Page.captureScreenshot', { format: 'png' }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('CDP screenshot timed out')), 3000)),
        ]);
        fs.writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(shot.data, 'base64'));
      } catch (error) {
        console.error(`[screenshot:${name}]`, error.message);
      }
  return result;
}

const all = {};
all.default = await measure('default');
await page.locator('[data-slot="dialog-content"] input').fill('@alpha');
await page.waitForTimeout(180);
all.files = await measure('files-alpha');
await page.locator('[data-slot="dialog-content"] input').fill('exercise tools');
await page.waitForTimeout(180);
all.snippets = await measure('snippets');
await page.evaluate(() => {
  window.__ccSearchTasks = [
    { taskId:'plain-match', title:'Exercise tools workflow', workspacePath:'/repo', workspaceIdentity:'ws', createdAt:Date.now()-200000, updatedAt:Date.now()-120000, mode:'agent' },
  ];
});
await page.locator('[data-slot="dialog-content"] input').fill('workflow');
await page.waitForTimeout(180);
all.plainConversation = await measure('plain-conversation');
await page.goto(`${base.origin}/command-center-fixture?history=1`, { waitUntil: 'domcontentloaded', timeout: 15000 });
await page.waitForSelector('body[data-cc-ready="true"]', { timeout: 60000 });
await page.waitForSelector('[data-slot="dialog-content"]', { timeout: 15000 });
await page.waitForTimeout(250);
all.defaultHistory = await measure('default-history');
await page.evaluate(() => {
  window.__ccPackedFiles = 'file\talpha-one.txt\nfile\talpha-two.txt\nfile\talpha-three.txt\nfile\talpha-four.txt\nfile\talpha-five.txt';
  window.__ccFileCount = 5;
});
await page.locator('[data-slot="dialog-content"] input').fill('alpha');
await page.waitForTimeout(250);
all.moreCollapsed = await measure('more-collapsed');
await page.evaluate(() => [...document.querySelectorAll('button')].find((button) => button.textContent.includes('Show more results'))?.click());
await page.waitForTimeout(250);
all.moreExpanded = await measure('more-expanded');
fs.writeFileSync(path.join(outDir, 'measurements.json'), `${JSON.stringify(all, null, 2)}\n`);
console.log(JSON.stringify({ outDir, defaultDialog: all.default.dialog, inputWrap: all.default.inputWrap, rows: all.default.rows.slice(0, 4), fileRows: all.files.rows.slice(0, 5) }, null, 2));
await browser.close();
