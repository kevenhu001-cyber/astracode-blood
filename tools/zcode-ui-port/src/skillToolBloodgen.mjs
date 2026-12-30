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
        const expression = prop.initializer.expression;
        found = expression ? expression.getText(source) : 'true';
      }
      return;
    }
  });
  return found;
}
function jsxIconSize(filePath, tagName, report) {
  let className = '';
  visitNodes(filePath, (node, source) => {
    if (className || !ts.isJsxSelfClosingElement(node) || node.tagName.getText(source) !== tagName) return;
    for (const prop of node.attributes.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== 'className') continue;
      if (prop.initializer && ts.isStringLiteral(prop.initializer)) className = prop.initializer.text;
    }
  });
  if (!className) {
    report.push({ source: filePath, reason: 'skill icon class attribute missing', impact: 'icon geometry cannot be generated faithfully' });
    return 0;
  }
  return mapTailwindClasses(className).style.width ?? 0;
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
function adapterBoundaries(skillPath) {
  return [
    {
      source: sourceLocation(skillPath, 'extractSkillText'),
      reason: 'ZCode recursively extracts text from strings, arrays and content envelopes in skill output/rawOutput',
      currentHandling: 'Astracode renders the real plain-text output returned by its native use_skill tool; nested legacy/provider output envelopes are not synthesized',
      impact: 'native skill calls match, while imported legacy transcripts can show less normalized detail text',
      futureSolution: 'extend the session payload projector when legacy snapshot transcripts become a supported input',
    },
    {
      source: sourceLocation(skillPath, 'break-words'),
      reason: 'ZCode uses CSS whitespace-pre-wrap plus break-words inside a measured flex width',
      currentHandling: 'Blood performs native measured wrapping and clipping using a viewport/sidebar-derived width approximation; uncommon long-token break points can differ from browser CSS',
      impact: 'normal skill output aligns, while very long unbroken tokens may wrap one line earlier or later and side-pane/responsive widths can be approximate',
      futureSolution: 'expose exact parent layout width in pkg/ui and port CSS break-word segmentation exactly into the Blood text measurement adapter',
    },
    {
      source: sourceLocation(skillPath, 'getSkillArgs'),
      reason: 'ZCode can display legacy string args or args/arg/path/prompt/input fields',
      currentHandling: 'Astracode use_skill currently has only the real `name` argument in its tool schema, so no synthetic args row is shown',
      impact: 'native schema-accurate calls match; alternate provider payloads lose secondary argument display',
      futureSolution: 'extend the real tool schema/session projector before rendering those fields',
    },
  ];
}

