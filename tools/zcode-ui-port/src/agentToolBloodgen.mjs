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
    if (normalized.length < 1600 && normalized.includes(normalizedNeedle)) found = true;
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
function faceBodyAttributes(filePath) {
  let attrs = {};
  visitNodes(filePath, (node, source) => {
    if (Object.keys(attrs).length || !ts.isJsxSelfClosingElement(node) || node.tagName.getText(source) !== 'rect') return;
    let isBody = false;
    const values = {};
    for (const prop of node.attributes.properties) {
      if (!ts.isJsxAttribute(prop)) continue;
      const name = prop.name.getText(source);
      if (!prop.initializer) continue;
      if (ts.isStringLiteral(prop.initializer)) values[name] = prop.initializer.text;
      else if (ts.isJsxExpression(prop.initializer) && prop.initializer.expression && ts.isNumericLiteral(prop.initializer.expression)) values[name] = Number(prop.initializer.expression.text);
      if (name === 'className' && values[name] === 'wf-face-body') isBody = true;
    }
    if (isBody) attrs = values;
  });
  return attrs;
}
function faceColors(filePath) {
  let colors = [];
  visitNodes(filePath, (node, source) => {
    if (colors.length || !ts.isVariableDeclaration(node) || node.name.getText(source) !== 'FACE_COLORS' || !node.initializer) return;
    let expr = node.initializer;
    if (ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr) || ts.isParenthesizedExpression(expr)) expr = expr.expression;
    if (!ts.isArrayLiteralExpression(expr)) return;
    colors = expr.elements.filter(ts.isStringLiteral).map((x) => x.text);
  });
  return colors;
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
function adapterBoundaries(agentPath, facePath, motionPath) {
  return [
    {
      source: sourceLocation(motionPath, 'startFaceMotion'),
      reason: 'ZCode agent faces run randomized blink, glance, morph, dots-wave, hop, float, and shake micro-animation state machines',
      currentHandling: 'Blood keeps real deterministic native canvas eye motion for running agents and exact static base expressions for terminal states, but does not yet reproduce the randomized scheduler or every easing curve',
      impact: 'the row remains alive and stateful, while exact frame timing/expression sequences can differ from ZCode',
      futureSolution: 'implement a seeded native face-motion state machine with the same phase timings and reduced-motion semantics',
    },
    {
      source: sourceLocation(agentPath, 'AgentChildToolList'),
      reason: 'ZCode keeps the parent conversation Agent row single-line and moves the complete child timeline to the side pane/mobile drawer',
      currentHandling: 'Astracode likewise opens the real persisted transcript in the side pane, but that transcript viewer is a simplified native timeline rather than a full nested ZCode ToolCallBlock tree',
      impact: 'the parent row can match exactly; expanded child activity markdown/nested tool detail is not yet visually complete',
      futureSolution: 'reuse the migrated nested tool renderers inside the side-pane transcript timeline',
    },
    {
      source: sourceLocation(agentPath, 'WorkflowAgentFace'),
      reason: 'ZCode authoritative agent type and configured plugin capability can override identity color',
      currentHandling: 'Blood uses the real agent type/name hash color palette but does not yet consult plugin presentation capabilities',
      impact: 'built-in and ordinary plugin agent colors match; explicitly configured custom identity colors can differ',
      futureSolution: 'project agent presentation capability metadata into the desktop tool row',
    },
    {
      source: sourceLocation(agentPath, 'getLatestAgentChildSummaryFromChildren'),
      reason: 'ZCode running Agent rows can replace the prompt with the latest child tool summary and animate summary content changes',
      currentHandling: 'Blood shows the real agent prompt/name but does not yet project child tool summaries into the parent row',
      impact: 'completed rows match closely; running rows lack live child-action text and rolling summary animation',
      futureSolution: 'persist structured child tool summaries in subagent events and drive the native rolling-summary primitive',
    },
    {
      source: sourceLocation(facePath, 'M0 11 V8 A2 2 0 0 1 4 8 V11 Z'),
      reason: 'ZCode agent eyes are resolution-independent SVG paths rasterized by Chromium coverage antialiasing, while Blood currently rasterizes equivalent native rounded rectangles/triangles with GPU antialiasing',
      currentHandling: 'the generated palette, 20-unit viewBox geometry, eye core positions, badge position, and exact composite colors are measured; fractional edge coverage can differ by a pixel',
      impact: 'the 16px avatar is visually aligned, but exact-white edge coverage is not yet bit-identical',
      futureSolution: 'lower the extracted SVG paths directly into a coverage-based Blood vector rasterizer instead of primitive approximations',
    },
    {
      source: sourceLocation(agentPath, 'ToolSnapshotFieldNotice'),
      reason: 'ZCode can lazily load omitted snapshot fields for very large agent payloads',
      currentHandling: 'Astracode persists complete local transcript payloads and does not synthesize snapshot notices',
      impact: 'ordinary local rows are complete; imported truncated snapshots cannot yet request full fields',
      futureSolution: 'implement snapshot reference persistence/loading before rendering the notice',
    },
  ];
}

