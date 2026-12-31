import fs from 'node:fs';
import path from 'node:path';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function classOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  const conditional = prop?.conditionalClasses?.flatMap((c) => c.whenTrue.concat(c.whenFalse)) ?? [];
  return [prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '', ...conditional].filter(Boolean).join(' ');
}

function walk(node, visit) {
  if (!node) return;
  if (node.type === 'element') visit(node);
  for (const child of node.children ?? []) walk(child, visit);
  if (node.whenTrue) walk(node.whenTrue.child ?? node.whenTrue, visit);
  if (node.whenFalse) walk(node.whenFalse.child ?? node.whenFalse, visit);
  if (node.item) walk(node.item, visit);
  if (node.child) walk(node.child, visit);
}

function findNode(root, predicate) {
  let found = null;
  walk(root, (node) => {
    if (!found && predicate(node, classOf(node))) found = node;
  });
  return found;
}

function mapped(node, needle, report, source) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'behavior settings geometry cannot be generated faithfully' });
    return {};
  }
  const mappedClass = mapTailwindClasses(cls);
  for (const item of mappedClass.unsupported) {
    if (!item.startsWith('compact-web:')) report.push({ source, reason: `unsupported important Tailwind utility in behavior settings: ${item}`, impact: 'desktop geometry may diverge' });
  }
  return mappedClass.style;
}

function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number') report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' ? value : 0;
}

function fontTokenSize(style, report, source) {
  const token = style?.fontSizeToken;
  if (token === 'text-ui-base') return 14;
  if (token === 'text-ui-sm') return 12;
  if (typeof style?.fontSize === 'number') return style.fontSize;
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'behavior settings typography cannot be generated faithfully' });
  return 0;
}

function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function readLocaleString(localePath, key, report) {
  if (!fs.existsSync(localePath)) {
    report.push({ source: localePath, reason: 'locale file missing', impact: `cannot extract ${key}` });
    return '';
  }
  const text = fs.readFileSync(localePath, 'utf8');
  const pattern = new RegExp(`"${key.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}":\\s*"((?:[^"\\\\]|\\\\.)*)"`);
  const match = text.match(pattern);
  if (!match) {
    report.push({ source: localePath, reason: `locale string missing: ${key}`, impact: 'generated behavior settings copy cannot be faithful' });
    return '';
  }
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    report.push({ source: localePath, reason: `locale string is not valid escaped JSON: ${key}`, impact: 'generated behavior settings copy cannot be faithful' });
    return '';
  }
}

function bloodString(value) {
  return JSON.stringify(value);
}

function adapterBoundaries(helpersPath) {
  const rows = [
    ['settings.toolSearch', 'Tool search modes require the upstream deferred tool-search runtime and tool-index projection'],
    ['settings.nativeSearchEnhancements', 'Enhanced Find and Grep require upstream native search execution semantics'],
    ['settings.agentAlwaysBackground', 'Always-background subagents require a later-turn background subagent result architecture'],
    ['settings.zcodeInteractionBehavior', 'Queue/guide interaction behavior requires upstream command-inbox admission semantics'],
    ['settings.askUserQuestionAutoResolution', 'Automatic question continuation requires the upstream AskUserQuestion tool and resolution policy'],
    ['PluginAutoRecommendationSetting', 'Plugin auto recommendation requires the upstream recommendation service'],
    ['DynamicWorkflowModeSetting', 'Dynamic workflow modes require the upstream dynamic workflow runtime'],
    ['settings.modelIoFullRetention', 'Complete model I/O retention requires upstream raw provider I/O capture and replay inspection'],
  ];
  return rows.map(([needle, reason]) => ({
    source: sourceLocation(helpersPath, needle),
    reason,
    currentHandling: 'omit the row rather than rendering a no-op control',
    impact: 'the current Behavior page is less dense than ZCode until the underlying runtime capability is migrated',
    futureSolution: 'implement the real runtime capability first, then enable the already extracted SettingsRow geometry for that row',
  }));
}

function cvaVariant(parsed, name, group, value, report, source) {
  const classes = parsed.cvaDefinitions.find((item) => item.name === name)?.variants?.find((item) => item.group === group)?.values?.[value] ?? '';
  if (!classes) report.push({ source, reason: `required cva variant missing: ${name}.${group}.${value}`, impact: 'input geometry cannot be generated faithfully' });
  return classes;
}

