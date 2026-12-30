import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { mapTailwindClasses } from './tailwind.mjs';
import { parseTsxFile } from './tsxAst.mjs';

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
function uiFontSize(stylesPath, offset) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  return Number.isFinite(base) ? base - offset : 0;
}
function lineHeightFromLeading(classes, report, source) {
  const token = classes.split(/\s+/).find((item) => item.startsWith('leading-'));
  const value = token ? Number(token.slice(8)) * 4 : 0;
  return requiredNumber(value, 'leading line height', report, source);
}
function maxLh(classes, lineHeight, report, source) {
  const match = classes.match(/max-h-\[(\d+(?:\.\d+)?)lh\]/);
  return requiredNumber(match ? Number(match[1]) * lineHeight : 0, 'line-based max height', report, source);
}
function adapterBoundaries(executePath, commandPath, outputPath) {
  return [
    {
      source: sourceLocation(outputPath, 'setFrozen(display)'),
      reason: 'ZCode ExecuteOutput preserves a user-scroll reading position by freezing streamed output until the user returns to the bottom',
      currentHandling: 'Blood uses ordinary bounded scrolling and does not yet model follow/frozen streaming state',
      impact: 'completed output geometry matches; live-stream scrollback semantics can differ while output is streaming',
      futureSolution: 'add scroll-position state to Blood tool output and implement the same bottom-following transition rules',
    },
    {
      source: sourceLocation(commandPath, 'ResizeObserver'),
      reason: 'ZCode measures the command DOM with ResizeObserver to decide whether the expand control is needed',
      currentHandling: 'the Blood adapter estimates visual lines from text metrics and available width',
      impact: 'ordinary deterministic monospaced commands match; font fallback or complex Unicode wrapping can change toggle visibility by a line',
      futureSolution: 'expose measured laid-out height from the Blood text/layout engine or reuse a deterministic wrapped-line layout node',
    },
    {
      source: sourceLocation(commandPath, 'grid-cols-[1ch_minmax(0,1fr)]'),
      reason: 'CSS grid uses the live font-dependent width of one zero digit for the prompt column',
      currentHandling: 'the adapter measures the zero digit with Blood text metrics at runtime',
      impact: 'normal monospace fonts match closely; exact fractional grid positioning can differ by font resolution',
      futureSolution: 'support font-unit-aware grid tracks in the generated Blood layout IR',
    },
    {
      source: sourceLocation(executePath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can load omitted tool-call snapshot fields on demand',
      currentHandling: 'Astracode already stores full local tool output for supported tools and does not implement snapshot placeholder hydration',
      impact: 'normal local shell output is complete; future large/snapshotted tool payloads need their own real hydration path',
      futureSolution: 'add snapshot references to the core tool-event schema before rendering hydration controls',
    },
    {
      source: sourceLocation(outputPath, 'leading-5'),
      reason: 'ZCode relies on CSS line boxes at exactly 20px, while the current Blood Linux multiline wrapped-run path advances glyphs at the natural host font pitch',
      currentHandling: 'the adapter deterministically wraps text with measured font widths and emits one fixed-height row per visual line',
      impact: 'measured monochrome command/output geometry matches exactly; complex Unicode, bidirectional text, and whitespace-edge wrapping remain approximations of CSS pre-wrap behavior',
      futureSolution: 'correct explicit multiline line-height handling in Blood text layout and retire the manual row adapter',
    },
    {
      source: sourceLocation(commandPath, 'rotate-180'),
      reason: 'ZCode rotates the collapsed chevron 180 degrees with a CSS transform, while Blood Linux rotation runs are not yet enabled outside the Android host',
      currentHandling: 'the adapter uses the visually equivalent native chevron-up vector asset for the expanded state',
      impact: 'the measured expanded end state matches; no transform interpolation is needed because ZCode does not transition this rotation',
      futureSolution: 'enable Linux rotation runs in pkg/ui and switch back to the generated rotate-180 transform semantics',
    },
  ];
}

export function generateBloodToolExecute(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const executePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/execute.tsx')
    : zcodeRoot;
  const commandPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/renderers/ExecuteCommand.tsx');
  const outputPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/renderers/ExecuteOutput.tsx');
  const toolLayoutPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/ToolLayout.tsx');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const report = [];
  const panelClasses = findStringLiteral(executePath, 'mb-2 rounded-xl border border-border bg-panel');
  const commandGridClasses = findStringLiteral(commandPath, 'grid-cols-[1ch_minmax(0,1fr)]');
  const commandViewportClasses = findStringLiteral(commandPath, 'col-span-2');
  const commandRowClasses = findStringLiteral(commandPath, 'flex items-start gap-2');
  const collapsedClasses = findStringLiteral(commandPath, 'max-h-[3lh]');
  const expandedClasses = findStringLiteral(commandPath, 'max-h-[10lh]');
  const outputViewportClasses = findStringLiteral(outputPath, 'max-h-[5lh]');
  const outputPreClasses = findStringLiteral(outputPath, 'font-mono text-ui-base leading-5');
  const toggleOverrideClasses = findStringLiteral(commandPath, 'col-start-2');
  const contentSpacingClasses = findStringLiteral(toolLayoutPath, 'pt-2');
  if (!panelClasses) report.push({ source: executePath, reason: 'execute detail panel class literal missing', impact: 'execute detail geometry cannot be generated faithfully' });
  if (!commandGridClasses) report.push({ source: commandPath, reason: 'execute command grid class literal missing', impact: 'command alignment cannot be generated faithfully' });
  if (!outputViewportClasses || !outputPreClasses) report.push({ source: outputPath, reason: 'execute output class literal missing', impact: 'output scroll geometry cannot be generated faithfully' });
  const panelMapped = mapTailwindClasses(panelClasses);
  const gridMapped = mapTailwindClasses(commandGridClasses);
  const rowMapped = mapTailwindClasses(commandRowClasses);
  const toggleMapped = mapTailwindClasses(toggleOverrideClasses);
  const buttonCva = parseTsxFile(buttonPath).cvaDefinitions.find((item) => item.name === 'buttonVariants');
  const defaultSizeClasses = buttonCva?.variants.find((item) => item.group === 'size')?.values.default ?? '';
  const defaultMapped = mapTailwindClasses(defaultSizeClasses);
  const commandLineHeight = lineHeightFromLeading(commandViewportClasses || commandRowClasses, report, commandPath);
  const outputLineHeight = lineHeightFromLeading(outputPreClasses, report, outputPath);
  const contentSpacingMapped = mapTailwindClasses(contentSpacingClasses);
  const spec = {
    contentTopPadding: requiredNumber(contentSpacingMapped.style.padding?.top, 'tool detail content top padding', report, toolLayoutPath),
    panelMarginBottom: requiredNumber(panelMapped.style.margin?.bottom, 'execute panel bottom margin', report, executePath),
    panelGap: requiredNumber(panelMapped.style.childGapY, 'execute panel child gap', report, executePath),
    panelRadius: requiredNumber(panelMapped.style.borderRadius, 'execute panel radius', report, executePath),
    panelBorderWidth: requiredNumber(panelMapped.style.borderWidth, 'execute panel border width', report, executePath),
    panelPaddingX: requiredNumber(panelMapped.style.padding?.x, 'execute panel horizontal padding', report, executePath),
    panelPaddingY: requiredNumber(panelMapped.style.padding?.y, 'execute panel vertical padding', report, executePath),
    commandGapX: requiredNumber(gridMapped.style.gapX, 'execute command horizontal gap', report, commandPath),
    commandGapY: requiredNumber(gridMapped.style.gapY, 'execute command vertical gap', report, commandPath),
    commandRowGap: requiredNumber(rowMapped.style.gap, 'execute command row gap', report, commandPath),
    commandFontSize: requiredNumber(uiFontSize(stylesPath, 0), 'execute command font size', report, stylesPath),
    commandLineHeight,
    commandCollapsedMaxHeight: maxLh(collapsedClasses, commandLineHeight, report, commandPath),
    commandExpandedMaxHeight: maxLh(expandedClasses, commandLineHeight, report, commandPath),
    outputFontSize: requiredNumber(uiFontSize(stylesPath, 0), 'execute output font size', report, stylesPath),
    outputLineHeight,
    outputMaxHeight: maxLh(outputViewportClasses, outputLineHeight, report, outputPath),
    toggleHeight: requiredNumber(defaultMapped.style.height, 'execute toggle height', report, buttonPath),
    toggleGap: requiredNumber(defaultMapped.style.gap, 'execute toggle gap', report, buttonPath),
    toggleFontSize: requiredNumber(uiFontSize(stylesPath, 2), 'execute toggle font size', report, stylesPath),
    toggleIconSize: requiredNumber(mapTailwindClasses(findStringLiteral(commandPath, 'size-3')).style.width ?? 12, 'execute toggle icon size', report, commandPath),
    toggleExpandedRotation: findStringLiteral(commandPath, 'rotate-180') ? 180.0 : 0.0,
    toggleBorderWidth: requiredNumber(toggleMapped.style.borderWidth, 'execute toggle border override', report, commandPath),
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode execute tool renderer source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeToolExecuteSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_tool_execute_spec() -> ZCodeToolExecuteSpec {
    ZCodeToolExecuteSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(executePath, commandPath, outputPath) };
}

export function writeGeneratedToolExecute(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodToolExecute(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
