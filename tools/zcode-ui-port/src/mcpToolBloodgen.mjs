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
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value)) report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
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
    if (normalized.length < 1200 && normalized.includes(normalizedNeedle)) found = true;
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
    report.push({ source: filePath, reason: 'MCP icon class attribute missing', impact: 'icon geometry cannot be generated faithfully' });
    return 0;
  }
  return mapTailwindClasses(className).style.width ?? 0;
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
function adapterBoundaries(mcpPath) {
  return [
    {
      source: sourceLocation(mcpPath, 'presentation?.description'),
      reason: 'ZCode can carry MCP tool discovery description in display metadata',
      currentHandling: 'Astracode mcp_call_tool session records currently persist server/name/input/output but not discovery description, so the Description section is omitted rather than synthesized',
      impact: 'native compact result and parameters match, but description text is absent until the real MCP discovery projection persists it',
      futureSolution: 'persist MCP tools/list description metadata in the session projection and render it when present',
    },
    {
      source: sourceLocation(mcpPath, 'enableSyntaxHighlighting'),
      reason: 'ZCode long MCP results use the shared Shiki CodeBlock with JSON/log highlighting and exact header action layout',
      currentHandling: 'Blood renders the same real result text in a native measured mono surface with scrolling and copy, but does not yet apply exact Shiki token colors',
      impact: 'geometry and content are real, while token colors inside long JSON/log results are not yet syntax-exact',
      futureSolution: 'reuse the migrated Blood syntax token pipeline inside the MCP result surface',
    },
    {
      source: sourceLocation(mcpPath, 'readLegacyMcpToolPresentation'),
      reason: 'ZCode supports legacy mcp__server__tool protocol names and discovery display envelopes',
      currentHandling: 'Astracode currently emits the real generic mcp_call_tool name with server/name in arguments; legacy dynamic MCP transcript names are not yet projected losslessly',
      impact: 'native MCP calls match the adapted renderer, while imported legacy MCP snapshots may remain fallback rows',
      futureSolution: 'extend the core session projection when dynamic MCP tool namespaces or legacy snapshot import are implemented',
    },
    {
      source: sourceLocation(mcpPath, 'readToolCallProgress'),
      reason: 'ZCode can show granular MCP progress in the summary row while running',
      currentHandling: 'Astracode core does not yet emit MCP progress metadata, so no synthetic progress bar is shown',
      impact: 'completed MCP rows match; long-running MCP rows lack granular progress until real progress events exist',
      futureSolution: 'project real MCP progress notifications into tool raw metadata before rendering the indicator',
    },
    {
      source: sourceLocation(mcpPath, 'CodeBlockWrapButton'),
      reason: 'ZCode long MCP results expose a real wrap/nowrap toggle in the CodeBlock header',
      currentHandling: 'Blood currently renders long results with the default wrapped measurement and does not expose the wrap toggle',
      impact: 'default geometry and content match, but users cannot yet switch long MCP lines to nowrap inside the native detail',
      futureSolution: 'add per-tool wrap state and measured horizontal scrolling in the native MCP result surface',
    },
    {
      source: sourceLocation(mcpPath, 'className="-ml-2 text-foreground-subtlest'),
      reason: 'ZCode uses a negative eight-pixel margin so the call-details hitbox starts before the aligned optical content',
      currentHandling: 'Blood matches the optical chevron/text positions exactly but starts the native row hitbox at the visible content instead of eight pixels earlier',
      impact: 'visual measurement matches; the leftmost eight pixels of the browser hit target are not yet clickable',
      futureSolution: 'extend the native layout/input primitive with negative-margin or out-of-flow hitbox support',
    },
  ];
}

