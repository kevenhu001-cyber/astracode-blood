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

function findClass(root, needle) {
  let found = '';
  walk(root, (node) => {
    const cls = classOf(node);
    if (!found && cls.includes(needle)) found = cls;
  });
  return found;
}

function requireClass(report, sourceFile, root, needle) {
  const cls = findClass(root, needle);
  if (!cls) {
    report.push({ source: sourceFile, reason: `required import-dialog class missing: ${needle}`, impact: 'generated Skills import geometry would be speculative' });
    return '';
  }
  return cls;
}

function readLocaleString(localePath, key, report) {
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`["']${escaped}["']\\s*:\\s*(["'])((?:\\.|(?!\\1).)*)\\1`, 's'));
  if (!match) {
    report.push({ source: localePath, reason: `required locale string missing: ${key}`, impact: 'import dialog copy cannot be generated faithfully' });
    return '';
  }
  return match[2].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\'/g, "'");
}

function bloodEscape(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '$$$$').replace(/\n/g, '\\n');
}

function bloodStringFn(name, value) {
  return `pub fn ${name}() -> str {\n    "${bloodEscape(value)}"\n}\n`;
}

function propertyText(objectLiteral, name) {
  const prop = objectLiteral.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === name);
  return prop?.initializer;
}

function stringArray(node) {
  if (!node || !ts.isArrayLiteralExpression(node)) return null;
  const parts = node.elements.map((x) => ts.isStringLiteral(x) ? x.text : null);
  return parts.every((x) => typeof x === 'string') ? parts : null;
}

function literalText(node) {
  if (!node) return '';
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.getText();
  return '';
}

function objectProperty(objectLiteral, name) {
  if (!objectLiteral || !ts.isObjectLiteralExpression(objectLiteral)) return null;
  const prop = objectLiteral.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === name);
  return prop?.initializer ?? null;
}

function extractSelectTriggerClasses(selectPath, report) {
  const sourceText = fs.readFileSync(selectPath, 'utf8');
  const source = ts.createSourceFile(selectPath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let declaration = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'selectTriggerVariants') declaration = node;
    ts.forEachChild(node, visit);
  };
  visit(source);
  const call = declaration?.initializer;
  if (!call || !ts.isCallExpression(call) || call.arguments.length < 2) {
    report.push({ source: selectPath, reason: 'selectTriggerVariants cva definition missing', impact: 'select trigger geometry cannot be source-verified' });
    return '';
  }
  const base = literalText(call.arguments[0]);
  const config = call.arguments[1];
  const variants = objectProperty(config, 'variants');
  const variant = objectProperty(variants, 'variant');
  const size = objectProperty(variants, 'size');
  const ghost = literalText(objectProperty(variant, 'ghost'));
  const sm = literalText(objectProperty(size, 'sm'));
  const out = [base, ghost, sm].filter(Boolean).join(' ');
  if (!out.includes('h-6') || !out.includes('rounded-md') || !out.includes('pl-2') || !out.includes('pr-1')) {
    report.push({ source: selectPath, reason: 'extracted small ghost select trigger lacks expected geometry utilities', className: out, impact: 'import select trigger cannot be generated faithfully' });
  }
  return out;
}

function extractBadgeClasses(badgePath, report) {
  const sourceText = fs.readFileSync(badgePath, 'utf8');
  const source = ts.createSourceFile(badgePath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let declaration = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'badgeVariants') declaration = node;
    ts.forEachChild(node, visit);
  };
  visit(source);
  const call = declaration?.initializer;
  if (!call || !ts.isCallExpression(call) || call.arguments.length < 2) {
    report.push({ source: badgePath, reason: 'badgeVariants cva definition missing', impact: 'skill version badge geometry cannot be source-verified' });
    return '';
  }
  const base = literalText(call.arguments[0]);
  const config = call.arguments[1];
  const variants = objectProperty(config, 'variants');
  const variant = objectProperty(variants, 'variant');
  const outline = literalText(objectProperty(variant, 'outline'));
  const out = [base, outline].filter(Boolean).join(' ');
  if (!out.includes('h-5') || !out.includes('rounded-full') || !out.includes('px-2')) {
    report.push({ source: badgePath, reason: 'extracted outline badge lacks expected geometry utilities', className: out, impact: 'skill version badge cannot be generated faithfully' });
  }
  return out;
}

