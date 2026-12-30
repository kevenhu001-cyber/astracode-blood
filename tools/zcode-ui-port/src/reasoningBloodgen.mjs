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
function uiFontSize(stylesPath) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  return Number.isFinite(base) ? base : 0;
}
function numericConstant(filePath, name) {
  const text = fs.readFileSync(filePath, 'utf8');
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const value = Number(text.match(new RegExp(`${escaped}\\s*=\\s*([0-9.]+)`))?.[1]);
  return Number.isFinite(value) ? value : 0;
}
function adapterBoundaries(reasoningPath, collapsiblePath) {
  return [
    {
      source: sourceLocation(reasoningPath, 'REASONING_CONTENT_COLLAPSE_UNMOUNT_DELAY_MS'),
      reason: 'ZCode keeps reasoning content mounted through the Radix close animation before unmounting it',
      currentHandling: 'the Blood adapter keeps reasoning content mounted through a persistent spring-size height/fade collapse and unmounts it after the extracted delay',
      impact: 'open/close motion is real, but Blood spring physics are not the exact CSS ease-in-out curve',
      futureSolution: 'add a native cubic-bezier/ease-in-out motion curve to pkg/ui and validate the complete curve frame-by-frame',
    },
    {
      source: sourceLocation(reasoningPath, 'useBottomFollowingScroll'),
      reason: 'ZCode reasoning scroll follows streaming output and exposes top/bottom scroll masks',
      currentHandling: 'Blood uses native scrolling but does not yet reproduce follow/frozen streaming semantics or exact scroll masks',
      impact: 'static geometry matches, while long live reasoning streams can differ in scroll position and edge fading',
      futureSolution: 'port the bottom-following scroll state machine and generated mask geometry',
    },
    {
      source: sourceLocation(reasoningPath, 'shouldAutoCollapseReasoning'),
      reason: 'ZCode can automatically collapse reasoning at turn boundaries unless the user interacted with it',
      currentHandling: 'Astracode preserves explicit expansion state but does not yet implement the same auto-collapse state machine',
      impact: 'manual expand/collapse geometry is correct, while automatic turn-boundary behavior can differ',
      futureSolution: 'model autoCollapseKey and user-interacted state in the real session adapter',
    },
    {
      source: sourceLocation(collapsiblePath, 'animate-collapsible-down'),
      reason: 'ZCode uses CSS keyframes backed by Radix measurement variables',
      currentHandling: 'Blood uses a persistent measured native layout container rather than CSS variables',
      impact: 'the visible height/fade behavior is reproduced natively, but implementation semantics are intentionally different',
      futureSolution: 'keep the generated adapter boundary explicit until pixel-curve parity is validated',
    },
  ];
}

export function generateBloodReasoning(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const reasoningPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/components/ai-elements/reasoning.tsx')
    : zcodeRoot;
  const collapsiblePath = path.join(rootDir, 'packages/ui/src/components/ui/collapsible.tsx');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const report = [];
  const topClasses = findStringLiteral(reasoningPath, 'pt-3');
  const scrollClasses = findStringLiteral(reasoningPath, 'max-h-60 space-y-2');
  const indentClasses = findStringLiteral(reasoningPath, 'ml-2 border-border border-l pl-3.5');
  const textClasses = findStringLiteral(reasoningPath, 'min-w-0 whitespace-pre-wrap break-words');
  const collapsibleClasses = fs.existsSync(collapsiblePath) ? findStringLiteral(collapsiblePath, 'animate-collapsible-down') : '';
  if (!topClasses) report.push({ source: reasoningPath, reason: 'reasoning content top padding literal missing', impact: 'content spacing cannot be generated faithfully' });
  if (!scrollClasses) report.push({ source: reasoningPath, reason: 'reasoning scroll class literal missing', impact: 'scroll geometry cannot be generated faithfully' });
  if (!indentClasses) report.push({ source: reasoningPath, reason: 'reasoning indent class literal missing', impact: 'guide indentation cannot be generated faithfully' });
  if (!textClasses) report.push({ source: reasoningPath, reason: 'reasoning text class literal missing', impact: 'text wrapping contract cannot be verified' });
  if (!collapsibleClasses) report.push({ source: collapsiblePath, reason: 'collapsible animation class literal missing', impact: 'collapse duration cannot be generated faithfully' });
  const topMapped = mapTailwindClasses(topClasses);
  const scrollMapped = mapTailwindClasses(scrollClasses);
  const indentMapped = mapTailwindClasses(indentClasses);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'reasoning font size', report, stylesPath);
  const lineHeight = fontSize * 1.5;
  const marginLeft = requiredNumber(indentMapped.style.margin?.left, 'reasoning guide margin left', report, reasoningPath);
  const borderWidth = requiredNumber(indentMapped.style.borderWidth?.l, 'reasoning guide border width', report, reasoningPath);
  const paddingLeft = requiredNumber(indentMapped.style.padding?.left, 'reasoning content padding left', report, reasoningPath);
  const spec = {
    contentTopPadding: requiredNumber(topMapped.style.padding?.top, 'reasoning content top padding', report, reasoningPath),
    contentMaxHeight: requiredNumber(scrollMapped.style.maxHeight, 'reasoning content max height', report, reasoningPath),
    contentChildGap: requiredNumber(scrollMapped.style.childGapY, 'reasoning content child gap', report, reasoningPath),
    contentMarginLeft: marginLeft,
    contentBorderWidth: borderWidth,
    contentPaddingLeft: paddingLeft,
    contentTextInset: marginLeft + borderWidth + paddingLeft,
    contentFontSize: fontSize,
    contentLineHeight: requiredNumber(lineHeight, 'reasoning line height', report, stylesPath),
    collapseDurationMs: requiredNumber((() => Number(collapsibleClasses.match(/\bduration-(\d+(?:\.\d+)?)\b/)?.[1]))(), 'reasoning collapse duration', report, collapsiblePath),
    collapseUnmountDelayMs: requiredNumber(numericConstant(reasoningPath, 'REASONING_CONTENT_COLLAPSE_UNMOUNT_DELAY_MS'), 'reasoning collapse unmount delay', report, reasoningPath),
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode reasoning source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; reasoning.tsx is derived from vercel/ai-elements Apache-2.0. See upstream notices.
namespace desktop

@derive(Copy)
pub struct ZCodeReasoningSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_reasoning_spec() -> ZCodeReasoningSpec {
    ZCodeReasoningSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(reasoningPath, collapsiblePath) };
}

export function writeGeneratedReasoning(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodReasoning(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
