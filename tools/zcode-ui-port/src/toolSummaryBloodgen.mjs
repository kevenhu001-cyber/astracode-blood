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
function adapterBoundaries(summaryPath, layoutPath, collapsiblePath) {
  return [
    {
      source: sourceLocation(summaryPath, 'QueuedSummaryContent'),
      reason: 'ZCode rolls updated summary text through QueuedSummaryContent with its own queue/timing semantics',
      currentHandling: 'Astracode has rolling labels for composer selectors, but tool summary text is still statically replaced',
      impact: 'geometry and interaction match, while rapidly changing tool summaries lack the exact text roll animation',
      futureSolution: 'reuse the Blood rolling-label primitive for tool summary primary/secondary text after measuring its exact timing',
    },
    {
      source: sourceLocation(layoutPath, 'TOOL_CONTENT_COLLAPSE_UNMOUNT_DELAY_MS'),
      reason: 'ZCode keeps children mounted through the Radix collapsible close animation before unmounting them',
      currentHandling: 'shell, reasoning, inline-diff and summary-group children use persistent Blood spring-size height/fade collapse and unmount after the extracted delay',
      impact: 'those open/close motions are real and raster-validated, but Blood spring physics are not the exact CSS ease-in-out curve and generic/noop detail types are not yet generalized',
      futureSolution: 'generalize the persistent collapsible adapter to the remaining detail types and add a native cubic-bezier/ease-in-out motion curve to pkg/ui',
    },
    {
      source: sourceLocation(summaryPath, 'useBottomFollowingScroll'),
      reason: 'ZCode bottom-follows newly arriving grouped rows, freezes while the user inspects upward, exposes scroll masks, and relies on native nested-scroll chaining',
      currentHandling: 'Blood uses a plain nested vertical scroll viewport without bottom-following state, scroll masks, or reliable wheel chaining to the outer conversation',
      impact: 'collapsed and static expanded geometry match, but long live groups do not yet reproduce ZCode scrolling behavior exactly',
      futureSolution: 'implement bottom-following/frozen scroll state and nested wheel chaining in the Blood scroll adapter, then measure the generated 456px viewport against ZCode',
    },
    {
      source: sourceLocation(summaryPath, 'rotate-90'),
      reason: 'ZCode rotates the chevron-right vector 90 degrees with a CSS transform, while Linux rotation runs are not enabled in Blood',
      currentHandling: 'the adapter uses the visually equivalent native chevron-down vector asset for the expanded end state',
      impact: 'rest geometry matches; the rotation is a visual end-state substitution rather than transform interpolation',
      futureSolution: 'enable Linux rotation runs in pkg/ui and emit the generated rotate-90 transform semantics',
    },
    {
      source: sourceLocation(summaryPath, 'focus-visible:ring-2'),
      reason: 'ZCode exposes keyboard focus with a two-pixel input-border-focused ring',
      currentHandling: 'Blood rows are clickable but do not yet reproduce the exact keyboard focus ring for every tool summary row',
      impact: 'mouse geometry matches; keyboard focus visibility is less precise than ZCode',
      futureSolution: 'extend generated focus-ring tokens and row focus state handling in the Blood adapter',
    },
  ];
}

