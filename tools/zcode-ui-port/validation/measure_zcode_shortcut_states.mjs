import fs from 'node:fs';
import { chromium } from '/home/ubuntu/repos/zcode/node_modules/playwright-core/index.mjs';

const browser = await chromium.connectOverCDP('http://localhost:9229');
const page = browser.contexts()[0].pages()[0];
const out = {};
async function shot(path) {
  try { await page.screenshot({ path, timeout: 3500 }); } catch {}
}

const rect = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
};
const css = (el) => {
  if (!el) return null;
  const c = getComputedStyle(el);
  return {
    fontSize: c.fontSize,
    lineHeight: c.lineHeight,
    color: c.color,
    background: c.backgroundColor,
    borderColor: c.borderColor,
    borderWidth: c.borderWidth,
    borderRadius: c.borderRadius,
    padding: c.padding,
    fontFamily: c.fontFamily,
    fontWeight: c.fontWeight,
    display: c.display,
    gap: c.gap,
    opacity: c.opacity,
  };
};

async function measureRecorder(label) {
  return await page.evaluate(({ rectSrc, cssSrc, label }) => {
    const rect = eval(`(${rectSrc})`);
    const css = eval(`(${cssSrc})`);
    const row = document.querySelector('[data-testid="settings-shortcut-row-openCommandCenter"]');
    const shell = row?.querySelector('span.flex.min-w-0.max-w-full.flex-col');
    const main = shell?.firstElementChild;
    const kbd = main?.querySelector('kbd');
    const error = row?.querySelector('[data-testid="settings-shortcut-error-openCommandCenter"]');
    const steal = row?.querySelector('[data-testid="settings-shortcut-steal-openCommandCenter"]');
    return {
      label,
      row: { rect: rect(row), css: css(row) },
      shell: { rect: rect(shell), css: css(shell) },
      main: { rect: rect(main), css: css(main) },
      kbd: { rect: rect(kbd), css: css(kbd), text: kbd?.textContent },
      error: { rect: rect(error), css: css(error), text: error?.textContent },
      steal: { rect: rect(steal), css: css(steal), text: steal?.textContent },
      rowText: row?.innerText,
    };
  }, { rectSrc: rect.toString(), cssSrc: css.toString(), label });
}

await page.locator('[data-settings-section-nav="shortcuts"]').click({ force: true, timeout: 7000 });
await page.waitForTimeout(500);
await page.evaluate(() => document.querySelector('[data-testid="settings-shortcut-key-search-clear"]')?.click());
await page.waitForTimeout(180);

// Key-combination search armed state and captured state.
await page.locator('[data-testid="settings-shortcut-key-search"]').click({ force: true, timeout: 7000 });
await page.waitForTimeout(220);
out.keySearchArmed = await page.evaluate(({ rectSrc, cssSrc }) => {
  const rect = eval(`(${rectSrc})`);
  const css = eval(`(${cssSrc})`);
  const input = document.querySelector('[data-testid="settings-shortcut-search-input"]');
  const button = document.querySelector('[data-testid="settings-shortcut-key-search"]');
  return {
    input: { rect: rect(input), css: css(input), value: input?.value, placeholder: input?.placeholder, readOnly: input?.readOnly },
    button: { rect: rect(button), css: css(button), pressed: button?.getAttribute('aria-pressed') },
  };
}, { rectSrc: rect.toString(), cssSrc: css.toString() });
await shot('/tmp/zcode-shortcut-key-armed.png');
await page.keyboard.press('Control+Shift+m');
await page.waitForTimeout(450);
out.keySearchCaptured = await page.evaluate(({ rectSrc, cssSrc }) => {
  const rect = eval(`(${rectSrc})`);
  const css = eval(`(${cssSrc})`);
  const input = document.querySelector('[data-testid="settings-shortcut-search-input"]');
  const rows = [...document.querySelectorAll('[data-testid^="settings-shortcut-row-"]')];
  return {
    input: { rect: rect(input), css: css(input), value: input?.value, placeholder: input?.placeholder, readOnly: input?.readOnly },
    rows: rows.map((row) => ({ testid: row.getAttribute('data-testid'), rect: rect(row), text: row.innerText })),
  };
}, { rectSrc: rect.toString(), cssSrc: css.toString() });
await shot('/tmp/zcode-shortcut-key-captured.png');
await page.keyboard.press('Escape');
await page.evaluate(() => document.querySelector('[data-testid="settings-shortcut-key-search-clear"]')?.click());
await page.waitForTimeout(250);

// Empty recording prompt.
await page.locator('[data-testid="settings-shortcut-edit-openCommandCenter-0"]').click({ force: true, timeout: 7000 });
await page.waitForTimeout(260);
out.recordingEmpty = await measureRecorder('empty');
await shot('/tmp/zcode-shortcut-recording-empty.png');

// Occupied-binding conflict with preview and steal affordance.
await page.keyboard.press('Control+Shift+l');
await page.waitForTimeout(320);
out.recordingConflict = await measureRecorder('conflict');
await shot('/tmp/zcode-shortcut-recording-conflict.png');
await page.keyboard.press('Escape');
await page.waitForTimeout(220);

// Successful recording, then reset confirmation dialog.
await page.locator('[data-testid="settings-shortcut-edit-openCommandCenter-0"]').click({ force: true, timeout: 7000 });
await page.waitForTimeout(180);
await page.keyboard.press('Control+Shift+x');
await page.waitForTimeout(500);
out.afterRebind = await page.evaluate(() => {
  const reset = document.querySelector('[data-testid="settings-shortcut-reset-all"]');
  const row = document.querySelector('[data-testid="settings-shortcut-row-openCommandCenter"]');
  return { resetDisabled: reset?.disabled, rowText: row?.innerText };
});
await page.locator('[data-testid="settings-shortcut-reset-all"]').click({ force: true, timeout: 7000 });
await page.waitForTimeout(320);
out.resetDialog = await page.evaluate(({ rectSrc, cssSrc }) => {
  const rect = eval(`(${rectSrc})`);
  const css = eval(`(${cssSrc})`);
  const dialog = document.querySelector('[role="alertdialog"]');
  const title = dialog?.querySelector('h2');
  const description = dialog?.querySelector('p');
  const buttons = [...(dialog?.querySelectorAll('button') ?? [])].map((button) => ({ rect: rect(button), css: css(button), text: button.textContent }));
  const overlay = dialog?.parentElement?.parentElement?.querySelector('[data-state]');
  return {
    dialog: { rect: rect(dialog), css: css(dialog), text: dialog?.innerText },
    title: { rect: rect(title), css: css(title), text: title?.textContent },
    description: { rect: rect(description), css: css(description), text: description?.textContent },
    buttons,
    overlay: { rect: rect(overlay), css: css(overlay) },
  };
}, { rectSrc: rect.toString(), cssSrc: css.toString() });
await shot('/tmp/zcode-shortcut-reset-dialog.png');
// Confirm reset so the reference app returns to defaults in-memory.
const confirm = await out.resetDialog.buttons.find((button) => button.text?.includes('Confirm'));
if (confirm) {
  await page.mouse.click(confirm.rect.x + confirm.rect.width / 2, confirm.rect.y + confirm.rect.height / 2);
  await page.waitForTimeout(380);
}

fs.writeFileSync('/tmp/zcode-shortcut-states.json', JSON.stringify(out, null, 2));
await browser.close();
console.log(JSON.stringify({ keys: Object.keys(out), confirm: confirm?.rect ?? null }, null, 2));