export function generateBloodAgentTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const agentPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/agent.tsx')
    : zcodeRoot;
  const facePath = path.join(rootDir, 'packages/ui/src/components/workflow-timeline/WorkflowAgentFace.tsx');
  const motionPath = path.join(rootDir, 'packages/ui/src/components/workflow-timeline/workflow-face-motion.ts');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const faceClass = findStringLiteral(agentPath, 'size-4 min-h-4! min-w-4!');
  const detailClass = findStringLiteral(agentPath, 'flex items-center gap-2');
  const nameClass = findStringLiteral(agentPath, 'inline-flex max-w-36 items-center truncate text-ui-base font-normal leading-[1.5]');
  const statusIconClass = findStringLiteral(agentPath, 'size-3.5');
  for (const [name, classes] of Object.entries({ faceClass, detailClass, nameClass, statusIconClass })) {
    if (!classes) report.push({ source: agentPath, reason: `${name} literal missing`, impact: 'Agent summary geometry cannot be generated faithfully' });
  }
  const faceMapped = mapTailwindClasses(faceClass);
  const detailMapped = mapTailwindClasses(detailClass);
  const nameMapped = mapTailwindClasses(nameClass);
  const statusMapped = mapTailwindClasses(statusIconClass);
  const body = faceBodyAttributes(facePath);
  const colors = faceColors(facePath);
  if (!body.width || !body.height || !body.rx) report.push({ source: facePath, reason: 'workflow face body rect attributes missing', impact: 'agent avatar geometry cannot be generated faithfully' });
  if (colors.length !== 9) report.push({ source: facePath, reason: 'workflow face nine-color palette missing', impact: 'agent identity colors cannot be generated faithfully' });
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'Agent body font size', report, stylesPath);
  const semanticChecks = {
    singleRowNoToggle: hasCompactNodeContaining(agentPath, 'canToggle={false}'),
    parentRowBoundary: fs.readFileSync(agentPath, 'utf8').includes('父对话中只保留单行摘要'),
    primarySubtlest: hasCompactNodeContaining(agentPath, 'truncate text-foreground-subtlest'),
    duplicateSummaryHandling: hasCompactNodeContaining(agentPath, 'hasDuplicateSummary'),
    completionFace: hasCompactNodeContaining(agentPath, 'showCompletionMark={faceStatus === "done"}'),
    failureStatusIcon: hasCompactNodeContaining(agentPath, 'faceStatus === "failed"'),
    stoppedStatusIcon: hasCompactNodeContaining(agentPath, 'toolCall.status === "stopped"'),
    hashColorFallback: hasCompactNodeContaining(facePath, 'hash = (hash * 31'),
    waitingDots: hasCompactNodeContaining(motionPath, 'waiting: "dots"'),
    scanningPill: hasCompactNodeContaining(motionPath, 'scanning: "pill"'),
    contentHappy: hasCompactNodeContaining(motionPath, 'content: "happy"'),
    failedSad: hasCompactNodeContaining(motionPath, 'sad: "sad"'),
  };
  for (const [name, present] of Object.entries(semanticChecks)) {
    if (!present) report.push({ source: agentPath, reason: `${name} semantic missing`, impact: 'Agent summary/avatar behavior cannot be generated faithfully' });
  }
  const labels = {
    openSidePane: requiredString(localeValue(localePath, 'chat.toolCall.agent.openInSidePane'), 'Agent open-side-pane label', report, localePath),
    fallback: requiredString(localeValue(localePath, 'chat.toolCall.agent.fallback'), 'Agent fallback label', report, localePath),
  };
  const spec = {
    iconSize: requiredNumber(faceMapped.style.width, 'Agent face size', report, agentPath),
    faceViewbox: requiredNumber(body.width, 'Agent face viewbox', report, facePath),
    faceRadius: requiredNumber(body.rx, 'Agent face radius', report, facePath),
    detailGap: requiredNumber(detailMapped.style.gap ?? detailMapped.style.childGapX, 'Agent name detail gap', report, agentPath),
    nameMaxWidth: requiredNumber(nameMapped.style.maxWidth, 'Agent name max width', report, agentPath),
    statusIconSize: requiredNumber(statusMapped.style.width, 'Agent status icon size', report, agentPath),
    bodyFontSize: fontSize,
    lineHeight: requiredNumber(fontSize * 1.5, 'Agent line height', report, stylesPath),
    faceColorCount: colors.length,
    singleRowNoToggle: semanticChecks.singleRowNoToggle ? 1 : 0,
    parentRowBoundary: semanticChecks.parentRowBoundary ? 1 : 0,
    primarySubtlest: semanticChecks.primarySubtlest ? 1 : 0,
    duplicateSummaryHandling: semanticChecks.duplicateSummaryHandling ? 1 : 0,
    completionFace: semanticChecks.completionFace ? 1 : 0,
    hashColorFallback: semanticChecks.hashColorFallback ? 1 : 0,
    waitingDots: semanticChecks.waitingDots ? 1 : 0,
    scanningPill: semanticChecks.scanningPill ? 1 : 0,
    contentHappy: semanticChecks.contentHappy ? 1 : 0,
    failedSad: semanticChecks.failedSad ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const colorLines = colors.map((color, index) => `    if index == ${index}u64 { return 0x${color.slice(1).toLowerCase()}u32 }`).join('\n');
  const source = `// @generated by tools/zcode-ui-port from ZCode Agent-tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeAgentToolSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_agent_tool_spec() -> ZCodeAgentToolSpec {
    ZCodeAgentToolSpec {}
}

pub fn zcode_agent_face_color_hex(index: u64) -> u32 {
${colorLines}
    0x${colors[colors.length - 1]?.slice(1).toLowerCase() ?? 'ea4045'}u32
}

pub fn zcode_agent_open_side_pane_label() -> str { "${labels.openSidePane}" }
pub fn zcode_agent_fallback_label() -> str { "${labels.fallback}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(agentPath, facePath, motionPath) };
}

export function writeGeneratedAgentTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodAgentTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