export function generateBloodMcpTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const mcpPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/mcp.tsx')
    : zcodeRoot;
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const outerClasses = findStringLiteral(mcpPath, 'mb-2 space-y-3 py-1');
  const compactClasses = findStringLiteral(mcpPath, 'break-words rounded-xl border border-border bg-card px-3 py-2 text-ui-base text-foreground-subtle');
  const longClasses = findStringLiteral(mcpPath, 'max-h-72 overflow-auto rounded-xl border border-border bg-card');
  const errorClasses = findStringLiteral(mcpPath, 'whitespace-pre-wrap break-words rounded-lg bg-destructive/10 px-3 py-2 text-ui-base text-destructive');
  const detailsContentClasses = findStringLiteral(mcpPath, 'space-y-3 pt-2');
  const detailsSectionClasses = findStringLiteral(mcpPath, 'space-y-1.5');
  const detailLabelClasses = findStringLiteral(mcpPath, 'text-ui-sm font-medium text-foreground-subtlest');
  const callDetailsButtonClasses = findStringLiteral(mcpPath, '-ml-2 text-foreground-subtlest');
  const callDetailsChevronClasses = findStringLiteral(mcpPath, 'size-3.5 transition-transform');
  for (const [name, classes] of Object.entries({ outerClasses, compactClasses, longClasses, errorClasses, detailsContentClasses, detailsSectionClasses, detailLabelClasses, callDetailsButtonClasses, callDetailsChevronClasses })) {
    if (!classes) report.push({ source: mcpPath, reason: `${name} literal missing`, impact: 'MCP detail geometry cannot be generated faithfully' });
  }
  const outerMapped = mapTailwindClasses(outerClasses);
  const compactMapped = mapTailwindClasses(compactClasses);
  const longMapped = mapTailwindClasses(longClasses);
  const errorMapped = mapTailwindClasses(errorClasses);
  const detailsContentMapped = mapTailwindClasses(detailsContentClasses);
  const detailsSectionMapped = mapTailwindClasses(detailsSectionClasses);
  const callButtonMapped = mapTailwindClasses(callDetailsButtonClasses);
  const callChevronMapped = mapTailwindClasses(callDetailsChevronClasses);
  const mcpText = fs.readFileSync(mcpPath, 'utf8');
  const compactMax = Number(mcpText.match(/COMPACT_RESULT_MAX_LENGTH\s*=\s*(\d+)/)?.[1]);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'MCP body font size', report, stylesPath);
  const semanticChecks = {
    compactJsonDetection: hasCompactNodeContaining(mcpPath, 'JSON.parse(trimmed)'),
    compactLengthRule: hasCompactNodeContaining(mcpPath, 'trimmed.length <= COMPACT_RESULT_MAX_LENGTH'),
    lifecycleSummaryOnly: hasCompactNodeContaining(mcpPath, 'toolCall.status === "pending" || toolCall.status === "stopped"'),
    repeatedPrefixRemoval: hasCompactNodeContaining(mcpPath, 'formattedToolName.toLocaleLowerCase().startsWith(repeatedPrefix.toLocaleLowerCase())'),
    pluginServerNamespace: hasCompactNodeContaining(mcpPath, 'namespaceSegments[0]?.toLocaleLowerCase() === "plugin"'),
    stoppedSummaryStatus: hasCompactNodeContaining(mcpPath, 'toolCall.status === "stopped" ? ('),
  };
  for (const [name, present] of Object.entries(semanticChecks)) {
    if (!present) report.push({ source: mcpPath, reason: `${name} semantic missing`, impact: 'MCP summary/result behavior cannot be generated faithfully' });
  }
  const labels = {
    callDetails: requiredString(localeValue(localePath, 'chat.toolCall.mcp.callDetails'), 'MCP call-details label', report, localePath),
    result: requiredString(localeValue(localePath, 'chat.toolCall.mcp.result'), 'MCP result label', report, localePath),
    copyResult: requiredString(localeValue(localePath, 'chat.toolCall.mcp.copyResult'), 'MCP copy-result label', report, localePath),
    wrapLines: requiredString(localeValue(localePath, 'chat.toolCall.mcp.wrapLines'), 'MCP wrap-lines label', report, localePath),
    description: requiredString(localeValue(localePath, 'chat.toolCall.mcp.description'), 'MCP description label', report, localePath),
    parameters: requiredString(localeValue(localePath, 'chat.toolCall.mcp.parameters'), 'MCP parameters label', report, localePath),
  };
  const spec = {
    iconSize: requiredNumber(jsxIconSize(mcpPath, 'PlugIcon', report), 'MCP icon size', report, mcpPath),
    compactResultMaxLength: requiredNumber(compactMax, 'MCP compact result max length', report, mcpPath),
    outerMarginBottom: requiredNumber(outerMapped.style.margin?.bottom, 'MCP outer bottom margin', report, mcpPath),
    outerGapY: requiredNumber(outerMapped.style.childGapY ?? outerMapped.style.gap, 'MCP outer vertical gap', report, mcpPath),
    outerPaddingY: requiredNumber(outerMapped.style.padding?.y, 'MCP outer vertical padding', report, mcpPath),
    resultRadius: requiredNumber(compactMapped.style.borderRadius, 'MCP result radius', report, mcpPath),
    resultBorderWidth: requiredNumber(compactMapped.style.borderWidth, 'MCP result border width', report, mcpPath),
    resultPaddingX: requiredNumber(compactMapped.style.padding?.x, 'MCP result x padding', report, mcpPath),
    resultPaddingY: requiredNumber(compactMapped.style.padding?.y, 'MCP result y padding', report, mcpPath),
    resultMaxHeight: requiredNumber(longMapped.style.maxHeight, 'MCP long result max height', report, mcpPath),
    errorSectionGapY: requiredNumber(detailsSectionMapped.style.childGapY ?? detailsSectionMapped.style.gap, 'MCP error section gap', report, mcpPath),
    errorSurfaceRadius: requiredNumber(errorMapped.style.borderRadius, 'MCP error surface radius', report, mcpPath),
    detailsGapY: requiredNumber(detailsContentMapped.style.childGapY ?? detailsContentMapped.style.gap, 'MCP details vertical gap', report, mcpPath),
    detailsPaddingTop: requiredNumber(detailsContentMapped.style.padding?.top, 'MCP details content top padding', report, mcpPath),
    detailsSectionGapY: requiredNumber(detailsSectionMapped.style.childGapY ?? detailsSectionMapped.style.gap, 'MCP details section gap', report, mcpPath),
    detailLabelFontSize: requiredNumber(fontSize - 2, 'MCP detail label font size', report, stylesPath),
    bodyFontSize: fontSize,
    lineHeight: requiredNumber(fontSize * 1.5, 'MCP body line height', report, stylesPath),
    callDetailsChevronSize: requiredNumber(callChevronMapped.style.width, 'MCP call-details chevron size', report, mcpPath),
    callDetailsMarginLeft: requiredNumber(callButtonMapped.style.margin?.left, 'MCP call-details negative left margin', report, mcpPath),
    parametersMaxHeight: requiredNumber(longMapped.style.maxHeight, 'MCP parameters max height', report, mcpPath),
    compactJsonDetection: semanticChecks.compactJsonDetection ? 1 : 0,
    compactLengthRule: semanticChecks.compactLengthRule ? 1 : 0,
    lifecycleSummaryOnly: semanticChecks.lifecycleSummaryOnly ? 1 : 0,
    repeatedPrefixRemoval: semanticChecks.repeatedPrefixRemoval ? 1 : 0,
    pluginServerNamespace: semanticChecks.pluginServerNamespace ? 1 : 0,
    stoppedSummaryStatus: semanticChecks.stoppedSummaryStatus ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode MCP-tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeMcpToolSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_mcp_tool_spec() -> ZCodeMcpToolSpec {
    ZCodeMcpToolSpec {}
}

pub fn zcode_mcp_call_details_label() -> str { "${labels.callDetails}" }
pub fn zcode_mcp_result_label() -> str { "${labels.result}" }
pub fn zcode_mcp_copy_result_label() -> str { "${labels.copyResult}" }
pub fn zcode_mcp_wrap_lines_label() -> str { "${labels.wrapLines}" }
pub fn zcode_mcp_description_label() -> str { "${labels.description}" }
pub fn zcode_mcp_parameters_label() -> str { "${labels.parameters}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(mcpPath) };
}

export function writeGeneratedMcpTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodMcpTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
