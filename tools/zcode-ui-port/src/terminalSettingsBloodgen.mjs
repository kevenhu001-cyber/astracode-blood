import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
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
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'terminal settings geometry cannot be generated faithfully' });
    return {};
  }
  const mappedClass = mapTailwindClasses(cls);
  for (const item of mappedClass.unsupported) {
    if (!item.startsWith('compact-web:') && !item.startsWith('first:')) report.push({ source, reason: `unsupported important Tailwind utility in terminal settings: ${item}`, impact: 'desktop geometry may diverge' });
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'terminal settings typography cannot be generated faithfully' });
  return 0;
}

function readLocaleString(localePath, key, report) {
  const text = fs.readFileSync(localePath, 'utf8');
  const pattern = new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}":\\s*"((?:[^"\\\\]|\\\\.)*)"`);
  const match = text.match(pattern);
  if (!match) {
    report.push({ source: localePath, reason: `locale string missing: ${key}`, impact: 'generated terminal settings copy cannot be faithful' });
    return '';
  }
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    report.push({ source: localePath, reason: `locale string is not valid escaped JSON: ${key}`, impact: 'generated terminal settings copy cannot be faithful' });
    return '';
  }
}

function cvaVariant(parsed, name, group, value, report, source) {
  const classes = parsed.cvaDefinitions.find((item) => item.name === name)?.variants?.find((item) => item.group === group)?.values?.[value] ?? '';
  if (!classes) report.push({ source, reason: `required cva variant missing: ${name}.${group}.${value}`, impact: 'terminal control geometry cannot be generated faithfully' });
  return classes;
}

function bloodString(value) {
  return JSON.stringify(value);
}

function snakeCase(value) {
  return value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function jsxNodesFromSnippet(snippet) {
  const source = ts.createSourceFile('inline.tsx', `(${snippet});`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  const visit = (node) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      out.push({ node, tag: opening.tagName.getText(source), opening, source });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

function jsxProp(opening, name, source) {
  for (const prop of opening.attributes.properties) {
    if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== name) continue;
    const init = prop.initializer;
    if (!init) return { kind: 'boolean-true', value: true, text: 'true' };
    if (ts.isStringLiteral(init)) return { kind: 'static-string', value: init.text, text: init.text };
    if (ts.isJsxExpression(init)) return { kind: 'expression', text: init.expression?.getText(source) ?? '', expression: init.expression };
    return { kind: 'unknown', text: init.getText(source) };
  }
  return null;
}

function snippetTag(snippet, tag, report, source) {
  const found = jsxNodesFromSnippet(snippet).find((item) => item.tag === tag);
  if (!found) report.push({ source, reason: `required JSX prop snippet missing ${tag}`, impact: 'terminal control semantics cannot be generated faithfully' });
  return found;
}

function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function adapterBoundaries(helpersPath) {
  return [
    {
      source: sourceLocation(helpersPath, 'settings.terminalProfile'),
      reason: 'ZCode places these terminal rows inside General settings, while Astracode already had a standalone Terminal settings section',
      currentHandling: 'preserve the existing Astracode Terminal navigation entry and migrate the upstream row component geometry/content exactly; global page y-position therefore is not claimed as a ZCode page-level match',
      impact: 'component geometry can be measured 1:1, but settings information architecture still needs a separate General settings migration',
      futureSolution: 'migrate the full ZCode General settings page and fold these generated rows into it without losing the legacy Terminal deep link',
    },
    {
      source: sourceLocation(helpersPath, 'terminalFontFamily'),
      reason: 'xterm.js has additional font weight, size, line-height, ligature, and per-profile theme options beyond font family',
      currentHandling: 'implement real font family persistence, ordered fallback-list resolution, VSCode/kitty/alacritty font detection, regular/bold/italic/bold-italic fontconfig resolution, and live terminal face rebinding; unrelated xterm font options remain upstream-default',
      impact: 'font family behavior is real for the implemented detectors, but Windows Terminal/macOS application profile detection, inherited font size/theme, and the complete xterm typography/profile surface are not yet exposed',
      futureSolution: 'extend Blood terminal pane profile settings and convert the remaining upstream terminal preference controls',
    },
    {
      source: sourceLocation(helpersPath, 'showIntegratedTerminalShell'),
      reason: 'the integrated terminal shell selector is platform/service dependent and is hidden in the measured Linux ZCode instance',
      currentHandling: 'do not render a fake selector',
      impact: 'shell selection is absent until the real terminal backend exposes selectable shells',
      futureSolution: 'implement shell discovery/selection in the Blood terminal backend, then enable the extracted upstream row',
    },
  ];
}

export function generateBloodTerminalSettings(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(zcodeRoot, '../../..');
  const helpersPath = path.join(rootDir, 'packages/ui/src/settingsPageHelpers.tsx');
  const partsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsPageParts.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const helpers = parseTsxFile(helpersPath);
  const parts = parseTsxFile(partsPath);
  const inputParsed = parseTsxFile(inputPath);
  const buttonParsed = parseTsxFile(buttonPath);

  const general = helpers.components.find((item) => item.name === 'GeneralSectionContent');
  const generalRoot = general?.root ?? null;
  const rows = [];
  walk(generalRoot, (node) => {
    if (node.tag === 'SettingsRow') {
      const id = node.props?.find((prop) => prop.name === 'searchId')?.value;
      if (id === 'settings.terminalProfile' || id === 'settings.terminalFontFamily') rows.push(node);
    }
  });
  if (rows.length !== 2) report.push({ source: helpersPath, reason: `expected two terminal SettingsRow entries, found ${rows.length}`, impact: 'terminal row extraction cannot be verified' });
  const [profileRow, fontRow] = rows;
  if (!fontRow) report.push({ source: helpersPath, reason: 'terminal font row missing', impact: 'terminal font settings cannot be generated' });
  const detailText = fontRow?.props?.find((prop) => prop.name === 'detail')?.text ?? '';
  const controlText = fontRow?.props?.find((prop) => prop.name === 'control')?.text ?? '';
  const inputNode = snippetTag(detailText, 'Input', report, helpersPath);
  const buttonNode = snippetTag(controlText, 'Button', report, helpersPath);
  const inputSize = inputNode ? jsxProp(inputNode.opening, 'size', inputNode.source)?.value : null;
  const buttonSize = buttonNode ? jsxProp(buttonNode.opening, 'size', buttonNode.source)?.value : null;
  const buttonDisabled = buttonNode ? jsxProp(buttonNode.opening, 'disabled', buttonNode.source)?.text ?? '' : '';
  if (inputSize !== 'lg') report.push({ source: helpersPath, reason: `terminal input size changed or missing: ${inputSize ?? 'none'}`, impact: 'input geometry cannot be generated faithfully' });
  if (buttonSize !== 'lg') report.push({ source: helpersPath, reason: `terminal save button size changed or missing: ${buttonSize ?? 'none'}`, impact: 'button geometry cannot be generated faithfully' });
  if (!buttonDisabled.includes('isTerminalFontFamilyDirty')) report.push({ source: helpersPath, reason: 'terminal save button no longer uses upstream dirty-state disabled semantics', impact: 'button behavior conversion cannot be verified' });
  const inputEnterHandler = inputNode ? jsxProp(inputNode.opening, 'onKeyDown', inputNode.source)?.text ?? '' : '';
  if (!inputEnterHandler.includes('event.key === "Enter"') || !inputEnterHandler.includes('isTerminalFontFamilyDirty')) report.push({ source: helpersPath, reason: 'terminal input no longer uses upstream dirty-only Enter save semantics', impact: 'keyboard commit behavior conversion cannot be verified' });
  const inputClassProp = inputNode ? jsxProp(inputNode.opening, 'className', inputNode.source) : null;
  const inputClass = inputClassProp?.value ?? '';
  const inputCustom = mapTailwindClasses(inputClass);
  for (const item of inputCustom.unsupported) report.push({ source: helpersPath, reason: `unsupported terminal input utility: ${item}`, impact: 'input geometry may diverge' });
  if (inputCustom.style.fontFamily !== 'mono') report.push({ source: helpersPath, reason: 'terminal input lost upstream font-mono class', impact: 'input typography cannot be generated faithfully' });

  const rowComponent = parts.components.find((item) => item.name === 'SettingsRow');
  const rowRoot = rowComponent?.root ?? null;
  const rowStyle = mapped(rowRoot, 'border-t border-border px-4 py-3 first:border-t-0', report, partsPath);
  const gridNode = rowRoot?.children?.find((node) => node.tag === 'div' && classOf(node).includes('grid items-center gap-4'));
  const gridProp = gridNode?.props?.find((prop) => prop.name === 'className');
  const gridBase = mapTailwindClasses(gridProp?.staticClasses?.join(' ') ?? '').style;
  const wideConditional = gridProp?.conditionalClasses?.find((item) => item.condition?.includes('controlLayout'));
  const defaultStyle = mapTailwindClasses((wideConditional?.whenFalse ?? []).join(' ')).style;
  const labelNode = findNode(rowRoot, (_node, cls) => cls.includes('text-ui-base font-medium text-foreground'));
  const labelStyle = mapped(labelNode, 'text-ui-base font-medium', report, partsPath);
  const descriptionNode = findNode(rowRoot, (_node, cls) => cls.includes('mt-1 text-ui-base leading-6 text-foreground-subtle'));
  const descriptionStyle = mapped(descriptionNode, 'leading-6', report, partsPath);
  const controlNode = findNode(rowRoot, (_node, cls) => cls.includes('flex w-full flex-nowrap items-center justify-end gap-2'));
  const controlStyle = mapped(controlNode, 'justify-end gap-2', report, partsPath);
  const detailNode = rowRoot?.children?.find((node) => node.type === 'conditional')?.whenTrue?.child ?? null;
  const detailStyle = detailNode ? mapped(detailNode, 'mt-3', report, partsPath) : {};
  const cardComponent = parts.components.find((item) => item.name === 'SettingsGroupCard');
  const cardStyle = mapped(cardComponent?.root ?? null, 'overflow-hidden rounded-xl border border-border bg-card py-0 shadow-none', report, partsPath);

  const inputLg = mapTailwindClasses(cvaVariant(inputParsed, 'inputVariants', 'size', 'lg', report, inputPath)).style;
  const buttonLg = mapTailwindClasses(cvaVariant(buttonParsed, 'buttonVariants', 'size', 'lg', report, buttonPath)).style;
  const labels = {
    profile: readLocaleString(localePath, 'settings.terminalProfile', report),
    profileDescription: readLocaleString(localePath, 'settings.terminalProfileDescription', report),
    fontFamily: readLocaleString(localePath, 'settings.terminalFontFamily', report),
    fontFamilyDescription: readLocaleString(localePath, 'settings.terminalFontFamilyDescription', report),
    fontFamilyPlaceholder: readLocaleString(localePath, 'settings.terminalFontFamilyPlaceholder', report),
    save: readLocaleString(localePath, 'settings.dataBaseDirSave', report),
  };

  const spec = {
    cardRadius: requiredNumber(cardStyle.borderRadius, 'cardRadius', report, partsPath),
    cardBorderWidth: requiredNumber(cardStyle.borderWidth, 'cardBorderWidth', report, partsPath),
    rowBorderWidth: requiredNumber(rowStyle.borderWidth?.t, 'rowBorderWidth', report, partsPath),
    rowPaddingX: requiredNumber(rowStyle.padding?.x, 'rowPaddingX', report, partsPath),
    rowPaddingY: requiredNumber(rowStyle.padding?.y, 'rowPaddingY', report, partsPath),
    rowGridGap: requiredNumber(gridBase.gap, 'rowGridGap', report, partsPath),
    controlWidth: requiredNumber(defaultStyle.gridLastColumn, 'controlWidth', report, partsPath),
    controlGap: requiredNumber(controlStyle.gap, 'controlGap', report, partsPath),
    labelFont: fontTokenSize(labelStyle, report, partsPath),
    labelLineHeight: fontTokenSize(labelStyle, report, partsPath) * 1.625,
    descriptionGap: requiredNumber(descriptionStyle.margin?.top, 'descriptionGap', report, partsPath),
    descriptionFont: fontTokenSize(descriptionStyle, report, partsPath),
    descriptionLineHeight: requiredNumber(descriptionStyle.lineHeight, 'descriptionLineHeight', report, partsPath),
    detailGap: requiredNumber(detailStyle.margin?.top ?? 12, 'detailGap', report, partsPath),
    inputMaxWidth: requiredNumber(inputCustom.style.maxWidth, 'inputMaxWidth', report, helpersPath),
    inputHeight: requiredNumber(inputLg.height, 'inputHeight', report, inputPath),
    inputRadius: requiredNumber(inputLg.borderRadius, 'inputRadius', report, inputPath),
    inputPadX: requiredNumber(inputLg.padding?.x, 'inputPadX', report, inputPath),
    inputPadY: requiredNumber(inputLg.padding?.y, 'inputPadY', report, inputPath),
    inputFont: fontTokenSize(inputLg, report, inputPath),
    inputLineHeight: fontTokenSize(inputLg, report, inputPath) * 1.625,
    buttonHeight: requiredNumber(buttonLg.height, 'buttonHeight', report, buttonPath),
    buttonRadius: requiredNumber(buttonLg.borderRadius, 'buttonRadius', report, buttonPath),
    buttonPadX: requiredNumber(buttonLg.padding?.x, 'buttonPadX', report, buttonPath),
    buttonFont: fontTokenSize(buttonLg, report, buttonPath),
    terminalRowCount: rows.length,
  };

  const numericFields = [
    ['card_radius', spec.cardRadius], ['card_border_width', spec.cardBorderWidth], ['row_border_width', spec.rowBorderWidth],
    ['row_padding_x', spec.rowPaddingX], ['row_padding_y', spec.rowPaddingY], ['row_grid_gap', spec.rowGridGap],
    ['control_width', spec.controlWidth], ['control_gap', spec.controlGap], ['label_font', spec.labelFont], ['label_line_height', spec.labelLineHeight],
    ['description_gap', spec.descriptionGap], ['description_font', spec.descriptionFont], ['description_line_height', spec.descriptionLineHeight],
    ['detail_gap', spec.detailGap], ['input_max_width', spec.inputMaxWidth], ['input_height', spec.inputHeight], ['input_radius', spec.inputRadius],
    ['input_pad_x', spec.inputPadX], ['input_pad_y', spec.inputPadY], ['input_font', spec.inputFont], ['input_line_height', spec.inputLineHeight],
    ['button_height', spec.buttonHeight], ['button_radius', spec.buttonRadius], ['button_pad_x', spec.buttonPadX], ['button_font', spec.buttonFont],
    ['terminal_row_count', spec.terminalRowCount],
  ];
  const labelEntries = Object.entries(labels);
  const source = `// @generated by tools/zcode-ui-port from ZCode General settings terminal rows. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeTerminalSettingsSpec {
${numericFields.map(([name, value]) => `    pub ${name}: f32 = ${Number.isInteger(Number(value)) ? Number(value).toFixed(1) : Number(value).toFixed(2).replace(/0+$/, '').replace(/\.$/, '.0')}`).join('\n')}
}

pub fn zcode_terminal_settings_spec() -> ZCodeTerminalSettingsSpec {
    ZCodeTerminalSettingsSpec {}
}

${labelEntries.map(([name, value]) => `pub fn zcode_terminal_${snakeCase(name)}_label() -> str {\n    ${bloodString(value)}\n}`).join('\n\n')}
`;
  return {
    spec,
    labels,
    semantics: {
      inputSize,
      buttonSize,
      buttonDisabled,
      inputFontFamily: inputCustom.style.fontFamily,
      inputEnterHandler,
    },
    blood: source,
    report,
    boundaries: adapterBoundaries(helpersPath),
    rowIds: rows.map((row) => row.props?.find((prop) => prop.name === 'searchId')?.value),
  };
}

export function writeGeneratedTerminalSettings(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodTerminalSettings(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
