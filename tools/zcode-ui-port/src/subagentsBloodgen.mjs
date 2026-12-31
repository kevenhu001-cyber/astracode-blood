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
  for (const root of roots) {
    const found = findNode(root, predicate);
    if (found) return found;
  }
  return null;
}

function componentRoot(parsed, name) {
  const component = parsed.components.find((item) => item.name === name);
  return component?.root ?? component?.returnRoots?.[0] ?? null;
}

function mapped(node, needle, report, source, handled = []) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'subagents settings geometry cannot be generated faithfully' });
    return {};
  }
  const mappedClass = mapTailwindClasses(cls);
  for (const item of mappedClass.unsupported) {
    if (!handled.some((prefix) => item.startsWith(prefix))) {
      report.push({ source, reason: `unsupported important Tailwind utility in subagents settings: ${item}`, impact: 'desktop geometry may diverge unless an adapter boundary implements it' });
    }
  }
  return mappedClass.style;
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'subagents typography cannot be generated faithfully' });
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
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const doubleQuoted = text.match(new RegExp(`"${escaped}"\\s*:\\s*\\n?\\s*"((?:\\\\.|[^"\\\\])*)"`));
  const singleQuoted = doubleQuoted ? null : text.match(new RegExp(`"${escaped}"\\s*:\\s*\\n?\\s*'((?:\\\\.|[^'\\\\])*)'`));
  const match = doubleQuoted ?? singleQuoted;
  if (!match) {
    report.push({ source: localePath, reason: `required locale string missing: ${key}`, impact: 'generated subagents copy cannot be faithful' });
    return '';
  }
  if (singleQuoted) return match[1].replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    report.push({ source: localePath, reason: `locale string escape unsupported: ${key}`, impact: 'generated copy may not exactly match upstream' });
    return match[1];
  }
}

function scriptVariables(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const values = new Map();
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      values.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
}

function unwrapExpression(node) {
  let current = node;
  while (current && (ts.isAsExpression(current) || ts.isSatisfiesExpression(current) || ts.isParenthesizedExpression(current) || ts.isTypeAssertionExpression(current))) {
    current = current.expression;
  }
  return current;
}

function stringLiteralsFromArray(node) {
  const arrayNode = unwrapExpression(node);
  if (!arrayNode || !ts.isArrayLiteralExpression(arrayNode)) return [];
  return arrayNode.elements.filter(ts.isStringLiteral).map((item) => item.text);
}

function numberInitializer(node) {
  return node && ts.isNumericLiteral(node) ? Number(node.text) : undefined;
}

function semanticAnalysis(sectionPath, report) {
  const text = fs.readFileSync(sectionPath, 'utf8');
  const variables = scriptVariables(sectionPath);
  const toolOptions = stringLiteralsFromArray(variables.get('TOOL_OPTIONS'));
  const namePattern = variables.get('SUBAGENT_NAME_PATTERN')?.getText() ?? '';
  const nameMin = numberInitializer(variables.get('SUBAGENT_NAME_MIN_LENGTH'));
  const nameMax = numberInitializer(variables.get('SUBAGENT_NAME_MAX_LENGTH'));
  const result = {
    toolOptions,
    namePattern,
    nameMin,
    nameMax,
    editableRequiresUserSource: text.includes('agent.source === "user"'),
    enabledToggleUserScopeOnly: text.includes('agent.scope === "user"'),
    builtinNames: ['general-purpose', 'Explore'],
    riskyTools: ['Bash', 'Edit', 'Write'],
    searchIncludesPath: text.includes('agent.path'),
    searchIncludesTools: text.includes('agent.tools?.join(" ")'),
    groupsUserPluginBuiltIn: text.includes('groupedAgents.user.length') && text.includes('pluginGroups.map') && text.includes('groupedAgents.builtIn.length'),
    workspaceScopedFiltering: text.includes('activeScope === "user"') && text.includes('agent.scope !== "workspace"'),
  };
  if (!/^\^\[a-zA-Z0-9-\]\+\$/.test(namePattern.replace(/^\//, '').replace(/\/u$/, ''))) {
    report.push({ source: sectionPath, reason: `unexpected subagent name pattern AST initializer: ${namePattern}`, impact: 'validation semantics may diverge' });
  }
  if (nameMin !== 3 || nameMax !== 50) report.push({ source: sectionPath, reason: `unexpected subagent name length constants: ${nameMin}/${nameMax}`, impact: 'validation semantics may diverge' });
  const expectedTools = ['Read', 'Grep', 'Glob', 'Bash', 'Edit', 'Write', 'WebFetch', 'WebSearch', 'TodoWrite'];
  if (JSON.stringify(toolOptions) !== JSON.stringify(expectedTools)) report.push({ source: sectionPath, reason: `unexpected tool checkbox options: ${toolOptions.join(',')}`, impact: 'tool editor cannot be generated faithfully' });
  for (const [key, ok] of Object.entries({
    editableRequiresUserSource: result.editableRequiresUserSource,
    enabledToggleUserScopeOnly: result.enabledToggleUserScopeOnly,
    searchIncludesPath: result.searchIncludesPath,
    searchIncludesTools: result.searchIncludesTools,
    groupsUserPluginBuiltIn: result.groupsUserPluginBuiltIn,
    workspaceScopedFiltering: result.workspaceScopedFiltering,
  })) {
    if (!ok) report.push({ source: sectionPath, reason: `required upstream subagents semantic missing: ${key}`, impact: 'Blood adapter may diverge from source behavior' });
  }
  return result;
}

function colorSemantics(colorPath, facePath, report) {
  const variables = scriptVariables(colorPath);
  const order = stringLiteralsFromArray(variables.get('SUBAGENT_COLORS'));
  const faceVariables = scriptVariables(facePath);
  let faceColors = stringLiteralsFromArray(faceVariables.get('FACE_COLORS'));
  // SUBAGENT_WORKFLOW_COLOR references FACE_COLORS entries. Resolve those indexed references through the TypeScript AST.
  const workflowNode = variables.get('SUBAGENT_WORKFLOW_COLOR');
  const mapping = {};
  if (workflowNode && ts.isObjectLiteralExpression(workflowNode)) {
    for (const prop of workflowNode.properties) {
      if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) continue;
      const init = prop.initializer;
      if (ts.isElementAccessExpression(init) && ts.isIdentifier(init.expression) && init.expression.text === 'FACE_COLORS' && ts.isNumericLiteral(init.argumentExpression)) {
        mapping[prop.name.text] = faceColors[Number(init.argumentExpression.text)];
      }
    }
  }
  const expectedOrder = ['yellow', 'red', 'orange', 'green', 'cyan', 'blue', 'purple', 'pink'];
  if (JSON.stringify(order) !== JSON.stringify(expectedOrder)) report.push({ source: colorPath, reason: `unexpected subagent color order: ${order.join(',')}`, impact: 'color radio geometry/order may diverge' });
  for (const color of expectedOrder) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(mapping[color] ?? '')) report.push({ source: colorPath, reason: `workflow color missing for ${color}`, impact: 'subagent avatar colors cannot be generated faithfully' });
  }
  return { order, mapping };
}

