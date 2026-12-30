import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createTsxSource, parseJsxReturnedExpression, parseTsxFile } from './tsxAst.mjs';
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

function findNode(root, predicate) {
  let found = null;
  walk(root, (node) => {
    if (!found && predicate(node, classOf(node))) found = node;
  });
  return found;
}

function componentRoot(parsed, name) {
  return parsed.components.find((component) => component.name === name)?.root ?? null;
}

function primitiveBaseClasses(filePath, componentName, primitiveTag) {
  if (!fs.existsSync(filePath)) return '';
  const parsed = parseTsxFile(filePath);
  const root = componentRoot(parsed, componentName);
  const node = findNode(root, (candidate) => candidate.tag === primitiveTag);
  return classOf(node);
}

function mapped(node, needle, report, source) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'skills settings geometry cannot be generated faithfully' });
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'skills typography cannot be generated faithfully' });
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
    report.push({ source: localePath, reason: 'locale file missing', impact: 'skills copy cannot be generated faithfully' });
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
  if (match[2].includes('\\n') || match[2].includes('\\"') || match[2].includes("\\'")) {
    report.push({ source: localePath, reason: `locale string escape unsupported: ${key}`, impact: 'generated copy may not exactly match upstream' });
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

function extractNestedReturnedJsx(filePath, variableName) {
  if (!fs.existsSync(filePath)) return null;
  const source = createTsxSource(filePath);
  let declaration = null;
  const visit = (node) => {
    if (!declaration && ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === variableName) declaration = node;
    ts.forEachChild(node, visit);
  };
  visit(source);
  const initializer = declaration?.initializer;
  if (!initializer) return null;
  const unsupported = [];
  const direct = parseJsxReturnedExpression(initializer.body ?? initializer, source, filePath, unsupported);
  if (direct) return direct;
  const returns = [];
  const scan = (node, root = true) => {
    if (!root && (ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node))) return;
    if (ts.isReturnStatement(node) && node.expression) returns.push(node.expression);
    ts.forEachChild(node, (child) => scan(child, false));
  };
  scan(initializer, true);
  for (const expression of returns) {
    const jsx = parseJsxReturnedExpression(expression, source, filePath, unsupported);
    if (jsx) return jsx;
  }
  return null;
}

