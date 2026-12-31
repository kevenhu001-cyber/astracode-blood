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
function hasCompactSourceContaining(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  return normalizeNodeText(text).includes(normalizeNodeText(needle));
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
function adapterBoundaries(todoPath, adapterPath, contractsPath) {
  return [
    {
      source: sourceLocation(contractsPath, 'formatTodoStateForModel'),
      reason: 'ZCode injects authoritative todo state as a model-visible session reminder through its session-store runtime',
      currentHandling: 'Astracode persists the same session-scoped todo state and reloads it before every model turn, injecting the exact upstream formatted authoritative todo-state text into the request system prompt',
      impact: 'ordinary and post-compaction turns retain the current checklist; the transport placement is Astracode system-prompt state rather than a separately tagged upstream system-reminder attachment',
      futureSolution: 'if upstream metadata placement becomes observable in compatibility tests, project the same text through that exact reminder channel without changing the checklist semantics',
    },
    {
      source: sourceLocation(todoPath, '<ToolCallBody'),
      reason: 'when no structured todo plan is present ZCode still allows expansion and falls back to the generic ToolCallBody/snapshot rendering path',
      currentHandling: 'Astracode reuses its existing generic detail fallback for malformed or empty todo payloads, but does not yet project the full upstream child-tool list and snapshot-reference loader inside that fallback',
      impact: 'normal structured todo rows match the Todo panel path; malformed legacy rows remain inspectable but lack some nested snapshot affordances',
      futureSolution: 'unify generic ToolCallBody projection and snapshot lazy-loading across all tool renderers',
    },
    {
      source: sourceLocation(todoPath, 'break-words'),
      reason: 'browser white-space normal collapses whitespace and overflow-wrap break-word uses font-shaping and inline-layout break opportunities',
      currentHandling: 'Astracode normalizes ASCII whitespace, wraps with measured glyph widths, preserves hyphen opportunities, hard-breaks overlong words, and measures wrapped row heights dynamically',
      impact: 'ordinary Latin prose and long unbroken tokens align within the measured fixture; complex Unicode grapheme/emoji breaking and exact browser inline fragmentation can still differ',
      futureSolution: 'use the native text layout engine line-break iterator directly once it exposes CSS-compatible overflow-wrap measurement to retained-mode layout',
    },
    {
      source: sourceLocation(todoPath, 'CircleCheck'),
      reason: 'the shared Blood runtime consumes raster RGBA icon assets rather than resolution-independent SVG vector strokes',
      currentHandling: 'the exact Lucide list-todo/circle/circle-check sources are rasterized once at the icon build step; completed items use the theme success color and pending circles use browser-semantic sRGB alpha compositing',
      impact: 'light and dark geometry/colors are measurable, but edge antialiasing can differ by roughly one pixel from browser vector rasterization',
      futureSolution: 'add native vector/path icon rendering or per-size SVG rasterization',
    },
    {
      source: sourceLocation(contractsPath, 'TodoWriteInputSchema'),
      reason: 'upstream contracts and transcripts use the PascalCase TodoWrite/TodoRead tool identities while Astracode provider-facing tools currently use snake_case todo_write/todo_read',
      currentHandling: 'Astracode execution, permission classification, and plan extraction accept both identities, but newly exposed model tools keep the existing snake_case provider names',
      impact: 'todo behavior and validation are schema-compatible, while raw transcript/provider tool names are not yet byte-identical to upstream',
      futureSolution: 'decide whether to migrate canonical provider tool names globally or add an upstream projection layer without breaking existing Astracode sessions',
    },
    {
      source: sourceLocation(adapterPath, 'isMainAgentToolProjectionSource'),
      reason: 'ZCode suppresses subagent todo projections from the main top-level todo summary',
      currentHandling: 'Astracode stores subagent todos under isolated synthetic session ids, so they do not overwrite parent session state',
      impact: 'the main todo state is protected, but nested subagent todo rows are not yet grouped under the parent workflow tree exactly like ZCode',
      futureSolution: 'extend subagent projection metadata and parent-child grouping before rendering nested todo ownership distinctions',
    },
  ];
}

export function generateBloodTodoTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const todoPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/todo.tsx')
    : zcodeRoot;
  const adapterPath = path.join(rootDir, 'packages/shared/src/tool-plan-adapter.ts');
  const layoutPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/ToolLayout.tsx');
  const contractsPath = path.join(rootDir, 'apps/zcode-cli/packages/contracts/src/tools/todo.ts');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const iconClass = findStringLiteral(todoPath, 'size-4 shrink-0 text-foreground-subtle');
  const panelClass = findStringLiteral(todoPath, 'space-y-1 rounded-xl bg-surface px-3 py-2');
  const rowClass = findStringLiteral(todoPath, 'flex min-w-0 items-center gap-2 py-1');
  const textClass = findStringLiteral(todoPath, 'min-w-0 break-words text-ui-base');
  const activeTextClass = findStringLiteral(todoPath, 'text-foreground');
  const completedTextClass = findStringLiteral(todoPath, 'text-foreground-subtlest line-through');
  const pendingTextClass = findStringLiteral(todoPath, 'text-foreground-subtlest');
  const summaryPrimaryClass = findStringLiteral(todoPath, 'min-w-0 truncate text-foreground-subtlest');
  const summarySecondaryClass = findStringLiteral(todoPath, 'shrink-0 font-mono text-ui-base text-foreground-subtlest');
  const statusIconClass = findStringLiteral(todoPath, 'size-3.5 shrink-0');
  const contentSpacingClass = findStringLiteral(layoutPath, 'pt-2');
  for (const [name, classes] of Object.entries({ iconClass, panelClass, rowClass, textClass, activeTextClass, completedTextClass, pendingTextClass, summaryPrimaryClass, summarySecondaryClass, statusIconClass, contentSpacingClass })) {
    if (!classes) report.push({ source: todoPath, reason: `${name} literal missing`, impact: 'Todo geometry cannot be generated faithfully' });
  }
  const iconMapped = mapTailwindClasses(iconClass);
  const panelMapped = mapTailwindClasses(panelClass);
  const rowMapped = mapTailwindClasses(rowClass);
  const statusIconMapped = mapTailwindClasses(statusIconClass);
  const contentSpacingMapped = mapTailwindClasses(contentSpacingClass);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'Todo body font size', report, stylesPath);
  const semanticChecks = {
    outputFirst: hasCompactNodeContaining(todoPath, 'extractPlanStepsFromToolOutput') && hasCompactNodeContaining(todoPath, '?? extractPlanStepsFromToolInput'),
    activeThenFirst: hasCompactSourceContaining(todoPath, 'plan?.find((step) => step.status === "in_progress") ?? plan?.find((step) => step.status !== "completed") ?? plan?.at(-1)'),
    completedFraction: hasCompactSourceContaining(todoPath, '`${completedCount}/${plan.length}`'),
    alwaysCanToggle: hasCompactSourceContaining(todoPath, 'canToggle={context.canToggle ?? true}'),
    fallbackBody: hasCompactSourceContaining(todoPath, '<ToolCallBody'),
    statusIcons: hasCompactSourceContaining(todoPath, 'CircleCheckIcon') && hasCompactSourceContaining(todoPath, 'ArrowRightIcon') && hasCompactSourceContaining(todoPath, 'CircleIcon'),
    completedLineThrough: hasCompactSourceContaining(todoPath, 'completed: "text-foreground-subtlest line-through"'),
    failureStatusOnly: hasCompactSourceContaining(todoPath, 'statusLabel={toolCall.status === "failed" ? context.statusLabel : undefined}') && hasCompactSourceContaining(todoPath, 'showFailureStatus={toolCall.status === "failed"}'),
    breakWords: textClass.includes('break-words'),
    summaryTruncate: summaryPrimaryClass.includes('truncate'),
    pendingSubtle: hasCompactSourceContaining(todoPath, 'pending: "text-foreground-subtle"'),
    activeForeground: hasCompactSourceContaining(todoPath, 'in_progress: "text-foreground"'),
    completedSubtlest: hasCompactSourceContaining(todoPath, 'completed: "text-foreground-subtlest line-through"'),
    adapterCollections: hasCompactNodeContaining(adapterPath, '"todos", "plan", "steps", "items"'),
    adapterOutputCandidates: hasCompactNodeContaining(adapterPath, '"content", "output", "result"'),
    adapterStringShorthand: hasCompactNodeContaining(adapterPath, 'index === 0 ? "in_progress" : "pending"'),
  };
  for (const [name, present] of Object.entries(semanticChecks)) {
    if (!present) report.push({ source: present ? todoPath : adapterPath, reason: `${name} semantic missing`, impact: 'Todo behavior cannot be generated faithfully' });
  }
  const labels = {
    kind: requiredString(localeValue(localePath, 'todo.panel.title'), 'Todo kind label', report, localePath),
    currentTask: requiredString(localeValue(localePath, 'todo.panel.currentTask'), 'Todo current task label', report, localePath),
  };
  const spec = {
    iconSize: requiredNumber(iconMapped.style.width, 'Todo icon size', report, todoPath),
    panelRadius: requiredNumber(panelMapped.style.borderRadius, 'Todo panel radius', report, todoPath),
    panelPaddingX: requiredNumber(panelMapped.style.padding?.x, 'Todo panel x padding', report, todoPath),
    panelPaddingY: requiredNumber(panelMapped.style.padding?.y, 'Todo panel y padding', report, todoPath),
    panelChildGap: requiredNumber(panelMapped.style.childGapY, 'Todo panel row gap', report, todoPath),
    rowGap: requiredNumber(rowMapped.style.gap, 'Todo row gap', report, todoPath),
    rowPaddingY: requiredNumber(rowMapped.style.padding?.y, 'Todo row y padding', report, todoPath),
    contentMarginTop: requiredNumber(contentSpacingMapped.style.padding?.top, 'Todo ToolLayout content top padding', report, layoutPath),
    statusIconSize: requiredNumber(statusIconMapped.style.width, 'Todo status icon size', report, todoPath),
    bodyFontSize: fontSize,
    lineHeight: fontSize * 1.5,
    outputFirst: semanticChecks.outputFirst ? 1 : 0,
    activeThenFirst: semanticChecks.activeThenFirst ? 1 : 0,
    completedFraction: semanticChecks.completedFraction ? 1 : 0,
    alwaysCanToggle: semanticChecks.alwaysCanToggle ? 1 : 0,
    fallbackBody: semanticChecks.fallbackBody ? 1 : 0,
    completedLineThrough: semanticChecks.completedLineThrough ? 1 : 0,
    failureStatusOnly: semanticChecks.failureStatusOnly ? 1 : 0,
    breakWords: semanticChecks.breakWords ? 1 : 0,
    summaryTruncate: semanticChecks.summaryTruncate ? 1 : 0,
    pendingSubtle: semanticChecks.pendingSubtle ? 1 : 0,
    activeForeground: semanticChecks.activeForeground ? 1 : 0,
    completedSubtlest: semanticChecks.completedSubtlest ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode Todo-tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeTodoSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_todo_spec() -> ZCodeTodoSpec {
    ZCodeTodoSpec {}
}

pub fn zcode_todo_kind_label() -> str { "${labels.kind}" }
pub fn zcode_todo_current_task_label() -> str { "${labels.currentTask}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(todoPath, adapterPath, contractsPath) };
}

export function writeGeneratedTodoTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodTodoTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
