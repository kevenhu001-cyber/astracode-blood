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
function objectConst(pathname, objectName) {
  let found = {};
  visitNodes(pathname, (node, source) => {
    if (!ts.isVariableDeclaration(node) || node.name.getText(source) !== objectName) return;
    let init = node.initializer;
    if (!init) return;
    while (ts.isAsExpression(init) || ts.isSatisfiesExpression(init) || ts.isParenthesizedExpression(init)) init = init.expression;
    if (!ts.isObjectLiteralExpression(init)) return;
    for (const prop of init.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const name = prop.name.getText(source).replace(/^['"]|['"]$/g, '');
      const text = prop.initializer.getText(source);
      if (text === 'true') found[name] = true;
      else if (text === 'false') found[name] = false;
      else if (ts.isStringLiteral(prop.initializer) || ts.isNoSubstitutionTemplateLiteral(prop.initializer)) found[name] = prop.initializer.text;
      else {
        const num = Number(text);
        if (Number.isFinite(num)) found[name] = num;
      }
    }
  });
  return found;
}
function localeValue(localePath, id) {
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`["']${escaped}["']\\s*:\\s*["']([^"']+)["']`));
  return match ? match[1] : '';
}
function hasSource(pathname, needle) {
  return fs.readFileSync(pathname, 'utf8').includes(needle);
}
function bloodString(value) {
  return JSON.stringify(value);
}
function adapterBoundaries(editPath, renderersPath) {
  return [
    {
      source: sourceLocation(editPath, 'rawFileSummaries.length > 1'),
      reason: 'ZCode can project one logical edit call into multiple independent file summary blocks',
      currentHandling: 'Astracode write_file/replace_in_file/apply_patch are single-file tools, so the adapter implements the real single-file path and leaves multi-file projection unused',
      impact: 'all current Astracode single-file edits are covered; future multi-file patch tools would need grouped child blocks',
      futureSolution: 'extend core patch output to a lossless multi-file file_diffs schema and convert the nested child block path',
    },
    {
      source: sourceLocation(editPath, 'onOpenCodeViewer(buildEditCodeViewerSource(summary))'),
      reason: 'ZCode opens the exact tool-output patch in a code viewer side pane',
      currentHandling: 'the file chip opens Astracode’s real Review side pane, which reflects the current workspace diff rather than a frozen per-tool patch document',
      impact: 'the normal immediate edit-review path is real, but after later edits it is not a historical per-tool patch viewer',
      futureSolution: 'persist tool patch documents and add a native patch viewer tab before claiming exact historical behavior',
    },
    {
      source: sourceLocation(renderersPath, 'ControlHintTooltip'),
      reason: 'ZCode file names expose the full path through the shared tooltip primitive with full collision handling',
      currentHandling: 'the chip already reuses Astracode’s converted full-path tooltip primitive, but its positioning is clamped only at the leading edge rather than implementing full Radix collision behavior',
      impact: 'short and normal paths match visually; very long or edge-positioned paths can differ in tooltip placement',
      futureSolution: 'complete the converted ControlHintTooltip collision and transform-origin behavior for nested file chips',
    },
    {
      source: sourceLocation(editPath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can lazily load omitted snapshot fields',
      currentHandling: 'Astracode persists complete local tool payloads and does not synthesize snapshot notices',
      impact: 'ordinary local rows are complete; imported truncated snapshots cannot request full fields',
      futureSolution: 'implement snapshot reference persistence/loading before rendering the notice',
    },
    {
      source: sourceLocation(editPath, 'FlipMetricValue'),
      reason: 'ZCode animates newly projected diff-count digits with a short flip metric animation',
      currentHandling: 'Blood renders the real current counts without fabricating per-digit projection history',
      impact: 'steady-state geometry and colors match, while first-projection digit motion is absent',
      futureSolution: 'port the shared FlipMetricValue primitive with real projection timestamps',
    },
    {
      source: sourceLocation(renderersPath, 'FileDisplayIcon'),
      reason: 'ZCode uses a complete file-type icon asset set',
      currentHandling: 'Astracode uses its real native file-type icon fallback and rasterized Lucide assets',
      impact: 'common text/source files are recognizable, but every ZCode file-type icon is not yet bit-identical',
      futureSolution: 'audit the upstream asset license set and convert the complete file icon catalog',
    },
  ];
}

export function generateBloodEditTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const editPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/edit.tsx')
    : zcodeRoot;
  const renderersPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/renderers.tsx');
  const summariesPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/fileSummaries.ts');
  const heuristicsPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/fileSummaryHeuristics.ts');
  const typesPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/fileSummaryTypes.ts');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const iconClasses = findStringLiteral(editPath, 'size-4 shrink-0 text-foreground-subtle');
  const chipClasses = findStringLiteral(renderersPath, 'inline-flex min-w-0 max-w-full items-center gap-1.5 text-foreground hover:underline');
  const plainChipClasses = findStringLiteral(renderersPath, 'inline-flex min-w-0 max-w-full items-center gap-1.5 text-foreground');
  const diffCountClasses = findStringLiteral(renderersPath, 'inline-flex items-center gap-1 whitespace-nowrap font-mono leading-none tabular-nums');
  const multiClasses = findStringLiteral(editPath, 'ml-2 space-y-2 border-border border-l pl-3.5');
  const singleContentClasses = findStringLiteral(editPath, 'space-y-3');
  if (!chipClasses || !diffCountClasses) report.push({ source: renderersPath, reason: 'edit file chip or diff count class literal missing', impact: 'edit summary geometry cannot be generated faithfully' });
  const iconMapped = mapTailwindClasses(iconClasses);
  const chipMapped = mapTailwindClasses(chipClasses || plainChipClasses);
  const diffMapped = mapTailwindClasses(diffCountClasses);
  const multiMapped = mapTailwindClasses(multiClasses);
  const singleMapped = mapTailwindClasses(singleContentClasses);
  const singleLayout = objectConst(editPath, 'EDIT_SINGLE_LAYOUT');
  const childLayout = objectConst(editPath, 'EDIT_CHILD_LAYOUT');
  const editText = fs.readFileSync(editPath, 'utf8');
  const renderersText = fs.readFileSync(renderersPath, 'utf8');
  const fileIconSizeMatch = renderersText.match(/<FileDisplayIcon[\s\S]*?size=\{(\d+(?:\.\d+)?)\}/);
  const spec = {
    iconSize: requiredNumber(iconMapped.style.width, 'edit pencil icon size', report, editPath),
    fileIconSize: requiredNumber(fileIconSizeMatch ? Number(fileIconSizeMatch[1]) : 0, 'edit file display icon size', report, renderersPath),
    fileChipGap: requiredNumber(chipMapped.style.gap, 'edit file chip gap', report, renderersPath),
    fileChipHoverUnderline: chipClasses.includes('hover:underline') ? 1 : 0,
    diffCountGap: requiredNumber(diffMapped.style.gap, 'edit diff count internal gap', report, renderersPath),
    diffCountLeadingNone: diffCountClasses.includes('leading-none') ? 1 : 0,
    diffCountTabular: diffCountClasses.includes('tabular-nums') ? 1 : 0,
    multiMarginLeft: requiredNumber(multiMapped.style.margin?.left, 'multi edit nested margin left', report, editPath),
    multiGap: requiredNumber(multiMapped.style.childGapY, 'multi edit nested child gap', report, editPath),
    multiPaddingLeft: requiredNumber(multiMapped.style.padding?.left, 'multi edit nested padding left', report, editPath),
    multiBorderWidth: requiredNumber(typeof multiMapped.style.borderWidth === 'object' ? multiMapped.style.borderWidth.l : multiMapped.style.borderWidth, 'multi edit nested border width', report, editPath),
    singleContentGap: requiredNumber(singleMapped.style.childGapY, 'single edit content child gap', report, editPath),
    canToggle: singleLayout.canToggle === true && childLayout.canToggle === true ? 1 : 0,
    forceOpen: singleLayout.forceOpen === true || childLayout.forceOpen === true ? 1 : 0,
    prioritizePrimaryText: editText.includes('prioritizePrimaryText') ? 1 : 0,
    hideDiffCountWhenOpenMulti: editText.includes('hideDiffCountWhenOpen={hasMultipleFiles}') ? 1 : 0,
    clickableFileChip: editText.includes('clickable: Boolean(onOpenCodeViewer)') ? 1 : 0,
    joinedFileChips: renderersText.includes('renderJoinedFileChips') && editText.includes('renderJoinedFileChips') ? 1 : 0,
    patchInlinePreview: editText.includes('buildEditInlinePreview') && editText.includes('EditInlineDiffContent') ? 1 : 0,
    realFileSummaries: hasSource(summariesPath, 'readRawToolCallFileSummaries') && hasSource(typesPath, 'RawToolCallFileSummary') ? 1 : 0,
    writeOperationInference: hasSource(heuristicsPath, 'operationKind === "write"') || hasSource(summariesPath, 'changeType === "add"') ? 1 : 0,
    leafFileChipText: renderersText.includes('getPathLeaf(summary.path)') ? 1 : 0,
  };
  const labels = {
    writing: localeValue(localePath, 'chat.toolCall.edit.writing'),
    wrote: localeValue(localePath, 'chat.toolCall.edit.wrote'),
    updating: localeValue(localePath, 'chat.toolCall.edit.updating'),
    updated: localeValue(localePath, 'chat.toolCall.edit.updated'),
    deleting: localeValue(localePath, 'chat.toolCall.edit.deleting'),
    deleted: localeValue(localePath, 'chat.toolCall.edit.deleted'),
    editing: localeValue(localePath, 'chat.toolCall.edit.editing'),
    edited: localeValue(localePath, 'chat.toolCall.edit.edited'),
    multipleFiles: localeValue(localePath, 'chat.toolCall.edit.multipleFiles'),
    created: 'Created',
    editedAction: 'Edited',
    deletedAction: 'Deleted',
  };
  for (const [key, value] of Object.entries(labels)) {
    if (!value) report.push({ source: localePath, reason: `edit locale label missing: ${key}`, impact: 'generated UI would use a non-ZCode fallback label' });
  }
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode edit tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

@derive(Copy)
pub struct ZCodeEditToolSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_edit_tool_spec() -> ZCodeEditToolSpec {
    ZCodeEditToolSpec {}
}

${Object.entries(labels).map(([key, value]) => {
  const snake = key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
  return `pub fn zcode_edit_${snake}_label() -> str { ${bloodString(value)} }`;
}).join('\n')}
`;
  return { spec, labels, blood: source, report, boundaries: adapterBoundaries(editPath, renderersPath) };
}

export function writeGeneratedEditTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodEditTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