export function generateBloodToolSummary(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const summaryPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/ToolSummaryRow.tsx')
    : zcodeRoot;
  const layoutPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/ToolLayout.tsx');
  const executePath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/renderers/execute.tsx');
  const collapsiblePath = path.join(rootDir, 'packages/ui/src/components/ui/collapsible.tsx');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const report = [];
  const rowClasses = findStringLiteral(summaryPath, 'inline-flex max-w-full cursor-pointer');
  const chevronClasses = findStringLiteral(summaryPath, 'size-4 text-foreground-subtlest opacity-0 transition-transform');
  const groupScrollClasses = findStringLiteral(summaryPath, 'max-h-[calc(16lh+30*var(--spacing))]');
  const groupContentClasses = findStringLiteral(summaryPath, 'relative ml-2 flex flex-col gap-2 pl-4');
  const collapsibleClasses = fs.existsSync(collapsiblePath) ? findStringLiteral(collapsiblePath, 'animate-collapsible-down') : '';
  if (!rowClasses) report.push({ source: summaryPath, reason: 'tool summary row class literal missing', impact: 'summary row geometry cannot be generated faithfully' });
  if (!chevronClasses) report.push({ source: summaryPath, reason: 'tool summary chevron class literal missing', impact: 'chevron geometry cannot be generated faithfully' });
  if (!groupContentClasses) report.push({ source: summaryPath, reason: 'summary group nested content class literal missing', impact: 'nested tool indentation cannot be generated faithfully' });
  if (!collapsibleClasses) report.push({ source: collapsiblePath, reason: 'collapsible animation class literal missing', impact: 'collapse duration cannot be generated faithfully' });
  const rowMapped = mapTailwindClasses(rowClasses);
  const chevronMapped = mapTailwindClasses(chevronClasses);
  const groupContentMapped = mapTailwindClasses(groupContentClasses);
  const groupScrollMapped = mapTailwindClasses(groupScrollClasses);
  const executeSource = fs.existsSync(executePath) ? fs.readFileSync(executePath, 'utf8') : '';
  const executeIconClasses = executeSource.match(/EXECUTE_TOOL_ICON\s*=\s*<[^>]*className="([^"]+)"/s)?.[1] ?? '';
  const executeIconMapped = mapTailwindClasses(executeIconClasses);
  if (!executeIconClasses) report.push({ source: executePath, reason: 'execute summary icon class literal missing', impact: 'summary icon size cannot be generated faithfully' });
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'tool summary font size', report, stylesPath);
  // Tailwind preflight sets html line-height: 1.5; ordinary text-ui-base rows inherit that line box.
  const lineHeight = fontSize * 1.5;
  const spec = {
    summaryGap: requiredNumber(rowMapped.style.gap, 'tool summary gap', report, summaryPath),
    summaryFontSize: fontSize,
    summaryLineHeight: requiredNumber(lineHeight, 'tool summary line height', report, summaryPath),
    iconSize: requiredNumber(executeIconMapped.style.width, 'execute summary icon size', report, executePath),
    chevronSize: requiredNumber(chevronMapped.style.width, 'tool summary chevron size', report, summaryPath),
    chevronDurationMs: /\bduration-200\b/.test(chevronClasses) ? 200.0 : 0.0,
    chevronExpandedRotation: findStringLiteral(summaryPath, 'rotate-90') ? 90.0 : 0.0,
    groupContentMarginTop: requiredNumber(groupScrollMapped.style.margin?.top, 'summary group content top margin', report, summaryPath),
    groupMarginLeft: requiredNumber(groupContentMapped.style.margin?.left, 'summary group left margin', report, summaryPath),
    groupGap: requiredNumber(groupContentMapped.style.gap, 'summary group child gap', report, summaryPath),
    groupPaddingLeft: requiredNumber(groupContentMapped.style.padding?.left, 'summary group left padding', report, summaryPath),
    groupBorderWidth: groupContentClasses.includes('before:border-l') ? 1.0 : 0.0,
    groupScrollMaxHeight: requiredNumber((() => {
      const match = groupScrollClasses.match(/max-h-\[calc\((\d+(?:\.\d+)?)lh\+(\d+(?:\.\d+)?)\*var\(--spacing\)\)\]/);
      // Tailwind's default spacing scale is 4px per unit.
      return match ? Number(match[1]) * lineHeight + Number(match[2]) * 4 : 0;
    })(), 'summary group scroll max height', report, summaryPath),
    collapseDurationMs: requiredNumber((() => Number(collapsibleClasses.match(/\bduration-(\d+(?:\.\d+)?)\b/)?.[1]))(), 'tool collapse duration', report, collapsiblePath),
    collapseUnmountDelayMs: requiredNumber(numericConstant(layoutPath, 'TOOL_CONTENT_COLLAPSE_UNMOUNT_DELAY_MS'), 'tool collapse unmount delay', report, layoutPath),
  };
  if (!groupScrollClasses) report.push({ source: summaryPath, reason: 'summary group scroll max-height literal missing', impact: 'group scroll height cannot be verified from source extraction' });
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode tool summary source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeToolSummarySpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_tool_summary_spec() -> ZCodeToolSummarySpec {
    ZCodeToolSummarySpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(summaryPath, layoutPath, collapsiblePath) };
}

export function writeGeneratedToolSummary(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodToolSummary(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
