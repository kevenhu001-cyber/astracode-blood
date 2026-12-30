import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { mapTailwindClasses } from './tailwind.mjs';

function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function bloodFloat(value) {
  let out = Number(value).toFixed(3).replace(/0+$/, '');
  if (out.endsWith('.')) out += '0';
  return out;
}
function visitNodes(filePath, visit) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const walk = (node) => { visit(node, source); ts.forEachChild(node, walk); };
  walk(source);
}
function normalizeNodeText(text) { return text.replace(/\s+/g, ' ').trim(); }
function hasCompactNodeContaining(filePath, needle) {
  const normalizedNeedle = normalizeNodeText(needle);
  let found = false;
  visitNodes(filePath, (node, source) => {
    if (!found && normalizeNodeText(node.getText(source)).includes(normalizedNeedle)) found = true;
  });
  return found;
}
function findStringLiteral(filePath, needle) {
  let found = '';
  visitNodes(filePath, (node) => {
    const stringLike = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node);
    if (stringLike && node.text.includes(needle) && !found) found = node.text;
  });
  return found;
}
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value)) report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function localeValue(localePath, id) {
  const text = fs.existsSync(localePath) ? fs.readFileSync(localePath, 'utf8') : '';
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.match(new RegExp(`["']${escaped}["']\\s*:\\s*["']([^"']+)["']`))?.[1] ?? '';
}
function requiredString(value, key, report, source) {
  if (!value) report.push({ source, reason: `required semantic string missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return value || '';
}
function uiFontSize(stylesPath) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  return Number.isFinite(base) ? base : 0;
}
function spacingFrom(classes, pattern, key, report, source) {
  const match = classes.match(pattern);
  if (!match) {
    report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
    return 0;
  }
  return Number(match[1]) * 4;
}
function adapterBoundaries(taskPath) {
  return [
    {
      source: sourceLocation(taskPath, 'mask-image:linear-gradient'),
      reason: 'Blood does not yet expose a general alpha-mask compositing operation equivalent to CSS mask-image',
      currentHandling: 'the adapter clips the preview viewport and paints an opaque bottom fade in the generated card color',
      impact: 'plain markdown previews match visually, while images/code blocks inside markdown would not erode with true alpha-mask semantics',
      futureSolution: 'extend the Blood GPU compositor with mask-image or offscreen alpha erosion and remove the overlay approximation',
    },
    {
      source: sourceLocation(taskPath, 'onOpenPlanDetail'),
      reason: 'ZCode plan detail is scoped to the individual tool call, while Astracode currently has one workspace/session Plan side pane',
      currentHandling: 'the card opens the real persisted Plan pane for the current session; it does not fabricate a per-tool detail model for rejected or historical plan records',
      impact: 'the normal approved current-plan path is real and measurable; multiple historical plan cards do not yet retain independent detail panes',
      futureSolution: 'persist plan document identity/content per ExitPlanMode tool call and route the Plan side pane to that record',
    },
    {
      source: sourceLocation(taskPath, 'MessageResponse'),
      reason: 'ZCode MessageResponse has a complete markdown/code/link renderer with streaming behavior and user code-preview settings',
      currentHandling: 'the adapter uses a generated native markdown subset whose heading/list metrics, 1.75 line height and tracking-wide advances are extracted from the ZCode source and measured against Chromium',
      impact: 'ordinary headings/lists/paragraphs are measured against Chromium, while link behavior, code block chrome and full streaming markdown are not yet bit-identical; per-character tracking can lose small cross-glyph shaping details',
      futureSolution: 'finish the separate MessageResponse conversion pipeline and swap the preview/detail body to that generated renderer',
    },
    {
      source: sourceLocation(taskPath, 'focus-visible:ring-2'),
      reason: 'Blood native keyboard focus rings are not yet a converted primitive for this card',
      currentHandling: 'mouse opening/copying are real; no fake focus ring is painted',
      impact: 'keyboard users do not yet see the exact two-pixel ring even though the card click path exists',
      futureSolution: 'convert the shared focus-ring primitive and apply it to interactive cards',
    },
    {
      source: sourceLocation(taskPath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can lazily load omitted snapshot fields',
      currentHandling: 'Astracode persists complete local tool payloads and does not synthesize snapshot notices',
      impact: 'ordinary local rows are complete; imported truncated snapshots cannot request full fields',
      futureSolution: 'implement snapshot reference persistence/loading before rendering the notice',
    },
    {
      source: sourceLocation(taskPath, 'NotepadTextIcon'),
      reason: 'the shared Blood runtime currently consumes raster RGBA icon assets rather than resolution-independent SVG vector strokes',
      currentHandling: 'the exact Lucide notepad-text and arrow-right SVG sources are rasterized once',
      impact: 'dark-theme core geometry/color can be measured, but edge antialias can differ by about one pixel and light-theme rasterization is not yet browser measured',
      futureSolution: 'add native vector/path icon rendering or per-size SVG rasterization and measure both themes',
    },
  ];
}

export function generateBloodSwitchModeTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const taskPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/switch-mode.tsx')
    : zcodeRoot;
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const messagePath = path.join(rootDir, 'packages/ui/src/components/ai-elements/message.tsx');
  const markdownListPath = path.join(rootDir, 'packages/ui/src/components/ai-elements/markdown-list.tsx');
  const report = [];
  const cardClass = findStringLiteral(taskPath, 'group w-full min-w-0 overflow-hidden rounded-xl border border-card-border bg-card');
  const headerClass = findStringLiteral(taskPath, 'flex h-10 min-w-0 items-start gap-2 px-4 pt-4');
  const titleRowClass = findStringLiteral(taskPath, 'flex shrink-0 items-center gap-2');
  const iconClass = findStringLiteral(taskPath, 'size-4 shrink-0 text-foreground-subtle');
  const titleClass = findStringLiteral(taskPath, 'text-ui-base font-medium text-foreground-subtle');
  const fileClass = findStringLiteral(taskPath, 'min-w-0 truncate text-ui-sm text-foreground-subtlest');
  const contentClass = findStringLiteral(taskPath, 'max-h-64 overflow-hidden px-4 pt-2 pb-12');
  const buttonClass = findStringLiteral(taskPath, 'absolute bottom-6 left-1/2 h-10 -translate-x-1/2 rounded-full !pr-4.5 pl-6 shadow-xs');
  const arrowClass = findStringLiteral(taskPath, 'size-4');
  const copyIconClass = findStringLiteral(taskPath, 'size-3.5');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const buttonText = fs.existsSync(buttonPath) ? fs.readFileSync(buttonPath, 'utf8') : '';
  const iconSmClass = buttonText.match(/["']icon-sm["']:\s*["']([^"']+)["']/)?.[1] ?? '';
  const lgClass = buttonText.match(/(?:^|\s)lg:\s*["']([^"']+)["']/)?.[1] ?? '';
  for (const [name, classes] of Object.entries({ cardClass, headerClass, titleRowClass, iconClass, titleClass, fileClass, contentClass, buttonClass, arrowClass, copyIconClass, iconSmClass, lgClass })) {
    if (!classes) report.push({ source: taskPath, reason: `${name} literal missing`, impact: 'switch-mode plan-card geometry cannot be generated faithfully' });
  }
  const cardMapped = mapTailwindClasses(cardClass);
  const headerMapped = mapTailwindClasses(headerClass);
  const titleRowMapped = mapTailwindClasses(titleRowClass);
  const iconMapped = mapTailwindClasses(iconClass);
  const contentMapped = mapTailwindClasses(contentClass);
  const buttonMapped = mapTailwindClasses(buttonClass.replace('!pr-4.5', 'pr-4.5'));
  const arrowMapped = mapTailwindClasses(arrowClass);
  const copyIconMapped = mapTailwindClasses(copyIconClass);
  const iconSmMapped = mapTailwindClasses(iconSmClass);
  const lgMapped = mapTailwindClasses(lgClass);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'switch-mode body font size', report, stylesPath);
  const messageText = fs.existsSync(messagePath) ? fs.readFileSync(messagePath, 'utf8') : '';
  const markdownListText = fs.existsSync(markdownListPath) ? fs.readFileSync(markdownListPath, 'utf8') : '';
  const responseClassMatch = messageText.match(/size-full text-ui-base leading-\[([0-9.]+)\] tracking-wide/);
  const h2ClassMatch = messageText.match(/h2:\s*["']([^"']+)["']/);
  const orderedClassMatch = markdownListText.match(/["']([^"']*list-inside list-decimal[^"']*)["']/);
  const listItemClassMatch = markdownListText.match(/export function MarkdownListItem[\s\S]*?cn\(\s*["']([^"']*\[\&>p\]:my-0[^"']*)["']/);
  const markdownLeadingFactor = requiredNumber(Number(responseClassMatch?.[1]), 'switch-mode markdown leading factor', report, messagePath);
  const h2Mapped = mapTailwindClasses(h2ClassMatch?.[1] ?? '');
  const orderedMapped = mapTailwindClasses(orderedClassMatch?.[1] ?? '');
  const listItemMapped = mapTailwindClasses(listItemClassMatch?.[1] ?? '');
  for (const [name, present] of Object.entries({
    responseTracking: responseClassMatch?.[0].includes('tracking-wide') ?? false,
    firstLastMarginReset: messageText.includes('[&>*:first-child]:mt-0 [&>*:last-child]:mb-0'),
    orderedListInside: orderedClassMatch?.[1].includes('list-inside') ?? false,
    orderedListMarker: orderedClassMatch?.[1].includes('marker:text-foreground-subtlest') ?? false,
  })) {
    if (!present) report.push({ source: messagePath, reason: `${name} markdown semantic missing`, impact: 'switch-mode markdown preview geometry cannot be generated faithfully' });
  }
  const semanticChecks = {
    inputFirstExtraction: hasCompactNodeContaining(path.join(rootDir, 'packages/ui/src/lib/planToolCall.ts'), 'const inputContent = extractPlanMarkdown(toolCall.input, workspacePath)'),
    markdownCard: hasCompactNodeContaining(taskPath, 'if (hasMarkdown)'),
    clickOpensDetail: hasCompactNodeContaining(taskPath, 'if (!isInteractiveDescendant(event.target, event.currentTarget)) openDetail()'),
    copyButton: hasCompactNodeContaining(taskPath, 'navigator.clipboard.writeText(markdown)'),
    copyIconSwap: hasCompactNodeContaining(taskPath, 'copied ? <CheckIcon'),
    fullPlanButton: hasCompactNodeContaining(taskPath, 'planTool.panel.viewFull'),
    maxHeightMaskSameNode: hasCompactNodeContaining(taskPath, 'max-h-64 overflow-hidden px-4 pt-2 pb-12 [mask-image:linear-gradient'),
  };
  for (const [name, present] of Object.entries(semanticChecks)) {
    if (!present) report.push({ source: taskPath, reason: `${name} semantic missing`, impact: 'switch-mode behavior cannot be generated faithfully' });
  }
  const labels = {
    plan: requiredString(localeValue(localePath, 'planTool.panel.planTab'), 'switch-mode plan label', report, localePath),
    copy: requiredString(localeValue(localePath, 'planTool.panel.copy'), 'switch-mode copy label', report, localePath),
    copied: requiredString(localeValue(localePath, 'planTool.panel.copied'), 'switch-mode copied label', report, localePath),
    open: requiredString(localeValue(localePath, 'planTool.panel.open'), 'switch-mode open label', report, localePath),
    viewFull: requiredString(localeValue(localePath, 'planTool.panel.viewFull'), 'switch-mode view-full label', report, localePath),
  };
  const spec = {
    iconSize: requiredNumber(iconMapped.style.width, 'switch-mode icon size', report, taskPath),
    cardRadius: requiredNumber(cardMapped.style.borderRadius, 'switch-mode card radius', report, taskPath),
    cardBorderWidth: requiredNumber(cardMapped.style.borderWidth, 'switch-mode card border width', report, taskPath),
    headerHeight: requiredNumber(headerMapped.style.height, 'switch-mode header height', report, taskPath),
    headerPaddingX: requiredNumber(headerMapped.style.padding?.x, 'switch-mode header x padding', report, taskPath),
    headerPaddingTop: requiredNumber(headerMapped.style.padding?.top, 'switch-mode header top padding', report, taskPath),
    headerGap: requiredNumber(headerMapped.style.gap, 'switch-mode header gap', report, taskPath),
    titleRowGap: requiredNumber(titleRowMapped.style.gap, 'switch-mode title row gap', report, taskPath),
    copyButtonSize: requiredNumber(iconSmMapped.style.width, 'switch-mode copy button size', report, buttonPath),
    copyIconSize: requiredNumber(copyIconMapped.style.width, 'switch-mode copy icon size', report, taskPath),
    fileFontSize: fontSize >= 2 ? fontSize - 2 : 0,
    bodyFontSize: fontSize,
    inheritedLineHeight: fontSize * 1.5,
    markdownLineHeight: fontSize * markdownLeadingFactor,
    markdownLetterSpacing: fontSize * 0.025,
    markdownHeadingMarginTop: requiredNumber(h2Mapped.style.margin?.top, 'switch-mode markdown heading top margin', report, messagePath),
    markdownHeadingMarginBottom: requiredNumber(h2Mapped.style.margin?.bottom, 'switch-mode markdown heading bottom margin', report, messagePath),
    markdownHeading2FontSize: fontSize + 2,
    markdownListMarginY: requiredNumber(orderedMapped.style.margin?.y, 'switch-mode markdown list vertical margin', report, markdownListPath),
    markdownListItemGap: spacingFrom(orderedClassMatch?.[1] ?? '', /(?:^|\s)space-y-([0-9.]+)(?:\s|$)/, 'switch-mode markdown list item gap', report, markdownListPath),
    markdownListItemPaddingLeft: requiredNumber(listItemMapped.style.padding?.left, 'switch-mode markdown list item left padding', report, markdownListPath),
    markdownFirstLastMarginReset: messageText.includes('[&>*:first-child]:mt-0 [&>*:last-child]:mb-0') ? 1 : 0,
    markdownListInside: orderedClassMatch?.[1].includes('list-inside') ? 1 : 0,
    contentMaxHeight: requiredNumber(contentMapped.style.maxHeight, 'switch-mode content max height', report, taskPath),
    contentPaddingX: requiredNumber(contentMapped.style.padding?.x, 'switch-mode content x padding', report, taskPath),
    contentPaddingTop: requiredNumber(contentMapped.style.padding?.top, 'switch-mode content top padding', report, taskPath),
    contentPaddingBottom: requiredNumber(contentMapped.style.padding?.bottom, 'switch-mode content bottom padding', report, taskPath),
    maskFadeStartPercent: requiredNumber(Number(contentClass.match(/black_0%,black_([0-9.]+)%/)?.[1]), 'switch-mode mask fade start', report, taskPath),
    maskFadeEndPercent: requiredNumber(Number(contentClass.match(/transparent_([0-9.]+)%/)?.[1]), 'switch-mode mask fade end', report, taskPath),
    viewButtonHeight: spacingFrom(buttonClass, /(?:^|\s)h-([0-9.]+)(?:\s|$)/, 'switch-mode view button height', report, taskPath),
    viewButtonBottom: requiredNumber(buttonMapped.style.bottom, 'switch-mode view button bottom', report, taskPath),
    viewButtonPaddingLeft: requiredNumber(buttonMapped.style.padding?.left ?? Number(buttonClass.match(/(?:^|\s)pl-([0-9.]+)(?:\s|$)/)?.[1]) * 4, 'switch-mode view button left padding', report, taskPath),
    viewButtonPaddingRight: requiredNumber(Number(buttonClass.match(/!pr-([0-9.]+)(?:\s|$)/)?.[1]) * 4, 'switch-mode view button right padding', report, taskPath),
    viewButtonGap: requiredNumber(lgMapped.style.gap, 'switch-mode view button gap', report, buttonPath),
    viewButtonRadius: 9999,
    viewButtonIconSize: requiredNumber(arrowMapped.style.width, 'switch-mode view button icon size', report, taskPath),
    inputFirstExtraction: semanticChecks.inputFirstExtraction ? 1 : 0,
    copyIconSwap: semanticChecks.copyIconSwap ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode switch-mode tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeSwitchModeSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_switch_mode_spec() -> ZCodeSwitchModeSpec {
    ZCodeSwitchModeSpec {}
}

pub fn zcode_switch_mode_plan_label() -> str { "${labels.plan}" }
pub fn zcode_switch_mode_copy_label() -> str { "${labels.copy}" }
pub fn zcode_switch_mode_copied_label() -> str { "${labels.copied}" }
pub fn zcode_switch_mode_open_label() -> str { "${labels.open}" }
pub fn zcode_switch_mode_view_full_label() -> str { "${labels.viewFull}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(taskPath) };
}

export function writeGeneratedSwitchModeTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodSwitchModeTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
