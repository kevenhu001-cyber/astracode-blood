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
      reason: 'ZCode consumes a structured task_output display envelope projected by its runtime',
      currentHandling: 'Astracode projects its real background_output JSON schema (id, stdout, stderr and nested task.state) without inventing retrieval metadata',
      impact: 'ordinary completed/running local task rows match; provider-specific retrieval timeout/not_ready distinctions unavailable in Astracode cannot appear',
      futureSolution: 'persist a structured retrieval envelope in core when background output collection gains timeout/not-ready semantics',
    },
    {
      source: sourceLocation(taskPath, 'truncated === true'),
      reason: 'ZCode has explicit output truncation metadata and a remaining-output notice',
      currentHandling: 'Astracode max_chars truncation does not currently expose a boolean, so no synthetic truncation notice is shown',
      impact: 'full ordinary output matches; very large truncated output lacks the exact notice even though the output itself is real',
      futureSolution: 'return truncated metadata from the core background_output tool and wire it into this renderer',
    },
    {
      source: sourceLocation(taskPath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can lazily load omitted snapshot fields',
      currentHandling: 'Astracode persists complete local tool payloads and does not synthesize snapshot notices',
      impact: 'ordinary local rows are complete; imported truncated snapshots cannot request full fields',
      futureSolution: 'implement snapshot reference persistence/loading before rendering the notice',
    },
    {
      source: sourceLocation(taskPath, 'FileOutputIcon'),
      reason: 'the shared Blood runtime currently consumes raster RGBA icon assets rather than resolution-independent SVG vector strokes',
      currentHandling: 'the exact Lucide file-output SVG source is rasterized once and summary opacity is corrected for linear-space GPU compositing',
      impact: 'dark-theme core color and geometry are measured, but edge antialias and the first ink column can differ by about one pixel; the light-theme opacity correction is not yet browser measured',
      futureSolution: 'add native vector/path icon rendering or per-size SVG rasterization and measure both dark and light themes',
    },
    {
      source: sourceLocation(taskPath, 'whitespace-pre-wrap'),
      reason: 'ZCode renders the display output string with pre-wrap whitespace semantics',
      currentHandling: 'Astracode trims outer stdout/stderr whitespace before visual line measurement to match ordinary shell output display, while preserving inner whitespace and line breaks',
      impact: 'ordinary output matches exactly; output whose leading/trailing whitespace is itself significant can lose that visual distinction',
      futureSolution: 'preserve raw output plus explicit display trimming metadata once the core schema distinguishes them',
    },
  ];
}

