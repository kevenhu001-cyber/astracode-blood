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
function jsxAttributeText(filePath, elementName, attributeName) {
  let found = '';
  visitNodes(filePath, (node, source) => {
    if (found || !(ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) return;
    if (node.tagName.getText(source) !== elementName) return;
    for (const prop of node.attributes.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== attributeName) continue;
      if (!prop.initializer) {
        found = 'true';
      } else if (ts.isStringLiteral(prop.initializer)) {
        found = prop.initializer.text;
      } else if (ts.isJsxExpression(prop.initializer)) {
        found = prop.initializer.expression ? prop.initializer.expression.getText(source) : 'true';
      }
      return;
    }
  });
  return found;
}
function uiFontSize(stylesPath) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  return Number.isFinite(base) ? base : 0;
}
function adapterBoundaries(readPath) {
  return [
    {
      source: sourceLocation(readPath, 'renderFileSummaryName'),
      reason: 'ZCode truncates file names with CSS min-width/max-width semantics and wraps them in a collision-aware ControlHintTooltip',
      currentHandling: 'Blood uses native measurement/clipping plus a declarative local ControlHintTooltip positioned above the filename; this avoids the pkg/ui input-handler move/click race, but does not yet reproduce exact shrink-to-fit truncation and viewport collision behavior',
      impact: 'normal file chips align geometrically, while very long paths can truncate at different breakpoints',
      futureSolution: 'generalize CSS shrink-to-fit text measurement and port the full tooltip collision transform-origin model',
    },
    {
      source: sourceLocation(readPath, 'resolveFileDisplayDescriptor'),
      reason: 'ZCode resolves rich file-type icons through its fileDisplay asset system',
      currentHandling: 'Astracode uses its existing real native icon mapping',
      impact: 'icon size and presence match, but file-type-specific artwork can differ',
      futureSolution: 'audit third-party icon asset licenses and convert the fileDisplay descriptor map into native vector assets',
    },
    {
      source: sourceLocation(readPath, 'onOpenCodeViewer'),
      reason: 'ZCode opens its code viewer preview surface for clickable file chips',
      currentHandling: 'Blood opens the existing real Astracode workspace file preview surface',
      impact: 'the action is real and file-backed, but the destination preview UI is not yet a 1:1 ZCode code viewer',
      futureSolution: 'convert the ZCode code viewer surface through the same automated pipeline',
    },
    {
      source: sourceLocation(readPath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can request full tool-call fields when snapshots omit data',
      currentHandling: 'Astracode currently renders the complete local tool payload and has no snapshot hydration notice',
      impact: 'local interactive sessions are unaffected, but future compacted/snapshot transcripts need the hydration affordance',
      futureSolution: 'implement snapshot refs in the session protocol before rendering this notice',
    },
  ];
}

export function generateBloodReadTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const readPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/read.tsx')
    : zcodeRoot;
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const report = [];
  const chipClasses = findStringLiteral(readPath, 'inline-flex min-w-0 max-w-full');
  const iconClasses = findStringLiteral(readPath, 'size-4 shrink-0');
  if (!chipClasses) report.push({ source: readPath, reason: 'read file chip class literal missing', impact: 'chip geometry cannot be generated faithfully' });
  if (!iconClasses) report.push({ source: readPath, reason: 'read chip icon class literal missing', impact: 'icon geometry cannot be generated faithfully' });
  const chipMapped = mapTailwindClasses(chipClasses);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'read chip font size', report, stylesPath);
  const iconSizeText = jsxAttributeText(readPath, 'FileDisplayIcon', 'size');
  const canToggleText = jsxAttributeText(readPath, 'ToolLayout', 'canToggle');
  const prioritizeText = jsxAttributeText(readPath, 'ToolLayout', 'prioritizePrimaryText');
  const contentText = jsxAttributeText(readPath, 'ToolLayout', 'content');
  if (!iconSizeText) report.push({ source: readPath, reason: 'FileDisplayIcon size attribute missing', impact: 'icon size cannot be generated faithfully' });
  if (!canToggleText) report.push({ source: readPath, reason: 'ToolLayout canToggle attribute missing', impact: 'non-expandable behavior cannot be verified' });
  if (!prioritizeText) report.push({ source: readPath, reason: 'ToolLayout prioritizePrimaryText attribute missing', impact: 'primary text priority cannot be verified' });
  if (!contentText) report.push({ source: readPath, reason: 'ToolLayout content attribute missing', impact: 'empty detail behavior cannot be verified' });
  const spec = {
    chipGap: requiredNumber(chipMapped.style.childGap ?? chipMapped.style.gap, 'read chip gap', report, readPath),
    chipIconSize: requiredNumber(Number(iconSizeText), 'read chip icon size', report, readPath),
    chipFontSize: fontSize,
    chipLineHeight: requiredNumber(fontSize * 1.5, 'read chip line height', report, stylesPath),
    chipHoverUnderline: chipClasses.includes('hover:underline') ? 1 : 0,
    canToggle: canToggleText === 'true' ? 1 : 0,
    prioritizePrimaryText: prioritizeText === 'true' ? 1 : 0,
    detailEnabled: contentText === 'null' ? 0 : 1,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode read-tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

@derive(Copy)
pub struct ZCodeReadToolSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_read_tool_spec() -> ZCodeReadToolSpec {
    ZCodeReadToolSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(readPath) };
}

export function writeGeneratedReadTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodReadTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
