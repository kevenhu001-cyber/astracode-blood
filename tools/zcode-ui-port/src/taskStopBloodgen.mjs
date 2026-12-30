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
function adapterBoundaries(taskPath) {
  return [
    {
      source: sourceLocation(taskPath, 'readToolResultDisplay'),
      reason: 'ZCode consumes a structured task_stop display envelope projected by its runtime',
      currentHandling: 'Astracode now persists real background_cancel output fields (task_id, task_type, command and message) and renders those directly; local-agent projection metadata is not invented',
      impact: 'ordinary background shell stops match; local-agent tasks cannot use the short description-specific presentation until Astracode has that task type',
      futureSolution: 'persist a structured task-stop display envelope when Astracode background tasks gain local-agent/type metadata',
    },
    {
      source: sourceLocation(taskPath, '["task_id", "shell_id"]'),
      reason: 'ZCode accepts task_id or shell_id while Astracode background_cancel currently accepts id',
      currentHandling: 'the renderer reads task_id/shell_id first for imported ZCode-shaped records and falls back to the real Astracode id field',
      impact: 'current Astracode rows and imported ordinary rows display correctly; the provider-facing tool schema remains the real Astracode id schema',
      futureSolution: 'decide whether the core tool schema should alias task_id/shell_id, then remove the display-only fallback',
    },
    {
      source: sourceLocation(taskPath, 'context.errorText ?? outputMessage'),
      reason: 'ZCode gives unsuccessful task-stop rows a separate errorText side channel and failure tooltip',
      currentHandling: 'Astracode only persists the tool output payload in ToolMessageInfo, so the renderer uses the real output message and does not invent a separate tooltip',
      impact: 'successful rows match exactly; provider-cancelled/denied edge rows can lack the exact error text precedence and tooltip copy',
      futureSolution: 'persist renderer-visible errorText alongside tool status before implementing the tooltip branch',
    },
    {
      source: sourceLocation(taskPath, 'detailsTruncated'),
      reason: 'ZCode has explicit task detail truncation metadata and a truncated-details notice',
      currentHandling: 'Astracode background-cancel output is small and currently has no truncation boolean, so no synthetic notice is shown',
      impact: 'ordinary complete rows match exactly; a future truncated/imported snapshot lacks the notice',
      futureSolution: 'persist truncation metadata in core if task-stop output is ever bounded',
    },
    {
      source: sourceLocation(taskPath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can lazily load omitted snapshot fields',
      currentHandling: 'Astracode persists complete local tool payloads and does not synthesize snapshot notices',
      impact: 'ordinary local rows are complete; imported truncated snapshots cannot request full fields',
      futureSolution: 'implement snapshot reference persistence/loading before rendering the notice',
    },
    {
      source: sourceLocation(taskPath, 'CircleStopIcon'),
      reason: 'the shared Blood runtime currently consumes raster RGBA icon assets rather than resolution-independent SVG vector strokes',
      currentHandling: 'the exact Lucide circle-stop SVG source is rasterized once and summary opacity is corrected for linear-space GPU compositing',
      impact: 'dark-theme core color and geometry are measured, but edge antialias can differ by about one pixel; light-theme opacity correction is not yet browser measured',
      futureSolution: 'add native vector/path icon rendering or per-size SVG rasterization and measure both dark and light themes',
    },
  ];
}

export function generateBloodTaskStopTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const taskPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/task-stop.tsx')
    : zcodeRoot;
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const iconClass = findStringLiteral(taskPath, 'size-4 shrink-0 text-foreground-subtle');
  const panelClass = findStringLiteral(taskPath, 'rounded-lg border border-border bg-panel px-4 py-3');
  const fieldClass = findStringLiteral(taskPath, 'space-y-1');
  const groupClass = findStringLiteral(taskPath, 'space-y-3');
  const monoValueClass = findStringLiteral(taskPath, 'whitespace-pre-wrap break-words font-mono text-ui-base text-foreground');
  const resultValueClass = findStringLiteral(taskPath, 'whitespace-pre-wrap break-words text-ui-base leading-5 text-foreground');
  const truncatedClass = findStringLiteral(taskPath, 'mt-3 text-ui-xs text-foreground-subtle');
  const primaryClass = findStringLiteral(taskPath, 'min-w-0 truncate font-mono');
  for (const [name, classes] of Object.entries({ iconClass, panelClass, fieldClass, groupClass, monoValueClass, resultValueClass, truncatedClass, primaryClass })) {
    if (!classes) report.push({ source: taskPath, reason: `${name} literal missing`, impact: 'TaskStop geometry cannot be generated faithfully' });
  }
  const iconMapped = mapTailwindClasses(iconClass);
  const panelMapped = mapTailwindClasses(panelClass);
  const fieldMapped = mapTailwindClasses(fieldClass);
  const groupMapped = mapTailwindClasses(groupClass);
  const resultValueMapped = mapTailwindClasses(resultValueClass);
  const truncatedMapped = mapTailwindClasses(truncatedClass);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'TaskStop body font size', report, stylesPath);
  const semanticChecks = {
    hasDetailsToggle: hasCompactNodeContaining(taskPath, 'canToggle={hasDetails && (context.canToggle ?? true)}'),
    taskIdPrimary: hasCompactNodeContaining(taskPath, 'taskId ?? toolCall.title ?? "TaskStop"'),
    legacyInputFallback: hasCompactNodeContaining(taskPath, 'readStringField(input, ["task_id", "shell_id"])'),
    compactLegacyMessage: hasCompactNodeContaining(taskPath, 'compactLegacyTaskStopResult(outputMessage, taskId, resultCommand)'),
    localAgentLogic: hasCompactNodeContaining(taskPath, 'taskType === "local_agent"'),
    failureStatusLogic: hasCompactNodeContaining(taskPath, 'isFailed || isDenied || isStopped'),
    monoPrimary: primaryClass.includes('font-mono'),
    monoTaskType: monoValueClass.includes('font-mono'),
  };
  for (const [name, present] of Object.entries(semanticChecks)) {
    if (!present) report.push({ source: taskPath, reason: `${name} semantic missing`, impact: 'TaskStop behavior cannot be generated faithfully' });
  }
  const primaryFallback = findStringLiteral(taskPath, 'TaskStop') === 'TaskStop' ? 'TaskStop' : '';
  if (!primaryFallback) report.push({ source: taskPath, reason: 'primary fallback literal missing', impact: 'TaskStop summary fallback cannot be generated faithfully' });
  const labelIds = {
    kind: 'chat.toolCall.kind.taskStop',
    stopping: 'chat.toolCall.taskStop.stopping',
    failed: 'chat.toolCall.status.failed',
    denied: 'chat.toolCall.status.denied',
    stopped: 'chat.toolCall.status.stopped',
    taskType: 'chat.toolCall.taskStop.taskType',
    command: 'chat.toolCall.taskStop.command',
    description: 'chat.toolCall.taskStop.description',
    result: 'chat.toolCall.taskStop.result',
    truncated: 'chat.toolCall.taskStop.truncated',
  };
  const labels = Object.fromEntries(Object.entries(labelIds).map(([key, id]) => [key, requiredString(localeValue(localePath, id), `TaskStop ${key} label`, report, localePath)]));
  const inheritedLineHeight = fontSize * 1.5;
  const spec = {
    iconSize: requiredNumber(iconMapped.style.width, 'TaskStop icon size', report, taskPath),
    panelRadius: requiredNumber(panelMapped.style.borderRadius, 'TaskStop panel radius', report, taskPath),
    panelBorderWidth: requiredNumber(panelMapped.style.borderWidth, 'TaskStop panel border width', report, taskPath),
    panelPaddingX: requiredNumber(panelMapped.style.padding?.x, 'TaskStop panel x padding', report, taskPath),
    panelPaddingY: requiredNumber(panelMapped.style.padding?.y, 'TaskStop panel y padding', report, taskPath),
    fieldGap: requiredNumber(fieldMapped.style.childGapY, 'TaskStop field internal gap', report, taskPath),
    groupGap: requiredNumber(groupMapped.style.childGapY, 'TaskStop detail field gap', report, taskPath),
    truncatedMarginTop: requiredNumber(truncatedMapped.style.margin?.top, 'TaskStop truncation margin', report, taskPath),
    bodyFontSize: fontSize,
    truncatedFontSize: fontSize >= 4 ? fontSize - 4 : 0,
    lineHeight: inheritedLineHeight,
    resultLineHeight: requiredNumber(resultValueMapped.style.lineHeight, 'TaskStop result line height', report, taskPath),
    hasDetailsToggle: semanticChecks.hasDetailsToggle ? 1 : 0,
    legacyInputFallback: semanticChecks.legacyInputFallback ? 1 : 0,
    compactLegacyMessage: semanticChecks.compactLegacyMessage ? 1 : 0,
    localAgentLogic: semanticChecks.localAgentLogic ? 1 : 0,
    monoPrimary: semanticChecks.monoPrimary ? 1 : 0,
    monoTaskType: semanticChecks.monoTaskType ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode TaskStop-tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeTaskStopSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_task_stop_spec() -> ZCodeTaskStopSpec {
    ZCodeTaskStopSpec {}
}

pub fn zcode_task_stop_kind_label() -> str { "${labels.kind}" }
pub fn zcode_task_stop_fallback_primary_label() -> str { "${primaryFallback}" }
pub fn zcode_task_stop_stopping_label() -> str { "${labels.stopping}" }
pub fn zcode_task_stop_failed_label() -> str { "${labels.failed}" }
pub fn zcode_task_stop_denied_label() -> str { "${labels.denied}" }
pub fn zcode_task_stop_stopped_label() -> str { "${labels.stopped}" }
pub fn zcode_task_stop_task_type_label() -> str { "${labels.taskType}" }
pub fn zcode_task_stop_command_label() -> str { "${labels.command}" }
pub fn zcode_task_stop_description_label() -> str { "${labels.description}" }
pub fn zcode_task_stop_result_label() -> str { "${labels.result}" }
pub fn zcode_task_stop_truncated_label() -> str { "${labels.truncated}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(taskPath) };
}

export function writeGeneratedTaskStopTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodTaskStopTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