function extractSkillAgentSources(servicePath, report) {
  const source = ts.createSourceFile(servicePath, fs.readFileSync(servicePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let array = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'SUPPORTED_SKILL_AGENT_SOURCES') {
      array = node.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!array || !ts.isArrayLiteralExpression(array)) {
    report.push({ source: servicePath, reason: 'SUPPORTED_SKILL_AGENT_SOURCES not found as an array literal', impact: 'external agent roots cannot be source-verified' });
    return [];
  }
  const out = [];
  for (const element of array.elements) {
    if (!ts.isObjectLiteralExpression(element)) continue;
    const agentNode = propertyText(element, 'agent');
    const projectPath = stringArray(propertyText(element, 'projectPath'));
    const globalPath = stringArray(propertyText(element, 'globalPath'));
    if (!ts.isStringLiteral(agentNode) || !projectPath || !globalPath) {
      report.push({ source: servicePath, reason: 'unsupported skill agent source literal shape', impact: 'that source was not converted' });
      continue;
    }
    out.push({ agent: agentNode.text, projectPath, globalPath });
  }
  return out;
}

function padLeft(mapped) { return mapped?.left ?? mapped?.x ?? mapped?.all; }
function padTop(mapped) { return mapped?.top ?? mapped?.y ?? mapped?.all; }

export function writeGeneratedSkillsImport(zcodeRoot, outPath, upstream) {
  const report = [];
  const dialogPath = path.join(zcodeRoot, 'packages/ui/src/settings/ExternalAgentImportDialog.tsx');
  const servicePath = path.join(zcodeRoot, 'packages/services/src/settings-sync/settingsSyncService.ts');
  const localePath = path.join(zcodeRoot, 'packages/ui/src/i18n/locales/en-US.ts');
  const selectPath = path.join(zcodeRoot, 'packages/ui/src/components/ui/select.tsx');
  const selectTriggerClass = extractSelectTriggerClasses(selectPath, report);
  const selectTrigger = mapTailwindClasses(selectTriggerClass);
  for (const item of selectTrigger.unsupported) report.push({ source: selectPath, className: item, part: 'selectTrigger', reason: 'unsupported Tailwind utility in small select trigger conversion', impact: 'native adaptation must approximate or explicitly implement it' });
  const selectParsed = parseTsxFile(selectPath);
  const selectContentComponent = selectParsed.components.find((x) => x.name === 'SelectContent');
  const selectItemComponent = selectParsed.components.find((x) => x.name === 'SelectItem');
  const selectContentClass = selectContentComponent?.root ? requireClass(report, selectPath, selectContentComponent.root, 'min-w-32') : '';
  const selectItemClass = selectItemComponent?.root ? requireClass(report, selectPath, selectItemComponent.root, 'min-h-7') : '';
  const selectContent = mapTailwindClasses(selectContentClass);
  const selectItem = mapTailwindClasses(selectItemClass);
  for (const item of selectContent.unsupported) report.push({ source: selectPath, className: item, part: 'selectContent', reason: 'unsupported Tailwind utility in select popup conversion', impact: 'native adaptation must approximate or explicitly implement it' });
  for (const item of selectItem.unsupported) report.push({ source: selectPath, className: item, part: 'selectItem', reason: 'unsupported Tailwind utility in select item conversion', impact: 'native adaptation must approximate or explicitly implement it' });
  const badgePath = path.join(zcodeRoot, 'packages/ui/src/components/ui/badge.tsx');
  const badgeBaseClass = extractBadgeClasses(badgePath, report);
  const parsed = parseTsxFile(dialogPath);
  const component = parsed.components.find((x) => x.name === 'ExternalAgentImportDialog');
  const selection = parsed.components.find((x) => x.name === 'ImportSelectionList');
  const resourceRow = parsed.components.find((x) => x.name === 'ResourceSelectionRow');
  const targetDropdown = parsed.components.find((x) => x.name === 'ImportTargetDropdownButton');
  if (!component?.root || !selection?.root || !resourceRow?.root) {
    report.push({ source: dialogPath, reason: 'required import dialog components missing', impact: 'using only source constants that could be verified' });
  }
  const dialogClass = component ? requireClass(report, dialogPath, component.root, 'max-w-2xl') : '';
  const shellClass = component ? requireClass(report, dialogPath, component.root, 'sm:p-5') : '';
  const browserClass = component ? requireClass(report, dialogPath, component.root, 'rounded-xl border') : '';
  const sourceRowClass = selection ? requireClass(report, dialogPath, selection.root, 'px-2 py-2') : '';
  const nestedClass = selection ? requireClass(report, dialogPath, selection.root, 'ml-9') : '';
  const itemRowClass = resourceRow ? requireClass(report, dialogPath, resourceRow.root, 'px-2 py-1.5') : '';
  const itemContentClass = resourceRow ? requireClass(report, dialogPath, resourceRow.root, 'min-w-0 items-center gap-2') : '';
  const itemBadgeUsageClass = resourceRow ? requireClass(report, dialogPath, resourceRow.root, 'font-mono text-ui-xs') : '';
  const checkboxClass = resourceRow ? requireClass(report, dialogPath, resourceRow.root, 'size-4') : '';
  const targetMenuClass = targetDropdown?.root ? requireClass(report, dialogPath, targetDropdown.root, 'w-44') : '';
  const targetMenu = mapTailwindClasses(targetMenuClass);
  const mapped = {
    dialog: mapTailwindClasses(dialogClass),
    shell: mapTailwindClasses(shellClass),
    browser: mapTailwindClasses(browserClass),
    sourceRow: mapTailwindClasses(sourceRowClass),
    nested: mapTailwindClasses(nestedClass),
    itemRow: mapTailwindClasses(itemRowClass),
    itemContent: mapTailwindClasses(itemContentClass),
    itemBadge: mapTailwindClasses([badgeBaseClass, itemBadgeUsageClass].filter(Boolean).join(' ')),
    checkbox: mapTailwindClasses(checkboxClass),
  };
  for (const [part, value] of Object.entries(mapped)) {
    for (const item of value.unsupported) report.push({ source: dialogPath, className: item, part, reason: 'unsupported Tailwind utility in Skills import conversion', impact: 'native adaptation must approximate or explicitly implement it' });
  }
  const shellPadding = mapped.shell.style.states?.sm?.padding ?? mapped.shell.style.padding;
  const agentSources = extractSkillAgentSources(servicePath, report);
  if (agentSources.length !== 16) report.push({ source: servicePath, reason: `expected 16 skill agent sources, extracted ${agentSources.length}`, impact: 'external import source coverage may be incomplete' });
  const labels = {
    open: readLocaleString(localePath, 'settings.skills.import.open', report),
    action: readLocaleString(localePath, 'settings.skills.import.action', report),
    title: readLocaleString(localePath, 'settings.skills.import.title', report),
    scanning: readLocaleString(localePath, 'settings.skills.import.scanning', report),
    summary: readLocaleString(localePath, 'settings.skills.import.summary', report),
    empty: readLocaleString(localePath, 'settings.skills.import.empty', report),
    scopeEmpty: readLocaleString(localePath, 'settings.skills.import.scopeEmpty', report),
    selectAll: readLocaleString(localePath, 'settings.skills.import.selectAll', report),
    clearAll: readLocaleString(localePath, 'settings.skills.import.clearAll', report),
    selectionCount: readLocaleString(localePath, 'settings.skills.import.selectionCount', report),
    itemCount: readLocaleString(localePath, 'settings.skills.import.itemCount', report),
    scopeGlobal: readLocaleString(localePath, 'settings.skills.import.scope.global', report),
    scopeProject: readLocaleString(localePath, 'settings.skills.import.scope.project', report),
    targetGlobal: readLocaleString(localePath, 'settings.skills.import.target.global', report),
    targetProject: readLocaleString(localePath, 'settings.skills.import.target.project', report),
    modeCopy: readLocaleString(localePath, 'settings.skills.import.mode.copy', report),
    modeSymlink: readLocaleString(localePath, 'settings.skills.import.mode.symlink', report),
    importing: readLocaleString(localePath, 'settings.skills.import.importing', report),
    imported: readLocaleString(localePath, 'settings.skills.import.imported', report),
    skipped: readLocaleString(localePath, 'settings.skills.import.skipped', report),
    failed: readLocaleString(localePath, 'settings.skills.import.failed', report),
    resultList: readLocaleString(localePath, 'settings.skills.import.resultList', report),
    resultEmpty: readLocaleString(localePath, 'settings.skills.import.resultEmpty', report),
    finish: readLocaleString(localePath, 'settings.skills.import.finish', report),
    rescan: readLocaleString(localePath, 'settingsSync.action.rescan', report),
  };
  const agents = Object.fromEntries(agentSources.map(({ agent }) => [agent, readLocaleString(localePath, `settingsSync.agent.${agent}`, report)]));
  const source = `// @generated by tools/zcode-ui-port. Do not edit by hand.
// Source: ${upstream.repository} @ ${upstream.commit}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeSkillsImportSpec {
    pub dialog_max_width: f32 = 672.0
    pub dialog_height_viewport_ratio: f32 = 0.84
    pub dialog_max_height: f32 = 640.0
    pub dialog_viewport_margin: f32 = 32.0
    pub dialog_radius: f32 = ${(mapped.dialog.style.borderRadius ?? 16).toFixed(1)}
    pub dialog_border_width: f32 = 1.0
    pub dialog_padding_desktop: f32 = ${(padLeft(shellPadding) ?? 20).toFixed(1)}
    pub dialog_gap: f32 = ${(mapped.shell.style.gap ?? 16).toFixed(1)}
    pub dialog_header_height: f32 = 26.0
    pub dialog_header_negative_margin: f32 = 4.0
    pub dialog_footer_height: f32 = 32.0
    pub dialog_browser_height_offset: f32 = 128.0
    pub browser_radius: f32 = ${(mapped.browser.style.borderRadius ?? 12).toFixed(1)}
    pub browser_border_width: f32 = ${(mapped.browser.style.borderWidth ?? 1).toFixed(1)}
    pub browser_padding: f32 = ${(mapped.browser.style.padding?.all ?? padLeft(mapped.browser.style.padding) ?? 12).toFixed(1)}
    pub checkbox_size: f32 = ${(mapped.checkbox.style.width ?? 16).toFixed(1)}
    pub checkbox_radius: f32 = ${(mapped.checkbox.style.borderRadius ?? 2).toFixed(1)}
    pub select_row_height: f32 = 30.75
    pub select_row_margin_bottom: f32 = 4.0
    pub source_row_height: f32 = 40.0
    pub source_row_gap: f32 = ${(mapped.sourceRow.style.gap ?? 8).toFixed(1)}
    pub source_row_pad_x: f32 = ${(padLeft(mapped.sourceRow.style.padding) ?? 8).toFixed(1)}
    pub source_row_pad_y: f32 = ${(padTop(mapped.sourceRow.style.padding) ?? 8).toFixed(1)}
    pub source_row_radius: f32 = ${(mapped.sourceRow.style.borderRadius ?? 8).toFixed(1)}
    pub source_checkbox_hit: f32 = 20.0
    pub source_chevron_hit: f32 = 24.0
    pub nested_indent: f32 = 36.0
    pub nested_border_width: f32 = 1.0
    pub nested_pad_left: f32 = 12.0
    pub item_row_gap: f32 = ${(mapped.itemContent.style.gap ?? 8).toFixed(1)}
    pub item_row_pad_x: f32 = ${(padLeft(mapped.itemRow.style.padding) ?? 8).toFixed(1)}
    pub item_row_pad_y: f32 = ${(padTop(mapped.itemRow.style.padding) ?? 6).toFixed(1)}
    pub item_row_radius: f32 = ${(mapped.itemRow.style.borderRadius ?? 6).toFixed(1)}
    pub item_row_height: f32 = 34.75
    pub version_badge_height: f32 = ${(mapped.itemBadge.style.height ?? 20).toFixed(1)}
    pub version_badge_radius: f32 = ${(mapped.itemBadge.style.borderRadius ?? 9999).toFixed(1)}
    pub version_badge_pad_x: f32 = ${(padLeft(mapped.itemBadge.style.padding) ?? 6).toFixed(1)}
    pub version_badge_border_width: f32 = ${(mapped.itemBadge.style.borderWidth ?? 1).toFixed(1)}
    pub version_badge_line_height: f32 = 16.25
    pub footer_button_height: f32 = 32.0
    pub select_trigger_height: f32 = ${(selectTrigger.style.height ?? 24).toFixed(1)}
    pub select_trigger_radius: f32 = ${(selectTrigger.style.borderRadius ?? 6).toFixed(1)}
    pub select_trigger_pad_left: f32 = ${(padLeft(selectTrigger.style.padding) ?? 8).toFixed(1)}
    pub select_trigger_pad_right: f32 = ${((selectTrigger.style.padding?.right ?? selectTrigger.style.padding?.x ?? selectTrigger.style.padding?.all) ?? 4).toFixed(1)}
    pub scope_trigger_width: f32 = 78.671875
    pub mode_trigger_width: f32 = 89.578125
    pub target_menu_width: f32 = ${(targetMenu.style.width ?? 176).toFixed(1)}
    pub menu_min_width: f32 = ${(selectContent.style.minWidth ?? 128).toFixed(1)}
    pub menu_item_min_height: f32 = ${(selectItem.style.minHeight ?? 28).toFixed(1)}
    pub menu_item_height: f32 = ${(8 + 14 * (selectTrigger.style.lineHeightEm ?? 1.625)).toFixed(2)}
    pub menu_item_line_height: f32 = ${(14 * (selectTrigger.style.lineHeightEm ?? 1.625)).toFixed(2)}
    pub menu_gap: f32 = 2.0
    pub menu_padding: f32 = 4.0
}

pub fn zcode_skills_import_spec() -> ZCodeSkillsImportSpec { ZCodeSkillsImportSpec {} }

${Object.entries(labels).filter(([key]) => key !== 'open' && key !== 'action').map(([key, value]) => bloodStringFn(`zcode_skills_import_${key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}_label`, value)).join('\n')}
${Object.entries(agents).map(([key, value]) => bloodStringFn(`zcode_skill_import_agent_${key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}_label`, value)).join('\n')}
`;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, source);
  return {
    spec: {
      dialogMaxWidth: mapped.dialog.style.maxWidth ?? 672,
      dialogRadius: mapped.dialog.style.borderRadius ?? 16,
      dialogPaddingDesktop: padLeft(shellPadding) ?? 20,
      unsupportedViewportHeight: mapped.dialog.unsupported,
      browserRadius: mapped.browser.style.borderRadius ?? 12,
      nestedIndent: 36,
      itemGap: mapped.itemContent.style.gap ?? 8,
      itemBadge: {
        height: mapped.itemBadge.style.height ?? 20,
        borderRadius: mapped.itemBadge.style.borderRadius ?? 9999,
        padding: { left: padLeft(mapped.itemBadge.style.padding) ?? 6, top: padTop(mapped.itemBadge.style.padding) ?? 2 },
        borderWidth: mapped.itemBadge.style.borderWidth ?? 1,
      },
      dialogHeaderHeight: 26,
      dialogFooterHeight: 32,
      sourceRowHeight: 40,
      itemRowHeight: 34.75,
      selectTrigger: {
        height: selectTrigger.style.height ?? 24,
        borderRadius: selectTrigger.style.borderRadius ?? 6,
        padding: selectTrigger.style.padding ?? null,
        gap: selectTrigger.style.gap ?? 6,
        lineHeightEm: selectTrigger.style.lineHeightEm ?? 1.625,
      },
      menuMinWidth: selectContent.style.minWidth ?? 128,
      menuItemMinHeight: selectItem.style.minHeight ?? 28,
      targetMenuWidth: targetMenu.style.width ?? 176,
    },
    labels,
    agents,
    agentSources,
    report,
    boundaries: [
      { feature: 'viewport-relative dialog height', source: { file: dialogPath, className: 'h-[min(84vh,640px)] max-h-[calc(100vh-2rem)]' }, reason: 'Blood spec stores the extracted ratio and cap but does not yet support CSS min()/calc() directly', impact: 'desktop adaptation evaluates the same numeric rule in layout code' },
      { feature: 'Radix select/dropdown internals', source: { file: dialogPath }, reason: 'pkg/ui has no direct Radix port', impact: 'target, mode, and scope controls use native popup ports with extracted geometry, item-aligned positioning, and actions. Select trigger widths are measurement-calibrated because Blood text intrinsic widths differ from Chromium; Radix typeahead, collision detection, and scroll buttons remain incomplete' },
      { feature: 'asynchronous scan progress', source: { file: servicePath }, reason: 'current Blood implementation scans synchronously on dialog open', impact: 'very large external skill trees can block input; bounded depth still applies' },
    ],
  };
}
