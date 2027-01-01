import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const zcodeRoot = path.resolve(process.env.ZCODE_ROOT ?? '/home/ubuntu/repos/zcode');
const { chromium } = await import(pathToFileURL(path.join(zcodeRoot, 'node_modules/playwright-core/index.mjs')).href);
const stylesModule = `/@fs${zcodeRoot}/packages/ui/src/styles.css`;
const toastModule = `/@fs${zcodeRoot}/packages/ui/src/components/ui/toast.tsx`;

const outDir = process.argv[2] ?? '/tmp/zcode-toast-reference';
fs.mkdirSync(outDir, { recursive: true });
const scenarios = [
  { name: 'notice', message: 'Settings saved\nThe workspace configuration was updated.', options: { variant: 'info', durationMs: 0, actionLabel: 'Copy path', dismissible: true } },
  { name: 'warning', message: 'Settings saved\nThe workspace configuration was updated.', options: { variant: 'warning', durationMs: 0, dismissible: true } },
  { name: 'success', message: 'Settings saved\nThe workspace configuration was updated.', options: { variant: 'success', durationMs: 0, position: 'bottom-center' } },
  { name: 'update', message: 'Update ready\nAstracode 2.0.4', options: { variant: 'update', durationMs: 0, position: 'bottom-left', actionLabel: 'View' } },
  { name: 'source', message: 'Source server update\nA new plugin source build is available.', options: { variant: 'source-server-update', durationMs: 0, position: 'top-right', actionLabel: 'Restart', dismissible: true } },
  { name: 'progress', message: 'Exporting logs', options: { variant: 'info', durationMs: 0, position: 'bottom-center', dismissible: true, progress: { value: 0.42, label: '42 of 100 files' } } },
  { name: 'default', message: 'Workspace path copied', options: { variant: 'default', durationMs: 0 } },
];
let browser;
let page;
if (process.env.ZCODE_CDP) {
  browser = await chromium.connectOverCDP(process.env.ZCODE_CDP);
  page = browser.contexts()[0].pages()[0];
} else {
  browser = await chromium.launch({
    executablePath: process.env.ZCODE_CHROME_BIN ?? '/home/ubuntu/.local/bin/google-chrome',
    headless: process.env.ZCODE_CHROME_HEADLESS !== '0',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  page = await browser.newPage({ viewport: { width: Number(process.env.ZCODE_REF_WIDTH ?? 1280), height: Number(process.env.ZCODE_REF_HEIGHT ?? 800) } });
  const base = new URL(process.env.ZCODE_VITE_URL ?? 'http://127.0.0.1:5174/');
  await page.route(`${base.origin}/toast-fixture`, async (route) => {
    await route.fulfill({ contentType: 'text/html', body: '<!doctype html><html class="theme-zai-light"><head><meta charset="utf-8"><script type="module">import { injectIntoGlobalHook } from "/@react-refresh"; injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => (type) => type; window.__vite_plugin_react_preamble_installed__ = true;</script><style>html,body{margin:0;background:#f8f8f8}</style></head><body></body></html>' });
  });
  await page.goto(`${base.origin}/toast-fixture`, { waitUntil: 'domcontentloaded', timeout: 15000 });
}
const all = {};
// The first toast mounts the host lazily on a following React frame. Prewarm it
// so every measured scenario uses the same already-mounted host.
await page.evaluate(async ({ stylesModule, toastModule }) => {
  await import(stylesModule);
  const mod = await import(toastModule);
  const id = mod.toast('prewarm', { durationMs: 0 });
  await new Promise((resolve) => setTimeout(resolve, 160));
  mod.dismissToast(id);
  await new Promise((resolve) => setTimeout(resolve, 260));
}, { stylesModule, toastModule });
for (const scenario of scenarios) {
  const result = await page.evaluate(async ({ scenario, toastModule }) => {
    const mod = await import(toastModule);
    window.__toastActionCount = 0;
    const options = { ...scenario.options };
    if (options.actionLabel) options.onAction = () => { window.__toastActionCount += 1; };
    const id = mod.toast(scenario.message, options);
    await new Promise((resolve) => setTimeout(resolve, 120));
    const host = document.getElementById('zcode-toast-host');
    const root = [...(host?.querySelectorAll('.rounded-2xl') ?? [])].at(-1);
    if (!root) return { error: 'toast root missing', id };
    root.style.transition = 'none';
    root.style.transform = 'none';
    root.style.translate = 'none';
    root.style.scale = '1';
    root.style.opacity = '1';
    const rectOf = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const computedOf = (el, names) => {
      if (!el) return null;
      const c = getComputedStyle(el);
      return Object.fromEntries(names.map((name) => [name, c[name]]));
    };
    const buttons = [...root.querySelectorAll('button')].map((button) => ({
      text: button.textContent.trim(),
      aria: button.getAttribute('aria-label') ?? '',
      rect: rectOf(button),
      computed: computedOf(button, ['height', 'paddingLeft', 'paddingRight', 'borderRadius', 'fontSize', 'fontWeight', 'color', 'backgroundColor', 'textDecorationLine', 'textUnderlineOffset']),
    }));
    const texts = [];
    for (const el of root.querySelectorAll('div,span,button')) {
      const text = [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent.trim()).join(' ').trim();
      if (!text) continue;
      texts.push({ text, tag: el.tagName.toLowerCase(), rect: rectOf(el), computed: computedOf(el, ['fontSize', 'fontWeight', 'lineHeight', 'color', 'whiteSpace']) });
    }
    const progress = root.querySelector('[data-testid="toast-progress"]');
    const track = progress?.querySelector('[data-slot="progress"]');
    const indicator = progress?.querySelector('[data-slot="progress-indicator"]');
    const svg = root.querySelector('svg');
    return {
      id,
      outerHTML: root.outerHTML,
      root: rectOf(root),
      rootComputed: computedOf(root, ['borderRadius', 'borderWidth', 'borderColor', 'backgroundColor', 'fontSize', 'boxShadow', 'backdropFilter', 'transitionDuration', 'transitionTimingFunction']),
      shell: rectOf(root.firstElementChild),
      shellComputed: computedOf(root.firstElementChild, ['paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom', 'gap', 'alignItems']),
      icon: rectOf(svg),
      iconComputed: computedOf(svg, ['width', 'height', 'color']),
      buttons,
      texts,
      progress: progress ? { rect: rectOf(progress), track: rectOf(track), indicator: rectOf(indicator), trackComputed: computedOf(track, ['height', 'borderRadius', 'backgroundColor']), indicatorComputed: computedOf(indicator, ['width', 'backgroundColor']) } : null,
      viewport: { w: innerWidth, h: innerHeight },
    };
  }, { scenario, toastModule });
  all[scenario.name] = result;
  fs.writeFileSync(path.join(outDir, 'measurements.json'), `${JSON.stringify(all, null, 2)}\n`);
  if (process.env.CAPTURE_SCREENSHOTS === '1') {
    try {
      await page.screenshot({ path: path.join(outDir, `${scenario.name}.png`), timeout: 5000 });
    } catch (error) {
      result.screenshotError = String(error?.message ?? error);
    }
  }
  await page.evaluate(async ({ id, toastModule }) => {
    const mod = await import(toastModule);
    mod.dismissToast(id);
    await new Promise((resolve) => setTimeout(resolve, 80));
  }, { id: result.id, toastModule });
}
fs.writeFileSync(path.join(outDir, 'measurements.json'), `${JSON.stringify(all, null, 2)}\n`);
console.log(path.join(outDir, 'measurements.json'));
await browser.close();
