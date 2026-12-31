import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';
const browser = await chromium.connectOverCDP('http://localhost:9229');
const page = browser.contexts()[0].pages()[0];
for (const [label, file] of [
  ['Token budget reminder', '/tmp/behavior-zcode-token.png'],
  ['Reply language', '/tmp/behavior-zcode-reply.png'],
  ['Show reasoning', '/tmp/behavior-zcode-reasoning.png'],
  ['Show todos', '/tmp/behavior-zcode-todos.png'],
]) {
  await page.evaluate((text) => {
    const el = [...document.querySelectorAll('div')].find((node) => node.textContent.trim() === text);
    el?.scrollIntoView({ block: 'center' });
  }, label);
  await page.waitForTimeout(250);
  await page.screenshot({ path: file });
}
await browser.close();
