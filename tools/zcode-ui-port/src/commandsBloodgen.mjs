import fs from 'node:fs';
import path from 'node:path';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';
import ts from 'typescript';

function classOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  const conditional = prop?.conditionalClasses?.flatMap((c) => c.whenTrue.concat(c.whenFalse)) ?? [];
  return [prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '', ...conditional].filter(Boolean).join(' ');
}

function confirmDefaultClassOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  const base = prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '';
  const parts = [base];
  for (const conditional of prop?.conditionalClasses ?? []) {
    const text = conditional.text ?? '';
    if (text.includes('showKeyboardHints')) {
      parts.push(...conditional.whenTrue);
    } else if (
      text.includes('isAutomationConfirmation') ||
      text.includes('isUpdateConfirmation') ||
      text.includes('displayedRequest?.compact') ||
      text.includes('displayedRequest?.codeBlock') ||
      text.includes('displayedRequest?.checkbox') ||
      text.includes('displayedRequest.scrollableDescription')
    ) {
      parts.push(...conditional.whenFalse);
    } else {
      parts.push(...conditional.whenFalse, ...conditional.whenTrue);
    }
  }
  return parts.filter(Boolean).join(' ');
}

function walk(node, visit) {
  if (!node) return;
  if (node.type === 'element') visit(node);
  for (const prop of node.props ?? []) {
    if (prop.jsx) walk(prop.jsx, visit);
  }
  for (const child of node.children ?? []) walk(child, visit);
  for (const branch of [node.whenTrue, node.whenFalse]) {
    if (!branch) continue;
    walk(branch.child ?? branch, visit);
  }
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


function findInComponent(component, predicate) {
  const roots = [component?.root, ...(component?.returnRoots ?? [])].filter(Boolean);
  const seen = new Set();
  for (const root of roots) {
    if (seen.has(root)) continue;
    seen.add(root);
    const found = findNode(root, predicate);
    if (found) return found;
  }
  return null;
}

function componentRoot(parsed, name) {
  const component = parsed.components.find((item) => item.name === name);
  return component?.root ?? component?.returnRoots?.[0] ?? null;
}

function mapped(node, needle, report, source, classText = null) {
  const cls = classText ?? classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'commands settings geometry cannot be generated faithfully' });
    return { style: {}, unsupported: [] };
  }
  const mappedClasses = mapTailwindClasses(cls);
  for (const item of mappedClasses.unsupported) {
    report.push({ source, reason: `unsupported Tailwind utility in ${needle}: ${item}`, impact: 'reported explicitly; generated adapter must not silently drop it' });
  }
  return mappedClasses;
}

function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number') report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' ? value : 0;
}

function fontTokenSize(style, report, source) {
  const token = style?.fontSizeToken;
  if (token === 'text-ui-settings-title-lg') return 30;
  if (token === 'text-ui-settings-title') return 24;
  if (token === 'text-ui-xl') return 18;
  if (token === 'text-ui-lg') return 16;
  if (token === 'text-ui-base') return 14;
  if (token === 'text-ui-sm') return 12;
  if (token === 'text-ui-xs') return 10;
  if (typeof style?.fontSize === 'number') return style.fontSize;
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'commands typography cannot be generated faithfully' });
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
    report.push({ source: localePath, reason: 'locale file missing', impact: 'commands copy cannot be generated faithfully' });
    return '';
  }
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const doubleQuoted = text.match(new RegExp(`"${escaped}"\\s*:\\s*\\n?\\s*"((?:\\\\.|[^"\\\\])*)"`));
  const singleQuoted = doubleQuoted ? null : text.match(new RegExp(`"${escaped}"\\s*:\\s*\\n?\\s*'((?:\\\\.|[^'\\\\])*)'`));
  const match = doubleQuoted ?? singleQuoted;
  if (!match) {
    report.push({ source: localePath, reason: `required locale string missing: ${key}`, impact: 'falling back would hide a conversion failure' });
    return '';
  }
  if (singleQuoted) {
    return match[1].replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
  }
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    report.push({ source: localePath, reason: `locale string escape unsupported: ${key}`, impact: 'generated copy may not exactly match upstream' });
    return match[1];
  }
}


function analyzePluginCommandGrouping(groupingPath, commandsPath, report) {
  const empty = {
    separatesLocalAndPlugin: false,
    localQueryFields: [],
    pluginQueryFields: [],
    pluginQueryIncludesPluginName: false,
    groupsByPluginAndMarketplace: false,
    sortsGroupsById: false,
    rendersGroupedSections: false,
    canonicalNameAcronyms: {},
    canonicalNameSplitsSlug: false,
    canonicalNameCapitalizesParts: false,
    canonicalNameJoinsWithSpace: false,
    displayNamePrefersListing: false,
  };
  if (!fs.existsSync(groupingPath) || !fs.existsSync(commandsPath)) {
    report.push({ source: groupingPath, reason: 'plugin grouping source missing', impact: 'plugin command grouping cannot be converted from upstream source' });
    return empty;
  }
  const groupingText = fs.readFileSync(groupingPath, 'utf8');
  const groupingSource = ts.createSourceFile(groupingPath, groupingText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let fn = null;
  const findGroupingFn = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'groupCommandsByPlugin') fn = node;
    ts.forEachChild(node, findGroupingFn);
  };
  findGroupingFn(groupingSource);
  if (!fn) {
    report.push({ source: groupingPath, reason: 'groupCommandsByPlugin function missing', impact: 'plugin command grouping cannot be converted from upstream source' });
    return empty;
  }
  const result = { ...empty };
  const queryCalls = [];
  const visitGrouping = (node) => {
    if (ts.isCallExpression(node)) {
      const text = node.expression.getText(groupingSource);
      if (text === 'isUserCommand') result.hasUserPredicate = true;
      if (text === 'isPluginCommand') result.hasPluginPredicate = true;
      if (text === 'normalizedQueryMatches') queryCalls.push(node);
      if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'push') {
        const receiver = node.expression.expression.getText(groupingSource);
        if (receiver === 'local') result.pushesLocal = true;
        if (receiver === 'plugin') result.pushesPlugin = true;
      }
    }
    ts.forEachChild(node, visitGrouping);
  };
  visitGrouping(fn);
  for (const call of queryCalls) {
    const fieldsArg = call.arguments[1];
    const fields = ts.isArrayLiteralExpression(fieldsArg) ? fieldsArg.elements.map((item) => item.getText(groupingSource)) : [];
    if (fields.some((item) => item.includes('pluginName'))) result.pluginQueryFields = fields;
    else result.localQueryFields = fields;
  }
  result.pluginQueryIncludesPluginName = result.pluginQueryFields.some((item) => item === 'command.pluginName');
  result.separatesLocalAndPlugin = Boolean(result.hasUserPredicate && result.hasPluginPredicate && result.pushesLocal && result.pushesPlugin);

  const commandsText = fs.readFileSync(commandsPath, 'utf8');
  const commandsSource = ts.createSourceFile(commandsPath, commandsText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let pluginGroupsDecl = null;
  const findRenderState = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(commandsSource) === 'pluginCommandGroups') pluginGroupsDecl = node;
    ts.forEachChild(node, findRenderState);
  };
  findRenderState(commandsSource);
  if (pluginGroupsDecl) {
    const declText = pluginGroupsDecl.getText(commandsSource);
    result.groupsByPluginAndMarketplace = declText.includes('command.pluginName.trim()') && declText.includes('command.pluginMarketplace.trim()');
    result.sortsGroupsById = declText.includes('.sort(') && declText.includes('localeCompare');
  }
  const component = parseTsxFile(commandsPath).components.find((item) => item.name === 'CommandsSection');
  const groupedSection = findInComponent(component, (node, cls) => node.tag === 'section' && cls.includes('space-y-4') && (node.mapSource ?? '').includes('pluginCommandGroups'));
  result.rendersGroupedSections = Boolean(groupedSection || commandsText.includes('pluginCommandGroups.map'));
  for (const [key, ok] of Object.entries({
    separatesLocalAndPlugin: result.separatesLocalAndPlugin,
    pluginQueryIncludesPluginName: result.pluginQueryIncludesPluginName,
    groupsByPluginAndMarketplace: result.groupsByPluginAndMarketplace,
    sortsGroupsById: result.sortsGroupsById,
    rendersGroupedSections: result.rendersGroupedSections,
  })) {
    if (!ok) report.push({ source: key === 'separatesLocalAndPlugin' || key === 'pluginQueryIncludesPluginName' ? groupingPath : commandsPath, reason: `required plugin grouping semantic missing: ${key}`, impact: 'Blood adapter may diverge from upstream plugin command grouping' });
  }
  return result;
}

