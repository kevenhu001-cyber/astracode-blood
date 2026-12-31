import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createTsxSource, parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function classOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  const conditional = prop?.conditionalClasses?.flatMap((c) => c.whenTrue.concat(c.whenFalse)) ?? [];
  return [prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '', ...conditional].filter(Boolean).join(' ');
}

function walk(node, visit) {
  if (!node) return;
  if (node.type === 'element') visit(node);
  for (const prop of node.props ?? []) if (prop.jsx) walk(prop.jsx, visit);
  for (const child of node.children ?? []) walk(child, visit);
  if (node.whenTrue) walk(node.whenTrue.child ?? node.whenTrue, visit);
  if (node.whenFalse) walk(node.whenFalse.child ?? node.whenFalse, visit);
  if (node.item) walk(node.item, visit);
  if (node.child) walk(node.child, visit);
}


function staticProp(node, name) {
  const prop = node?.props?.find((item) => item.name === name);
  return prop?.kind === 'static-string' ? prop.value : null;
}

function findNode(root, predicate) {
  let found = null;
  walk(root, (node) => {
    if (!found && predicate(node, classOf(node))) found = node;
  });
  return found;
}

function findInComponents(parsed, predicate) {
  for (const component of parsed.components) {
    const found = findNode(component.root, predicate);
    if (found) return found;
  }
  return null;
}

function componentRoot(parsed, name) {
  return parsed.components.find((component) => component.name === name)?.root ?? null;
}

function mapped(node, needle, report, source) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'hooks settings geometry cannot be generated faithfully' });
    return {};
  }
  return mapTailwindClasses(cls).style;
}

function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number') report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' ? value : 0;
}

function fontTokenSize(style, report, source) {
  const token = style?.fontSizeToken;
  if (token === 'text-ui-xl') return 18;
  if (token === 'text-ui-lg') return 16;
  if (token === 'text-ui-base') return 14;
  if (token === 'text-ui-sm') return 12;
  if (token === 'text-ui-xs') return 10;
  if (typeof style?.fontSize === 'number') return style.fontSize;
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'hooks typography cannot be generated faithfully' });
  return 0;
}

function readLocaleString(localePath, key, report) {
  if (!fs.existsSync(localePath)) {
    report.push({ source: localePath, reason: 'locale file missing', impact: 'hooks copy cannot be generated faithfully' });
    return '';
  }
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`["']${escaped}["']\\s*:\\s*([\"'])(.*?)\\1`, 's');
  const match = text.match(pattern);
  if (!match) {
    report.push({ source: localePath, reason: `required locale string missing: ${key}`, impact: 'falling back would hide a conversion failure' });
    return '';
  }
  return match[2];
}

function bloodFloat(value) {
  const text = Number(value).toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return text.includes('.') ? text : `${text}.0`;
}

