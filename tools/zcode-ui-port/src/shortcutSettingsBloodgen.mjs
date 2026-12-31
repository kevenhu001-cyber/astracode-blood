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

function mappedClass(classes, needle, report, source, label) {
  if (!classes.includes(needle)) {
    report.push({ source, reason: `required ${label} class missing: ${needle}`, impact: 'shortcut settings geometry cannot be generated faithfully' });
    return {};
  }
  const mapped = mapTailwindClasses(classes);
  for (const item of mapped.unsupported) {
    if (!item.startsWith('grid-cols-') && !item.startsWith('first:') && !item.startsWith('sm:') && !item.startsWith('order-') && !item.startsWith('compact-web:')) {
      report.push({ source, reason: `unsupported important Tailwind utility in shortcut settings: ${item}`, impact: 'desktop geometry may diverge' });
    }
  }
  return mapped.style;
}

function readLocaleString(localePath, key, report) {
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const doubleQuoted = new RegExp(`"${escaped}":\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(text);
  if (doubleQuoted) {
    try {
      return JSON.parse(`"${doubleQuoted[1]}"`);
    } catch {
      report.push({ source: localePath, reason: `locale string is not valid escaped JSON: ${key}`, impact: 'generated shortcut settings copy cannot be faithful' });
      return '';
    }
  }
  const singleQuoted = new RegExp(`"${escaped}":\\s*'((?:[^'\\\\]|\\\\.)*)'`).exec(text);
  if (singleQuoted) {
    return singleQuoted[1]
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\'/g, "'")
      .replace(/\\\\/g, '\\');
  }
  report.push({ source: localePath, reason: `locale string missing: ${key}`, impact: 'generated shortcut settings copy cannot be faithful' });
  return '';
}

function bloodString(value) {
  return JSON.stringify(value);
}