export function generateBloodTaskOutputTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const taskPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/task-output.tsx')
    : zcodeRoot;
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const iconClass = findStringLiteral(taskPath, 'size-4 shrink-0 text-foreground-subtle');
  const panelClass = findStringLiteral(taskPath, 'rounded-lg border border-border bg-panel px-4 py-3');
  const outputClass = findStringLiteral(taskPath, 'max-h-25 overflow-auto whitespace-pre-wrap break-words font-mono text-ui-base text-foreground-subtle');
  const truncatedClass = findStringLiteral(taskPath, 'mt-3 text-ui-xs text-foreground-subtle');
  const primaryClass = findStringLiteral(taskPath, 'min-w-0 truncate font-mono');
  for (const [name, classes] of Object.entries({ iconClass, panelClass, outputClass, truncatedClass, primaryClass })) {
    if (!classes) report.push({ source: taskPath, reason: `${name} literal missing`, impact: 'TaskOutput geometry cannot be generated faithfully' });
  }
  const iconMapped = mapTailwindClasses(iconClass);
  const panelMapped = mapTailwindClasses(panelClass);
  const outputMapped = mapTailwindClasses(outputClass);
  const truncatedMapped = mapTailwindClasses(truncatedClass);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'TaskOutput body font size', report, stylesPath);
  const semanticChecks = {
    hasOutputToggle: hasCompactNodeContaining(taskPath, 'canToggle={hasOutput && (context.canToggle ?? true)}'),
    taskIdPrimary: hasCompactNodeContaining(taskPath, 'taskId ?? toolCall.title ?? "TaskOutput"'),
    taskStatusLogic: hasCompactNodeContaining(taskPath, 'normalizedTaskStatus === "pending" || normalizedTaskStatus === "running"'),
    retrievalStatusLogic: hasCompactNodeContaining(taskPath, 'taskOutputDisplay?.retrievalStatus === "not_ready"'),
    failureStatusLogic: hasCompactNodeContaining(taskPath, 'isExecutionFailed || isTaskFailed'),
    monoOutput: outputClass.includes('font-mono'),
    monoPrimary: primaryClass.includes('font-mono'),
  };
  for (const [name, present] of Object.entries(semanticChecks)) {
    if (!present) report.push({ source: taskPath, reason: `${name} semantic missing`, impact: 'TaskOutput behavior cannot be generated faithfully' });
  }
  const primaryFallback = findStringLiteral(taskPath, 'TaskOutput') === 'TaskOutput' ? 'TaskOutput' : '';
  if (!primaryFallback) report.push({ source: taskPath, reason: 'primary fallback literal missing', impact: 'TaskOutput summary fallback cannot be generated faithfully' });
  const labelIds = {
    kind: 'chat.toolCall.kind.taskOutput',
    fetching: 'chat.toolCall.taskOutput.fetching',
    retrieved: 'chat.toolCall.taskOutput.retrieved',
    running: 'chat.toolCall.taskOutput.running',
    timeout: 'chat.toolCall.taskOutput.timeout',
    failed: 'chat.toolCall.status.failed',
    taskFailed: 'chat.toolCall.taskOutput.taskFailed',
    taskStopped: 'chat.toolCall.taskOutput.taskStopped',
    truncated: 'chat.toolCall.taskOutput.truncated',
  };
  const labels = Object.fromEntries(Object.entries(labelIds).map(([key, id]) => [key, requiredString(localeValue(localePath, id), `TaskOutput ${key} label`, report, localePath)]));
  const spec = {
    iconSize: requiredNumber(iconMapped.style.width, 'TaskOutput icon size', report, taskPath),
    panelRadius: requiredNumber(panelMapped.style.borderRadius, 'TaskOutput panel radius', report, taskPath),
    panelBorderWidth: requiredNumber(panelMapped.style.borderWidth, 'TaskOutput panel border width', report, taskPath),
    panelPaddingX: requiredNumber(panelMapped.style.padding?.x, 'TaskOutput panel x padding', report, taskPath),
    panelPaddingY: requiredNumber(panelMapped.style.padding?.y, 'TaskOutput panel y padding', report, taskPath),
    outputMaxHeight: requiredNumber(outputMapped.style.maxHeight, 'TaskOutput output max height', report, taskPath),
    truncatedMarginTop: requiredNumber(truncatedMapped.style.margin?.top, 'TaskOutput truncation margin', report, taskPath),
    bodyFontSize: fontSize,
    truncatedFontSize: fontSize >= 4 ? fontSize - 4 : 0,
    lineHeight: fontSize * 1.5,
    hasOutputToggle: semanticChecks.hasOutputToggle ? 1 : 0,
    taskStatusLogic: semanticChecks.taskStatusLogic ? 1 : 0,
    retrievalStatusLogic: semanticChecks.retrievalStatusLogic ? 1 : 0,
    monoOutput: semanticChecks.monoOutput ? 1 : 0,
    monoPrimary: semanticChecks.monoPrimary ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode TaskOutput-tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeTaskOutputSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_task_output_spec() -> ZCodeTaskOutputSpec {
    ZCodeTaskOutputSpec {}
}

pub fn zcode_task_output_kind_label() -> str { "${labels.kind}" }
pub fn zcode_task_output_fallback_primary_label() -> str { "${primaryFallback}" }
pub fn zcode_task_output_fetching_label() -> str { "${labels.fetching}" }
pub fn zcode_task_output_retrieved_label() -> str { "${labels.retrieved}" }
pub fn zcode_task_output_running_label() -> str { "${labels.running}" }
pub fn zcode_task_output_timeout_label() -> str { "${labels.timeout}" }
pub fn zcode_task_output_failed_label() -> str { "${labels.failed}" }
pub fn zcode_task_output_task_failed_label() -> str { "${labels.taskFailed}" }
pub fn zcode_task_output_task_stopped_label() -> str { "${labels.taskStopped}" }
pub fn zcode_task_output_truncated_label() -> str { "${labels.truncated}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(taskPath) };
}

export function writeGeneratedTaskOutputTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodTaskOutputTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