export function generateBloodSkillTool(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const skillPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ToolCallBlocks/renderers/skill.tsx')
    : zcodeRoot;
  const layoutPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/ToolLayout.tsx');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const panelClasses = findStringLiteral(skillPath, 'space-y-3 mb-2 rounded-xl border border-border bg-panel px-4 py-3');
  const headerClasses = findStringLiteral(skillPath, 'space-y-1');
  const chipClasses = findStringLiteral(skillPath, 'rounded-md bg-surface px-2 py-1 font-mono text-ui-base text-foreground');
  const skillRowClasses = findStringLiteral(skillPath, 'flex flex-wrap items-center gap-2 text-ui-base text-foreground');
  const argsRowClasses = findStringLiteral(skillPath, 'flex items-start gap-2 font-mono text-ui-base text-foreground');
  const outputClasses = findStringLiteral(skillPath, 'max-h-25 overflow-auto whitespace-pre-wrap break-words font-mono text-ui-base text-foreground-subtle');
  for (const [name, classes] of Object.entries({ panelClasses, headerClasses, chipClasses, skillRowClasses, argsRowClasses, outputClasses })) {
    if (!classes) report.push({ source: skillPath, reason: `${name} literal missing`, impact: 'skill detail geometry cannot be generated faithfully' });
  }
  const panelMapped = mapTailwindClasses(panelClasses);
  const headerMapped = mapTailwindClasses(headerClasses);
  const chipMapped = mapTailwindClasses(chipClasses);
  const skillRowMapped = mapTailwindClasses(skillRowClasses);
  const argsRowMapped = mapTailwindClasses(argsRowClasses);
  const outputMapped = mapTailwindClasses(outputClasses);
  const fontSize = requiredNumber(uiFontSize(stylesPath), 'skill font size', report, stylesPath);
  const layoutText = fs.existsSync(layoutPath) ? fs.readFileSync(layoutPath, 'utf8') : '';
  const spacingMatch = layoutText.match(/TOOL_CONTENT_SPACING_CLASSNAME\s*=\s*["']([^"']+)["']/);
  const spacingMapped = mapTailwindClasses(spacingMatch?.[1] ?? '');
  const canToggleText = jsxAttributeText(skillPath, 'ToolLayout', 'canToggle');
  const hideSecondaryText = jsxAttributeText(skillPath, 'ToolLayout', 'hideSecondaryTextWhenOpen');
  if (!canToggleText.includes('true')) report.push({ source: skillPath, reason: 'skill default canToggle=true missing', impact: 'expandable behavior cannot be verified' });
  if (!hideSecondaryText) report.push({ source: skillPath, reason: 'hideSecondaryTextWhenOpen missing', impact: 'secondary text behavior cannot be verified' });
  const runningLabel = requiredString(localeValue(localePath, 'chat.toolCall.skill.running'), 'skill running label', report, localePath);
  const completedLabel = requiredString(localeValue(localePath, 'chat.toolCall.kind.skill'), 'skill completed label', report, localePath);
  const skillLabel = requiredString(localeValue(localePath, 'chat.toolCall.skill.label'), 'skill detail label', report, localePath);
  const argsLabel = requiredString(localeValue(localePath, 'chat.toolCall.skill.args'), 'skill args label', report, localePath);
  const unknownLabel = requiredString(localeValue(localePath, 'chat.toolCall.skill.unknown'), 'unknown skill label', report, localePath);
  const noOutputLabel = requiredString(localeValue(localePath, 'chat.toolCall.skill.noOutput'), 'skill no-output label', report, localePath);
  const spec = {
    iconSize: requiredNumber(jsxIconSize(skillPath, 'WandSparkles', report), 'skill icon size', report, skillPath),
    canToggle: canToggleText.includes('true') ? 1 : 0,
    hideSecondaryWhenOpen: hideSecondaryText ? 1 : 0,
    contentTopPadding: requiredNumber(spacingMapped.style.padding?.top, 'skill content top padding', report, layoutPath),
    panelGapY: requiredNumber(panelMapped.style.childGapY ?? panelMapped.style.gap, 'skill panel vertical gap', report, skillPath),
    panelMarginBottom: requiredNumber(panelMapped.style.margin?.bottom, 'skill panel bottom margin', report, skillPath),
    panelRadius: requiredNumber(panelMapped.style.borderRadius, 'skill panel radius', report, skillPath),
    panelBorderWidth: requiredNumber(panelMapped.style.borderWidth, 'skill panel border width', report, skillPath),
    panelPaddingX: requiredNumber(panelMapped.style.padding?.x, 'skill panel x padding', report, skillPath),
    panelPaddingY: requiredNumber(panelMapped.style.padding?.y, 'skill panel y padding', report, skillPath),
    headerGapY: requiredNumber(headerMapped.style.childGapY ?? headerMapped.style.gap, 'skill header vertical gap', report, skillPath),
    skillRowGap: requiredNumber(skillRowMapped.style.gap, 'skill row gap', report, skillPath),
    chipRadius: requiredNumber(chipMapped.style.borderRadius, 'skill chip radius', report, skillPath),
    chipPaddingX: requiredNumber(chipMapped.style.padding?.x, 'skill chip x padding', report, skillPath),
    chipPaddingY: requiredNumber(chipMapped.style.padding?.y, 'skill chip y padding', report, skillPath),
    argsGap: requiredNumber(argsRowMapped.style.gap, 'skill args gap', report, skillPath),
    fontSize,
    lineHeight: requiredNumber(fontSize * 1.5, 'skill line height', report, stylesPath),
    outputMaxHeight: requiredNumber(outputMapped.style.maxHeight, 'skill output max height', report, skillPath),
    outputPreWrap: outputClasses.includes('whitespace-pre-wrap') ? 1 : 0,
    outputBreakWords: outputClasses.includes('break-words') ? 1 : 0,
    outputScrollable: outputClasses.includes('overflow-auto') ? 1 : 0,
    summaryPrimaryMono: findStringLiteral(skillPath, 'truncate font-mono text-foreground-subtle') ? 1 : 0,
    summarySecondaryMono: findStringLiteral(skillPath, 'truncate font-mono') ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode skill-tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

pub struct ZCodeSkillToolSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_skill_tool_spec() -> ZCodeSkillToolSpec {
    ZCodeSkillToolSpec {}
}

pub fn zcode_skill_kind_label(running: bool) -> str {
    if running { "${runningLabel}" } else { "${completedLabel}" }
}

pub fn zcode_skill_detail_label() -> str { "${skillLabel}" }
pub fn zcode_skill_args_label() -> str { "${argsLabel}" }
pub fn zcode_skill_unknown_label() -> str { "${unknownLabel}" }
pub fn zcode_skill_no_output_label() -> str { "${noOutputLabel}" }
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(skillPath) };
}

export function writeGeneratedSkillTool(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodSkillTool(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