function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function propText(object, name, source) {
  for (const prop of object.properties) {
    if (!ts.isPropertyAssignment(prop) || prop.name.getText(source).replace(/^['"]|['"]$/g, '') !== name) continue;
    return prop.initializer;
  }
  return null;
}

function stringValue(node, source) {
  if (!node) return '';
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return node.getText(source).replace(/^['"]|['"]$/g, '');
}

function extractShortcutCommands(filePath, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let array = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'SHORTCUT_COMMANDS') {
      let initializer = node.initializer;
      while (initializer && (ts.isAsExpression(initializer) || ts.isSatisfiesExpression?.(initializer))) initializer = initializer.expression;
      if (initializer && ts.isArrayLiteralExpression(initializer)) array = initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!array) {
    report.push({ source: filePath, reason: 'SHORTCUT_COMMANDS array not found by TypeScript AST', impact: 'shortcut command table cannot be generated' });
    return [];
  }
  const commands = [];
  for (const element of array.elements) {
    if (!ts.isObjectLiteralExpression(element)) continue;
    const id = stringValue(propText(element, 'id', source), source);
    const channel = stringValue(propText(element, 'channel', source), source);
    const scopeNode = propText(element, 'scope', source);
    const scope = scopeNode ? stringValue(scopeNode, source) : 'global';
    const bindingsNode = propText(element, 'defaultBindings', source);
    const bindings = [];
    if (bindingsNode && ts.isArrayLiteralExpression(bindingsNode)) {
      for (const binding of bindingsNode.elements) bindings.push(stringValue(binding, source));
    }
    if (!id || !channel || bindings.length === 0) {
      report.push({ source: filePath, reason: `shortcut command entry incomplete: ${id || '<missing>'}`, impact: 'shortcut command table cannot be generated faithfully' });
      continue;
    }
    commands.push({ id, channel, scope, defaultBindings: bindings });
  }
  if (commands.length !== 26) report.push({ source: filePath, reason: `expected 26 upstream shortcut commands, extracted ${commands.length}`, impact: 'shortcut table extraction drifted from upstream' });
  return commands;
}

function adapterBoundaries(sectionPath, bindingPath) {
  return [
    {
      source: sourceLocation(bindingPath, 'order-3'),
      reason: 'upstream uses CSS order utilities to reflow the shortcut row on narrow mobile layouts while desktop uses source order at the sm breakpoint',
      currentHandling: 'the Blood desktop port implements the measured desktop four-column order directly and does not implement a mobile-width settings layout',
      impact: 'desktop geometry matches the ZCode desktop breakpoint; narrow mobile rearrangement is outside the native desktop runtime scope',
      futureSolution: 'if a small-width desktop or mobile native shell is added, extend the UI IR with breakpoint-specific ordering and regenerate the row layout',
    },
    {
      source: sourceLocation(bindingPath, 'onRecord'),
      reason: 'upstream recording uses DOM KeyboardEvent.code to preserve physical punctuation keys across keyboard layouts and IME composition states',
      currentHandling: 'Blood input events expose Unicode scalar keys and modifier state, not DOM key codes; recording normalizes letters and common named keys but cannot fully reproduce layout-independent punctuation capture',
      impact: 'letter/digit/named-key and common modifier shortcuts are real; shifted punctuation recording can differ from upstream on non-US layouts',
      futureSolution: 'extend the Blood native input ABI with physical key codes, then regenerate the recorder without changing the settings model',
    },
    {
      source: sourceLocation(bindingPath, 'recording?.preview'),
      reason: 'upstream recorder receives continuous DOM keydown events, including modifier-only pending states and IME composition noise that it can explicitly filter',
      currentHandling: 'the Blood adapter routes capture through a focused hidden native input-control overlay plus scoped native key registrations while capture is active because the UI toolkit has no DOM-style window capture listener; complete common key combinations are real, but pure Super/Win combinations, shifted-text edge cases, and live modifier-only preview clearing are not fully represented',
      impact: 'common Ctrl/Alt/Shift shortcuts record correctly; rare platform-specific modifier combinations and transitional preview cosmetics can differ',
      futureSolution: 'add wildcard/capture-phase key input and explicit modifier-state events to the Blood UI input layer, then replace the focused-control/scoped-key adapter',
    },
    {
      source: sourceLocation(bindingPath, 'formatShortcutBindingLabelParts'),
      reason: 'upstream formats modifiers and platform key semantics differently on macOS (symbol keycaps, Cmd/Ctrl separation, menu-reserved Cmd+M)',
      currentHandling: 'the current measured port uses the Linux/Windows Ctrl+Shift+Key presentation and physical-equivalence rules; macOS shares the same command table but has not yet received a separately measured native keyboard adaptation',
      impact: 'Linux geometry and behavior are validated; macOS shortcut glyph presentation and Ctrl-versus-Cmd edge semantics are not yet claimed as 1:1',
      futureSolution: 'add a macOS native input/menu pass and measure it on a real macOS runner before claiming cross-platform shortcut parity',
    },
    {
      source: sourceLocation(sectionPath, 'menuChannelUnavailable'),
      reason: 'upstream menu-channel bindings are also installed as native application menu accelerators',
      currentHandling: 'Astracode has no native menu bar yet; menu-channel commands are dispatched inside the Blood window with the same user-visible shortcut action where the command exists',
      impact: 'shortcut behavior is real inside the app, but OS menu presentation and macOS menu accelerator precedence are absent',
      futureSolution: 'implement native menu integration in the Blood desktop host and mirror the same effective binding table there',
    },
    {
      source: sourceLocation(sectionPath, 'toggleVoiceInput'),
      reason: 'some upstream commands depend on product capabilities not yet present in Astracode (voice input, onboarding/interface mode, browser history navigation, zoom, full side-pane view)',
      currentHandling: 'show the complete upstream command table but mark unsupported command execution as a reported boundary instead of pretending every action exists',
      impact: 'bindings can be edited persistently, while unsupported commands do not yet perform an action',
      futureSolution: 'implement the missing product capability and connect the already resolved command id to it',
    },
  ];
}

export function generateBloodShortcutSettings(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(zcodeRoot, '../../..');
  const sectionPath = path.join(rootDir, 'packages/ui/src/settings/ShortcutSettingsSection.tsx');
  const rowPath = path.join(rootDir, 'packages/ui/src/settings/ShortcutBindingRow.tsx');
  const searchPath = path.join(rootDir, 'packages/ui/src/settings/ShortcutSearchBar.tsx');
  const settingsInputPath = path.join(rootDir, 'packages/ui/src/settings/SettingsSearchInput.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const badgePath = path.join(rootDir, 'packages/ui/src/ControlShortcutBadge.tsx');
  const kbdPath = path.join(rootDir, 'packages/ui/src/components/ui/kbd.tsx');
  const commandPath = path.join(rootDir, 'packages/shared/src/shortcutCommands.ts');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const section = parseTsxFile(sectionPath).components.find((item) => item.name === 'ShortcutSettingsSection');
  const rowComponent = parseTsxFile(rowPath).components.find((item) => item.name === 'ShortcutBindingRow');
  const searchComponent = parseTsxFile(searchPath).components.find((item) => item.name === 'ShortcutSearchBar');
  const settingsInput = parseTsxFile(settingsInputPath).components.find((item) => item.name === 'SettingsSearchInput');
  const inputParsed = parseTsxFile(inputPath);
  const buttonParsed = parseTsxFile(buttonPath);
  const badgeComponent = parseTsxFile(badgePath).components.find((item) => item.name === 'ControlShortcutBadge');
  const kbdParsed = parseTsxFile(kbdPath);
  const kbdComponent = kbdParsed.components.find((item) => item.name === 'Kbd');
  const kbdGroupComponent = kbdParsed.components.find((item) => item.name === 'KbdGroup');

  const rootStyle = mappedClass(classOf(section?.root), 'min-w-0 space-y-6', report, sectionPath, 'section root');
  const tableNode = findNode(section?.root, (_node, cls) => cls.includes('min-w-0 rounded-xl border border-card-border'));
  const tableStyle = mappedClass(classOf(tableNode), 'min-w-0 rounded-xl border border-card-border', report, sectionPath, 'table');
  const headerNode = tableNode?.children?.find((node) => node.tag === 'div' && classOf(node).includes('rounded-t-xl bg-surface'));
  const headerStyle = mappedClass(classOf(headerNode), 'rounded-t-xl bg-surface', report, sectionPath, 'table header');
  const emptyNode = findNode(section?.root, (_node, cls) => cls.includes('px-4 py-8 text-center'));
  const emptyStyle = mappedClass(classOf(emptyNode), 'px-4 py-8 text-center', report, sectionPath, 'empty state');
  const searchBarStyle = mappedClass(classOf(searchComponent?.root), 'flex min-w-0 flex-wrap items-center gap-3', report, searchPath, 'search bar');

  const rowStyle = mappedClass(classOf(rowComponent?.root), 'border-t border-border px-4 py-3', report, rowPath, 'shortcut row');
  const bindingColumnNode = findNode(rowComponent?.root, (_node, cls) => cls.includes('flex-col items-start gap-1.5'));
  const bindingColumnStyle = mappedClass(classOf(bindingColumnNode), 'gap-1.5', report, rowPath, 'binding column');
  const scopeNode = findNode(rowComponent?.root, (_node, cls) => cls.includes('text-ui-sm text-foreground-subtle'));
  const scopeStyle = mappedClass(classOf(scopeNode), 'text-ui-sm text-foreground-subtle', report, rowPath, 'scope column');

  const settingsInputUse = findNode(searchComponent?.root, (node) => node.tag === 'SettingsSearchInput');
  const containerClassProp = settingsInputUse?.props?.find((prop) => prop.name === 'containerClassName');
  const containerClasses = containerClassProp?.value ?? '';
  const containerMapped = mapTailwindClasses(containerClasses);
  const containerStyle = containerMapped.style;
  for (const item of containerMapped.unsupported) {
    if (item !== 'sm:ml-auto') report.push({ source: searchPath, reason: `unsupported important Tailwind utility in shortcut search container: ${item}`, impact: 'desktop search geometry may diverge' });
  }
  const inputNode = findNode(settingsInput?.root, (node) => node.tag === 'Input');
  const inputClassProp = inputNode?.props?.find((prop) => prop.name === 'className');
  const inputStaticClasses = (inputClassProp?.staticClasses ?? []).join(' ');
  const inputCustom = mapTailwindClasses(inputStaticClasses).style;
  const trailingOnlyClasses = inputClassProp?.conditionalClasses?.find((item) => item.condition.includes('canClear || trailingAction'))?.whenTrue.join(' ') ?? '';
  const trailingWithClearClasses = inputClassProp?.conditionalClasses?.find((item) => item.condition.includes('canClear && trailingAction'))?.whenTrue.join(' ') ?? '';
  const trailingOnly = mapTailwindClasses(trailingOnlyClasses).style;
  const trailingWithClear = mapTailwindClasses(trailingWithClearClasses).style;
  const searchIconNode = findNode(settingsInput?.root, (node) => node.tag === 'Search');
  const searchIconStyle = mapTailwindClasses(classOf(searchIconNode)).style;
  const actionContainerNode = findNode(settingsInput?.root, (node, cls) => node.tag === 'div' && cls.includes('absolute right-1 top-1/2'));
  const actionContainerStyle = mapTailwindClasses(classOf(actionContainerNode)).style;
  const inputLgClasses = inputParsed.cvaDefinitions.find((item) => item.name === 'inputVariants')?.variants?.find((item) => item.group === 'size')?.values?.lg ?? '';
  if (!inputLgClasses) report.push({ source: inputPath, reason: 'input lg variant missing', impact: 'shortcut search input geometry cannot be generated faithfully' });
  const inputLg = mapTailwindClasses(inputLgClasses).style;
  const defaultButtonClasses = buttonParsed.cvaDefinitions.find((item) => item.name === 'buttonVariants')?.variants?.find((item) => item.group === 'size')?.values?.default ?? '';
  const iconSmButtonClasses = buttonParsed.cvaDefinitions.find((item) => item.name === 'buttonVariants')?.variants?.find((item) => item.group === 'size')?.values?.['icon-sm'] ?? '';
  if (!defaultButtonClasses || !iconSmButtonClasses) report.push({ source: buttonPath, reason: 'required button size variant missing', impact: 'shortcut button geometry cannot be generated faithfully' });
  const buttonDefault = mapTailwindClasses(defaultButtonClasses).style;
  const buttonIconSm = mapTailwindClasses(iconSmButtonClasses).style;
  const badgeStyle = mappedClass(classOf(badgeComponent?.root), 'rounded-md h-4', report, badgePath, 'kbd badge');
  const kbdStyle = mapTailwindClasses(classOf(kbdComponent?.root)).style;
  const kbdGroupStyle = mapTailwindClasses(classOf(kbdGroupComponent?.root)).style;
  const bindingButtonNode = findNode(rowComponent?.root, (_node, cls) => cls.includes('rounded-lg px-0 py-1'));
  const bindingButtonStyle = mapTailwindClasses(classOf(bindingButtonNode)).style;
  const rowClasses = classOf(rowComponent?.root);
  const gridWidths = /sm:grid-cols-\[[^\]]*?_([0-9]+)px_([0-9]+)px\]/.exec(rowClasses);
  const resetIconNode = findNode(section?.root, (node) => node.tag === 'RotateCcw');
  const resetIconStyle = mapTailwindClasses(classOf(resetIconNode)).style;
  const actionIconNode = findNode(rowComponent?.root, (node) => node.tag === 'Pencil');
  const actionIconStyle = mapTailwindClasses(classOf(actionIconNode)).style;

  const commands = extractShortcutCommands(commandPath, report);
  const labels = {
    title: readLocaleString(localePath, 'settings.shortcuts.title', report),
    searchPlaceholder: readLocaleString(localePath, 'settings.shortcuts.searchPlaceholder', report),
    keySearchPlaceholder: readLocaleString(localePath, 'settings.shortcuts.keySearchPlaceholder', report),
    resetAll: readLocaleString(localePath, 'settings.shortcuts.resetAll', report),
    columnCommand: readLocaleString(localePath, 'settings.shortcuts.columnHeaderCommand', report),
    columnBinding: readLocaleString(localePath, 'settings.shortcuts.columnHeaderBinding', report),
    columnScope: readLocaleString(localePath, 'settings.shortcuts.columnHeaderScope', report),
    columnActions: readLocaleString(localePath, 'settings.shortcuts.columnHeaderActions', report),
    global: readLocaleString(localePath, 'settings.shortcuts.scopeGlobal', report),
    composer: readLocaleString(localePath, 'settings.shortcuts.scopeComposer', report),
    unassigned: readLocaleString(localePath, 'settings.shortcuts.notSet', report),
    recording: readLocaleString(localePath, 'settings.shortcuts.recording', report),
    recordingHint: readLocaleString(localePath, 'settings.shortcuts.recordingHint', report),
    searchEmpty: readLocaleString(localePath, 'settings.shortcuts.searchEmpty', report),
    keySearchEmpty: readLocaleString(localePath, 'settings.shortcuts.keySearchEmpty', report),
    reserved: readLocaleString(localePath, 'settings.shortcuts.conflictReserved', report),
    conflictOccupied: readLocaleString(localePath, 'settings.shortcuts.conflictOccupied', report),
    invalidNoModifier: readLocaleString(localePath, 'settings.shortcuts.invalidNoModifier', report),
    invalidKey: readLocaleString(localePath, 'settings.shortcuts.invalidKey', report),
    stealConfirm: readLocaleString(localePath, 'settings.shortcuts.stealConfirm', report),
    duplicate: readLocaleString(localePath, 'settings.shortcuts.duplicateBinding', report),
    saveFailed: readLocaleString(localePath, 'settings.shortcuts.saveFailed', report),
    clearConflict: readLocaleString(localePath, 'settings.shortcuts.clearConflict', report),
    resetConfirmTitle: readLocaleString(localePath, 'settings.shortcuts.resetAllConfirmTitle', report),
    resetConfirmDescription: readLocaleString(localePath, 'settings.shortcuts.resetAllConfirmDescription', report),
    commonCancel: readLocaleString(localePath, 'common.cancel', report),
    commonConfirm: readLocaleString(localePath, 'common.confirm', report),
  };
  for (const command of commands) command.label = readLocaleString(localePath, `settings.shortcuts.command.${command.id}`, report);

  const spec = {
    sectionGap: rootStyle.childGapY ?? 24,
    searchGap: searchBarStyle.gap ?? 12,
    searchWidth: containerStyle.states?.sm?.width ?? (typeof containerStyle.width === 'number' ? containerStyle.width : 256),
    searchHeight: inputCustom.height ?? 36,
    searchRadius: inputCustom.borderRadius ?? 12,
    searchPadX: inputLg.padding?.x ?? 12,
    searchPadY: inputLg.padding?.y ?? 6,
    searchIconLeft: searchIconStyle.left ?? 12,
    searchIconSize: searchIconStyle.width ?? 16,
    searchTextPadLeft: inputCustom.padding?.left ?? 36,
    searchTrailingPad: trailingOnly.padding?.right ?? 36,
    searchTrailingWithClearPad: trailingWithClear.padding?.right ?? 64,
    searchActionRight: actionContainerStyle.right ?? 4,
    searchFont: 14,
    resetHeight: buttonDefault.height ?? 28,
    resetPadX: buttonDefault.padding?.x ?? 8,
    resetGap: buttonDefault.gap ?? 4,
    resetRadius: buttonDefault.borderRadius ?? 6,
    resetIcon: resetIconStyle.width ?? 14,
    tableRadius: tableStyle.borderRadius ?? 12,
    tableBorderWidth: tableStyle.borderWidth ?? 1,
    headerPadX: headerStyle.padding?.x ?? 16,
    headerPadY: headerStyle.padding?.y ?? 12,
    headerFont: 12,
    headerLineHeight: 18,
    rowPadX: rowStyle.padding?.x ?? 16,
    rowPadY: rowStyle.padding?.y ?? 12,
    rowBorderWidth: 1,
    rowFont: 14,
    rowLineHeight: 21,
    rowGapY: rowStyle.gapY ?? 8,
    bindingGap: bindingColumnStyle.gap ?? 6,
    bindingPartGap: kbdGroupStyle.gap ?? 4,
    bindingPadY: bindingButtonStyle.padding?.y ?? 4,
    bindingButtonRadius: bindingButtonStyle.borderRadius ?? 8,
    scopeWidth: gridWidths ? Number(gridWidths[1]) : 80,
    actionsWidth: gridWidths ? Number(gridWidths[2]) : 40,
    scopeFont: 12,
    scopeLineHeight: 18,
    kbdHeight: badgeStyle.height ?? 16,
    kbdMinWidth: kbdStyle.minWidth ?? 16,
    kbdPadX: badgeStyle.padding?.x ?? 6,
    kbdRadius: badgeStyle.borderRadius ?? 6,
    kbdFont: 10,
    kbdLineHeight: 15,
    iconButtonSize: buttonIconSm.width ?? buttonIconSm.height ?? 24,
    actionIconSize: actionIconStyle.width ?? 14,
    emptyPadX: emptyStyle.padding?.x ?? 16,
    emptyPadY: emptyStyle.padding?.y ?? 32,
    emptyFont: 12,
    commandCount: commands.length,
  };

  return { spec, labels, commands, report, boundaries: adapterBoundaries(sectionPath, rowPath) };
}

function commandBlood(command, index) {
  const [binding1 = '', binding2 = ''] = command.defaultBindings;
  return `    if index == ${index}u64 { return ZCodeShortcutCommandSpec { id: ${bloodString(command.id)}, label: ${bloodString(command.label ?? '')}, channel: ${bloodString(command.channel)}, scope: ${bloodString(command.scope)}, binding1: ${bloodString(binding1)}, binding2: ${bloodString(binding2)} } }`;
}

export function writeGeneratedShortcutSettings(zcodeRoot, desktopOut, coreOut, upstream = {}) {
  const generated = generateBloodShortcutSettings(zcodeRoot, upstream);
  const specFields = Object.entries(generated.spec).map(([key, value]) => {
    const snake = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
    return `    pub ${snake}: f32 = ${Number(value).toFixed(1)}`;
  }).join('\n');
  const desktop = `// Generated from ZCode shortcut settings source. Do not edit manually.
namespace desktop

pub struct ZCodeShortcutsSettingsSpec {
${specFields}
}

pub fn zcode_shortcuts_settings_spec() -> ZCodeShortcutsSettingsSpec {
    ZCodeShortcutsSettingsSpec {}
}

pub fn zcode_shortcuts_title_label() -> str { ${bloodString(generated.labels.title)} }
pub fn zcode_shortcuts_search_placeholder_label() -> str { ${bloodString(generated.labels.searchPlaceholder)} }
pub fn zcode_shortcuts_key_search_placeholder_label() -> str { ${bloodString(generated.labels.keySearchPlaceholder)} }
pub fn zcode_shortcuts_reset_all_label() -> str { ${bloodString(generated.labels.resetAll)} }
pub fn zcode_shortcuts_column_command_label() -> str { ${bloodString(generated.labels.columnCommand)} }
pub fn zcode_shortcuts_column_binding_label() -> str { ${bloodString(generated.labels.columnBinding)} }
pub fn zcode_shortcuts_column_scope_label() -> str { ${bloodString(generated.labels.columnScope)} }
pub fn zcode_shortcuts_column_actions_label() -> str { ${bloodString(generated.labels.columnActions)} }
pub fn zcode_shortcuts_scope_global_label() -> str { ${bloodString(generated.labels.global)} }
pub fn zcode_shortcuts_scope_composer_label() -> str { ${bloodString(generated.labels.composer)} }
pub fn zcode_shortcuts_unassigned_label() -> str { ${bloodString(generated.labels.unassigned)} }
pub fn zcode_shortcuts_recording_label() -> str { ${bloodString(generated.labels.recording)} }
pub fn zcode_shortcuts_recording_hint_label() -> str { ${bloodString(generated.labels.recordingHint)} }
pub fn zcode_shortcuts_search_empty_label() -> str { ${bloodString(generated.labels.searchEmpty)} }
pub fn zcode_shortcuts_key_search_empty_label() -> str { ${bloodString(generated.labels.keySearchEmpty)} }
pub fn zcode_shortcuts_reserved_label() -> str { ${bloodString(generated.labels.reserved)} }
pub fn zcode_shortcuts_conflict_occupied_label() -> str { ${bloodString(generated.labels.conflictOccupied)} }
pub fn zcode_shortcuts_invalid_no_modifier_label() -> str { ${bloodString(generated.labels.invalidNoModifier)} }
pub fn zcode_shortcuts_invalid_key_label() -> str { ${bloodString(generated.labels.invalidKey)} }
pub fn zcode_shortcuts_steal_confirm_label() -> str { ${bloodString(generated.labels.stealConfirm)} }
pub fn zcode_shortcuts_duplicate_label() -> str { ${bloodString(generated.labels.duplicate)} }
pub fn zcode_shortcuts_save_failed_label() -> str { ${bloodString(generated.labels.saveFailed)} }
pub fn zcode_shortcuts_clear_conflict_label() -> str { ${bloodString(generated.labels.clearConflict)} }
pub fn zcode_shortcuts_reset_confirm_title_label() -> str { ${bloodString(generated.labels.resetConfirmTitle)} }
pub fn zcode_shortcuts_reset_confirm_description_label() -> str { ${bloodString(generated.labels.resetConfirmDescription)} }
pub fn zcode_shortcuts_cancel_label() -> str { ${bloodString(generated.labels.commonCancel)} }
pub fn zcode_shortcuts_confirm_label() -> str { ${bloodString(generated.labels.commonConfirm)} }
`;
  fs.writeFileSync(desktopOut, desktop);

  const commandLines = generated.commands.map(commandBlood).join('\n');
  const core = `// Generated from ZCode packages/shared/src/shortcutCommands.ts and locale strings. Do not edit manually.
namespace core

pub struct ZCodeShortcutCommandSpec {
    pub id: str = ""
    pub label: str = ""
    pub channel: str = ""
    pub scope: str = ""
    pub binding1: str = ""
    pub binding2: str = ""
}

pub fn zcode_shortcut_command_count() -> u64 {
    ${generated.commands.length}u64
}

pub fn zcode_shortcut_command(index: u64) -> ZCodeShortcutCommandSpec {
${commandLines}
    ZCodeShortcutCommandSpec {}
}
`;
  fs.writeFileSync(coreOut, core);
  return generated;
}