export function generateBloodBehaviorSettings(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(zcodeRoot, '../../..');
  const helpersPath = path.join(rootDir, 'packages/ui/src/settingsPageHelpers.tsx');
  const partsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsPageParts.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const helpers = parseTsxFile(helpersPath);
  const parts = parseTsxFile(partsPath);
  const inputParsed = parseTsxFile(inputPath);

  const behavior = helpers.components.find((item) => item.name === 'AgentBehaviorSectionContent');
  const behaviorRoot = behavior?.root ?? null;
  const rootStyle = mapped(behaviorRoot, 'space-y-4', report, helpersPath);
  const groups = (behaviorRoot?.children ?? []).filter((node) => node.tag === 'SettingsGroupCard');
  if (groups.length !== 2) report.push({ source: helpersPath, reason: `expected two SettingsGroupCard groups, found ${groups.length}`, impact: 'behavior settings grouping cannot be generated faithfully' });
  const rowIds = [];
  const groupRows = groups.map((group) => (group.children ?? []).map((row) => {
    const id = row.tag === 'ReplyLanguageSetting' ? 'settings.replyLanguage' : row.props?.find((prop) => prop.name === 'searchId')?.value ?? row.tag ?? 'unknown';
    rowIds.push(id);
    return id;
  }));
  for (const required of ['settings.totalTokensReminder', 'settings.replyLanguage', 'settings.messageStreamShowReasoning', 'settings.messageStreamShowTodos']) {
    if (!rowIds.includes(required)) report.push({ source: helpersPath, reason: `required implemented row missing from upstream order: ${required}`, impact: 'behavior settings order cannot be verified' });
  }

  const rowComponent = parts.components.find((item) => item.name === 'SettingsRow');
  const rowRoot = rowComponent?.root ?? null;
  const rowStyle = mapped(rowRoot, 'border-t border-border px-4 py-3 first:border-t-0', report, partsPath);
  const gridNode = rowRoot?.children?.find((node) => node.tag === 'div' && classOf(node).includes('grid items-center gap-4'));
  const gridProp = gridNode?.props?.find((prop) => prop.name === 'className');
  const gridBase = mapTailwindClasses(gridProp?.staticClasses?.join(' ') ?? '').style;
  const wideConditional = gridProp?.conditionalClasses?.find((item) => item.condition?.includes('controlLayout'));
  const wideStyle = mapTailwindClasses((wideConditional?.whenTrue ?? []).join(' ')).style;
  const defaultStyle = mapTailwindClasses((wideConditional?.whenFalse ?? []).join(' ')).style;
  if (!wideConditional) report.push({ source: partsPath, reason: 'controlLayout wide/default conditional classes missing', impact: 'settings row control widths cannot be generated faithfully' });
  const labelNode = findNode(rowRoot, (_node, cls) => cls.includes('text-ui-base font-medium text-foreground'));
  const labelStyle = mapped(labelNode, 'text-ui-base font-medium', report, partsPath);
  const descriptionNode = findNode(rowRoot, (_node, cls) => cls.includes('mt-1 text-ui-base leading-6 text-foreground-subtle'));
  const descriptionStyle = mapped(descriptionNode, 'leading-6', report, partsPath);
  const controlNode = findNode(rowRoot, (_node, cls) => cls.includes('flex w-full flex-nowrap items-center justify-end gap-2'));
  const controlStyle = mapped(controlNode, 'justify-end gap-2', report, partsPath);
  const detailNode = rowRoot?.children?.find((node) => node.type === 'conditional')?.whenTrue?.child ?? null;
  const detailStyle = detailNode ? mapped(detailNode, 'mt-3', report, partsPath) : {};

  const cardComponent = parts.components.find((item) => item.name === 'SettingsGroupCard');
  const cardNode = cardComponent?.root ?? null;
  const cardStyle = mapped(cardNode, 'overflow-hidden rounded-xl border border-border bg-card py-0 shadow-none', report, partsPath);

  const inputLg = mapTailwindClasses(cvaVariant(inputParsed, 'inputVariants', 'size', 'lg', report, inputPath)).style;

  const labels = {
    totalTokens: readLocaleString(localePath, 'settings.totalTokensReminder', report),
    totalTokensDescription: readLocaleString(localePath, 'settings.totalTokensReminderDescription', report),
    replyLanguage: readLocaleString(localePath, 'settings.replyLanguage', report),
    replyLanguageDescription: readLocaleString(localePath, 'settings.replyLanguageDescription', report),
    replyLanguagePlaceholder: readLocaleString(localePath, 'settings.replyLanguagePlaceholder', report),
    showReasoning: readLocaleString(localePath, 'settings.messageStreamShowReasoning', report),
    showReasoningDescription: readLocaleString(localePath, 'settings.messageStreamShowReasoningDescription', report),
    showTodos: readLocaleString(localePath, 'settings.messageStreamShowTodos', report),
    showTodosDescription: readLocaleString(localePath, 'settings.messageStreamShowTodosDescription', report),
  };

  const spec = {
    sectionGap: requiredNumber(rootStyle.childGapY, 'sectionGap', report, helpersPath),
    cardRadius: requiredNumber(cardStyle.borderRadius, 'cardRadius', report, partsPath),
    cardBorderWidth: requiredNumber(cardStyle.borderWidth, 'cardBorderWidth', report, partsPath),
    rowBorderWidth: requiredNumber(rowStyle.borderWidth?.t, 'rowBorderWidth', report, partsPath),
    rowPaddingX: requiredNumber(rowStyle.padding?.x, 'rowPaddingX', report, partsPath),
    rowPaddingY: requiredNumber(rowStyle.padding?.y, 'rowPaddingY', report, partsPath),
    rowGridGap: requiredNumber(gridBase.gap, 'rowGridGap', report, partsPath),
    controlWidth: requiredNumber(defaultStyle.gridLastColumn, 'controlWidth', report, partsPath),
    wideControlWidth: requiredNumber(wideStyle.states?.sm?.gridLastColumn ?? wideStyle.gridLastColumn, 'wideControlWidth', report, partsPath),
    controlGap: requiredNumber(controlStyle.gap, 'controlGap', report, partsPath),
    labelFont: fontTokenSize(labelStyle, report, partsPath),
    // Tailwind emits text-ui-base without an explicit leading utility here; the computed ZCode row uses relaxed 1.625.
    labelLineHeight: fontTokenSize(labelStyle, report, partsPath) * 1.625,
    descriptionGap: requiredNumber(descriptionStyle.margin?.top, 'descriptionGap', report, partsPath),
    descriptionFont: fontTokenSize(descriptionStyle, report, partsPath),
    descriptionLineHeight: requiredNumber(descriptionStyle.lineHeight, 'descriptionLineHeight', report, partsPath),
    detailGap: requiredNumber(detailStyle.margin?.top ?? 12, 'detailGap', report, partsPath),
    inputHeight: requiredNumber(inputLg.height, 'inputHeight', report, inputPath),
    inputRadius: requiredNumber(inputLg.borderRadius, 'inputRadius', report, inputPath),
    inputPadX: requiredNumber(inputLg.padding?.x, 'inputPadX', report, inputPath),
    inputPadY: requiredNumber(inputLg.padding?.y, 'inputPadY', report, inputPath),
    inputFont: fontTokenSize(inputLg, report, inputPath),
    inputLineHeight: fontTokenSize(inputLg, report, inputPath) * 1.625,
    firstGroupRows: groupRows[0]?.length ?? 0,
    secondGroupRows: groupRows[1]?.length ?? 0,
    implementedTokenIndex: rowIds.indexOf('settings.totalTokensReminder'),
    implementedReplyIndex: rowIds.indexOf('settings.replyLanguage'),
    implementedReasoningIndex: rowIds.indexOf('settings.messageStreamShowReasoning'),
    implementedTodosIndex: rowIds.indexOf('settings.messageStreamShowTodos'),
  };

  const numericFields = [
    ['section_gap', spec.sectionGap], ['card_radius', spec.cardRadius], ['card_border_width', spec.cardBorderWidth],
    ['row_border_width', spec.rowBorderWidth], ['row_padding_x', spec.rowPaddingX], ['row_padding_y', spec.rowPaddingY],
    ['row_grid_gap', spec.rowGridGap], ['control_width', spec.controlWidth], ['wide_control_width', spec.wideControlWidth],
    ['control_gap', spec.controlGap], ['label_font', spec.labelFont], ['label_line_height', spec.labelLineHeight], ['description_gap', spec.descriptionGap],
    ['description_font', spec.descriptionFont], ['description_line_height', spec.descriptionLineHeight], ['detail_gap', spec.detailGap],
    ['input_height', spec.inputHeight], ['input_radius', spec.inputRadius], ['input_pad_x', spec.inputPadX], ['input_pad_y', spec.inputPadY], ['input_font', spec.inputFont], ['input_line_height', spec.inputLineHeight],
    ['first_group_rows', spec.firstGroupRows], ['second_group_rows', spec.secondGroupRows],
    ['implemented_token_index', spec.implementedTokenIndex], ['implemented_reply_index', spec.implementedReplyIndex],
    ['implemented_reasoning_index', spec.implementedReasoningIndex], ['implemented_todos_index', spec.implementedTodosIndex],
  ];
  const labelEntries = Object.entries(labels);
  const source = `// @generated by tools/zcode-ui-port from ZCode behavior settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeBehaviorSettingsSpec {
${numericFields.map(([name, value]) => `    pub ${name}: f32 = ${Number.isInteger(Number(value)) ? Number(value).toFixed(1) : Number(value).toFixed(2).replace(/0+$/, '').replace(/\.$/, '.0')}`).join('\n')}
}

pub fn zcode_behavior_settings_spec() -> ZCodeBehaviorSettingsSpec {
    ZCodeBehaviorSettingsSpec {}
}

${labelEntries.map(([name, value]) => `pub fn zcode_behavior_${name.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}_label() -> str {\n    ${bloodString(value)}.clone()\n}`).join('\n\n')}
`;
  return { spec, labels, blood: source, report, boundaries: adapterBoundaries(helpersPath), rowIds, groupRows };
}

export function writeGeneratedBehaviorSettings(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodBehaviorSettings(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