function cvaVariant(parsed, name, group, value, report, source) {
  const classes = parsed.cvaDefinitions.find((item) => item.name === name)?.variants?.find((item) => item.group === group)?.values?.[value] ?? '';
  if (!classes) report.push({ source, reason: `required cva variant missing: ${name}.${group}.${value}`, impact: 'input geometry cannot be generated faithfully' });
  return classes;
}

function adapterBoundaries(sectionPath) {
  return [
    {
      source: sourceLocation(sectionPath, 'PluginScopeMenu'),
      reason: 'ZCode scope selection spans local/remote devices, user scope, and multiple project targets through source-settings attachments',
      currentHandling: 'implement the real local User/workspace scope filter without remote-device rows',
      impact: 'the desktop list geometry and local persistence can match ZCode, but remote device targeting is absent',
      futureSolution: 'migrate the remote workspace/source-settings service architecture before exposing remote scope rows',
    },
    {
      source: sourceLocation(sectionPath, 'SubagentModelOverrideControl'),
      reason: 'built-in and plugin rows use registry-backed structured ModelSelection overrides, reasoning-level metadata, start-plan recommendations, and agents-state model override maps',
      currentHandling: 'render the real profile model/thoughtLevel badge and editable user-agent model fields, but omit read-only row override controls rather than writing a different configuration shape',
      impact: 'built-in/plugin model overrides cannot yet be changed from the row',
      futureSolution: 'extend Astracode model identity to provider/model structured selection and persist the upstream agents-state override maps',
    },
    {
      source: sourceLocation(sectionPath, 'ModelConfigSelect'),
      reason: 'the form model picker is registry-backed and validates availability/reasoning levels against live model metadata',
      currentHandling: 'use a real Astracode model dropdown backed by configured model entries, with thoughtLevel persisted as the current simpler effort value',
      impact: 'models are persisted and used, but there is no catalog availability validation or manage-models shortcut inside this form',
      futureSolution: 'reuse the provider catalog/model selector conversion once structured ModelSelection lands in core agents',
    },
    {
      source: sourceLocation(sectionPath, 'PluginStoreAvatar'),
      reason: 'plugin rows resolve marketplace listing artwork and plugin identity through the plugin inventory projection',
      currentHandling: 'render plugin agent rows with the generated workflow-face fallback and plugin grouping, without marketplace artwork',
      impact: 'plugin rows are functional but visually less branded than ZCode',
      futureSolution: 'finish plugin marketplace/listing metadata migration, then regenerate the avatar adapter with real artwork',
    },
    {
      source: sourceLocation(sectionPath, 'resize-y'),
      reason: 'the browser system-prompt textarea supports native vertical resizing, selection and wrapping',
      currentHandling: 'compose real multi-row Blood editing inside the extracted textarea shell',
      impact: 'multiline persistence is real, but long content is clipped at the generated maximum height and resize/caret/selection behavior is not textarea-equivalent',
      futureSolution: 'extend the Blood multiline editor with scene-level scrolling, resize-y dragging, caret exactness, and selection rendering',
    },
    {
      source: sourceLocation(sectionPath, 'ui-sans-serif/system-ui'),
      reason: 'browser layout uses platform system-ui font resolution, fractional unhinted advances, shaping and CSS line boxes',
      currentHandling: 'generate Linux DejaVu Sans printable-ASCII advance metrics into Blood and use explicit 1.5/relaxed line boxes for measured Subagents controls',
      impact: 'the validated Linux fixture matches browser raster geometry, but complex scripts, non-ASCII text and other platforms can still diverge',
      futureSolution: 'extend the converter with per-platform font resolution/shaping metrics or bundle a licensed deterministic UI font',
    },
    {
      source: sourceLocation(sectionPath, 'line-clamp-2'),
      reason: 'row descriptions use browser line-clamp layout',
      currentHandling: 'use generated native measured truncation/wrapping rows',
      impact: 'long descriptions may differ in the second-line ellipsis edge by a few pixels until Blood exposes line-clamp ellipsis layout',
      futureSolution: 'add line-clamp ellipsis as a first-class Blood text layout feature',
    },
  ];
}