function analyzeCanonicalPluginDisplayName(displayNamePath, report) {
  const result = {
    canonicalNameAcronyms: {},
    canonicalNameSplitsSlug: false,
    canonicalNameCapitalizesParts: false,
    canonicalNameJoinsWithSpace: false,
    displayNamePrefersListing: false,
  };
  if (!fs.existsSync(displayNamePath)) {
    report.push({ source: displayNamePath, reason: 'canonical plugin display-name source missing', impact: 'plugin group titles cannot be converted from upstream source' });
    return result;
  }
  const text = fs.readFileSync(displayNamePath, 'utf8');
  const source = ts.createSourceFile(displayNamePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'CANONICAL_PLUGIN_NAME_ACRONYMS') {
      let initializer = node.initializer;
      if (initializer && ts.isAsExpression(initializer)) initializer = initializer.expression;
      if (initializer && ts.isObjectLiteralExpression(initializer)) {
        for (const prop of initializer.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const key = prop.name.getText(source).replace(/^['"]|['"]$/g, '');
          result.canonicalNameAcronyms[key] = prop.initializer.getText(source).replace(/^['"]|['"]$/g, '');
        }
      }
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'formatCanonicalPluginName') {
      const body = node.getText(source);
      result.canonicalNameSplitsSlug = body.includes('.split(/[-_]+/u)');
      result.canonicalNameCapitalizesParts = body.includes('charAt(0)') && body.includes('toLocaleUpperCase');
      result.canonicalNameJoinsWithSpace = body.includes('.join(" ")');
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'resolvePluginDisplayName') {
      const body = node.getText(source);
      result.displayNamePrefersListing = body.includes('resolveLocalizedText') && body.includes('formatCanonicalPluginName');
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const [key, ok] of Object.entries({
    canonicalNameSplitsSlug: result.canonicalNameSplitsSlug,
    canonicalNameCapitalizesParts: result.canonicalNameCapitalizesParts,
    canonicalNameJoinsWithSpace: result.canonicalNameJoinsWithSpace,
    displayNamePrefersListing: result.displayNamePrefersListing,
  })) {
    if (!ok) report.push({ source: displayNamePath, reason: `required canonical plugin display-name semantic missing: ${key}`, impact: 'Blood adapter may diverge from upstream plugin group titles' });
  }
  return result;
}

function adapterBoundaries(commandsPath, cardPath, formPath, scopePath, importPath, servicePath, groupingPath, capabilityPath) {
  return [
    {
      source: sourceLocation(commandsPath, 'useWorkspaceServicesResolution'),
      reason: 'ZCode resolves command reads/writes through local or remote workspace services and device-scoped workspace tabs',
      currentHandling: 'Astracode edits only real local user/workspace markdown command files synchronously and does not fabricate a remote device service chain',
      impact: 'local behavior is real; remote-device command management remains unavailable until Astracode has a remote workspace host',
      futureSolution: 'route command reads/writes through a versioned workspace service when remote workspace support exists',
    },
    {
      source: sourceLocation(scopePath, 'DeviceScopeMenu'),
      reason: 'ZCode scope selection is a device-aware dropdown with remote devices, project submenus, monitor/folder/server icons and exact floating-menu collision behavior',
      currentHandling: 'the Astracode adapter opens a native dropdown with extracted menu geometry, real local User selection, and a Projects submenu containing the real current workspace; it does not fabricate remote devices or additional unconnected projects',
      impact: 'local scope switching and the small-device menu interaction are real, but remote devices, multi-project search/keyboard typeahead and exact Radix floating aim/collision behavior are not present',
      futureSolution: 'extend Astracode scope/device state first, then regenerate the full device menu rather than displaying fake remote entries',
    },
    {
      source: sourceLocation(servicePath, 'readCommandEnabledOverridesFromUserConfig'),
      reason: 'ZCode command enabled state is a per-file override stored in user configuration, not frontmatter in the command markdown',
      currentHandling: 'Astracode implements per-absolute-path enabled overrides in command-overrides.json, keeps disabled state out of markdown frontmatter, removes overrides on delete/re-enable, and filters disabled commands from slash/model invocation',
      impact: 'local enable/disable behavior is real and measured, but the storage file shape is an Astracode adaptation rather than byte-identical ZCode user config',
      futureSolution: 'if cross-tool compatibility with ZCode user config is required, add a versioned importer/exporter for the upstream config shape without weakening local override semantics',
    },
    {
      source: sourceLocation(cardPath, 'PluginStoreAvatar'),
      reason: 'ZCode groups plugin-contributed commands under marketplace/plugin identity with avatar assets and marketplace metadata',
      currentHandling: 'Astracode discovers trusted plugin commands in core, records their plugin name/scope, and renders upstream plugin group sections; because Astracode has no marketplace listing service, plugin rows use the upstream no-listing Terminal fallback rather than fabricated marketplace avatars',
      impact: 'local plugin grouping, ordering, read-only rows and no-listing fallback geometry can match upstream exactly; marketplace-provided avatar artwork and display names remain unavailable until Astracode has a licensed marketplace metadata pipeline',
      futureSolution: 'complete the plugin marketplace metadata/license asset pipeline and emit avatar resources plus listing display names into the UI IR',
    },
    {
      source: sourceLocation(capabilityPath, 'selectCommandsForScope'),
      reason: 'ZCode filters plugin-contributed commands through the enabled plugin projection for the selected user/workspace configuration scope',
      currentHandling: 'Astracode activates trusted local plugins and groups their commands, but does not yet implement the upstream enabledPlugins marketplace configuration projection or per-plugin disablement in this Commands page',
      impact: 'trusted local plugin commands are real, but disabling an individual plugin does not yet remove its commands from the user/workspace command projection',
      futureSolution: 'implement Astracode plugin enablement state in core first, then regenerate the scope projection so plugin commands are filtered exactly like upstream',
    },
    {
      source: sourceLocation(groupingPath, 'normalizedQueryMatches'),
      reason: 'ZCode command search includes the markdown prompt body but not argument-hint text',
      currentHandling: 'the Astracode adapter searches real command name, description and plugin name metadata; because SkillDef currently stores only markdown metadata and path, prompt-body search is not fabricated',
      impact: 'plugin-name search and metadata search match upstream behavior, while a query that appears only inside the prompt body will not match until prompt indexing exists',
      futureSolution: 'index command markdown bodies in core discovery or a bounded search cache and regenerate the query predicate with prompt text included',
    },
    {
      source: sourceLocation(importPath, 'CommandsImportDialog'),
      reason: 'ZCode imports commands from external agents through a settings-sync dialog with per-file skip/conflict statuses',
      currentHandling: 'the initial Astracode adapter does not fabricate external-agent import; it focuses on real native create/edit/delete/list/search/scope behavior',
      impact: 'the overflow Import action is absent rather than a dead button, so no simulated import workflow is shown',
      futureSolution: 'implement external-agent discovery/import in core first, then port the dialog and restore the overflow action',
    },
    {
      source: sourceLocation(formPath, 'ConfirmDialog'),
      reason: 'ZCode command deletion uses a destructive confirmation dialog with keyboard focus and shortcut hints',
      currentHandling: 'the Astracode adaptation routes deletion through a native destructive confirmation dialog generated from the extracted ZCode ConfirmDialog geometry and copy, including measured cancel autofocus and cancellation/dismissal focus restoration',
      impact: 'cancel and confirm are real and only confirmation removes command markdown; remaining gaps are the shared confirmation store, focus-restoration fallback when the invoking control disappears, Linux backdrop blur and full Radix keyboard semantics',
      futureSolution: 'generalize this command-specific dialog into a shared Blood ConfirmDialog host/store with complete focus and keyboard behavior',
    },
    {
      source: sourceLocation(servicePath, 'commands'),
      reason: 'ZCode stores user commands in ~/.zcode/commands and workspace commands in .zcode/commands, with additional external-agent import sources',
      currentHandling: 'Astracode stores user commands under its own config root commands directory and workspace commands under .astra/commands',
      impact: 'the command files are real markdown and work in Astracode, but paths are intentionally product-specific rather than shared with a ZCode installation',
      futureSolution: 'keep the product-specific canonical paths and provide explicit import/export rather than silently coupling both applications to one directory',
    },
    {
      source: sourceLocation(formPath, 'SettingsFormTextarea'),
      reason: 'the browser prompt editor is one textarea with native wrapping, selection and multi-line caret behavior',
      currentHandling: 'the Blood adapter composes native single-line field rows inside the extracted textarea shell',
      impact: 'multiline prompt editing and persistence can be real, but wrapping/selection/focus chrome are row-scoped rather than textarea-equivalent',
      futureSolution: 'finish a Blood scene-level multiline document primitive and regenerate all settings textareas against it',
    },
    {
      source: sourceLocation(formPath, 'sm:ml-auto'),
      reason: 'ZCode form actions and resource search use responsive sm breakpoints',
      currentHandling: 'the desktop adapter implements the measured desktop row layout and full-width search behavior for the current desktop shell',
      impact: 'desktop measurements can be exact; narrow adaptive behavior is outside the current fixed desktop form factor',
      futureSolution: 'extend the UI IR with responsive state semantics if Astracode adds narrow adaptive desktop layouts',
    },
  ];
}

export function generateBloodCommands(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.dirname(path.dirname(path.dirname(path.dirname(zcodeRoot))));
  const commandsPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/settings/CommandsSection.tsx')
    : zcodeRoot;
  const cardPath = path.join(rootDir, 'packages/ui/src/settings/CommandCard.tsx');
  const formPath = path.join(rootDir, 'packages/ui/src/settings/CommandForm.tsx');
  const groupPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceGroup.tsx');
  const headerActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceHeaderActions.tsx');
  const emptyPath = path.join(rootDir, 'packages/ui/src/settings/PluginInstallEmptyState.tsx');
  const searchPath = path.join(rootDir, 'packages/ui/src/settings/SettingsSearchInput.tsx');
  const scopePath = path.join(rootDir, 'packages/ui/src/settings/PluginScopeMenu.tsx');
  const formTextareaPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormTextarea.tsx');
  const formActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormActions.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const dropdownPath = path.join(rootDir, 'packages/ui/src/components/ui/dropdown-menu.tsx');
  const dialogPath = path.join(rootDir, 'packages/ui/src/components/ui/dialog.tsx');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const confirmDialogPath = path.join(rootDir, 'packages/ui/src/ConfirmDialog.tsx');
  const pluginsSectionPath = path.join(rootDir, 'packages/ui/src/settings/PluginsSection.tsx');
  const groupingPath = path.join(rootDir, 'packages/ui/src/settings/pluginManagedResourceGroups.ts');
  const capabilityPath = path.join(rootDir, 'packages/ui/src/settings/pluginCapabilityProjection.ts');
  const displayNamePath = path.join(rootDir, 'packages/shared/src/plugin-display-name.ts');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const importPath = path.join(rootDir, 'packages/ui/src/settings/ExternalAgentImportDialog.tsx');
  const servicePath = path.join(rootDir, 'packages/client/node_modules/@zcode/services/src/commands/commandsService.ts');

  const report = [];
  const commandsParsed = parseTsxFile(commandsPath);
  const cardParsed = parseTsxFile(cardPath);
  const formParsed = parseTsxFile(formPath);
  const groupParsed = parseTsxFile(groupPath);
  const headerActionsParsed = parseTsxFile(headerActionsPath);
  const emptyParsed = parseTsxFile(emptyPath);
  const searchParsed = parseTsxFile(searchPath);
  const scopeParsed = parseTsxFile(scopePath);
  const formTextareaParsed = parseTsxFile(formTextareaPath);
  const formActionsParsed = parseTsxFile(formActionsPath);
  const inputParsed = parseTsxFile(inputPath);
  const dropdownParsed = parseTsxFile(dropdownPath);
  const dialogParsed = parseTsxFile(dialogPath);
  const buttonParsed = parseTsxFile(buttonPath);
  const confirmDialogParsed = parseTsxFile(confirmDialogPath);
  const pluginsSectionParsed = parseTsxFile(pluginsSectionPath);

  const commandsComponent = commandsParsed.components.find((item) => item.name === 'CommandsSection');
  const commandsRoot = componentRoot(commandsParsed, 'CommandsSection');
  const cardRoot = componentRoot(cardParsed, 'CommandCard');
  const formRoot = componentRoot(formParsed, 'CommandForm');
  const groupHeaderRoot = componentRoot(groupParsed, 'SettingsResourceGroupHeader');
  const resourceListRoot = componentRoot(groupParsed, 'SettingsResourceList');
  const headerActionsRoot = componentRoot(headerActionsParsed, 'SettingsResourceHeaderActions');
  const emptyRoot = componentRoot(emptyParsed, 'PluginInstallEmptyState');
  const searchRoot = componentRoot(searchParsed, 'SettingsSearchInput');
  const scopeRoot = componentRoot(scopeParsed, 'DeviceScopeMenu');
  const formTextareaRoot = componentRoot(formTextareaParsed, 'SettingsFormTextarea');
  const formActionsRoot = componentRoot(formActionsParsed, 'SettingsFormActions');

  const commandsRootMapped = mapped(commandsRoot, 'space-y-6', report, commandsPath);
  const formViewNode = findInComponent(commandsComponent, (node, cls) => node.tag === 'div' && cls.includes('space-y-4'));
  const formViewMapped = mapped(formViewNode, 'space-y-4', report, commandsPath);
  const formTitleNode = findInComponent(commandsComponent, (node, cls) => node.tag === 'h3' && cls.includes('text-ui-xl'));
  const formTitleMapped = mapped(formTitleNode, 'text-ui-xl', report, commandsPath);
  const formDescriptionNode = findInComponent(commandsComponent, (node, cls) => node.tag === 'p' && cls.includes('text-ui-base text-foreground-subtle'));
  const formDescriptionMapped = mapped(formDescriptionNode, 'text-ui-base', report, commandsPath);
  const sectionNode = findInComponent(commandsComponent, (node, cls) => node.tag === 'section' && cls.includes('space-y-4'));
  const sectionMapped = mapped(sectionNode, 'space-y-4', report, commandsPath);

  const cardMapped = mapped(cardRoot, 'gap-3 px-4 py-3', report, cardPath);
  const iconBoxNode = findNode(cardRoot, (_node, cls) => cls.includes('size-9') && cls.includes('rounded-xl'));
  const iconBoxMapped = mapped(iconBoxNode, 'size-9', report, cardPath);
  const titleLineNode = findNode(cardRoot, (_node, cls) => cls.includes('flex min-w-0 flex-wrap items-center gap-2'));
  const titleLineMapped = mapped(titleLineNode, 'gap-2', report, cardPath);
  const titleNode = findNode(cardRoot, (node, cls) => node.tag === 'span' && cls.includes('text-ui-base font-medium'));
  const titleMapped = mapped(titleNode, 'text-ui-base', report, cardPath);
  const hintNode = findNode(cardRoot, (node, cls) => node.tag === 'span' && cls.includes('text-foreground-subtlest'));
  const hintMapped = mapped(hintNode, 'text-ui-base', report, cardPath);
  const descNode = findNode(cardRoot, (node, cls) => node.tag === 'p' && cls.includes('line-clamp-2'));
  const descMapped = mapped(descNode, 'mt-0.5', report, cardPath);
  const rowActionsNode = findNode(cardRoot, (_node, cls) => cls.includes('flex shrink-0 items-center gap-2'));
  const rowActionsMapped = mapped(rowActionsNode, 'gap-2', report, cardPath);

  const headingNode = groupParsed.jsxVariables.find((item) => item.name === 'heading')?.node ?? null;
  const groupHeaderMapped = mapped(headingNode, 'h-7', report, groupPath);
  const resourceListMapped = mapped(resourceListRoot, 'overflow-hidden rounded-xl bg-surface', report, groupPath);
  const separatorNode = findNode(resourceListRoot, (_node, cls) => cls.includes('h-px'));
  const separatorMapped = mapped(separatorNode, 'h-px', report, groupPath);
  const headerActionsMapped = mapped(headerActionsRoot, 'gap-2', report, headerActionsPath);
  const emptyContainerClasses = emptyParsed.constDeclarations?.CONTAINER_CLASS_NAME ?? '';
  const emptyMapped = mapTailwindClasses(`${classOf(emptyRoot)} ${emptyContainerClasses}`);
  if (!emptyMapped.style.padding?.x || !emptyMapped.style.padding?.y) report.push({ source: emptyPath, reason: 'required empty-state container classes missing', impact: 'commands empty state geometry cannot be generated faithfully' });
  const emptyTextNode = findNode(emptyRoot, (_node, cls) => cls.includes('space-y-1'));
  const emptyTextMapped = mapped(emptyTextNode, 'space-y-1', report, emptyPath);
  const emptyActionsNode = findNode(emptyRoot, (_node, cls) => cls.includes('justify-center gap-2'));
  const emptyActionsMapped = mapped(emptyActionsNode, 'gap-2', report, emptyPath);
  const searchMapped = mapped(searchRoot, 'relative', report, searchPath);
  const searchInputNode = findNode(searchRoot, (node) => node.tag === 'Input');
  const searchInputMapped = mapped(searchInputNode, 'h-9 rounded-xl pl-9', report, searchPath);
  const pluginsSectionComponent = pluginsSectionParsed.components.find((item) => item.name === 'PluginsSection');
  const searchCallNode = findInComponent(pluginsSectionComponent, (node) => node.tag === 'SettingsSearchInput');
  const searchContainerProp = searchCallNode?.props?.find((prop) => prop.name === 'containerClassName');
  const searchContainerClasses = searchContainerProp?.value ?? searchContainerProp?.staticClasses?.join(' ') ?? '';
  const searchContainerMapped = mapTailwindClasses(searchContainerClasses);
  if (!searchContainerMapped.style.states?.sm?.width) report.push({ source: pluginsSectionPath, reason: 'commands search container width missing', impact: 'commands search geometry cannot be generated faithfully' });
  const scopeTriggerNode = findNode(scopeRoot, (node, cls) => node.tag === 'Button' && cls.includes('rounded-full pl-2.5 pr-1.5'));
  const scopeTriggerMapped = mapped(scopeTriggerNode, 'rounded-full pl-2.5 pr-1.5', report, scopePath);

  const scopeMenuContentNode = findNode(scopeRoot, (node, cls) => node.tag === 'DropdownMenuContent' && cls.includes('w-64'));
  const scopeMenuContentMapped = mapped(scopeMenuContentNode, 'w-64', report, scopePath);
  const scopeSubContentNode = findNode(scopeRoot, (node, cls) => node.tag === 'DropdownMenuSubContent' && cls.includes('w-64'));
  const scopeSubContentMapped = mapped(scopeSubContentNode, 'w-64', report, scopePath);
  const scopeProjectListRoot = componentRoot(scopeParsed, 'ScopeProjectList');
  const scopeProjectListNode = findNode(scopeProjectListRoot, (_node, cls) => cls.includes('max-h-72') && cls.includes('overflow-y-auto'));
  const scopeProjectListMapped = mapped(scopeProjectListNode, 'max-h-72', report, scopePath);
  const dropdownContentRoot = componentRoot(dropdownParsed, 'DropdownMenuContent');
  const dropdownContentNode = findNode(dropdownContentRoot, (node) => node.tag === 'DropdownMenuPrimitive.Content');
  const dropdownContentMapped = mapped(dropdownContentNode, 'min-w-32', report, dropdownPath);
  const dropdownRadioRoot = componentRoot(dropdownParsed, 'DropdownMenuRadioItem');
  const dropdownRadioMapped = mapped(dropdownRadioRoot, 'min-h-7', report, dropdownPath);
  const dropdownLabelRoot = componentRoot(dropdownParsed, 'DropdownMenuLabel');
  const dropdownLabelMapped = mapped(dropdownLabelRoot, 'px-2 py-1.5', report, dropdownPath);
  const dropdownSubTriggerRoot = componentRoot(dropdownParsed, 'DropdownMenuSubTrigger');
  const dropdownSubTriggerMapped = mapped(dropdownSubTriggerRoot, 'min-h-7', report, dropdownPath);

  const dialogOverlayRoot = componentRoot(dialogParsed, 'DialogOverlay');
  const dialogOverlayNode = findNode(dialogOverlayRoot, (node) => node.tag === 'DialogPrimitive.Overlay');
  const dialogOverlayMapped = mapped(dialogOverlayNode, 'bg-black/60', report, dialogPath);
  const dialogContentBaseRoot = componentRoot(dialogParsed, 'DialogContent');
  const dialogContentBaseNode = findNode(dialogContentBaseRoot, (node) => node.tag === 'DialogPrimitive.Content');
  const dialogContentBaseMapped = mapped(dialogContentBaseNode, 'top-1/2 left-1/2', report, dialogPath);
  const confirmRoot = componentRoot(confirmDialogParsed, 'ConfirmDialogHost');
  const confirmContentNode = findNode(confirmRoot, (node, cls) => node.tag === 'DialogContent' && cls.includes('bg-popover/98') && cls.includes('sm:max-w-md'));
  const confirmContentMapped = mapped(confirmContentNode, 'bg-popover/98', report, confirmDialogPath, confirmDefaultClassOf(confirmContentNode));
  const confirmHeaderNode = findNode(confirmRoot, (node, cls) => node.tag === 'DialogHeader' && cls.includes('min-w-0 gap-2'));
  const confirmHeaderMapped = mapped(confirmHeaderNode, 'min-w-0 gap-2', report, confirmDialogPath, confirmDefaultClassOf(confirmHeaderNode));
  const confirmTitleNode = findNode(confirmRoot, (node, cls) => node.tag === 'DialogTitle' && cls.includes('text-ui-lg font-semibold'));
  const confirmTitleMapped = mapped(confirmTitleNode, 'text-ui-lg font-semibold', report, confirmDialogPath, confirmDefaultClassOf(confirmTitleNode));
  const confirmDescriptionNode = findNode(confirmRoot, (node, cls) => node.tag === 'DialogDescription' && cls.includes('whitespace-pre-line'));
  const confirmDescriptionMapped = mapped(confirmDescriptionNode, 'whitespace-pre-line', report, confirmDialogPath, confirmDefaultClassOf(confirmDescriptionNode));
  const confirmFooterNode = findNode(confirmRoot, (node, cls) => node.tag === 'DialogFooter' && cls.includes('gap-2 sm:justify-end'));
  const confirmFooterMapped = mapped(confirmFooterNode, 'gap-2 sm:justify-end', report, confirmDialogPath, confirmDefaultClassOf(confirmFooterNode));
  const confirmButtons = [];
  walk(confirmRoot, (node) => {
    const cls = classOf(node);
    if (node.tag === 'Button' && cls.includes('h-9 gap-3 px-4') && cls.includes('sm:min-w-')) confirmButtons.push(node);
  });
  const confirmCancelButtonMapped = mapped(confirmButtons[0], 'h-9 gap-3 px-4', report, confirmDialogPath, confirmDefaultClassOf(confirmButtons[0]));
  const confirmActionButtonMapped = mapped(confirmButtons[1], 'h-9 gap-3 px-4', report, confirmDialogPath, confirmDefaultClassOf(confirmButtons[1]));
  const buttonCva = buttonParsed.cvaDefinitions.find((item) => item.name === 'buttonVariants');
  const buttonLgClasses = buttonCva?.variants?.find((item) => item.group === 'size')?.values?.lg ?? '';
  const buttonLgMapped = mapTailwindClasses(buttonLgClasses);
  const buttonBaseMapped = mapTailwindClasses(buttonCva?.base ?? '');
  if (!buttonLgClasses.includes('rounded-lg')) report.push({ source: buttonPath, reason: 'required node/class missing: button lg rounded-lg', impact: 'commands confirmation button radius cannot be generated faithfully' });

  const formMapped = mapped(formRoot, 'space-y-3 rounded-xl border border-border p-4', report, formPath);
  const formTopRowNode = findNode(formRoot, (_node, cls) => cls.includes('flex flex-wrap items-start justify-between gap-3'));
  const formTopRowMapped = mapped(formTopRowNode, 'gap-3', report, formPath);
  const nameWrapNode = findNode(formRoot, (_node, cls) => cls.includes('md:w-48'));
  const nameWrapMapped = mapped(nameWrapNode, 'md:w-48', report, formPath);
  const labelRoot = componentRoot(formParsed, 'CommandFormFieldLabel');
  const labelMapped = mapped(labelRoot, 'mb-1', report, formPath);
  const fieldWrapNode = findNode(formRoot, (_node, cls) => cls === 'space-y-1.5' || cls.includes('space-y-1.5'));
  const fieldWrapMapped = mapped(fieldWrapNode, 'space-y-1.5', report, formPath);
  const promptNode = findNode(formRoot, (node) => node.tag === 'SettingsFormTextarea');
  const promptMapped = mapped(promptNode, 'min-h-28', report, formPath);
  const formTextareaMapped = mapped(formTextareaRoot, 'rounded-lg border border-input-border bg-input px-2 py-2', report, formTextareaPath);
  const formActionsMapped = mapped(formActionsRoot, 'gap-2 pt-1', report, formActionsPath);
  const formButtonsNode = findNode(formActionsRoot, (_node, cls) => cls.includes('justify-end gap-2'));
  const formButtonsMapped = mapped(formButtonsNode, 'gap-2', report, formActionsPath);

  const inputCva = inputParsed.cvaDefinitions.find((item) => item.name === 'inputVariants');
  const inputLgClasses = inputCva?.variants?.find((group) => group.group === 'size')?.values?.lg ?? '';
  const inputLg = mapTailwindClasses(inputLgClasses).style;
  if (!inputLg.height) report.push({ source: inputPath, reason: 'input lg cva dimensions missing', impact: 'command form input geometry cannot be generated faithfully' });
  const deleteLinkButtonNode = findNode(formRoot, (node, cls) => node.tag === 'Button' && cls.includes('px-0 text-destructive'));
  const deleteLinkButtonMapped = mapped(deleteLinkButtonNode, 'px-0 text-destructive', report, formPath);
  const deleteLinkIconNode = findNode(formRoot, (node, cls) => node.tag === 'Trash2' && cls.includes('size-3.5'));
  const deleteLinkIconMapped = mapped(deleteLinkIconNode, 'size-3.5', report, formPath);
  const pluginGrouping = {
    ...analyzePluginCommandGrouping(groupingPath, commandsPath, report),
    ...analyzeCanonicalPluginDisplayName(displayNamePath, report),
  };

  const labels = {
    title: readLocaleString(localePath, 'settings.commands.title', report),
    addNew: readLocaleString(localePath, 'settings.commands.addNew', report),
    edit: readLocaleString(localePath, 'settings.commands.edit', report),
    addDescription: readLocaleString(localePath, 'settings.commands.addDescription', report),
    editDescription: readLocaleString(localePath, 'settings.commands.editDescription', report),
    noDescription: readLocaleString(localePath, 'settings.commands.noDescription', report),
    nameLabel: readLocaleString(localePath, 'settings.commands.form.name.label', report),
    namePlaceholder: readLocaleString(localePath, 'settings.commands.form.name.placeholder', report),
    descriptionLabel: readLocaleString(localePath, 'settings.commands.form.description.label', report),
    descriptionPlaceholder: readLocaleString(localePath, 'settings.commands.form.description.placeholder', report),
    argumentHintLabel: readLocaleString(localePath, 'settings.commands.form.argumentHint.label', report),
    argumentHintPlaceholder: readLocaleString(localePath, 'settings.commands.form.argumentHint.placeholder', report),
    promptLabel: readLocaleString(localePath, 'settings.commands.form.prompt.label', report),
    promptPlaceholder: readLocaleString(localePath, 'settings.commands.form.prompt.placeholder', report),
    nameLengthValidation: readLocaleString(localePath, 'settings.commands.form.validation.nameLength', report),
    nameCharactersValidation: readLocaleString(localePath, 'settings.commands.form.validation.nameCharacters', report),
    promptRequiredValidation: readLocaleString(localePath, 'settings.commands.form.validation.promptRequired', report),
    installed: readLocaleString(localePath, 'settings.plugin.commands.installed', report),
    emptyInstalledTitle: readLocaleString(localePath, 'settings.plugin.commands.emptyInstalledTitle', report),
    emptyInstalledDescription: readLocaleString(localePath, 'settings.plugin.commands.emptyInstalledDescription', report),
    searchEmpty: readLocaleString(localePath, 'settings.plugin.commands.searchEmpty', report),
    searchPlaceholder: readLocaleString(localePath, 'settings.commands.searchPlaceholder', report),
    create: readLocaleString(localePath, 'settings.create.action', report),
    save: readLocaleString(localePath, 'common.save', report),
    cancel: readLocaleString(localePath, 'common.cancel', report),
    delete: readLocaleString(localePath, 'common.delete', report),
    saving: readLocaleString(localePath, 'common.saving', report),
    refresh: readLocaleString(localePath, 'common.refresh', report),
    scope: readLocaleString(localePath, 'settings.scope.label', report),
    localDevice: readLocaleString(localePath, 'settings.scope.localDevice', report),
    userScope: readLocaleString(localePath, 'settings.plugin.scope.user', report),
    workspaceScope: readLocaleString(localePath, 'settings.scope.workspace', report),
    projects: readLocaleString(localePath, 'settings.scope.projects', report),
    searchProjects: readLocaleString(localePath, 'settings.scope.searchProjects', report),
    noMatchingProjects: readLocaleString(localePath, 'settings.scope.noMatchingProjects', report),
    deleteTitle: readLocaleString(localePath, 'settings.commands.delete.title', report),
    deleteDescriptionTemplate: readLocaleString(localePath, 'settings.commands.delete.description', report),
    clearSearch: readLocaleString(localePath, 'settings.search.clear', report),
  };

  if (emptyMapped.style.borderStyle === 'dashed') {
    report.push({ source: emptyPath, reason: 'target renderer does not yet support dashed borders in native Style', impact: 'empty-state border is represented as a solid measured border in the first Blood adapter and recorded here rather than silently dropped' });
  }

  const spec = {
    rootGap: requiredNumber(commandsRootMapped.style.childGapY, 'rootGap', report, commandsPath),
    sectionGap: requiredNumber(sectionMapped.style.childGapY, 'sectionGap', report, commandsPath),
    formViewGap: requiredNumber(formViewMapped.style.childGapY, 'formViewGap', report, commandsPath),
    formTitleFont: fontTokenSize(formTitleMapped.style, report, commandsPath),
    formTitleWeight: requiredNumber(formTitleMapped.style.fontWeight, 'formTitleWeight', report, commandsPath),
    formDescriptionFont: fontTokenSize(formDescriptionMapped.style, report, commandsPath),
    headerHeight: requiredNumber(groupHeaderMapped.style.height, 'headerHeight', report, groupPath),
    headerGap: requiredNumber(groupHeaderMapped.style.gap, 'headerGap', report, groupPath),
    headerTitleFont: fontTokenSize(groupHeaderMapped.style, report, groupPath),
    listRadius: requiredNumber(resourceListMapped.style.borderRadius, 'listRadius', report, groupPath),
    separatorHeight: requiredNumber(separatorMapped.style.height, 'separatorHeight', report, groupPath),
    rowGap: requiredNumber(cardMapped.style.gap, 'rowGap', report, cardPath),
    rowPadX: requiredNumber(cardMapped.style.padding?.x, 'rowPadX', report, cardPath),
    rowPadY: requiredNumber(cardMapped.style.padding?.y, 'rowPadY', report, cardPath),
    rowIconBox: requiredNumber(iconBoxMapped.style.width, 'rowIconBox', report, cardPath),
    rowIconRadius: requiredNumber(iconBoxMapped.style.borderRadius, 'rowIconRadius', report, cardPath),
    rowIconSize: 16,
    rowTitleGap: requiredNumber(titleLineMapped.style.gap, 'rowTitleGap', report, cardPath),
    rowTitleFont: fontTokenSize(titleMapped.style, report, cardPath),
    rowHintFont: fontTokenSize(hintMapped.style, report, cardPath),
    rowDescMarginTop: requiredNumber(descMapped.style.margin?.top, 'rowDescMarginTop', report, cardPath),
    rowDescFont: fontTokenSize(descMapped.style, report, cardPath),
    rowActionGap: requiredNumber(rowActionsMapped.style.gap, 'rowActionGap', report, cardPath),
    headerActionsGap: requiredNumber(headerActionsMapped.style.gap, 'headerActionsGap', report, headerActionsPath),
    emptyRadius: requiredNumber(emptyMapped.style.borderRadius, 'emptyRadius', report, emptyPath),
    emptyBorderWidth: requiredNumber(emptyMapped.style.borderWidth, 'emptyBorderWidth', report, emptyPath),
    emptyPadX: requiredNumber(emptyMapped.style.padding?.x, 'emptyPadX', report, emptyPath),
    emptyPadY: requiredNumber(emptyMapped.style.padding?.y, 'emptyPadY', report, emptyPath),
    emptyGap: requiredNumber(emptyMapped.style.childGapY ?? emptyMapped.style.gap, 'emptyGap', report, emptyPath),
    emptyTextGap: requiredNumber(emptyTextMapped.style.childGapY, 'emptyTextGap', report, emptyPath),
    emptyActionsGap: requiredNumber(emptyActionsMapped.style.gap, 'emptyActionsGap', report, emptyPath),
    searchWidth: requiredNumber(searchContainerMapped.style.states?.sm?.width, 'searchWidth', report, pluginsSectionPath),
    searchHeight: requiredNumber(searchInputMapped.style.height, 'searchHeight', report, searchPath),
    searchRadius: requiredNumber(searchInputMapped.style.borderRadius, 'searchRadius', report, searchPath),
    searchPadLeft: requiredNumber(searchInputMapped.style.padding?.left, 'searchPadLeft', report, searchPath),
    scopeTriggerPadLeft: requiredNumber(scopeTriggerMapped.style.padding?.left, 'scopeTriggerPadLeft', report, scopePath),
    scopeTriggerPadRight: requiredNumber(scopeTriggerMapped.style.padding?.right, 'scopeTriggerPadRight', report, scopePath),
    scopeMenuWidth: requiredNumber(scopeMenuContentMapped.style.width, 'scopeMenuWidth', report, scopePath),
    scopeMenuMinWidth: requiredNumber(dropdownContentMapped.style.minWidth, 'scopeMenuMinWidth', report, dropdownPath),
    scopeMenuPad: requiredNumber(dropdownContentMapped.style.padding?.all, 'scopeMenuPad', report, dropdownPath),
    scopeMenuGap: requiredNumber(dropdownContentMapped.style.gap, 'scopeMenuGap', report, dropdownPath),
    scopeMenuRadius: requiredNumber(dropdownContentMapped.style.borderRadius, 'scopeMenuRadius', report, dropdownPath),
    scopeMenuBorderWidth: requiredNumber(dropdownContentMapped.style.borderWidth, 'scopeMenuBorderWidth', report, dropdownPath),
    scopeMenuItemMinHeight: requiredNumber(dropdownRadioMapped.style.minHeight, 'scopeMenuItemMinHeight', report, dropdownPath),
    scopeMenuItemGap: requiredNumber(dropdownRadioMapped.style.gap, 'scopeMenuItemGap', report, dropdownPath),
    scopeMenuItemRadius: requiredNumber(dropdownRadioMapped.style.borderRadius, 'scopeMenuItemRadius', report, dropdownPath),
    scopeMenuItemPadLeft: requiredNumber(dropdownRadioMapped.style.padding?.left, 'scopeMenuItemPadLeft', report, dropdownPath),
    scopeMenuItemPadRight: requiredNumber(dropdownRadioMapped.style.padding?.right, 'scopeMenuItemPadRight', report, dropdownPath),
    scopeMenuItemPadY: requiredNumber(dropdownRadioMapped.style.padding?.y, 'scopeMenuItemPadY', report, dropdownPath),
    scopeMenuLabelPadX: requiredNumber(dropdownLabelMapped.style.padding?.x, 'scopeMenuLabelPadX', report, dropdownPath),
    scopeMenuLabelPadY: requiredNumber(dropdownLabelMapped.style.padding?.y, 'scopeMenuLabelPadY', report, dropdownPath),
    scopeMenuSubTriggerPadY: requiredNumber(dropdownSubTriggerMapped.style.padding?.y, 'scopeMenuSubTriggerPadY', report, dropdownPath),
    scopeSubmenuWidth: requiredNumber(scopeSubContentMapped.style.width, 'scopeSubmenuWidth', report, scopePath),
    scopeProjectListMaxHeight: requiredNumber(scopeProjectListMapped.style.maxHeight, 'scopeProjectListMaxHeight', report, scopePath),
    scopeProjectSearchThreshold: requiredNumber(scopeParsed.constDeclarations?.PROJECT_SEARCH_THRESHOLD, 'scopeProjectSearchThreshold', report, scopePath),
    confirmOverlayAlpha: requiredNumber(dialogOverlayMapped.style.background?.alpha, 'confirmOverlayAlpha', report, dialogPath),
    confirmBaseRadius: requiredNumber(dialogContentBaseMapped.style.borderRadius, 'confirmBaseRadius', report, dialogPath),
    confirmBasePad: requiredNumber(dialogContentBaseMapped.style.padding?.all, 'confirmBasePad', report, dialogPath),
    confirmBaseGap: requiredNumber(dialogContentBaseMapped.style.gap, 'confirmBaseGap', report, dialogPath),
    confirmWidth: requiredNumber(confirmContentMapped.style.states?.sm?.maxWidth, 'confirmWidth', report, confirmDialogPath),
    confirmRadius: requiredNumber(confirmContentMapped.style.borderRadius, 'confirmRadius', report, confirmDialogPath),
    confirmPad: requiredNumber(confirmContentMapped.style.padding?.all, 'confirmPad', report, confirmDialogPath),
    confirmGap: requiredNumber(confirmContentMapped.style.gap, 'confirmGap', report, confirmDialogPath),
    confirmSurfaceAlpha: requiredNumber(confirmContentMapped.style.background?.alpha, 'confirmSurfaceAlpha', report, confirmDialogPath),
    confirmHeaderGap: requiredNumber(confirmHeaderMapped.style.gap, 'confirmHeaderGap', report, confirmDialogPath),
    confirmTitleFont: fontTokenSize(confirmTitleMapped.style, report, confirmDialogPath),
    confirmTitleWeight: requiredNumber(confirmTitleMapped.style.fontWeight, 'confirmTitleWeight', report, confirmDialogPath),
    confirmDescriptionPadTop: requiredNumber(confirmDescriptionMapped.style.padding?.top, 'confirmDescriptionPadTop', report, confirmDialogPath),
    confirmDescriptionFont: fontTokenSize(confirmDescriptionMapped.style, report, confirmDialogPath),
    confirmDescriptionLineHeight: requiredNumber(confirmDescriptionMapped.style.lineHeight, 'confirmDescriptionLineHeight', report, confirmDialogPath),
    confirmFooterGap: requiredNumber(confirmFooterMapped.style.gap, 'confirmFooterGap', report, confirmDialogPath),
    confirmButtonHeight: requiredNumber(confirmCancelButtonMapped.style.height, 'confirmButtonHeight', report, confirmDialogPath),
    confirmButtonGap: requiredNumber(confirmCancelButtonMapped.style.gap, 'confirmButtonGap', report, confirmDialogPath),
    confirmButtonPadX: requiredNumber(confirmCancelButtonMapped.style.padding?.x, 'confirmButtonPadX', report, confirmDialogPath),
    confirmCancelMinWidth: requiredNumber(confirmCancelButtonMapped.style.states?.sm?.minWidth, 'confirmCancelMinWidth', report, confirmDialogPath),
    confirmActionMinWidth: requiredNumber(confirmActionButtonMapped.style.states?.sm?.minWidth, 'confirmActionMinWidth', report, confirmDialogPath),
    confirmButtonRadius: requiredNumber(buttonLgMapped.style.borderRadius, 'confirmButtonRadius', report, buttonPath),
    confirmButtonBorderWidth: requiredNumber(buttonBaseMapped.style.borderWidth, 'confirmButtonBorderWidth', report, buttonPath),
    formRadius: requiredNumber(formMapped.style.borderRadius, 'formRadius', report, formPath),
    formBorderWidth: requiredNumber(formMapped.style.borderWidth, 'formBorderWidth', report, formPath),
    formPad: requiredNumber(formMapped.style.padding?.all, 'formPad', report, formPath),
    formGap: requiredNumber(formMapped.style.childGapY, 'formGap', report, formPath),
    formTopRowGap: requiredNumber(formTopRowMapped.style.gap, 'formTopRowGap', report, formPath),
    formNameWidth: requiredNumber(nameWrapMapped.style.states?.md?.width, 'formNameWidth', report, formPath),
    formLabelMarginBottom: requiredNumber(labelMapped.style.margin?.bottom, 'formLabelMarginBottom', report, formPath),
    formLabelFont: fontTokenSize(labelMapped.style, report, formPath),
    formFieldGap: requiredNumber(fieldWrapMapped.style.childGapY, 'formFieldGap', report, formPath),
    inputHeight: requiredNumber(inputLg.height, 'inputHeight', report, inputPath),
    inputRadius: requiredNumber(inputLg.borderRadius, 'inputRadius', report, inputPath),
    inputPadX: requiredNumber(inputLg.padding?.x, 'inputPadX', report, inputPath),
    inputPadY: requiredNumber(inputLg.padding?.y, 'inputPadY', report, inputPath),
    promptMinHeight: requiredNumber(promptMapped.style.minHeight, 'promptMinHeight', report, formPath),
    textareaRadius: requiredNumber(formTextareaMapped.style.borderRadius, 'textareaRadius', report, formTextareaPath),
    textareaPadX: requiredNumber(formTextareaMapped.style.padding?.x, 'textareaPadX', report, formTextareaPath),
    textareaPadY: requiredNumber(formTextareaMapped.style.padding?.y, 'textareaPadY', report, formTextareaPath),
    textareaFont: fontTokenSize(formTextareaMapped.style, report, formTextareaPath),
    deleteLinkPadX: requiredNumber(deleteLinkButtonMapped.style.padding?.x, 'deleteLinkPadX', report, formPath),
    deleteLinkIconSize: requiredNumber(deleteLinkIconMapped.style.width, 'deleteLinkIconSize', report, formPath),
    deleteLinkHeight: requiredNumber(buttonLgMapped.style.height, 'deleteLinkHeight', report, buttonPath),
    deleteLinkGap: requiredNumber(buttonLgMapped.style.gap, 'deleteLinkGap', report, buttonPath),
    actionsGap: requiredNumber(formActionsMapped.style.gap, 'actionsGap', report, formActionsPath),
    actionsPadTop: requiredNumber(formActionsMapped.style.padding?.top, 'actionsPadTop', report, formActionsPath),
    actionButtonsGap: requiredNumber(formButtonsMapped.style.gap, 'actionButtonsGap', report, formActionsPath),
    textareaFocusRingWidth: typeof formTextareaMapped.style.states?.['focus-visible']?.ringWidth === 'number' ? formTextareaMapped.style.states['focus-visible'].ringWidth : 0,
  };

  const numericFields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const bloodNumber = (value) => Number.isInteger(value) ? `${value}.0` : `${value}`;
  const bloodString = (value) => JSON.stringify(value).replace(/\$/g, '$$$$');
  const source = `// @generated by tools/zcode-ui-port from ZCode commands settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeCommandsSpec {
${numericFields.map(([name, value]) => `    pub ${name}: f32 = ${bloodNumber(Number(value))}`).join('\n')}
}

pub fn zcode_commands_spec() -> ZCodeCommandsSpec {
    ZCodeCommandsSpec {}
}

pub fn zcode_commands_plugin_acronym(word: str) -> str {
${Object.entries(pluginGrouping.canonicalNameAcronyms).sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => `    if word == ${JSON.stringify(key)} { return ${JSON.stringify(value)} }`).join('\n')}
    ""
}

${Object.entries(labels).map(([key, value]) => {
  const snake = key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
  return `pub fn zcode_commands_${snake}_label() -> str {\n    ${bloodString(value)}.clone()\n}`;
}).join('\n\n')}
`;
  return { spec, labels, pluginGrouping, blood: source, report, boundaries: adapterBoundaries(commandsPath, cardPath, formPath, scopePath, importPath, servicePath, groupingPath, capabilityPath) };
}

export function writeGeneratedCommands(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodCommands(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