function bloodString(value) {
  return JSON.stringify(value).replace(/\$\{/g, '$${');
}

function sourceText(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
}

function extractHookEvents(filePath, report) {
  if (!fs.existsSync(filePath)) return [];
  const source = createTsxSource(filePath);
  let values = [];
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'HOOK_EVENTS' && node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
      values = node.initializer.elements.filter(ts.isStringLiteral).map((item) => item.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (values.length === 0) report.push({ source: filePath, reason: 'HOOK_EVENTS array missing', impact: 'hook event choices cannot be generated faithfully' });
  return values;
}

function extractFormSemantics(formPath, sectionPath, listPath, report) {
  const form = sourceText(formPath);
  const section = sourceText(sectionPath);
  const list = sourceText(listPath);
  const semantics = {
    processUsesArgs: form.includes('type === "process"') && form.includes('args: args'),
    commandUsesShellAndAsync: form.includes('async: asyncCommand') && form.includes('shell: shell.trim()'),
    hasAdvancedCustomJson: form.includes('settings.hooks.customJson') && form.includes('JSON.parse'),
    saveRequiresCommandAndValidCustomJson: form.includes('command.trim() && customJsonValid'),
    defaultEventPreToolUse: form.includes('hook?.event ?? "PreToolUse"'),
    defaultTypeProcess: form.includes('hook?.type ?? "process"'),
    defaultTimeout60: form.includes('hook?.timeout ?? 60'),
    deleteUsesConfirmDialog: section.includes('settings.hooks.deleteDescription') && section.includes('confirmDialog'),
    searchIncludesEventTypeMatcherCommandArgsLocation: ['hook.event', 'hook.type', 'hook.matcher', 'hook.command', 'hook.location?.directoryPath'].every((needle) => section.includes(needle)) && section.includes('...(hook.args ?? [])'),
    groupsInstalledThenPluginsThenLegacy: (() => { const body = list.slice(list.indexOf('export function groupHookSections')); return body.indexOf('kind: "installed"') >= 0 && body.indexOf('kind: "plugin"') > body.indexOf('kind: "installed"') && body.indexOf('kind: "legacy"') > body.indexOf('kind: "plugin"'); })(),
    pluginGroupsSorted: list.includes('.sort(([left], [right]) => left.localeCompare(right))'),
    rowsUseAnchorFallback: list.includes('<Anchor className="size-4" />'),
    configuredRowsToggle: list.includes('onCheckedChange={(value) => void onToggle(hook, value)}'),
    compatibilityRowsImport: list.includes('onClick={() => void onImport(hook)}'),
  };
  for (const [key, value] of Object.entries(semantics)) {
    if (!value) report.push({ source: key.startsWith('groups') || key.startsWith('plugin') || key.startsWith('rows') || key.startsWith('configured') || key.startsWith('compatibility') ? listPath : key.startsWith('search') || key.startsWith('delete') ? sectionPath : formPath, reason: `hook semantics changed or missing: ${key}`, impact: 'Blood hooks adapter requires review rather than silent approximation' });
  }
  return semantics;
}

function cvaDefinition(filePath, cvaName, report) {
  const parsed = parseTsxFile(filePath);
  const definition = parsed.cvaDefinitions.find((item) => item.name === cvaName);
  if (!definition) report.push({ source: filePath, reason: `required cva definition missing: ${cvaName}`, impact: 'hooks control geometry cannot be generated faithfully' });
  return definition;
}

function cvaVariant(filePath, cvaName, group, value, report) {
  const definition = cvaDefinition(filePath, cvaName, report);
  const classes = definition?.variants.find((item) => item.group === group)?.values?.[value];
  if (!classes) {
    report.push({ source: filePath, reason: `required cva variant missing: ${cvaName}.${group}.${value}`, impact: 'hooks control geometry cannot be generated faithfully' });
    return '';
  }
  return classes;
}

function cvaWithBase(filePath, cvaName, group, value, report) {
  const definition = cvaDefinition(filePath, cvaName, report);
  return `${definition?.base ?? ''} ${cvaVariant(filePath, cvaName, group, value, report)}`;
}

function jsxElementClass(filePath, tagName) {
  if (!fs.existsSync(filePath)) return '';
  const source = createTsxSource(filePath);
  let found = '';
  const visit = (node) => {
    if (found) return;
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(source) === tagName) {
      const attr = node.attributes.properties.find((item) => ts.isJsxAttribute(item) && item.name.getText(source) === 'className');
      if (attr && ts.isJsxAttribute(attr) && attr.initializer && ts.isStringLiteral(attr.initializer)) found = attr.initializer.text;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function adapterBoundaries(sectionPath, formPath) {
  return [
    {
      source: { file: sectionPath, line: 0, excerpt: 'WorkspaceHookTrustNotice' },
      reason: 'ZCode workspace hook trust uses digest review, script binding, runtime review state, and per-hook trust actions',
      currentHandling: 'Astracode currently exposes only whole-workspace hook trust from its existing core model',
      impact: 'per-hook review state, script-unavailable/script-unbound notices, and digest invalidation are not yet projected',
      futureSolution: 'implement workspace hook bundle digests and per-hook review state in Astracode core before regenerating the complete trust UI',
    },
    {
      source: { file: sectionPath, line: 0, excerpt: 'compatibilityHooks' },
      reason: 'ZCode can import legacy external hook formats into its canonical config',
      currentHandling: 'Astracode discovers its existing user/project/plugin hook files but does not yet classify external legacy hooks as importable rows',
      impact: 'Legacy sections and one-click import can be absent even when upstream would show them',
      futureSolution: 'implement legacy hook discovery and canonical import in core',
    },
    {
      source: { file: sectionPath, line: 0, excerpt: 'installedHooks' },
      reason: 'ZCode edits individual hook entries even when a source file or plugin contributes multiple hook groups',
      currentHandling: 'Blood safely discovers and executes multi-hook files, but the desktop form/toggle/delete actions are intentionally read-only for those files',
      impact: 'users cannot yet edit individual entries inside multi-hook files from the GUI',
      futureSolution: 'implement stable per-entry source spanning and rewrite only the selected hook object before enabling multi-hook editing',
    },
    {
      source: { file: formPath, line: 0, excerpt: 'HOOK_EVENTS' },
      reason: 'The upstream form exposes SessionStart, UserPromptSubmit, PreToolUse, PermissionRequest, PostToolUse, PostToolUseFailure, and Stop',
      currentHandling: 'Blood persists and edits all seven events, but runtime matching still omits PermissionRequest and Stop',
      impact: 'users can configure two upstream events whose hooks are not yet invoked by the agent runtime',
      futureSolution: 'wire PermissionRequest into the permission channel decision path and Stop into agent completion lifecycle before claiming runtime parity',
    },
    {
      source: { file: formPath, line: 0, excerpt: 'SelectContent' },
      reason: 'ZCode event and runner controls open Select dropdowns with keyboard/typeahead semantics and only process/command runner options',
      currentHandling: 'Blood now uses generated-geometry, item-aligned Select dropdowns for event and runner with pointer selection, keyboard reopen/navigation/acceptance, typeahead, Escape and outside dismissal; the runner menu exposes only upstream process/command options while existing http hooks remain editable as a deliberate compatibility extension',
      impact: 'the core Select interaction now matches upstream; remaining differences are limited to full Radix collision/scroll/typeahead-reset details and http compatibility behavior outside the upstream runner option set',
      futureSolution: 'implement complete Radix collision/scroll anchoring and exact typeahead timeout semantics in the shared native popover layer, while retaining http only as an explicit compatibility extension',
    },
    {
      source: { file: formPath, line: 0, excerpt: 'customJson' },
      reason: 'ZCode hook declarations support custom JSON fields, process argv arrays, shell selection, async command execution, and status messages',
      currentHandling: 'Blood now persists custom fields, argv arrays, shell selection, shell=true, environment entries, timeout units, and status messages; process hooks spawn exact argv with JSON stdin through a POSIX env launcher on Linux/macOS, while Windows process launching and full command async lifecycle semantics remain unresolved',
      impact: 'exact upstream async process supervision/cancellation, Windows process launching, and runtime surfacing of statusMessage remain incomplete',
      futureSolution: 'implement supervised asynchronous hook processes, platform-native argv/environment launch, and surface statusMessage in the agent runtime before claiming full execution parity',
    },
    {
      source: { file: formPath, line: 0, excerpt: 'onSave / workspace hook config' },
      reason: 'ZCode writes canonical hooks into .zcode/config.json under hooks.events with root enabled/timeoutMs/maxOutputBytes semantics, while treating direct hooks-keyed files as read-only legacy compatibility input',
      currentHandling: 'Astracode intentionally continues using its existing per-hook legacy JSON files keyed directly under hooks so the migrated Astracode runtime remains real and editable, but it does not yet provide the canonical ZCode storage adapter or migration path',
      impact: 'ZCode canonical config interoperability, root enabled/default timeout/maxOutputBytes semantics, and upstream legacy-import classification are not yet available even though the UI and Astracode hook execution are functional',
      futureSolution: 'implement a canonical .astra/.zcode-compatible hooks.events storage adapter, root runtime defaults, atomic multi-entry writes, and legacy import migration before claiming storage parity',
    },
    {
      source: { file: formPath, line: 0, excerpt: 'timeout / timeoutMs' },
      reason: 'ZCode resolves hook timeoutMs exactly and stores process timeout as milliseconds',
      currentHandling: 'Astracode currently normalizes timeout storage/execution through integer seconds, rounding timeoutMs up and rewriting process timeoutMs in whole-second units',
      impact: 'pre-existing sub-second or non-whole-second process hook timeouts are not preserved exactly',
      futureSolution: 'carry timeout milliseconds through the core/runtime model and reserve integer seconds only for the upstream form control',
    },
  ];
}

export function generateBloodHooks(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.dirname(zcodeRoot);
  const sectionPath = path.join(rootDir, 'packages/ui/src/settings/HooksSection.tsx');
  const listPath = path.join(rootDir, 'packages/ui/src/settings/HooksList.tsx');
  const formPath = path.join(rootDir, 'packages/ui/src/settings/HookForm.tsx');
  const emptyPath = path.join(rootDir, 'packages/ui/src/settings/PluginInstallEmptyState.tsx');
  const headerActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceHeaderActions.tsx');
  const textareaPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormTextarea.tsx');
  const actionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormActions.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const labelPath = path.join(rootDir, 'packages/ui/src/components/ui/label.tsx');
  const selectPath = path.join(rootDir, 'packages/ui/src/components/ui/select.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];

  const sectionParsed = parseTsxFile(sectionPath);
  const listParsed = parseTsxFile(listPath);
  const formParsed = parseTsxFile(formPath);
  const emptyParsed = parseTsxFile(emptyPath);
  const headerActionsParsed = parseTsxFile(headerActionsPath);
  const textareaParsed = parseTsxFile(textareaPath);
  const actionsParsed = parseTsxFile(actionsPath);

  const sectionRoot = componentRoot(sectionParsed, 'HooksSection');
  const listRoot = componentRoot(listParsed, 'HooksList');
  const frameRoot = componentRoot(listParsed, 'HookItemFrame');
  const formRoot = componentRoot(formParsed, 'HookForm');
  const fieldRoot = componentRoot(formParsed, 'Field');
  const emptyRoot = componentRoot(emptyParsed, 'PluginInstallEmptyState');
  const headerActionsRoot = componentRoot(headerActionsParsed, 'SettingsResourceHeaderActions');
  const actionsRoot = componentRoot(actionsParsed, 'SettingsFormActions');

  const rootMapped = mapped(sectionRoot, 'space-y-6', report, sectionPath);
  const controlsNode = findNode(sectionRoot, (_node, cls) => cls.includes('flex min-w-0 flex-wrap items-center gap-3'));
  const controlsMapped = mapped(controlsNode, 'gap-3', report, sectionPath);
  const listRootMapped = mapped(listRoot, 'space-y-6', report, listPath);
  const sectionGroupNode = findInComponents(listParsed, (node, cls) => node.tag === 'section' && cls.includes('space-y-4'));
  const sectionGroupMapped = mapped(sectionGroupNode, 'space-y-4', report, listPath);
  const headerNode = findInComponents(listParsed, (node, cls) => node.tag === 'h3' && cls.includes('h-7'));
  const headerMapped = mapped(headerNode, 'h-7', report, listPath);
  const listNode = findInComponents(listParsed, (_node, cls) => cls.includes('overflow-hidden rounded-xl bg-surface'));
  const listMapped = mapped(listNode, 'rounded-xl', report, listPath);
  const separatorNode = findInComponents(listParsed, (_node, cls) => cls.includes('h-px bg-border/50'));
  const separatorMapped = mapped(separatorNode, 'h-px', report, listPath);
  const rowMapped = mapped(frameRoot, 'grid-cols-[auto_minmax(0,1fr)]', report, listPath);
  const iconBoxNode = findNode(frameRoot, (_node, cls) => cls.includes('flex size-9 shrink-0'));
  const iconBoxMapped = mapped(iconBoxNode, 'size-9', report, listPath);
  const anchorNode = findInComponents(listParsed, (node) => node.tag === 'Anchor');
  const anchorMapped = classOf(anchorNode) ? mapTailwindClasses(classOf(anchorNode)).style : {};
  const titleNode = findInComponents(listParsed, (_node, cls) => cls.includes('truncate text-ui-base font-medium text-foreground'));
  const titleMapped = mapped(titleNode, 'text-ui-base', report, listPath);
  const commandNode = findInComponents(listParsed, (_node, cls) => cls.includes('mt-1 truncate font-mono text-ui-sm'));
  const commandMapped = mapped(commandNode, 'mt-1', report, listPath);
  const actionsNode = findNode(frameRoot, (_node, cls) => cls.includes('col-start-2 flex shrink-0'));
  const rowActionsMapped = mapped(actionsNode, 'gap-2', report, listPath);
  const headerActionsMapped = mapped(headerActionsRoot, 'gap-2', report, headerActionsPath);

  const emptyContainerClasses = emptyParsed.constDeclarations?.CONTAINER_CLASS_NAME ?? '';
  const emptyMapped = emptyRoot ? mapTailwindClasses(`${classOf(emptyRoot)} ${emptyContainerClasses}`).style : {};
  const emptyTextNode = findNode(emptyRoot, (_node, cls) => cls.includes('space-y-1'));
  const emptyTextMapped = emptyTextNode ? mapTailwindClasses(classOf(emptyTextNode)).style : {};
  const emptyActionsNode = findNode(emptyRoot, (_node, cls) => cls.includes('flex flex-wrap items-center justify-center gap-2'));
  const emptyActionsMapped = emptyActionsNode ? mapTailwindClasses(classOf(emptyActionsNode)).style : {};

  const formRootMapped = mapped(formRoot, 'space-y-4', report, formPath);
  const formHeaderNode = findNode(formRoot, (_node, cls) => cls.includes('space-y-1'));
  const formHeaderMapped = formHeaderNode ? mapTailwindClasses(classOf(formHeaderNode)).style : {};
  const formTitleNode = findNode(formRoot, (node, cls) => node.tag === 'h3' && cls.includes('text-ui-xl'));
  const formTitleMapped = mapped(formTitleNode, 'text-ui-xl', report, formPath);
  const panelNode = findNode(formRoot, (_node, cls) => cls.includes('space-y-3 rounded-xl border border-border p-4'));
  const panelMapped = mapped(panelNode, 'p-4', report, formPath);
  const selectGridNode = findNode(formRoot, (_node, cls) => cls.includes('grid w-full min-w-0 gap-3 sm:grid-cols-2'));
  const selectGridMapped = mapped(selectGridNode, 'gap-3', report, formPath);
  const fieldMapped = fieldRoot ? mapTailwindClasses(classOf(fieldRoot)).style : {};
  const matcherGridNode = findNode(formRoot, (_node, cls) => cls.includes('grid gap-3 sm:grid-cols-2'));
  const matcherGridMapped = mapped(matcherGridNode, 'gap-3', report, formPath);
  const commandOptionsNode = findNode(formRoot, (_node, cls) => cls.includes('grid gap-5 sm:grid-cols-2'));
  const commandOptionsMapped = mapped(commandOptionsNode, 'gap-5', report, formPath);
  const asyncRowNode = findNode(formRoot, (_node, cls) => cls.includes('flex items-end justify-between gap-4 pb-1'));
  const asyncRowMapped = mapped(asyncRowNode, 'gap-4', report, formPath);
  const timeoutInputNode = findNode(formRoot, (node) => node.tag === 'Input' && staticProp(node, 'id') === 'timeout');
  const timeoutInputMapped = timeoutInputNode ? mapTailwindClasses(classOf(timeoutInputNode)).style : {};
  const advancedNode = findNode(formRoot, (node, cls) => node.tag === 'details' && cls.includes('border-t border-border pt-3'));
  const advancedMapped = advancedNode ? mapTailwindClasses(classOf(advancedNode)).style : {};
  const advancedBodyNode = findNode(formRoot, (_node, cls) => cls.includes('mt-3 space-y-3'));
  const advancedBodyMapped = advancedBodyNode ? mapTailwindClasses(classOf(advancedBodyNode)).style : {};
  const formActionsMapped = actionsRoot ? mapTailwindClasses(classOf(actionsRoot)).style : {};
  const textareaPrimitiveParsed = parseTsxFile(path.join(rootDir, 'packages/ui/src/components/ui/textarea.tsx'));
  const textareaPrimitiveNode = findNode(componentRoot(textareaPrimitiveParsed, 'Textarea'), (node) => node.tag === 'textarea');
  const textareaNode = findNode(componentRoot(textareaParsed, 'SettingsFormTextarea'), (node) => node.tag === 'Textarea');
  const textareaMapped = textareaNode ? mapTailwindClasses(`${classOf(textareaPrimitiveNode)} ${classOf(textareaNode)}`).style : {};
  const inputLg = mapTailwindClasses(cvaVariant(inputPath, 'inputVariants', 'size', 'lg', report)).style;
  const selectTriggerLg = mapTailwindClasses(cvaWithBase(selectPath, 'selectTriggerVariants', 'size', 'lg', report)).style;
  const selectParsed = parseTsxFile(selectPath);
  const selectContentRoot = componentRoot(selectParsed, 'SelectContent');
  const selectContentNode = findNode(selectContentRoot, (node) => node.tag === 'SelectPrimitive.Content');
  const selectContentMapped = mapped(selectContentNode, 'bg-menu', report, selectPath);
  const selectViewportNode = findNode(selectContentRoot, (node) => node.tag === 'SelectPrimitive.Viewport');
  const selectViewportMapped = mapped(selectViewportNode, 'gap-0.5', report, selectPath);
  const selectItemRoot = componentRoot(selectParsed, 'SelectItem');
  const selectItemNode = findNode(selectItemRoot, (node) => node.tag === 'SelectPrimitive.Item');
  const selectItemMapped = mapped(selectItemNode, 'min-h-7', report, selectPath);
  const selectIndicatorNode = findNode(selectItemRoot, (node, cls) => node.tag === 'span' && cls.includes('absolute right-2'));
  const selectIndicatorMapped = mapped(selectIndicatorNode, 'right-2', report, selectPath);
  const selectCheckNode = findNode(selectItemRoot, (node) => node.tag === 'CheckIcon');
  const selectCheckMapped = selectCheckNode ? mapTailwindClasses(classOf(selectCheckNode)).style : {};
  const selectChevronMapped = mapTailwindClasses(jsxElementClass(selectPath, 'ChevronDownIcon')).style;
  const labelParsed = parseTsxFile(labelPath);
  const labelNode = findNode(componentRoot(labelParsed, 'Label'), (node) => node.tag === 'label');
  const labelMapped = labelNode ? mapTailwindClasses(classOf(labelNode)).style : {};

  if (mapTailwindClasses(emptyContainerClasses).style.borderStyle === 'dashed') {
    report.push({ source: emptyPath, reason: 'target renderer does not yet support dashed borders in native Style', impact: 'empty-state border is represented as a solid measured border in the first Blood adapter and recorded here rather than silently dropped' });
  }

  const labels = {
    title: readLocaleString(localePath, 'settings.hooks.title', report),
    searchPlaceholder: readLocaleString(localePath, 'settings.hooks.searchPlaceholder', report),
    searchEmpty: readLocaleString(localePath, 'settings.hooks.searchEmpty', report),
    installed: readLocaleString(localePath, 'settings.hooks.group.installed', report),
    legacy: readLocaleString(localePath, 'settings.hooks.group.legacy', report),
    emptyInstalledTitle: readLocaleString(localePath, 'settings.plugin.hooks.emptyInstalledTitle', report),
    emptyInstalledDescription: readLocaleString(localePath, 'settings.plugin.hooks.emptyInstalledDescription', report),
    add: readLocaleString(localePath, 'settings.hooks.add', report),
    edit: readLocaleString(localePath, 'settings.hooks.edit', report),
    description: readLocaleString(localePath, 'settings.hooks.description', report),
    event: readLocaleString(localePath, 'settings.hooks.event', report),
    type: readLocaleString(localePath, 'settings.hooks.type', report),
    typeProcess: readLocaleString(localePath, 'settings.hooks.type.process', report),
    typeCommand: readLocaleString(localePath, 'settings.hooks.type.command', report),
    matcher: readLocaleString(localePath, 'settings.hooks.matcher', report),
    matcherPlaceholder: readLocaleString(localePath, 'settings.hooks.matcherPlaceholder', report),
    matcherHint: readLocaleString(localePath, 'settings.hooks.matcherHint', report),
    command: readLocaleString(localePath, 'settings.hooks.command', report),
    commandPlaceholder: readLocaleString(localePath, 'settings.hooks.commandPlaceholder', report),
    args: readLocaleString(localePath, 'settings.hooks.args', report),
    argsPlaceholder: readLocaleString(localePath, 'settings.hooks.argsPlaceholder', report),
    argsHint: readLocaleString(localePath, 'settings.hooks.argsHint', report),
    shell: readLocaleString(localePath, 'settings.hooks.shell', report),
    shellPlaceholder: readLocaleString(localePath, 'settings.hooks.shellPlaceholder', report),
    async: readLocaleString(localePath, 'settings.hooks.async', report),
    statusMessage: readLocaleString(localePath, 'settings.hooks.statusMessage', report),
    statusMessagePlaceholder: readLocaleString(localePath, 'settings.hooks.statusMessagePlaceholder', report),
    customJson: readLocaleString(localePath, 'settings.hooks.customJson', report),
    customJsonParseError: readLocaleString(localePath, 'settings.hooks.customJsonParseError', report),
    customJsonObjectError: readLocaleString(localePath, 'settings.hooks.customJsonObjectError', report),
    advanced: readLocaleString(localePath, 'settings.hooks.advanced', report),
    timeout: readLocaleString(localePath, 'settings.hooks.timeout', report),
    timeoutHint: readLocaleString(localePath, 'settings.hooks.timeoutHint', report),
    importAction: readLocaleString(localePath, 'settings.hooks.import', report),
    deleteTitle: readLocaleString(localePath, 'settings.hooks.delete', report),
    deleteDescriptionTemplate: readLocaleString(localePath, 'settings.hooks.deleteDescription', report),
    refresh: readLocaleString(localePath, 'common.refresh', report),
    create: readLocaleString(localePath, 'settings.create.action', report),
    save: readLocaleString(localePath, 'common.save', report),
    cancel: readLocaleString(localePath, 'common.cancel', report),
    delete: readLocaleString(localePath, 'common.delete', report),
  };

  const hookEvents = extractHookEvents(formPath, report);
  const semantics = extractFormSemantics(formPath, sectionPath, listPath, report);

  const spec = {
    rootGap: requiredNumber(rootMapped.childGapY, 'rootGap', report, sectionPath),
    controlsGap: requiredNumber(controlsMapped.gap, 'controlsGap', report, sectionPath),
    listGap: requiredNumber(listRootMapped.childGapY, 'listGap', report, listPath),
    sectionGap: requiredNumber(sectionGroupMapped.childGapY, 'sectionGap', report, listPath),
    headerHeight: requiredNumber(headerMapped.height, 'headerHeight', report, listPath),
    headerGap: requiredNumber(headerMapped.gap, 'headerGap', report, listPath),
    headerTitleFont: fontTokenSize(headerMapped, report, listPath),
    listRadius: requiredNumber(listMapped.borderRadius, 'listRadius', report, listPath),
    separatorHeight: requiredNumber(separatorMapped.height, 'separatorHeight', report, listPath),
    separatorAlpha: typeof separatorMapped.background?.alpha === 'number' ? separatorMapped.background.alpha : 0,
    rowGap: requiredNumber(rowMapped.gap, 'rowGap', report, listPath),
    rowPadX: requiredNumber(rowMapped.padding?.x, 'rowPadX', report, listPath),
    rowPadY: requiredNumber(rowMapped.padding?.y, 'rowPadY', report, listPath),
    rowIconBox: requiredNumber(iconBoxMapped.width, 'rowIconBox', report, listPath),
    rowIconRadius: requiredNumber(iconBoxMapped.borderRadius, 'rowIconRadius', report, listPath),
    rowIconSize: requiredNumber(anchorMapped.width, 'rowIconSize', report, listPath),
    rowTitleFont: fontTokenSize(titleMapped, report, listPath),
    rowCommandGap: requiredNumber(commandMapped.margin?.top, 'rowCommandGap', report, listPath),
    rowCommandFont: fontTokenSize(commandMapped, report, listPath),
    rowActionGap: requiredNumber(rowActionsMapped.gap, 'rowActionGap', report, listPath),
    headerActionsGap: requiredNumber(headerActionsMapped.gap, 'headerActionsGap', report, headerActionsPath),
    emptyRadius: requiredNumber(emptyMapped.borderRadius, 'emptyRadius', report, emptyPath),
    emptyBorderWidth: requiredNumber(emptyMapped.borderWidth, 'emptyBorderWidth', report, emptyPath),
    emptyPadX: requiredNumber(emptyMapped.padding?.x, 'emptyPadX', report, emptyPath),
    emptyPadY: requiredNumber(emptyMapped.padding?.y, 'emptyPadY', report, emptyPath),
    emptyGap: requiredNumber(emptyMapped.gap, 'emptyGap', report, emptyPath),
    emptyTextGap: requiredNumber(emptyTextMapped.childGapY, 'emptyTextGap', report, emptyPath),
    emptyActionsGap: requiredNumber(emptyActionsMapped.gap, 'emptyActionsGap', report, emptyPath),
    formRootGap: requiredNumber(formRootMapped.childGapY, 'formRootGap', report, formPath),
    formHeaderGap: requiredNumber(formHeaderMapped.childGapY, 'formHeaderGap', report, formPath),
    formTitleFont: fontTokenSize(formTitleMapped, report, formPath),
    formPanelRadius: requiredNumber(panelMapped.borderRadius, 'formPanelRadius', report, formPath),
    formPanelBorderWidth: requiredNumber(panelMapped.borderWidth, 'formPanelBorderWidth', report, formPath),
    formPanelPadding: requiredNumber(panelMapped.padding?.all ?? panelMapped.padding?.x, 'formPanelPadding', report, formPath),
    formPanelGap: requiredNumber(panelMapped.childGapY, 'formPanelGap', report, formPath),
    formSelectGridGap: requiredNumber(selectGridMapped.gap, 'formSelectGridGap', report, formPath),
    formFieldGap: requiredNumber(fieldMapped.gap, 'formFieldGap', report, formPath),
    formLabelLineHeight: typeof labelMapped.lineHeightMultiplier === 'number' ? labelMapped.lineHeightMultiplier * fontTokenSize(labelMapped, report, labelPath) : 0,
    formInputHeight: requiredNumber(inputLg.height, 'formInputHeight', report, inputPath),
    formInputRadius: requiredNumber(inputLg.borderRadius, 'formInputRadius', report, inputPath),
    formInputPadX: requiredNumber(inputLg.padding?.x, 'formInputPadX', report, inputPath),
    formInputPadY: requiredNumber(inputLg.padding?.y, 'formInputPadY', report, inputPath),
    formSelectWidth: 192,
    formSelectTriggerHeight: requiredNumber(selectTriggerLg.height, 'formSelectTriggerHeight', report, selectPath),
    formSelectTriggerRadius: requiredNumber(selectTriggerLg.borderRadius, 'formSelectTriggerRadius', report, selectPath),
    formSelectTriggerPadLeft: requiredNumber(selectTriggerLg.padding?.x ?? selectTriggerLg.padding?.left, 'formSelectTriggerPadLeft', report, selectPath),
    formSelectTriggerPadRight: requiredNumber(selectTriggerLg.padding?.x ?? selectTriggerLg.padding?.right, 'formSelectTriggerPadRight', report, selectPath),
    formSelectTriggerGap: requiredNumber(selectTriggerLg.gap, 'formSelectTriggerGap', report, selectPath),
    formSelectChevronSize: requiredNumber(selectChevronMapped.width, 'formSelectChevronSize', report, selectPath),
    formSelectMenuRadius: requiredNumber(selectContentMapped.borderRadius, 'formSelectMenuRadius', report, selectPath),
    formSelectMenuBorderWidth: requiredNumber(selectContentMapped.borderWidth, 'formSelectMenuBorderWidth', report, selectPath),
    formSelectMenuPadding: requiredNumber(selectContentMapped.padding?.all ?? selectContentMapped.padding?.x, 'formSelectMenuPadding', report, selectPath),
    formSelectMenuMinWidth: requiredNumber(selectContentMapped.minWidth, 'formSelectMenuMinWidth', report, selectPath),
    formSelectViewportGap: requiredNumber(selectViewportMapped.gap, 'formSelectViewportGap', report, selectPath),
    formSelectItemMinHeight: requiredNumber(selectItemMapped.minHeight, 'formSelectItemMinHeight', report, selectPath),
    formSelectItemHeight: Math.max(requiredNumber(selectItemMapped.minHeight, 'formSelectItemHeight', report, selectPath), requiredNumber(selectItemMapped.padding?.y, 'formSelectItemPadY', report, selectPath) * 2 + fontTokenSize(selectItemMapped, report, selectPath) * (typeof selectItemMapped.lineHeightEm === 'number' ? selectItemMapped.lineHeightEm : 1.5)),
    formSelectItemRadius: requiredNumber(selectItemMapped.borderRadius, 'formSelectItemRadius', report, selectPath),
    formSelectItemPadX: requiredNumber(selectItemMapped.padding?.x, 'formSelectItemPadX', report, selectPath),
    formSelectItemPadY: requiredNumber(selectItemMapped.padding?.y, 'formSelectItemPadY', report, selectPath),
    formSelectItemGap: requiredNumber(selectItemMapped.gap, 'formSelectItemGap', report, selectPath),
    formSelectItemFont: fontTokenSize(selectItemMapped, report, selectPath),
    formSelectItemIndicatorRight: requiredNumber(selectIndicatorMapped.right, 'formSelectItemIndicatorRight', report, selectPath),
    formSelectItemIndicatorSize: requiredNumber(selectCheckMapped.width, 'formSelectItemIndicatorSize', report, selectPath),
    formMatcherGridGap: requiredNumber(matcherGridMapped.gap, 'formMatcherGridGap', report, formPath),
    formCommandOptionsGridGap: requiredNumber(commandOptionsMapped.gap, 'formCommandOptionsGridGap', report, formPath),
    formAsyncGap: requiredNumber(asyncRowMapped.gap, 'formAsyncGap', report, formPath),
    formAsyncPadBottom: requiredNumber(asyncRowMapped.padding?.bottom, 'formAsyncPadBottom', report, formPath),
    formTimeoutInputWidth: requiredNumber(timeoutInputMapped.width, 'formTimeoutInputWidth', report, formPath),
    formTextareaMinHeight: requiredNumber(textareaMapped.minHeight, 'formTextareaMinHeight', report, textareaPath),
    formTextareaPadX: requiredNumber(textareaMapped.padding?.x, 'formTextareaPadX', report, textareaPath),
    formTextareaPadY: requiredNumber(textareaMapped.padding?.y, 'formTextareaPadY', report, textareaPath),
    formAdvancedPadTop: requiredNumber(advancedMapped.padding?.top, 'formAdvancedPadTop', report, formPath),
    formAdvancedBodyGap: requiredNumber(advancedBodyMapped.childGapY, 'formAdvancedBodyGap', report, formPath),
    formAdvancedBodyMarginTop: requiredNumber(advancedBodyMapped.margin?.top, 'formAdvancedBodyMarginTop', report, formPath),
    formActionsGap: requiredNumber(formActionsMapped.gap, 'formActionsGap', report, actionsPath),
    formActionsPadTop: requiredNumber(formActionsMapped.padding?.top, 'formActionsPadTop', report, actionsPath),
    hookEventCount: hookEvents.length,
    processUsesArgs: semantics.processUsesArgs ? 1 : 0,
    commandUsesShellAndAsync: semantics.commandUsesShellAndAsync ? 1 : 0,
    hasAdvancedCustomJson: semantics.hasAdvancedCustomJson ? 1 : 0,
    searchUsesFullHookFields: semantics.searchIncludesEventTypeMatcherCommandArgsLocation ? 1 : 0,
    pluginGroupsSorted: semantics.pluginGroupsSorted ? 1 : 0,
    rowsUseAnchorFallback: semantics.rowsUseAnchorFallback ? 1 : 0,
  };
  if (spec.separatorAlpha === 0) report.push({ source: listPath, reason: 'required separator alpha missing: bg-border/50', impact: 'hook list separators cannot be generated faithfully' });
  if (spec.formLabelLineHeight === 0) report.push({ source: labelPath, reason: 'required label leading-none line height missing', impact: 'hook form vertical rhythm cannot be generated faithfully' });
  if (hookEvents.join(',') !== 'SessionStart,UserPromptSubmit,PreToolUse,PermissionRequest,PostToolUse,PostToolUseFailure,Stop') {
    report.push({ source: formPath, reason: `upstream hook event order changed: ${hookEvents.join(',')}`, impact: 'Blood hook event menu requires adapter review rather than silent approximation' });
  }

  const fields = Object.entries(spec);
  const source = `// @generated by tools/zcode-ui-port from ZCode hooks settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeHooksSpec {
${fields.map(([name, value]) => `    pub ${name.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`)}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_hooks_spec() -> ZCodeHooksSpec {
    ZCodeHooksSpec {}
}

pub fn zcode_hook_event_at(index: u64) -> str {
${hookEvents.map((event, index) => `    if index == ${index}u64 { return ${bloodString(event)}.clone() }`).join('\n')}
    "PreToolUse".clone()
}

${Object.entries(labels).map(([key, value]) => {
  const snake = key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
  return `pub fn zcode_hooks_${snake}_label() -> str {\n    ${bloodString(value)}.clone()\n}`;
}).join('\n\n')}
`;
  return { spec, labels, hookEvents, semantics, blood: source, report, boundaries: adapterBoundaries(sectionPath, formPath) };
}

export function writeGeneratedHooks(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodHooks(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
