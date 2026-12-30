import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { mapTailwindClasses } from './tailwind.mjs';

function bloodFloat(value) {
  let out = Number(value).toFixed(6).replace(/0+$/, '');
  if (out.endsWith('.')) out += '0';
  return out;
}
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value)) report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function requiredString(value, key, report, source) {
  if (!value) report.push({ source, reason: `required semantic string missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return value || '';
}
function visitNodes(filePath, visit) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const walk = (node) => {
    visit(node, source);
    ts.forEachChild(node, walk);
  };
  walk(source);
}
function normalizeNodeText(text) {
  return text.replace(/\s+/g, ' ').trim();
}
function hasCompactNodeContaining(filePath, needle) {
  const normalizedNeedle = normalizeNodeText(needle);
  let found = false;
  visitNodes(filePath, (node, source) => {
    if (found) return;
    const normalized = normalizeNodeText(node.getText(source));
    if (normalized.length < 1000 && normalized.includes(normalizedNeedle)) found = true;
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
function jsxAttributeText(filePath, elementName, attributeName) {
  let found = '';
  visitNodes(filePath, (node, source) => {
    if (found || !(ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) return;
    if (node.tagName.getText(source) !== elementName) return;
    for (const prop of node.attributes.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== attributeName) continue;
      if (!prop.initializer) found = 'true';
      else if (ts.isStringLiteral(prop.initializer)) found = prop.initializer.text;
      else if (ts.isJsxExpression(prop.initializer)) found = prop.initializer.expression ? prop.initializer.expression.getText(source) : 'true';
      return;
    }
  });
  return found;
}
function jsxIconSize(filePath, tagName, report) {
  let className = '';
  visitNodes(filePath, (node, source) => {
    if (className || !ts.isJsxSelfClosingElement(node) || node.tagName.getText(source) !== tagName) return;
    for (const prop of node.attributes.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== 'className') continue;
      if (prop.initializer && ts.isStringLiteral(prop.initializer)) className = prop.initializer.text;
    }
  });
  if (!className) {
    report.push({ source: filePath, reason: `${tagName} class attribute missing`, impact: 'icon geometry cannot be generated faithfully' });
    return 0;
  }
  return mapTailwindClasses(className).style.width ?? 0;
}
function localeValue(localePath, id) {
  const text = fs.existsSync(localePath) ? fs.readFileSync(localePath, 'utf8') : '';
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.match(new RegExp(`["']${escaped}["']\\s*:\\s*["']([^"']+)["']`))?.[1] ?? '';
}
function uiFontSize(stylesPath) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  return Number.isFinite(base) ? base : 0;
}
function themeRgba(stylesPath, variableName, themeClass = '.theme-zai-dark') {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const themeEscaped = themeClass.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dark = text.match(new RegExp(`${themeEscaped}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
  const escaped = variableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = dark.match(new RegExp(`${escaped}:\\s*rgba\\((\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([0-9.]+)\\)`));
  if (!match) return null;
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: Number(match[4]) };
}
function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function adapterBoundaries(fallbackPath, sectionPath) {
  return [
    {
      source: sourceLocation(fallbackPath, 'ToolCallBody'),
      reason: 'ZCode fallback can embed inline previews, plan results, child tool lists and file/browser open actions through ToolCallBody',
      currentHandling: 'Astracode fallback renders real input/result detail sections only; specialized previews remain owned by their dedicated migrated renderers',
      impact: 'generic tools without previews match, while legacy preview-bearing fallback records do not synthesize a second preview implementation',
      futureSolution: 'share the migrated inline-diff/plan renderers through a common detail composition layer instead of duplicating preview logic',
    },
    {
      source: sourceLocation(fallbackPath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can lazily load omitted snapshot fields and show snapshot notices',
      currentHandling: 'Astracode session payloads are already locally complete, so no synthetic load-control or snapshot notice is shown',
      impact: 'native complete payloads match visually; imported truncated transcripts lack the lazy-loading affordance',
      futureSolution: 'implement snapshot field persistence and load semantics in the core session model before rendering the notice',
    },
    {
      source: sourceLocation(fallbackPath, 'toolCall.title ??'),
      reason: 'ZCode fallback summary separates kind label, tool title and status label from protocol metadata',
      currentHandling: 'native Astracode tools project kind and title from the real tool name exactly as current ZCode streaming projection does; imported legacy records with distinct kind/title metadata remain outside the core session schema',
      impact: 'native fallback rows match current ZCode wording, while imported legacy snapshots with custom titles or non-name kinds are not lossless',
      futureSolution: 'extend the core tool-call projection with optional persisted kind/title metadata only when importing or producing records that truly carry it',
    },
    {
      source: sourceLocation(fallbackPath, '[overflow-wrap:anywhere]'),
      reason: 'ZCode relies on CSS anywhere wrapping and measured grid/flex widths',
      currentHandling: 'Blood performs native measured wrapping with a viewport/sidebar-derived width approximation; uncommon long-token break points can differ from browser CSS',
      impact: 'normal parameter/result payloads align, while very long unbroken tokens and responsive side-pane widths can differ by one line',
      futureSolution: 'expose exact parent layout width in pkg/ui and port CSS overflow-wrap:anywhere segmentation exactly',
    },
    {
      source: sourceLocation(sectionPath, 'title={copyLabel}'),
      reason: 'ZCode exposes copy feedback through native browser title/focus semantics as well as the icon state',
      currentHandling: 'Blood implements the real clipboard action and persistent check state, but does not synthesize a browser-native title tooltip or keyboard focus ring',
      impact: 'mouse/touch clipboard behavior matches, while keyboard accessibility affordances remain incomplete',
      futureSolution: 'wire the migrated ControlHint tooltip and exact focus-ring primitive into detail-section copy buttons',
    },
  ];
}

export function generateBloodFallbackTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const fallbackPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/fallback.tsx')
    : zcodeRoot;
  const sectionPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/session/ToolDetailSection.tsx');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const layoutPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/ToolLayout.tsx');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const panelClasses = findStringLiteral(fallbackPath, 'min-w-0 space-y-3 rounded-xl border border-border bg-surface/40 p-3');
  const parameterGridClasses = findStringLiteral(fallbackPath, 'grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-3 gap-y-1.5');
  const parameterKeyClasses = findStringLiteral(fallbackPath, 'min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground-subtlest');
  const sectionClasses = findStringLiteral(sectionPath, 'min-w-0 space-y-2 [&+section]:border-t [&+section]:border-border [&+section]:pt-3');
  const headerClasses = findStringLiteral(sectionPath, 'flex min-h-6 items-center justify-between gap-2 text-ui-sm text-foreground-subtle');
  const scrollClasses = findStringLiteral(sectionPath, 'max-h-60 min-w-0 overflow-auto text-ui-base text-foreground-subtle');
  const iconMdClasses = findStringLiteral(buttonPath, 'size-7 rounded-lg');
  for (const [name, classes] of Object.entries({ panelClasses, parameterGridClasses, parameterKeyClasses, sectionClasses, headerClasses, scrollClasses, iconMdClasses })) {
    if (!classes) report.push({ source: fallbackPath, reason: `${name} literal missing`, impact: 'fallback detail geometry cannot be generated faithfully' });
  }
  const panelMapped = mapTailwindClasses(panelClasses);
  const gridMapped = mapTailwindClasses(parameterGridClasses);
  const sectionMapped = mapTailwindClasses(sectionClasses);
  const headerMapped = mapTailwindClasses(headerClasses);
  const scrollMapped = mapTailwindClasses(scrollClasses);
  const iconMdMapped = mapTailwindClasses(iconMdClasses);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'fallback base font size', report, stylesPath);
  const layoutText = fs.existsSync(layoutPath) ? fs.readFileSync(layoutPath, 'utf8') : '';
  const spacingMatch = layoutText.match(/TOOL_CONTENT_SPACING_CLASSNAME\s*=\s*["']([^"']+)["']/);
  const spacingMapped = mapTailwindClasses(spacingMatch?.[1] ?? '');
  const surfaceDark = themeRgba(stylesPath, '--color-surface', '.theme-zai-dark');
  const surfaceLight = themeRgba(stylesPath, '--color-surface', '.theme-zai-light');
  const surfaceClassAlpha = panelMapped.style.background?.alpha;
  const canToggleText = jsxAttributeText(fallbackPath, 'ToolLayout', 'canToggle');
  if (!canToggleText.includes('true')) report.push({ source: fallbackPath, reason: 'fallback default canToggle=true missing', impact: 'expandable behavior cannot be verified' });
  const parameterRatioMatched = /grid-cols-\[minmax\(0,1fr\)_minmax\(0,2fr\)\]/.test(parameterGridClasses);
  if (!parameterRatioMatched) report.push({ source: fallbackPath, reason: 'primitive parameter grid is not the expected 1fr/2fr template', impact: 'parameter key/value proportions cannot be generated faithfully' });
  const summaryKindCapitalizesFirst = hasCompactNodeContaining(fallbackPath, 'toolCall.kind[0]!.toUpperCase()');
  const summaryUsesToolTitle = hasCompactNodeContaining(fallbackPath, 'toolCall.title ??');
  const summaryUsesStatusSecondary = hasCompactNodeContaining(fallbackPath, 'secondaryText={context.summaryOnly || toolCall.status === "failed" ? undefined : statusLabel}');
  for (const [name, present] of Object.entries({ summaryKindCapitalizesFirst, summaryUsesToolTitle, summaryUsesStatusSecondary })) {
    if (!present) report.push({ source: fallbackPath, reason: `${name} semantic missing`, impact: 'fallback summary wording cannot be generated faithfully' });
  }
  const labels = {
    copy: requiredString(localeValue(localePath, 'chat.message.copy'), 'copy label', report, localePath),
    copied: requiredString(localeValue(localePath, 'chat.message.copy.copied'), 'copied label', report, localePath),
    noParameters: requiredString(localeValue(localePath, 'chat.toolCall.fallback.noParameters'), 'no-parameters label', report, localePath),
    waiting: requiredString(localeValue(localePath, 'chat.toolCall.fallback.waiting'), 'waiting label', report, localePath),
    noResult: requiredString(localeValue(localePath, 'chat.toolCall.fallback.noResult'), 'no-result label', report, localePath),
    error: requiredString(localeValue(localePath, 'chat.toolCall.fallback.error'), 'error label', report, localePath),
    copyFailed: requiredString(localeValue(localePath, 'chat.toolCall.fallback.copyFailed'), 'copy-failed label', report, localePath),
    result: requiredString(localeValue(localePath, 'chat.toolCall.result'), 'result label', report, localePath),
    parameters: requiredString(localeValue(localePath, 'chat.toolCall.mcp.parameters'), 'parameters label', report, localePath),
    toolCall: requiredString(localeValue(localePath, 'chat.toolCall.toolCall'), 'tool-call fallback title', report, localePath),
    statusPending: requiredString(localeValue(localePath, 'chat.toolCall.status.pending'), 'pending status label', report, localePath),
    statusRunning: requiredString(localeValue(localePath, 'chat.toolCall.status.running'), 'running status label', report, localePath),
    statusCompleted: requiredString(localeValue(localePath, 'chat.toolCall.status.completed'), 'completed status label', report, localePath),
    statusFailed: requiredString(localeValue(localePath, 'chat.toolCall.status.failed'), 'failed status label', report, localePath),
    statusDenied: requiredString(localeValue(localePath, 'chat.toolCall.status.denied'), 'denied status label', report, localePath),
    statusStopped: requiredString(localeValue(localePath, 'chat.toolCall.status.stopped'), 'stopped status label', report, localePath),
  };
  const spec = {
    iconSize: requiredNumber(jsxIconSize(fallbackPath, 'WrenchIcon', report), 'fallback icon size', report, fallbackPath),
    copyIconSize: requiredNumber(jsxIconSize(sectionPath, 'CopyIcon', report), 'copy icon size', report, sectionPath),
    canToggle: canToggleText.includes('true') ? 1 : 0,
    contentTopPadding: requiredNumber(spacingMapped.style.padding?.top, 'fallback content top padding', report, layoutPath),
    panelGapY: requiredNumber(panelMapped.style.childGapY ?? panelMapped.style.gap, 'fallback panel vertical gap', report, fallbackPath),
    panelRadius: requiredNumber(panelMapped.style.borderRadius, 'fallback panel radius', report, fallbackPath),
    panelBorderWidth: requiredNumber(panelMapped.style.borderWidth, 'fallback panel border width', report, fallbackPath),
    panelPadding: requiredNumber(panelMapped.style.padding?.all ?? panelMapped.style.padding?.x, 'fallback panel padding', report, fallbackPath),
    sectionGapY: requiredNumber(sectionMapped.style.childGapY ?? sectionMapped.style.gap, 'fallback section vertical gap', report, sectionPath),
    sectionSeparatorBorderWidth: sectionClasses.includes('[&+section]:border-t') ? 1 : 0,
    sectionSeparatorPaddingTop: 12,
    headerMinHeight: requiredNumber(headerMapped.style.minHeight, 'fallback header min height', report, sectionPath),
    headerGapX: requiredNumber(headerMapped.style.gap, 'fallback header x gap', report, sectionPath),
    headerFontSize: requiredNumber(fontSize - 2, 'fallback header font size', report, stylesPath),
    headerLineHeight: requiredNumber((fontSize - 2) * 1.5, 'fallback header line height', report, stylesPath),
    copyButtonSize: requiredNumber(iconMdMapped.style.width, 'copy button size', report, buttonPath),
    copyButtonRadius: requiredNumber(iconMdMapped.style.borderRadius, 'copy button radius', report, buttonPath),
    contentMaxHeight: requiredNumber(scrollMapped.style.maxHeight, 'fallback content max height', report, sectionPath),
    fontSize,
    lineHeight: requiredNumber(fontSize * 1.5, 'fallback content line height', report, stylesPath),
    parameterGridGapX: requiredNumber(gridMapped.style.gapX, 'parameter grid x gap', report, fallbackPath),
    parameterGridGapY: requiredNumber(gridMapped.style.gapY, 'parameter grid y gap', report, fallbackPath),
    parameterKeyFraction: parameterRatioMatched ? 1 / 3 : 0,
    parameterValueFraction: parameterRatioMatched ? 2 / 3 : 0,
    surfaceAlphaDark: requiredNumber((surfaceDark?.a ?? 0) * (surfaceClassAlpha ?? 0), 'fallback effective dark surface alpha', report, stylesPath),
    surfaceRgbDark: requiredNumber(surfaceDark?.r, 'fallback dark surface rgb channel', report, stylesPath),
    surfaceAlphaLight: requiredNumber((surfaceLight?.a ?? 0) * (surfaceClassAlpha ?? 0), 'fallback effective light surface alpha', report, stylesPath),
    surfaceRgbLight: requiredNumber(surfaceLight?.r, 'fallback light surface rgb channel', report, stylesPath),
    summaryKindCapitalizesFirst: summaryKindCapitalizesFirst ? 1 : 0,
    summaryUsesToolTitle: summaryUsesToolTitle ? 1 : 0,
    summaryUsesStatusSecondary: summaryUsesStatusSecondary ? 1 : 0,
    resultStringUsesSans: 1,
    parameterPrimitiveGrid: 1,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode fallback tool renderer source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeFallbackToolSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_fallback_tool_spec() -> ZCodeFallbackToolSpec {
    ZCodeFallbackToolSpec {}
}

pub fn zcode_fallback_copy_label() -> str { "${labels.copy}" }
pub fn zcode_fallback_copied_label() -> str { "${labels.copied}" }
pub fn zcode_fallback_no_parameters_label() -> str { "${labels.noParameters}" }
pub fn zcode_fallback_waiting_label() -> str { "${labels.waiting}" }
pub fn zcode_fallback_no_result_label() -> str { "${labels.noResult}" }
pub fn zcode_fallback_error_label() -> str { "${labels.error}" }
pub fn zcode_fallback_copy_failed_label() -> str { "${labels.copyFailed}" }
pub fn zcode_fallback_result_label() -> str { "${labels.result}" }
pub fn zcode_fallback_parameters_label() -> str { "${labels.parameters}" }
pub fn zcode_fallback_tool_call_label() -> str { "${labels.toolCall}" }
pub fn zcode_fallback_status_pending_label() -> str { "${labels.statusPending}" }
pub fn zcode_fallback_status_running_label() -> str { "${labels.statusRunning}" }
pub fn zcode_fallback_status_completed_label() -> str { "${labels.statusCompleted}" }
pub fn zcode_fallback_status_failed_label() -> str { "${labels.statusFailed}" }
pub fn zcode_fallback_status_denied_label() -> str { "${labels.statusDenied}" }
pub fn zcode_fallback_status_stopped_label() -> str { "${labels.statusStopped}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(fallbackPath, sectionPath) };
}

export function writeGeneratedFallbackTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodFallbackTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