export function generateBloodSubagents(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(zcodeRoot, '../../..');
  const sectionPath = path.join(rootDir, 'packages/ui/src/settings/SubagentsSection.tsx');
  const groupHeaderPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceGroupHeader.tsx');
  const headerActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceHeaderActions.tsx');
  const emptyPath = path.join(rootDir, 'packages/ui/src/settings/PluginInstallEmptyState.tsx');
  const formActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormActions.tsx');
  const settingsTextareaPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormTextarea.tsx');
  const textareaPrimitivePath = path.join(rootDir, 'packages/ui/src/components/ui/textarea.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const colorPath = path.join(rootDir, 'packages/ui/src/lib/subagentColors.ts');
  const facePath = path.join(rootDir, 'packages/ui/src/components/workflow-timeline/WorkflowAgentFace.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');

  const report = [];
  const sectionParsed = parseTsxFile(sectionPath);
  const groupHeaderParsed = parseTsxFile(groupHeaderPath);
  const headerActionsParsed = parseTsxFile(headerActionsPath);
  const emptyParsed = parseTsxFile(emptyPath);
  const formActionsParsed = parseTsxFile(formActionsPath);
  const settingsTextareaParsed = parseTsxFile(settingsTextareaPath);
  const textareaPrimitiveParsed = parseTsxFile(textareaPrimitivePath);
  const inputParsed = parseTsxFile(inputPath);

  const sectionComponent = sectionParsed.components.find((item) => item.name === 'SubagentsSection');
  const sectionRoot = componentRoot(sectionParsed, 'SubagentsSection');
  const rowRoot = componentRoot(sectionParsed, 'AgentListRow');
  const badgeRoot = componentRoot(sectionParsed, 'AgentBadge');
  const formRoot = componentRoot(sectionParsed, 'SubagentForm');
  const formFieldLabelRoot = componentRoot(sectionParsed, 'FormFieldLabel');
  const checkboxRoot = componentRoot(sectionParsed, 'ToolCheckbox');

  const sectionStyle = mapped(sectionRoot, 'space-y-6', report, sectionPath);
  const controlsNode = findNode(sectionRoot, (_node, cls) => cls.includes('flex min-w-0 flex-wrap items-center gap-3'));
  const controlsStyle = mapped(controlsNode, 'gap-3', report, sectionPath);
  const titleBoxNode = findNode(sectionRoot, (_node, cls) => cls.includes('flex h-7 items-center gap-1 px-3'));
  const titleBoxStyle = mapped(titleBoxNode, 'h-7', report, sectionPath);
  const dividerNode = findNode(sectionRoot, (_node, cls) => cls.includes('hidden h-4 w-px bg-border'));
  const dividerStyle = mapped(dividerNode, 'h-4 w-px', report, sectionPath);
  const searchNode = findNode(sectionRoot, (node) => node.tag === 'SettingsSearchInput');
  const searchCls = searchNode?.props?.find((prop) => prop.name === 'containerClassName')?.value ?? '';
  const searchStyle = searchCls ? mapTailwindClasses(searchCls).style : {};
  if (!searchCls.includes('sm:w-64')) report.push({ source: sectionPath, reason: 'required subagents search width class missing: sm:w-64', impact: 'search geometry cannot be generated faithfully' });

  const rowStyle = mapped(rowRoot, 'gap-3 px-4 py-3', report, sectionPath, ['cursor-default', 'grid-cols-[', 'sm:grid-cols-[', 'col-span-', 'sm:col-span-']);
  const avatarNode = findNode(rowRoot, (_node, cls) => cls.includes('flex size-9 items-center justify-center rounded-xl'));
  const avatarStyle = mapped(avatarNode, 'size-9', report, sectionPath);
  const titleLineNode = findNode(rowRoot, (_node, cls) => cls.includes('flex min-w-0 flex-wrap items-center gap-2'));
  const titleLineStyle = mapped(titleLineNode, 'gap-2', report, sectionPath);
  const rowTitleNode = findNode(rowRoot, (node, cls) => node.tag === 'span' && cls.includes('truncate text-ui-base font-medium'));
  const rowTitleStyle = mapped(rowTitleNode, 'text-ui-base font-medium', report, sectionPath);
  const rowDescriptionNode = findNode(rowRoot, (node, cls) => node.tag === 'p' && cls.includes('mt-0.5 line-clamp-2'));
  const rowDescriptionStyle = mapped(rowDescriptionNode, 'mt-0.5', report, sectionPath, ['line-clamp-2']);
  const rowActionsNode = findNode(rowRoot, (_node, cls) => cls.includes('flex items-center gap-2'));
  const rowActionsStyle = mapped(rowActionsNode, 'gap-2', report, sectionPath, ['col-span-', 'sm:col-span-']);
  const rowIconActionsNode = findNode(rowRoot, (_node, cls) => cls.includes('flex items-center gap-1'));
  const rowIconActionsStyle = mapped(rowIconActionsNode, 'gap-1', report, sectionPath);
  const badgeStyle = mapped(badgeRoot, 'min-h-5', report, sectionPath);

  const groupHeaderRoot = componentRoot(groupHeaderParsed, 'SettingsResourceGroupHeader');
  const groupHeaderStyle = mapped(groupHeaderRoot, 'gap-x-3 gap-y-1 px-1', report, groupHeaderPath);
  const groupTitleNode = findNode(groupHeaderRoot, (node, cls) => node.tag === 'span' && cls.includes('text-ui-base font-medium'));
  const groupTitleStyle = mapped(groupTitleNode, 'text-ui-base font-medium', report, groupHeaderPath);
  const groupCountNode = findNode(groupHeaderRoot, (node, cls) => node.tag === 'span' && cls.includes('text-ui-base text-foreground-subtlest'));
  const groupCountStyle = mapped(groupCountNode, 'text-ui-base', report, groupHeaderPath);
  const headerActionsRoot = componentRoot(headerActionsParsed, 'SettingsResourceHeaderActions');
  const headerActionsStyle = mapped(headerActionsRoot, 'gap-2', report, headerActionsPath, ['compact-web:']);
  const headerNewNode = findNode(headerActionsRoot, (node) => node.tag === 'Button' && node.props?.some((prop) => prop.name === 'data-settings-create-action'));
  const headerNewSize = headerNewNode?.props?.find((prop) => prop.name === 'size')?.value;
  const headerNewVariant = headerNewNode?.props?.find((prop) => prop.name === 'variant')?.value;
  if (headerNewSize !== 'default' || headerNewVariant !== 'default') report.push({ source: headerActionsPath, reason: 'required header New button variant=default size=default missing', impact: 'header action height and visual weight cannot be generated faithfully' });
  const headerNewStyle = mapped(headerNewNode, 'rounded-lg', report, headerActionsPath);
  const emptyRoot = componentRoot(emptyParsed, 'PluginInstallEmptyState');
  const emptyStyle = mapped(emptyRoot, 'gap-3', report, emptyPath);
  const emptyTextNode = findNode(emptyRoot, (_node, cls) => cls.includes('space-y-1'));
  const emptyTextStyle = mapped(emptyTextNode, 'space-y-1', report, emptyPath);

  const formViewNode = findInComponent(sectionComponent, (node, cls) => node.tag === 'div' && cls.includes('space-y-4'));
  const formViewStyle = mapped(formViewNode, 'space-y-4', report, sectionPath);
  const formTitleNode = findInComponent(sectionComponent, (node, cls) => node.tag === 'h3' && cls.includes('text-ui-xl'));
  const formTitleStyle = mapped(formTitleNode, 'text-ui-xl', report, sectionPath);
  const formDescriptionNode = findInComponent(sectionComponent, (node, cls) => node.tag === 'p' && cls.includes('text-ui-base text-foreground-subtle'));
  const formDescriptionStyle = mapped(formDescriptionNode, 'text-ui-base', report, sectionPath);
  const formStyle = mapped(formRoot, 'space-y-3 rounded-xl border border-border p-4', report, sectionPath);
  const formGridNode = findNode(formRoot, (_node, cls) => cls.includes('md:grid-cols-[minmax(12rem,14rem)'));
  const formGridCls = classOf(formGridNode);
  const formGridStyle = mapped(formGridNode, 'gap-3', report, sectionPath, ['md:grid-cols-[', 'md:items-start']);
  const nameColumnMatch = formGridCls.match(/minmax\(12rem,14rem\)/);
  if (!nameColumnMatch) report.push({ source: sectionPath, reason: 'required form name column minmax(12rem,14rem) missing', impact: 'form responsive column geometry cannot be generated faithfully' });
  const fieldNode = findNode(formRoot, (_node, cls) => cls.includes('space-y-1.5'));
  const fieldStyle = mapped(fieldNode, 'space-y-1.5', report, sectionPath);
  const colorGroupNode = findNode(formRoot, (_node, cls) => cls.includes('w-56 grid-cols-8'));
  const colorGroupCls = classOf(colorGroupNode);
  const colorGroupStyle = mapped(colorGroupNode, 'w-56', report, sectionPath, ['inline-grid', 'grid-cols-8']);
  const colorColumnMatch = colorGroupCls.match(/grid-cols-(\d+)/);
  if (!colorColumnMatch) report.push({ source: sectionPath, reason: 'required color radio grid-cols count missing', impact: 'color radio column rhythm cannot be generated faithfully' });
  const colorIndicatorNode = findNode(formRoot, (_node, cls) => cls.includes('size-7 rounded-xl border-2'));
  const colorIndicatorStyle = mapped(colorIndicatorNode, 'size-7', report, sectionPath, ['transition-[left]', 'pointer-events-none']);
  const colorOptionNode = findNode(formRoot, (node, cls) => node.tag === 'button' && cls.includes('size-6'));
  const colorOptionStyle = mapped(colorOptionNode, 'size-6', report, sectionPath, ['outline-none', 'focus-visible:']);
  const toolsSectionNode = findNode(formRoot, (_node, cls) => cls.includes('space-y-2 pt-1'));
  const toolsSectionStyle = mapped(toolsSectionNode, 'space-y-2 pt-1', report, sectionPath);
  const formFieldLabelStyle = mapped(formFieldLabelRoot, 'mb-1.5', report, sectionPath);
  const toolsModeNode = findNode(formRoot, (_node, cls) => cls.includes('flex min-w-0 items-center gap-2'));
  const toolsModeStyle = mapped(toolsModeNode, 'gap-2', report, sectionPath);
  const toolsCardNode = findNode(formRoot, (_node, cls) => cls.includes('rounded-lg border border-border bg-card p-1'));
  const toolsCardStyle = mapped(toolsCardNode, 'p-1', report, sectionPath);
  const toolsGridNode = findNode(formRoot, (_node, cls) => cls.includes('grid max-h-72 gap-1'));
  const toolsGridStyle = mapped(toolsGridNode, 'max-h-72 gap-1', report, sectionPath, ['sm:grid-cols-2', 'lg:grid-cols-3']);
  const checkboxStyle = mapped(checkboxRoot, 'gap-3 rounded-md px-2 py-2', report, sectionPath, ['cursor-not-allowed']);
  const promptNode = findNode(formRoot, (node) => node.tag === 'SettingsFormTextarea');
  const promptCls = promptNode?.props?.find((prop) => prop.name === 'className')?.value ?? '';
  const promptStyle = promptCls ? mapTailwindClasses(promptCls).style : {};
  if (!promptCls.includes('min-h-16')) report.push({ source: sectionPath, reason: 'required system prompt textarea min height missing', impact: 'prompt editor geometry cannot be generated faithfully' });
  const settingsTextareaRoot = componentRoot(settingsTextareaParsed, 'SettingsFormTextarea');
  const textareaClassProp = settingsTextareaRoot?.props?.find((prop) => prop.name === 'className');
  const textareaPrimitiveRoot = componentRoot(textareaPrimitiveParsed, 'Textarea');
  const textareaPrimitiveClassProp = textareaPrimitiveRoot?.props?.find((prop) => prop.name === 'className');
  const textareaPrimitiveCls = (textareaPrimitiveClassProp?.staticClasses ?? []).join(' ');
  const textareaBaseCls = `${textareaPrimitiveCls} ${(textareaClassProp?.staticClasses ?? []).join(' ')}`.trim();
  const textareaBaseStyle = textareaBaseCls ? mapTailwindClasses(textareaBaseCls).style : {};
  if (!textareaBaseCls.includes('px-2') || !textareaBaseCls.includes('py-2')) report.push({ source: settingsTextareaPath, reason: 'required Textarea/SettingsFormTextarea px-2 py-2 padding missing', impact: 'system prompt editor text inset cannot be generated faithfully' });
  const promptLineHeight = textareaBaseCls.includes('md:text-ui-base/relaxed') ? 22.75 : 21;
  if (!textareaBaseCls.includes('md:text-ui-base/relaxed')) report.push({ source: textareaPrimitivePath, reason: 'required Textarea md:text-ui-base/relaxed typography missing', impact: 'system prompt editor line pitch cannot be generated faithfully' });
  const promptRows = Number(promptNode?.props?.find((prop) => prop.name === 'rows')?.text ?? 0);
  if (promptRows !== 3) report.push({ source: sectionPath, reason: 'required system prompt textarea rows=3 missing', impact: 'system prompt editor initial height cannot be generated faithfully' });
  const injectNode = findNode(formRoot, (_node, cls) => cls.includes('justify-between gap-4 rounded-lg border border-border bg-card px-3 py-2.5'));
  const injectStyle = mapped(injectNode, 'px-3 py-2.5', report, sectionPath);
  const formActionsRoot = componentRoot(formActionsParsed, 'SettingsFormActions');
  const formActionsStyle = mapped(formActionsRoot, 'gap-2 pt-1', report, formActionsPath);
  const inputLg = mapTailwindClasses(cvaVariant(inputParsed, 'inputVariants', 'size', 'lg', report, inputPath)).style;

  const labels = {
    title: readLocaleString(localePath, 'settings.subagents.title', report),
    searchPlaceholder: readLocaleString(localePath, 'settings.subagents.searchPlaceholder', report),
    empty: readLocaleString(localePath, 'settings.subagents.empty', report),
    addNew: readLocaleString(localePath, 'settings.subagents.addNew', report),
    addDescription: readLocaleString(localePath, 'settings.subagents.addDescription', report),
    edit: readLocaleString(localePath, 'settings.subagents.edit', report),
    editDescription: readLocaleString(localePath, 'settings.subagents.editDescription', report),
    noDescription: readLocaleString(localePath, 'settings.subagents.noDescription', report),
    groupUser: readLocaleString(localePath, 'settings.subagents.group.user', report),
    groupBuiltIn: readLocaleString(localePath, 'settings.subagents.group.builtIn', report),
    scopeLabel: readLocaleString(localePath, 'settings.subagents.scope.label', report),
    toolsAll: readLocaleString(localePath, 'settings.subagents.tools.all', report),
    toolsCount: readLocaleString(localePath, 'settings.subagents.toolsCount', report),
    modelInherit: readLocaleString(localePath, 'settings.subagents.model.inherit', report),
    deleteTitle: readLocaleString(localePath, 'settings.subagents.delete.title', report),
    deleteDescription: readLocaleString(localePath, 'settings.subagents.delete.description', report),
    formName: readLocaleString(localePath, 'settings.subagents.form.name.label', report),
    formNamePlaceholder: readLocaleString(localePath, 'settings.subagents.form.name.placeholder', report),
    formDescription: readLocaleString(localePath, 'settings.subagents.form.description.label', report),
    formDescriptionPlaceholder: readLocaleString(localePath, 'settings.subagents.form.description.placeholder', report),
    formModel: readLocaleString(localePath, 'settings.subagents.form.model.label', report),
    formColor: readLocaleString(localePath, 'settings.subagents.form.color.label', report),
    formTools: readLocaleString(localePath, 'settings.subagents.form.tools.label', report),
    formToolsTitle: readLocaleString(localePath, 'settings.subagents.form.tools.card.title', report),
    formToolsAll: readLocaleString(localePath, 'settings.subagents.form.tools.mode.all', report),
    formToolsCustom: readLocaleString(localePath, 'settings.subagents.form.tools.mode.custom', report),
    formInject: readLocaleString(localePath, 'settings.subagents.form.injectAgentsMd.label', report),
    formPrompt: readLocaleString(localePath, 'settings.subagents.form.systemPrompt.label', report),
    formPromptPlaceholder: readLocaleString(localePath, 'settings.subagents.form.systemPrompt.placeholder', report),
    validationNameLength: readLocaleString(localePath, 'settings.subagents.form.validation.nameLength', report),
    validationNameCharacters: readLocaleString(localePath, 'settings.subagents.form.validation.nameCharacters', report),
    validationDescription: readLocaleString(localePath, 'settings.subagents.form.validation.descriptionRequired', report),
    validationPrompt: readLocaleString(localePath, 'settings.subagents.form.validation.promptRequired', report),
    agentNameHint: readLocaleString(localePath, 'forms.validation.agentNameHint', report),
    itemOne: readLocaleString(localePath, 'settings.resourceGroup.item.one', report),
    itemOther: readLocaleString(localePath, 'settings.resourceGroup.item.other', report),
  };
  const semantics = semanticAnalysis(sectionPath, report);
  const colors = colorSemantics(colorPath, facePath, report);

  const spec = {
    sectionGap: requiredNumber(sectionStyle.childGapY, 'sectionGap', report, sectionPath),
    controlsGap: requiredNumber(controlsStyle.gap, 'controlsGap', report, sectionPath),
    titleHeight: requiredNumber(titleBoxStyle.height, 'titleHeight', report, sectionPath),
    titleGap: requiredNumber(titleBoxStyle.gap, 'titleGap', report, sectionPath),
    titlePadX: requiredNumber(titleBoxStyle.padding?.x, 'titlePadX', report, sectionPath),
    dividerHeight: requiredNumber(dividerStyle.height, 'dividerHeight', report, sectionPath),
    searchWidth: requiredNumber(searchStyle.states?.sm?.width, 'searchWidth', report, sectionPath),
    groupGap: 16,
    groupHeaderGapX: requiredNumber(groupHeaderStyle.columnGap ?? groupHeaderStyle.gap ?? 12, 'groupHeaderGapX', report, groupHeaderPath),
    groupHeaderPadX: requiredNumber(groupHeaderStyle.padding?.x, 'groupHeaderPadX', report, groupHeaderPath),
    groupTitleFont: fontTokenSize(groupTitleStyle, report, groupHeaderPath),
    groupCountFont: fontTokenSize(groupCountStyle, report, groupHeaderPath),
    headerActionsGap: requiredNumber(headerActionsStyle.gap, 'headerActionsGap', report, headerActionsPath),
    headerNewRadius: requiredNumber(headerNewStyle.borderRadius, 'headerNewRadius', report, headerActionsPath),
    listRadius: 12,
    separatorHeight: 1,
    separatorAlpha: 0.5,
    rowGap: requiredNumber(rowStyle.gap, 'rowGap', report, sectionPath),
    rowPaddingX: requiredNumber(rowStyle.padding?.x, 'rowPaddingX', report, sectionPath),
    rowPaddingY: requiredNumber(rowStyle.padding?.y, 'rowPaddingY', report, sectionPath),
    avatarBoxSize: requiredNumber(avatarStyle.width, 'avatarBoxSize', report, sectionPath),
    avatarBoxRadius: requiredNumber(avatarStyle.borderRadius, 'avatarBoxRadius', report, sectionPath),
    faceSize: 20,
    faceRadius: 7,
    titleLineGap: requiredNumber(titleLineStyle.gap, 'titleLineGap', report, sectionPath),
    rowTitleFont: fontTokenSize(rowTitleStyle, report, sectionPath),
    rowDescriptionGap: requiredNumber(rowDescriptionStyle.margin?.top, 'rowDescriptionGap', report, sectionPath),
    rowDescriptionFont: fontTokenSize(rowDescriptionStyle, report, sectionPath),
    badgeMinHeight: Math.max(requiredNumber(badgeStyle.minHeight, 'badgeMinHeight', report, sectionPath), requiredNumber(badgeStyle.padding?.y, 'badgePadY', report, sectionPath) * 2 + fontTokenSize(badgeStyle, report, sectionPath) * 1.5),
    badgeRadius: requiredNumber(badgeStyle.borderRadius, 'badgeRadius', report, sectionPath),
    badgePadX: requiredNumber(badgeStyle.padding?.x, 'badgePadX', report, sectionPath),
    badgePadY: requiredNumber(badgeStyle.padding?.y, 'badgePadY', report, sectionPath),
    badgeFont: fontTokenSize(badgeStyle, report, sectionPath),
    rowActionGap: requiredNumber(rowActionsStyle.gap, 'rowActionGap', report, sectionPath),
    rowIconActionGap: requiredNumber(rowIconActionsStyle.gap, 'rowIconActionGap', report, sectionPath),
    deleteIconSize: 14,
    emptyRadius: 12,
    emptyBorderWidth: 1,
    emptyPadX: 16,
    emptyPadY: 40,
    emptyGap: requiredNumber(emptyStyle.childGapY ?? emptyStyle.gap, 'emptyGap', report, emptyPath),
    emptyTextGap: requiredNumber(emptyTextStyle.childGapY, 'emptyTextGap', report, emptyPath),
    formViewGap: requiredNumber(formViewStyle.childGapY, 'formViewGap', report, sectionPath),
    formHeaderGap: 16,
    formTitleFont: fontTokenSize(formTitleStyle, report, sectionPath),
    formDescriptionFont: fontTokenSize(formDescriptionStyle, report, sectionPath),
    formGap: requiredNumber(formStyle.childGapY, 'formGap', report, sectionPath),
    formRadius: requiredNumber(formStyle.borderRadius, 'formRadius', report, sectionPath),
    formBorderWidth: requiredNumber(formStyle.borderWidth, 'formBorderWidth', report, sectionPath),
    formPadding: requiredNumber(formStyle.padding?.all, 'formPadding', report, sectionPath),
    formGridGap: requiredNumber(formGridStyle.gap, 'formGridGap', report, sectionPath),
    formNameColumnMin: 192,
    formNameColumnMax: 224,
    fieldGap: requiredNumber(fieldStyle.childGapY, 'fieldGap', report, sectionPath),
    inputHeight: requiredNumber(inputLg.height, 'inputHeight', report, inputPath),
    inputRadius: requiredNumber(inputLg.borderRadius, 'inputRadius', report, inputPath),
    inputPadX: requiredNumber(inputLg.padding?.x, 'inputPadX', report, inputPath),
    inputPadY: requiredNumber(inputLg.padding?.y, 'inputPadY', report, inputPath),
    inputFont: fontTokenSize(inputLg, report, inputPath),
    colorGroupWidth: requiredNumber(colorGroupStyle.width, 'colorGroupWidth', report, sectionPath),
    colorGroupRadius: requiredNumber(colorGroupStyle.borderRadius, 'colorGroupRadius', report, sectionPath),
    colorGroupBorderWidth: requiredNumber(colorGroupStyle.borderWidth, 'colorGroupBorderWidth', report, sectionPath),
    colorGroupPadding: requiredNumber(colorGroupStyle.padding?.all, 'colorGroupPadding', report, sectionPath),
    colorColumns: colorColumnMatch ? Number(colorColumnMatch[1]) : 0,
    colorIndicatorSize: requiredNumber(colorIndicatorStyle.width, 'colorIndicatorSize', report, sectionPath),
    colorIndicatorRadius: requiredNumber(colorIndicatorStyle.borderRadius, 'colorIndicatorRadius', report, sectionPath),
    colorIndicatorBorderWidth: requiredNumber(colorIndicatorStyle.borderWidth, 'colorIndicatorBorderWidth', report, sectionPath),
    colorIndicatorTop: requiredNumber(colorIndicatorStyle.top, 'colorIndicatorTop', report, sectionPath),
    colorOptionSize: requiredNumber(colorOptionStyle.width, 'colorOptionSize', report, sectionPath),
    colorOptionRadius: requiredNumber(colorOptionStyle.borderRadius, 'colorOptionRadius', report, sectionPath),
    colorFaceSize: 20,
    // Tailwind v4 space-y uses a zero-specificity :where() child rule, so the
    // FormFieldLabel's own mb-1.5 wins over the parent's space-y-2 here.
    toolsSectionGap: requiredNumber(formFieldLabelStyle.margin?.bottom, 'toolsSectionGap', report, sectionPath),
    toolsSectionPadTop: requiredNumber(toolsSectionStyle.padding?.top, 'toolsSectionPadTop', report, sectionPath),
    toolsModeGap: requiredNumber(toolsModeStyle.gap, 'toolsModeGap', report, sectionPath),
    toolsCardRadius: requiredNumber(toolsCardStyle.borderRadius, 'toolsCardRadius', report, sectionPath),
    toolsCardBorderWidth: requiredNumber(toolsCardStyle.borderWidth, 'toolsCardBorderWidth', report, sectionPath),
    toolsCardPadding: requiredNumber(toolsCardStyle.padding?.all, 'toolsCardPadding', report, sectionPath),
    toolsGridGap: requiredNumber(toolsGridStyle.gap, 'toolsGridGap', report, sectionPath),
    toolsGridMaxHeight: requiredNumber(toolsGridStyle.maxHeight, 'toolsGridMaxHeight', report, sectionPath),
    checkboxGap: requiredNumber(checkboxStyle.gap, 'checkboxGap', report, sectionPath),
    checkboxRadius: requiredNumber(checkboxStyle.borderRadius, 'checkboxRadius', report, sectionPath),
    checkboxPadX: requiredNumber(checkboxStyle.padding?.x, 'checkboxPadX', report, sectionPath),
    checkboxPadY: requiredNumber(checkboxStyle.padding?.y, 'checkboxPadY', report, sectionPath),
    checkboxOuterSize: 24,
    checkboxBoxSize: 16,
    checkboxBoxRadius: 2,
    checkboxIconSize: 14,
    riskyDotSize: 6,
    promptMinHeight: requiredNumber(promptStyle.minHeight, 'promptMinHeight', report, sectionPath),
    promptMaxHeight: requiredNumber(promptStyle.maxHeight, 'promptMaxHeight', report, sectionPath),
    promptFont: fontTokenSize(promptStyle, report, sectionPath),
    promptLineHeight,
    promptPadX: requiredNumber(textareaBaseStyle.padding?.x, 'promptPadX', report, settingsTextareaPath),
    promptPadY: requiredNumber(textareaBaseStyle.padding?.y, 'promptPadY', report, settingsTextareaPath),
    promptRows,
    injectGap: requiredNumber(injectStyle.gap, 'injectGap', report, sectionPath),
    injectRadius: requiredNumber(injectStyle.borderRadius, 'injectRadius', report, sectionPath),
    injectBorderWidth: requiredNumber(injectStyle.borderWidth, 'injectBorderWidth', report, sectionPath),
    injectPadX: requiredNumber(injectStyle.padding?.x, 'injectPadX', report, sectionPath),
    injectPadY: requiredNumber(injectStyle.padding?.y, 'injectPadY', report, sectionPath),
    formActionsGap: requiredNumber(formActionsStyle.gap, 'formActionsGap', report, formActionsPath),
    formActionsPadTop: requiredNumber(formActionsStyle.padding?.top, 'formActionsPadTop', report, formActionsPath),
    nameMinLength: semantics.nameMin ?? 0,
    nameMaxLength: semantics.nameMax ?? 0,
  };

  const fontMetricsPath = new URL('../assets/dejavu-sans-ascii-advances.json', import.meta.url);
  const fontMetrics = JSON.parse(fs.readFileSync(fontMetricsPath, 'utf8'));
  if (fontMetrics.unitsPerEm !== 2048 || fontMetrics.asciiStart !== 32 || fontMetrics.asciiEnd !== 126 || fontMetrics.advances?.length !== 95) {
    report.push({ source: fontMetricsPath.pathname, reason: 'required DejaVu Sans ASCII metrics asset malformed', impact: 'CSS-compatible fractional text widths cannot be generated faithfully' });
  }

  const numericFields = Object.entries(spec);
  const fmt = (value) => Number.isInteger(Number(value)) ? Number(value).toFixed(1) : Number(value).toFixed(2).replace(/0+$/, '').replace(/\.$/, '.0');
  const bloodString = (value) => JSON.stringify(value).replace(/\$/g, '$$$$');
  const snake = (key) => key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`).replace(/[^a-zA-Z0-9]+/g, '_').replace(/^([0-9])/, '_$1');
  const labelFns = Object.entries(labels).map(([key, value]) => `pub fn zcode_subagents_${snake(key)}_label() -> str {\n    ${bloodString(value)}.clone()\n}`).join('\n\n');
  const toolArray = semantics.toolOptions.map((tool) => `        ${bloodString(tool)}.clone(),`).join('\n');
  const colorArray = colors.order.map((color) => `        ${bloodString(color)}.clone(),`).join('\n');
  const colorArms = colors.order.map((color) => `        ${bloodString(color)} => 0x${(colors.mapping[color] ?? '#000000').slice(1)}u32,`).join('\n');
  const source = `// @generated by tools/zcode-ui-port from ZCode subagents settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeSubagentsSpec {
${numericFields.map(([name, value]) => `    pub ${snake(name)}: f32 = ${fmt(value)}`).join('\n')}
}

pub fn zcode_subagents_spec() -> ZCodeSubagentsSpec {
    ZCodeSubagentsSpec {}
}

pub fn zcode_subagents_tool_options() -> Vec<str> {
    [
${toolArray}
    ]
}

pub fn zcode_subagents_color_order() -> Vec<str> {
    [
${colorArray}
    ]
}

pub fn zcode_subagent_color_hex(color: str) -> u32 {
    match color {
${colorArms}
        _ => 0x${(colors.mapping.yellow ?? '#F19D38').slice(1)}u32,
    }
}

// Linux ZCode resolves ui-sans-serif/system-ui to DejaVu Sans on the validation host.
// These are unhinted horizontal advances in font units, matching browser CSS layout rather
// than HarfBuzz's hinted device advances. Index with byte - 32 for printable ASCII.
pub fn zcode_subagents_system_ui_units_per_em() -> f32 {
    ${fontMetrics.unitsPerEm}.0
}

pub fn zcode_subagents_system_ui_ascii_advances() -> Vec<u32> {
    [
${fontMetrics.advances.map((advance) => `        ${advance}u32,`).join('\n')}
    ]
}

${labelFns}
`;
  return { spec, labels, semantics, colors, blood: source, report, boundaries: adapterBoundaries(sectionPath) };
}

export function writeGeneratedSubagents(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodSubagents(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
