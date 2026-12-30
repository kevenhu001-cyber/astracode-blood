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
function findStringLiteral(filePath, needle) {
  let found = '';
  visitNodes(filePath, (node) => {
    const stringLike = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node);
    if (stringLike && node.text.includes(needle) && !found) found = node.text;
  });
  return found;
}
function numericObjectProperty(filePath, objectName, propertyName) {
  let found = 0;
  visitNodes(filePath, (node, source) => {
    if (found || !ts.isVariableDeclaration(node) || node.name.getText(source) !== objectName) return;
    let init = node.initializer;
    if (!init) return;
    if (ts.isAsExpression(init) || ts.isSatisfiesExpression(init) || ts.isParenthesizedExpression(init)) init = init.expression;
    if (!init || !ts.isObjectLiteralExpression(init)) return;
    for (const prop of init.properties) {
      if (!ts.isPropertyAssignment(prop) || prop.name.getText(source) !== propertyName) continue;
      const value = Number(prop.initializer.getText(source));
      if (Number.isFinite(value)) found = value;
    }
  });
  return found;
}
function boolObjectProperty(filePath, objectName, propertyName) {
  let found = 0;
  visitNodes(filePath, (node, source) => {
    if (!ts.isVariableDeclaration(node) || node.name.getText(source) !== objectName) return;
    let init = node.initializer;
    if (!init) return;
    if (ts.isAsExpression(init) || ts.isSatisfiesExpression(init) || ts.isParenthesizedExpression(init)) init = init.expression;
    if (!init || !ts.isObjectLiteralExpression(init)) return;
    for (const prop of init.properties) {
      if (!ts.isPropertyAssignment(prop) || prop.name.getText(source) !== propertyName) continue;
      const text = prop.initializer.getText(source);
      found = text === 'true' ? 1 : 0;
    }
  });
  return found;
}
function branchSlice(text, kind) {
  const index = text.indexOf(`if (kind === "${kind}")`);
  return index < 0 ? '' : text.slice(index, index + 1800);
}
function cssBoxShadowInsetPx(text, kind) {
  const match = branchSlice(text, kind).match(/boxShadow:\s*"inset\s+([0-9.]+)px/);
  return match ? Number(match[1]) : 0;
}
function cssColorMixPercent(text, kind, target) {
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = branchSlice(text, kind).match(new RegExp(`${escaped}\\)?\\s+(\\d+(?:\\.\\d+)?)%`));
  return match ? Number(match[1]) / 100 : 0;
}
function tailwindLineHeight(classes, fontSize, report, source) {
  if (classes.includes('leading-relaxed')) return fontSize * 1.625;
  const numeric = classes.match(/leading-(\d+(?:\.\d+)?)/);
  if (numeric) return Number(numeric[1]) * 4;
  return requiredNumber(0, 'diff line height', report, source);
}
function adapterBoundaries(editInlinePath, lightweightPath) {
  return [
    {
      source: sourceLocation(editInlinePath, 'HighlightedLightweightDiffPreview'),
      reason: 'ZCode first renders lightweight diff rows and then asynchronously overlays Shiki syntax tokens',
      currentHandling: 'Blood uses the existing real native syntax highlighting path when available, without modeling the two-phase token replacement timing',
      impact: 'final rows are readable and file-backed, but token color timing and exact Shiki theme colors can differ',
      futureSolution: 'convert the Shiki theme/token pipeline or implement a deterministic native syntax-token snapshot format',
    },
    {
      source: sourceLocation(lightweightPath, 'sticky left-0'),
      reason: 'ZCode keeps the line-number gutter sticky during horizontal scrolling',
      currentHandling: 'Blood horizontal scrolling inside tool detail rows is limited; the gutter is laid out at the leading edge',
      impact: 'normal-width diffs match; horizontally scrolled long lines can differ',
      futureSolution: 'add horizontal scroll containers with sticky leading children to the Blood adapter',
    },
    {
      source: sourceLocation(lightweightPath, 'parseTruncatedMarkerOmittedLineCount'),
      reason: 'ZCode renders omitted-line markers as a distinct padded notice row',
      currentHandling: 'Blood currently renders patch rows uniformly',
      impact: 'truncated large patches can differ in marker presentation',
      futureSolution: 'port the patch marker parser and generated notice row geometry',
    },
    {
      source: sourceLocation(lightweightPath, 'wrapLongLines'),
      reason: 'ZCode code-preview settings can switch between nowrap horizontal scrolling and pre-wrap breaking',
      currentHandling: 'the adapter follows the extracted default nowrap contract and does not yet expose the setting in Astracode preferences',
      impact: 'default ZCode geometry matches; user-customized ZCode wrap settings are outside the current comparison',
      futureSolution: 'add a real Astracode code-preview setting and generate both layout modes',
    },
  ];
}

export function generateBloodInlineDiff(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const editInlinePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/EditInlineDiffContent.tsx')
    : zcodeRoot;
  const lightweightPath = path.join(rootDir, 'packages/ui/src/components/ui/lightweight-diff-preview.tsx');
  const settingsPath = path.join(rootDir, 'packages/ui/src/lib/codePreviewSettings.ts');
  const toolLayoutPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/ToolLayout.tsx');
  const report = [];
  const wrapperClasses = findStringLiteral(editInlinePath, 'space-y-3');
  const panelClasses = findStringLiteral(editInlinePath, 'mb-2 max-h-60 overflow-auto rounded-xl border border-border bg-card');
  const contentClasses = findStringLiteral(lightweightPath, 'min-w-full font-mono leading-relaxed text-foreground');
  const gutterClasses = findStringLiteral(lightweightPath, 'sticky left-0 z-[1] w-12 shrink-0 select-none border-r border-border px-2 text-right tabular-nums');
  const codeClasses = findStringLiteral(lightweightPath, 'block flex-1 px-3');
  const contentSpacingClasses = findStringLiteral(toolLayoutPath, 'pt-2');
  if (!panelClasses) report.push({ source: editInlinePath, reason: 'inline diff panel class literal missing', impact: 'inline diff panel geometry cannot be generated faithfully' });
  if (!contentClasses || !gutterClasses || !codeClasses) report.push({ source: lightweightPath, reason: 'lightweight diff row class literal missing', impact: 'diff row geometry cannot be generated faithfully' });
  const wrapperMapped = mapTailwindClasses(wrapperClasses);
  const panelMapped = mapTailwindClasses(panelClasses);
  const gutterMapped = mapTailwindClasses(gutterClasses);
  const codeMapped = mapTailwindClasses(codeClasses);
  const contentSpacingMapped = mapTailwindClasses(contentSpacingClasses);
  const lightweightText = fs.readFileSync(lightweightPath, 'utf8');
  const fontSize = requiredNumber(numericObjectProperty(settingsPath, 'DEFAULT_CODE_PREVIEW_SETTINGS', 'fontSizePx'), 'diff font size', report, settingsPath);
  const lineHeight = tailwindLineHeight(contentClasses, fontSize, report, lightweightPath);
  const spec = {
    contentTopPadding: requiredNumber(contentSpacingMapped.style.padding?.top, 'inline diff content top padding', report, toolLayoutPath),
    contentChildGap: requiredNumber(wrapperMapped.style.childGapY, 'inline diff content child gap', report, editInlinePath),
    panelMarginBottom: requiredNumber(panelMapped.style.margin?.bottom, 'inline diff panel bottom margin', report, editInlinePath),
    panelMaxHeight: requiredNumber(panelMapped.style.maxHeight, 'inline diff panel max height', report, editInlinePath),
    panelRadius: requiredNumber(panelMapped.style.borderRadius, 'inline diff panel radius', report, editInlinePath),
    panelBorderWidth: requiredNumber(panelMapped.style.borderWidth, 'inline diff panel border width', report, editInlinePath),
    fontSize,
    lineHeight,
    gutterWidth: requiredNumber(gutterMapped.style.width, 'inline diff gutter width', report, lightweightPath),
    gutterPaddingX: requiredNumber(gutterMapped.style.padding?.x, 'inline diff gutter horizontal padding', report, lightweightPath),
    gutterBorderWidth: requiredNumber(typeof gutterMapped.style.borderWidth === 'object' ? gutterMapped.style.borderWidth.r : gutterMapped.style.borderWidth, 'inline diff gutter border width', report, lightweightPath),
    codePaddingX: requiredNumber(codeMapped.style.padding?.x, 'inline diff code horizontal padding', report, lightweightPath),
    changeBarWidth: requiredNumber(cssBoxShadowInsetPx(lightweightText, 'added'), 'inline diff change bar width', report, lightweightPath),
    addedRowAlpha: requiredNumber(cssColorMixPercent(lightweightText, 'added', '--color-diff-added'), 'inline diff added row alpha', report, lightweightPath),
    addedGutterAlpha: requiredNumber((() => { const s = lightweightText.match(/kind === "added"[\s\S]*?gutterStyle:\s*\{[\s\S]*?color-mix\(in srgb, var\(--color-diff-added\)\s+(\d+(?:\.\d+)?)%/); return s ? Number(s[1]) / 100 : 0; })(), 'inline diff added gutter alpha', report, lightweightPath),
    removedRowAlpha: requiredNumber(cssColorMixPercent(lightweightText, 'removed', '--color-diff-removed'), 'inline diff removed row alpha', report, lightweightPath),
    removedGutterAlpha: requiredNumber((() => { const s = lightweightText.match(/kind === "removed"[\s\S]*?gutterStyle:\s*\{[\s\S]*?color-mix\(in srgb, var\(--color-diff-removed\)\s+(\d+(?:\.\d+)?)%/); return s ? Number(s[1]) / 100 : 0; })(), 'inline diff removed gutter alpha', report, lightweightPath),
    showLineNumbers: boolObjectProperty(settingsPath, 'DEFAULT_CODE_PREVIEW_SETTINGS', 'showLineNumbers'),
    wrapLongLines: boolObjectProperty(settingsPath, 'DEFAULT_CODE_PREVIEW_SETTINGS', 'wrapLongLines'),
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode inline diff source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

@derive(Copy)
pub struct ZCodeInlineDiffSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_inline_diff_spec() -> ZCodeInlineDiffSpec {
    ZCodeInlineDiffSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(editInlinePath, lightweightPath) };
}

export function writeGeneratedInlineDiff(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodInlineDiff(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