function extractArrowText(filePath, exportName) {
  if (!fs.existsSync(filePath)) return '';
  const source = createTsxSource(filePath);
  let found = '';
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === exportName && node.initializer) {
      found = node.initializer.getText(source);
    }
    if (ts.isFunctionDeclaration(node) && node.name?.text === exportName && node.body) {
      found = node.body.getText(source);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function sourceHasJsxTag(filePath, tagName) {
  if (!fs.existsSync(filePath)) return false;
  const source = createTsxSource(filePath);
  let found = false;
  const visit = (node) => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === tagName) found = true;
    if (ts.isJsxOpeningElement(node) && node.tagName.getText(source) === tagName) found = true;
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function jsxAttribute(node, name) {
  return node?.attributes?.properties?.find((prop) => ts.isJsxAttribute(prop) && prop.name.getText() === name) ?? null;
}

function jsxAttributeText(attribute, source) {
  if (!attribute?.initializer) return '';
  if (ts.isStringLiteral(attribute.initializer)) return attribute.initializer.text;
  if (ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression) return attribute.initializer.expression.getText(source);
  return attribute.initializer.getText(source);
}

function extractEmptyActionSemantics(filePath, report) {
  const empty = {
    count: 0,
    newIndex: -1,
    importIndex: -1,
    newVariantDefault: 0,
    importVariantOutline: 0,
    bothSizeLg: 0,
    newUsesPlusIcon: 0,
    importUsesImportIcon: 0,
    iconsInlineStart: 0,
    importDisabledWithoutUserScope: 0,
  };
  if (!fs.existsSync(filePath)) return empty;
  const source = createTsxSource(filePath);
  let usage = null;
  const findUsage = (node) => {
    if (!usage && (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(source) === 'PluginInstallEmptyState') usage = node;
    ts.forEachChild(node, findUsage);
  };
  findUsage(source);
  const actions = usage ? jsxAttribute(usage, 'actions') : null;
  const expression = actions?.initializer && ts.isJsxExpression(actions.initializer) ? actions.initializer.expression : null;
  if (!expression) {
    report.push({ source: filePath, reason: 'PluginInstallEmptyState actions fragment missing', impact: 'empty-state action semantics cannot be generated faithfully' });
    return empty;
  }

  const buttons = [];
  const iconNamesIn = (node) => {
    const names = [];
    const scan = (child) => {
      if (ts.isJsxSelfClosingElement(child) || ts.isJsxOpeningElement(child)) {
        const name = child.tagName.getText(source);
        if (/^[A-Z]/u.test(name) && name !== 'Button') names.push(name);
      }
      ts.forEachChild(child, scan);
    };
    scan(node);
    return names;
  };
  const scanFragment = (node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === 'Button') {
      const opening = node.openingElement;
      const text = node.getText(source);
      const localeMatch = text.match(/id:\s*["']([^"']+)["']/u);
      buttons.push({
        variant: jsxAttributeText(jsxAttribute(opening, 'variant'), source),
        size: jsxAttributeText(jsxAttribute(opening, 'size'), source),
        onClick: jsxAttributeText(jsxAttribute(opening, 'onClick'), source),
        disabled: jsxAttributeText(jsxAttribute(opening, 'disabled'), source),
        localeId: localeMatch?.[1] ?? '',
        icons: iconNamesIn(node),
        inlineStart: /data-icon=["']inline-start["']/u.test(text),
      });
      return;
    }
    ts.forEachChild(node, scanFragment);
  };
  scanFragment(expression);

  empty.count = buttons.length;
  empty.newIndex = buttons.findIndex((button) => button.localeId === 'settings.plugin.skills.newSkill' || button.onClick.includes('handleCreateSkill'));
  empty.importIndex = buttons.findIndex((button) => button.localeId === 'settings.skills.import.action' || button.onClick.includes('setImportDialogOpen(true)'));
  const create = buttons[empty.newIndex];
  const importButton = buttons[empty.importIndex];
  if (create) {
    empty.newVariantDefault = create.variant === 'default' ? 1 : 0;
    empty.newUsesPlusIcon = create.icons.includes('Plus') ? 1 : 0;
  }
  if (importButton) {
    empty.importVariantOutline = importButton.variant === 'outline' ? 1 : 0;
    empty.importUsesImportIcon = importButton.icons.includes('Import') ? 1 : 0;
    empty.importDisabledWithoutUserScope = importButton.disabled.includes('capability?.userScopeAvailable') ? 1 : 0;
  }
  empty.bothSizeLg = create?.size === 'lg' && importButton?.size === 'lg' ? 1 : 0;
  empty.iconsInlineStart = create?.inlineStart && importButton?.inlineStart ? 1 : 0;
  if (empty.count !== 2 || empty.newIndex !== 0 || empty.importIndex !== 1) {
    report.push({ source: filePath, reason: 'empty-state action order/count changed in upstream source', impact: 'Blood empty-state actions require adapter review rather than silent approximation' });
  }
  if (!create || !importButton || !empty.newVariantDefault || !empty.importVariantOutline || !empty.bothSizeLg || !empty.newUsesPlusIcon || !empty.importUsesImportIcon || !empty.iconsInlineStart) {
    report.push({ source: filePath, reason: 'empty-state action variants, sizes, icons, or icon placement changed in upstream source', impact: 'Blood empty-state action visuals require adapter review rather than silent approximation' });
  }
  return empty;
}

function analyzeSkillGrouping(groupingPath, skillsPath, report) {
  const body = extractArrowText(groupingPath, 'groupSkillsByPlugin');
  if (!body) {
    report.push({ source: groupingPath, reason: 'groupSkillsByPlugin implementation missing', impact: 'skills grouping semantics cannot be generated faithfully' });
    return {};
  }
  return {
    dedupesNormalizedLowercasePath: body.includes('replaceAll("\\\\", "/").toLowerCase()') || body.includes('replaceAll("\\\\", "/")') && body.includes('toLowerCase()'),
    separatesLocalAndPlugin: body.includes('const local') && body.includes('const plugin') && body.includes('return { local, plugin }'),
    pluginQueryIncludesPluginName: body.includes('skill.pluginName'),
    pluginQueryFields: [
      body.includes('skill.name') ? 'skill.name' : null,
      body.includes('skill.description') ? 'skill.description' : null,
      body.includes('skill.pluginName') ? 'skill.pluginName' : null,
    ].filter(Boolean),
  };
}

function analyzeCapabilityProjection(projectionPath, report) {
  const body = fs.existsSync(projectionPath) ? fs.readFileSync(projectionPath, 'utf8') : '';
  if (!body.includes('selectSkillsForScope')) {
    report.push({ source: projectionPath, reason: 'selectSkillsForScope implementation missing', impact: 'skills scope projection cannot be generated faithfully' });
    return {};
  }
  return {
    filtersByEnabledPlugins: body.includes('enabledPlugins'),
    matchesPluginId: body.includes('pluginId'),
    legacyUniqueNameFallback: body.includes('legacy') || body.includes('pluginName'),
  };
}

function adapterBoundaries(skillsPath, importPath, projectionPath) {
  return [
    {
      source: sourceLocation(skillsPath, 'PluginStoreAvatar'),
      reason: 'ZCode can resolve marketplace listing avatars through pluginId/pluginName while Astracode currently has no marketplace listing metadata service',
      currentHandling: 'use the upstream PluginIcon Blocks fallback for plugin rows and WandSparkles only for direct skills; do not fabricate remote marketplace avatars',
      impact: 'plugin skill rows match the upstream unbranded fallback but are less branded than upstream when a marketplace listing icon exists',
      futureSolution: 'implement marketplace listing metadata in Astracode core, then regenerate avatar selection without changing row geometry',
    },
    {
      source: sourceLocation(skillsPath, 'SkillsImportDialog'),
      reason: 'ZCode external-agent skill import depends on the shared SettingsSync import service and device/project scope model',
      currentHandling: 'both the overflow and empty-state import entry points call the real Astracode external-agent scan/import implementation',
      impact: 'local visual and filesystem behavior matches the measured upstream flow, while remote-device synchronization semantics can differ',
      futureSolution: 'implement Astracode remote settings synchronization before projecting remote skill scopes',
    },
    {
      source: sourceLocation(skillsPath, 'handleCreateSkill'),
      reason: 'ZCode New skill creates a draft task containing a rich skill-creator mention provided by an official plugin',
      currentHandling: 'Astracode installs the source-converted skill-creator SKILL.md as a trusted user-scope plugin on first use, then starts a new draft task with the equivalent mention markdown',
      impact: 'the guided flow is real and available, but the composer does not yet render ZCode rich mention chips or provider-specific mention metadata',
      futureSolution: 'port the composer mention object model and official plugin packaging so the same rich mention node is used without user-root installation',
    },
    {
      source: sourceLocation(projectionPath, 'selectSkillsForScope'),
      reason: 'ZCode filters plugin-contributed skills through the enabled plugin projection for the selected user/workspace configuration scope',
      currentHandling: 'Astracode discovers trusted plugin skills but does not yet persist per-plugin enabled state, so plugin skills are not hidden when an upstream plugin would be disabled',
      impact: 'plugin skill visibility can differ from upstream after a plugin is disabled',
      futureSolution: 'implement Astracode plugin enablement state in core first, then regenerate the scope projection exactly',
    },
    {
      source: sourceLocation(skillsPath, 'max-h-[min(80vh,640px)]'),
      reason: 'Blood native layout does not yet expose a CSS-style viewport-percentage min() constraint',
      currentHandling: 'use the extracted 640px upper bound and the native settings dialog viewport clipping behavior',
      impact: 'very short windows can differ from upstream in detail dialog maximum height',
      futureSolution: 'add viewport-relative constraint units to Blood layout or a generated custom dialog adapter',
    },
  ];
}

export function generateBloodSkills(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.dirname(zcodeRoot);
  const skillsPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(rootDir, 'packages/ui/src/settings/SkillsSection.tsx')
    : zcodeRoot;
  const groupPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceGroup.tsx');
  const headerActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceHeaderActions.tsx');
  const emptyPath = path.join(rootDir, 'packages/ui/src/settings/PluginInstallEmptyState.tsx');
  const groupingPath = path.join(rootDir, 'packages/ui/src/settings/pluginManagedResourceGroups.ts');
  const projectionPath = path.join(rootDir, 'packages/ui/src/settings/pluginCapabilityProjection.ts');
  const importPath = path.join(rootDir, 'packages/ui/src/settings/ExternalAgentImportDialog.tsx');
  const dialogPrimitivePath = path.join(rootDir, 'packages/ui/src/components/ui/dialog.tsx');
  const pluginIconPath = path.join(rootDir, 'packages/ui/src/components/PluginIcon.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];

  const parsed = parseTsxFile(skillsPath);
  const skillsRoot = componentRoot(parsed, 'SkillsSection');
  const detailFieldRoot = componentRoot(parsed, 'SkillDetailField');
  const pathFieldRoot = componentRoot(parsed, 'SkillPathDetailField');
  const rowRoot = extractNestedReturnedJsx(skillsPath, 'renderSkillRow');
  const groupParsed = parseTsxFile(groupPath);
  const groupHeaderRoot = componentRoot(groupParsed, 'SettingsResourceGroupHeader');
  const resourceListRoot = componentRoot(groupParsed, 'SettingsResourceList');
  const headerActionsParsed = parseTsxFile(headerActionsPath);
  const headerActionsRoot = componentRoot(headerActionsParsed, 'SettingsResourceHeaderActions');
  const emptyParsed = parseTsxFile(emptyPath);
  const emptyRoot = componentRoot(emptyParsed, 'PluginInstallEmptyState');

  const skillsRootMapped = mapped(skillsRoot, 'space-y-4', report, skillsPath);
  const groupsNode = findNode(skillsRoot, (_node, cls) => cls.includes('space-y-6'));
  const groupsMapped = mapped(groupsNode, 'space-y-6', report, skillsPath);
  const sectionNode = findNode(skillsRoot, (node, cls) => node.tag === 'section' && cls.includes('space-y-4'));
  const sectionMapped = mapped(sectionNode, 'space-y-4', report, skillsPath);
  const headingNode = groupParsed.jsxVariables.find((item) => item.name === 'heading')?.node ?? findNode(groupHeaderRoot, (_node, cls) => cls.includes('h-7'));
  const groupHeaderMapped = mapped(headingNode, 'h-7', report, groupPath);
  const listNode = findNode(resourceListRoot, (_node, cls) => cls.includes('overflow-hidden rounded-xl bg-surface'));
  const listMapped = mapped(listNode, 'rounded-xl', report, groupPath);
  const separatorNode = findNode(resourceListRoot, (_node, cls) => cls.includes('h-px bg-border/50'));
  const separatorMapped = mapped(separatorNode, 'h-px', report, groupPath);
  const rowMapped = mapped(rowRoot, 'grid-cols-[auto_minmax(0,1fr)_auto]', report, skillsPath);
  const iconBoxNode = findNode(rowRoot, (_node, cls) => cls.includes('flex size-9 shrink-0'));
  const iconBoxMapped = mapped(iconBoxNode, 'size-9', report, skillsPath);
  const wandNode = findNode(rowRoot, (node) => node.tag === 'WandSparkles');
  const wandCls = classOf(wandNode);
  const wandMapped = wandCls ? mapTailwindClasses(wandCls).style : {};
  const pluginStoreAvatarNode = findNode(rowRoot, (node) => node.tag === 'PluginStoreAvatar');
  const pluginFallbackUsesBlocks = sourceHasJsxTag(pluginIconPath, 'Blocks');
  const titleLineNode = findNode(rowRoot, (_node, cls) => cls.includes('flex min-w-0 flex-wrap items-center gap-2'));
  const titleLineMapped = mapped(titleLineNode, 'gap-2', report, skillsPath);
  const titleNode = findNode(rowRoot, (_node, cls) => cls.includes('truncate text-ui-base font-medium'));
  const titleMapped = mapped(titleNode, 'text-ui-base', report, skillsPath);
  const descriptionNode = findNode(rowRoot, (_node, cls) => cls.includes('mt-0.5 truncate text-ui-sm'));
  const descriptionMapped = mapped(descriptionNode, 'mt-0.5', report, skillsPath);
  const rowActionsNode = findNode(rowRoot, (_node, cls) => cls.includes('flex shrink-0 items-center gap-2'));
  const rowActionsMapped = mapped(rowActionsNode, 'gap-2', report, skillsPath);
  const deleteButtonNode = findNode(rowRoot, (node, cls) => node.tag === 'Button' && cls.includes('hover:text-destructive'));
  const deleteButtonMapped = deleteButtonNode ? mapTailwindClasses(classOf(deleteButtonNode)).style : {};
  const trashNode = findNode(rowRoot, (node) => node.tag === 'Trash2');
  const trashMapped = classOf(trashNode) ? mapTailwindClasses(classOf(trashNode)).style : {};
  const headerActionsMapped = mapped(headerActionsRoot, 'gap-2', report, headerActionsPath);

  const emptyContainerClasses = emptyParsed.constDeclarations?.CONTAINER_CLASS_NAME ?? '';
  const emptyMapped = emptyRoot ? mapTailwindClasses(`${classOf(emptyRoot)} ${emptyContainerClasses}`).style : {};
  const emptyTextNode = findNode(emptyRoot, (_node, cls) => cls.includes('space-y-1'));
  const emptyTextMapped = emptyTextNode ? mapTailwindClasses(classOf(emptyTextNode)).style : {};
  const emptyActionsNode = findNode(emptyRoot, (_node, cls) => cls.includes('flex flex-wrap items-center justify-center gap-2'));
  const emptyActionsMapped = emptyActionsNode ? mapTailwindClasses(classOf(emptyActionsNode)).style : {};
  const emptyActionSemantics = extractEmptyActionSemantics(skillsPath, report);

  const dialogNode = findNode(skillsRoot, (node, cls) => node.tag === 'DialogContent' && cls.includes('max-w-xl'));
  if (!dialogNode) {
    report.push({ source: skillsPath, reason: 'required node/class missing: DialogContent max-w-xl', impact: 'skills detail dialog geometry cannot be generated faithfully' });
  }
  const dialogBaseClasses = primitiveBaseClasses(dialogPrimitivePath, 'DialogContent', 'DialogPrimitive.Content');
  if (!dialogBaseClasses.includes('rounded-2xl') || !dialogBaseClasses.includes('text-ui-base/relaxed')) {
    report.push({ source: dialogPrimitivePath, reason: 'DialogContent primitive base classes missing or no longer matching the skills adapter contract', impact: 'skills detail dialog primitive geometry cannot be generated faithfully' });
  }
  const dialogMapped = mapTailwindClasses(`${dialogBaseClasses} ${classOf(dialogNode)}`).style;
  const dialogCloseNode = findNode(componentRoot(parseTsxFile(dialogPrimitivePath), 'DialogContent'), (node, cls) => node.tag === 'Button' && cls.includes('absolute top-4 right-4'));
  const dialogCloseMapped = dialogCloseNode ? mapTailwindClasses(classOf(dialogCloseNode)).style : {};
  const detailColumnNode = findNode(dialogNode, (_node, cls) => cls.includes('flex min-h-0 flex-col'));
  const detailColumnMapped = detailColumnNode ? mapTailwindClasses(classOf(detailColumnNode)).style : {};
  const dialogHeaderNode = findNode(skillsRoot, (node, cls) => node.tag === 'DialogHeader' && cls.includes('border-b border-popover-border'));
  const dialogHeaderMapped = mapped(dialogHeaderNode, 'px-4 pt-4 pb-3', report, skillsPath);
  const dialogTitleNode = findNode(skillsRoot, (node, cls) => node.tag === 'DialogTitle' && cls.includes('truncate pr-8'));
  const dialogTitleMapped = mapped(dialogTitleNode, 'pr-8', report, skillsPath);
  const detailBodyNode = findNode(skillsRoot, (_node, cls) => cls.includes('min-h-0 space-y-4 overflow-auto px-4 py-5'));
  const detailBodyMapped = mapped(detailBodyNode, 'px-4 py-5', report, skillsPath);
  const detailDescriptionBlockNode = findNode(skillsRoot, (_node, cls) => cls.includes('grid gap-1.5'));
  const detailDescriptionBlockMapped = mapped(detailDescriptionBlockNode, 'gap-1.5', report, skillsPath);
  const detailDescriptionTextNode = findNode(skillsRoot, (_node, cls) => cls.includes('max-h-40 overflow-auto whitespace-pre-wrap'));
  const detailDescriptionTextMapped = mapped(detailDescriptionTextNode, 'max-h-40', report, skillsPath);
  const detailGridNode = findNode(skillsRoot, (_node, cls) => cls.includes('grid grid-cols-2 gap-x-6 gap-y-3'));
  const detailGridMapped = mapped(detailGridNode, 'gap-x-6', report, skillsPath);
  const detailFieldLabelNode = detailFieldRoot ? detailFieldRoot.children?.find((node) => classOf(node).includes('font-medium')) : null;
  const detailFieldLabelMapped = detailFieldLabelNode ? mapTailwindClasses(classOf(detailFieldLabelNode)).style : {};
  const detailFieldValueNode = detailFieldRoot ? detailFieldRoot.children?.find((node) => classOf(node).includes('mt-1')) : null;
  const detailFieldValueMapped = detailFieldValueNode ? mapTailwindClasses(classOf(detailFieldValueNode)).style : {};
  const pathValueNode = findNode(pathFieldRoot, (node, cls) => node.tag === 'Button' && cls.includes('font-mono'));
  const pathValueMapped = pathValueNode ? mapTailwindClasses(classOf(pathValueNode)).style : {};
  const pathIconNode = findNode(pathFieldRoot, (node) => node.tag === 'ExternalLink');
  const pathIconMapped = classOf(pathIconNode) ? mapTailwindClasses(classOf(pathIconNode)).style : {};

  if (!rowRoot) report.push({ source: skillsPath, reason: 'renderSkillRow JSX missing', impact: 'skills row geometry cannot be generated faithfully' });
  if (rowRoot && !pluginStoreAvatarNode) report.push({ source: skillsPath, reason: 'PluginStoreAvatar conditional missing from renderSkillRow', impact: 'plugin skill icon semantics cannot be generated faithfully' });
  if (pluginStoreAvatarNode && !pluginFallbackUsesBlocks) report.push({ source: pluginIconPath, reason: 'PluginIcon Blocks fallback missing', impact: 'unbranded plugin skill icon fallback cannot be generated faithfully' });
  if (classOf(dialogNode).includes('max-h-[min(80vh,640px)]') && dialogMapped.maxHeight === undefined) {
    report.push({ source: skillsPath, reason: 'CSS viewport min() dialog max-height requires native extension', impact: 'using the extracted 640px upper bound in the first Blood adapter' });
  }
  if (mapTailwindClasses(emptyContainerClasses).style.borderStyle === 'dashed') {
    report.push({ source: emptyPath, reason: 'target renderer does not yet support dashed borders in native Style', impact: 'empty-state border is represented as a solid measured border in the first Blood adapter and recorded here rather than silently dropped' });
  }

  const labels = {
    skillsTab: readLocaleString(localePath, 'settings.plugin.tab.skills', report),
    searchPlaceholder: readLocaleString(localePath, 'settings.skills.searchPlaceholder', report),
    importAction: readLocaleString(localePath, 'settings.skills.import.action', report),
    installed: readLocaleString(localePath, 'settings.plugin.skills.installed', report),
    emptyInstalledTitle: readLocaleString(localePath, 'settings.plugin.skills.emptyInstalledTitle', report),
    emptyInstalledDescription: readLocaleString(localePath, 'settings.plugin.skills.emptyInstalledDescription', report),
    searchEmpty: readLocaleString(localePath, 'settings.plugin.skills.searchEmpty', report),
    newSkill: readLocaleString(localePath, 'settings.plugin.skills.newSkill', report),
    createAction: readLocaleString(localePath, 'settings.create.action', report),
    noDescription: readLocaleString(localePath, 'settings.skills.noDescription', report),
    deleteTitle: readLocaleString(localePath, 'settings.skills.delete.title', report),
    deleteDescriptionTemplate: readLocaleString(localePath, 'settings.skills.delete.description', report),
    createOpen: readLocaleString(localePath, 'settings.skills.create.open', report),
    importOpen: readLocaleString(localePath, 'settings.skills.import.open', report),
    detailDescription: readLocaleString(localePath, 'settings.skills.detail.description', report),
    detailPath: readLocaleString(localePath, 'settings.skills.detail.path', report),
    detailOpenPath: readLocaleString(localePath, 'settings.skills.detail.openPath', report),
    detailScope: readLocaleString(localePath, 'settings.skills.detail.scope', report),
    detailStatus: readLocaleString(localePath, 'settings.skills.detail.status', report),
    detailEnabled: readLocaleString(localePath, 'settings.skills.detail.enabled', report),
    detailDisabled: readLocaleString(localePath, 'settings.skills.detail.disabled', report),
    scopePersonal: readLocaleString(localePath, 'settings.skills.scope.personal', report),
    scopeWorkspaceFallback: readLocaleString(localePath, 'settings.skills.scope.workspaceFallback', report),
    scopePlugin: readLocaleString(localePath, 'settings.skills.scope.plugin', report),
    refresh: readLocaleString(localePath, 'common.refresh', report),
    delete: readLocaleString(localePath, 'common.delete', report),
    cancel: readLocaleString(localePath, 'common.cancel', report),
  };

  const grouping = {
    ...analyzeSkillGrouping(groupingPath, skillsPath, report),
    ...analyzeCapabilityProjection(projectionPath, report),
  };

  const spec = {
    rootGap: requiredNumber(skillsRootMapped.childGapY, 'rootGap', report, skillsPath),
    groupsGap: requiredNumber(groupsMapped.childGapY, 'groupsGap', report, skillsPath),
    sectionGap: requiredNumber(sectionMapped.childGapY, 'sectionGap', report, skillsPath),
    headerHeight: requiredNumber(groupHeaderMapped.height, 'headerHeight', report, groupPath),
    headerGap: requiredNumber(groupHeaderMapped.gap, 'headerGap', report, groupPath),
    headerTitleFont: fontTokenSize(groupHeaderMapped, report, groupPath),
    listRadius: requiredNumber(listMapped.borderRadius, 'listRadius', report, groupPath),
    separatorHeight: requiredNumber(separatorMapped.height, 'separatorHeight', report, groupPath),
    separatorAlpha: typeof separatorMapped.background?.alpha === 'number' ? separatorMapped.background.alpha : 0,
    rowGap: requiredNumber(rowMapped.gap, 'rowGap', report, skillsPath),
    rowPadX: requiredNumber(rowMapped.padding?.x, 'rowPadX', report, skillsPath),
    rowPadY: requiredNumber(rowMapped.padding?.y, 'rowPadY', report, skillsPath),
    rowIconBox: requiredNumber(iconBoxMapped.width, 'rowIconBox', report, skillsPath),
    rowIconRadius: requiredNumber(iconBoxMapped.borderRadius, 'rowIconRadius', report, skillsPath),
    rowIconSize: requiredNumber(wandMapped.width, 'rowIconSize', report, skillsPath),
    rowPluginUsesStoreAvatar: pluginStoreAvatarNode ? 1 : 0,
    rowPluginFallbackBlocks: pluginFallbackUsesBlocks ? 1 : 0,
    rowTitleGap: requiredNumber(titleLineMapped.gap, 'rowTitleGap', report, skillsPath),
    rowTitleFont: fontTokenSize(titleMapped, report, skillsPath),
    rowDescriptionGap: requiredNumber(descriptionMapped.margin?.top, 'rowDescriptionGap', report, skillsPath),
    rowDescriptionFont: fontTokenSize(descriptionMapped, report, skillsPath),
    rowActionGap: requiredNumber(rowActionsMapped.gap, 'rowActionGap', report, skillsPath),
    rowDeleteIconSize: requiredNumber(trashMapped.width, 'rowDeleteIconSize', report, skillsPath),
    headerActionsGap: requiredNumber(headerActionsMapped.gap, 'headerActionsGap', report, headerActionsPath),
    emptyRadius: requiredNumber(emptyMapped.borderRadius, 'emptyRadius', report, emptyPath),
    emptyBorderWidth: requiredNumber(emptyMapped.borderWidth, 'emptyBorderWidth', report, emptyPath),
    emptyPadX: requiredNumber(emptyMapped.padding?.x, 'emptyPadX', report, emptyPath),
    emptyPadY: requiredNumber(emptyMapped.padding?.y, 'emptyPadY', report, emptyPath),
    emptyGap: requiredNumber(emptyMapped.gap, 'emptyGap', report, emptyPath),
    emptyTextGap: requiredNumber(emptyTextMapped.childGapY, 'emptyTextGap', report, emptyPath),
    emptyActionsGap: requiredNumber(emptyActionsMapped.gap, 'emptyActionsGap', report, emptyPath),
    emptyActionCount: emptyActionSemantics.count,
    emptyNewActionFirst: emptyActionSemantics.newIndex === 0 ? 1 : 0,
    emptyImportActionSecond: emptyActionSemantics.importIndex === 1 ? 1 : 0,
    emptyNewVariantDefault: emptyActionSemantics.newVariantDefault,
    emptyImportVariantOutline: emptyActionSemantics.importVariantOutline,
    emptyActionsSizeLg: emptyActionSemantics.bothSizeLg,
    emptyNewUsesPlusIcon: emptyActionSemantics.newUsesPlusIcon,
    emptyImportUsesImportIcon: emptyActionSemantics.importUsesImportIcon,
    emptyActionIconsInlineStart: emptyActionSemantics.iconsInlineStart,
    emptyImportDisabledWithoutUserScope: emptyActionSemantics.importDisabledWithoutUserScope,
    detailMaxWidth: requiredNumber(dialogMapped.maxWidth, 'detailMaxWidth', report, skillsPath),
    detailMaxHeight: 640,
    detailRadius: requiredNumber(dialogMapped.borderRadius, 'detailRadius', report, skillsPath),
    detailBorderWidth: requiredNumber(dialogMapped.borderWidth, 'detailBorderWidth', report, skillsPath),
    detailHeaderBorderWidth: requiredNumber(dialogHeaderMapped.borderWidth?.b, 'detailHeaderBorderWidth', report, skillsPath),
    detailTextLineHeightEm: typeof dialogMapped.lineHeightEm === 'number' ? dialogMapped.lineHeightEm : 0,
    detailCloseInset: requiredNumber(dialogCloseMapped.top, 'detailCloseInset', report, dialogPrimitivePath),
    detailHeaderPadX: requiredNumber(dialogHeaderMapped.padding?.x, 'detailHeaderPadX', report, skillsPath),
    detailHeaderPadTop: requiredNumber(dialogHeaderMapped.padding?.top, 'detailHeaderPadTop', report, skillsPath),
    detailHeaderPadBottom: requiredNumber(dialogHeaderMapped.padding?.bottom, 'detailHeaderPadBottom', report, skillsPath),
    detailTitlePadRight: requiredNumber(dialogTitleMapped.padding?.right, 'detailTitlePadRight', report, skillsPath),
    detailTitleFont: fontTokenSize(dialogTitleMapped, report, skillsPath),
    detailTitleLineHeight: fontTokenSize(dialogTitleMapped, report, skillsPath) * (typeof dialogMapped.lineHeightEm === 'number' ? dialogMapped.lineHeightEm : 0),
    detailBodyGap: requiredNumber(detailBodyMapped.childGapY, 'detailBodyGap', report, skillsPath),
    detailBodyPadX: requiredNumber(detailBodyMapped.padding?.x, 'detailBodyPadX', report, skillsPath),
    detailBodyPadY: requiredNumber(detailBodyMapped.padding?.y, 'detailBodyPadY', report, skillsPath),
    detailDescriptionBlockGap: requiredNumber(detailDescriptionBlockMapped.gap, 'detailDescriptionBlockGap', report, skillsPath),
    detailDescriptionMaxHeight: requiredNumber(detailDescriptionTextMapped.maxHeight, 'detailDescriptionMaxHeight', report, skillsPath),
    detailDescriptionLineHeightEm: typeof detailDescriptionTextMapped.lineHeightEm === 'number' ? detailDescriptionTextMapped.lineHeightEm : 0,
    detailGridGapX: requiredNumber(detailGridMapped.gapX, 'detailGridGapX', report, skillsPath),
    detailGridGapY: requiredNumber(detailGridMapped.gapY, 'detailGridGapY', report, skillsPath),
    detailFieldLabelFont: fontTokenSize(detailFieldLabelMapped, report, skillsPath),
    detailFieldLineHeight: fontTokenSize(detailFieldLabelMapped, report, skillsPath) * (typeof dialogMapped.lineHeightEm === 'number' ? dialogMapped.lineHeightEm : 0),
    detailFieldValueGap: requiredNumber(detailFieldValueMapped.margin?.top, 'detailFieldValueGap', report, skillsPath),
    detailFieldValueFont: fontTokenSize(detailFieldValueMapped, report, skillsPath),
    detailPathIconSize: requiredNumber(pathIconMapped.width, 'detailPathIconSize', report, skillsPath),
    detailPathIconOffsetY: typeof pathIconMapped.top === 'number' ? pathIconMapped.top : 0,
    detailPathButtonHeight: fontTokenSize(detailFieldValueMapped, report, skillsPath) * (typeof dialogMapped.lineHeightEm === 'number' ? dialogMapped.lineHeightEm : 0) + (typeof pathIconMapped.top === 'number' ? pathIconMapped.top : 0) * 2,
    detailPathGap: requiredNumber(pathValueMapped.gap, 'detailPathGap', report, skillsPath),
  };
  if (spec.separatorAlpha === 0) report.push({ source: groupPath, reason: 'required separator alpha missing: bg-border/50', impact: 'skill list separators cannot be generated faithfully' });

  const fields = Object.entries(spec);
  const source = `// @generated by tools/zcode-ui-port from ZCode skills settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeSkillsSpec {
${fields.map(([name, value]) => `    pub ${name.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`)}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_skills_spec() -> ZCodeSkillsSpec {
    ZCodeSkillsSpec {}
}

${Object.entries(labels).map(([key, value]) => {
  const snake = key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
  return `pub fn zcode_skills_${snake}_label() -> str {\n    ${bloodString(value)}.clone()\n}`;
}).join('\n\n')}
`;
  return { spec, labels, grouping, blood: source, report, boundaries: adapterBoundaries(skillsPath, importPath, projectionPath) };
}

export function writeGeneratedSkills(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodSkills(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
