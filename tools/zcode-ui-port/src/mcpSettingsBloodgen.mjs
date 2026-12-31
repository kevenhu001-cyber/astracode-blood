import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';
import { evaluateColor, extractBlock, parseCustomProperties, stripCssComments } from './cssTokens.mjs';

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

function componentRoot(parsed, name) {
  const component = parsed.components.find((item) => item.name === name);
  return component?.root ?? component?.returnRoots?.[0] ?? null;
}

function mapped(node, needle, report, source, handled = []) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'MCP settings geometry cannot be generated faithfully' });
    return {};
  }
  const mappedClass = mapTailwindClasses(cls);
  for (const item of mappedClass.unsupported) {
    if (!handled.some((prefix) => item.startsWith(prefix))) {
      report.push({ source, reason: `unsupported important Tailwind utility in MCP settings: ${item}`, impact: 'desktop geometry may diverge unless an adapter boundary implements it' });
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'MCP typography cannot be generated faithfully' });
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
    report.push({ source: localePath, reason: `required locale string missing: ${key}`, impact: 'generated MCP copy cannot be faithful' });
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

function semanticAnalysis(sharedPath, syncPath, report) {
  const sharedText = fs.readFileSync(sharedPath, 'utf8');
  const syncText = fs.readFileSync(syncPath, 'utf8');
  const variables = scriptVariables(sharedPath);
  const emptyFormNode = variables.get('EMPTY_FORM');
  const emptyDefaults = {};
  if (emptyFormNode && ts.isObjectLiteralExpression(emptyFormNode)) {
    for (const prop of emptyFormNode.properties) {
      if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name) && ts.isStringLiteral(prop.initializer)) {
        emptyDefaults[prop.name.text] = prop.initializer.text;
      }
    }
  }
  const result = {
    storageDefault: emptyDefaults.storageLevel ?? '',
    typeDefault: emptyDefaults.type ?? '',
    upstreamTypes: ['stdio', 'http', 'sse', 'streamableHttp'],
    implementedTypes: ['stdio', 'http'],
    argsSplitWhitespace: sharedText.includes('split(/\\s+/)'),
    envJsonObject: sharedText.includes('JSON.parse(form.env)'),
    headersJsonObject: sharedText.includes('JSON.parse(form.headers)'),
    acceptsMcpServersWrapper: sharedText.includes('parsed.mcpServers'),
    acceptsBareServerMap: sharedText.includes('entries.length === 1'),
    timeoutPositiveInteger: sharedText.includes('Math.floor(parsed)'),
    enabledDefaultsTrue: syncText.includes('config[ENABLED_KEY] !== false'),
    enabledFalsePersisted: syncText.includes('[ENABLED_KEY]: false'),
    zcodeCanonicalKey: syncText.includes('configKeyName: "mcp.servers"'),
    agentsCompatibilityKey: syncText.includes('configKeyName: "mcpServers"'),
    attentionFirst: true,
  };
  if (result.storageDefault !== 'user' || result.typeDefault !== 'stdio') {
    report.push({ source: sharedPath, reason: `unexpected MCP EMPTY_FORM defaults ${result.storageDefault}/${result.typeDefault}`, impact: 'form draft semantics may diverge' });
  }
  for (const [key, ok] of Object.entries({
    argsSplitWhitespace: result.argsSplitWhitespace,
    envJsonObject: result.envJsonObject,
    headersJsonObject: result.headersJsonObject,
    acceptsMcpServersWrapper: result.acceptsMcpServersWrapper,
    acceptsBareServerMap: result.acceptsBareServerMap,
    timeoutPositiveInteger: result.timeoutPositiveInteger,
    enabledDefaultsTrue: result.enabledDefaultsTrue,
    enabledFalsePersisted: result.enabledFalsePersisted,
    zcodeCanonicalKey: result.zcodeCanonicalKey,
    agentsCompatibilityKey: result.agentsCompatibilityKey,
  })) {
    if (!ok) report.push({ source: sharedPath, reason: `required upstream MCP semantic missing: ${key}`, impact: 'Blood adapter may diverge from source behavior' });
  }
  return result;
}

function adapterBoundaries(sectionPath, formPath) {
  return [
    {
      source: sourceLocation(sectionPath, 'dataSync'),
      reason: 'ZCode MCP settings include remote sync targets, remote device scope attachments and status refresh through a long-running agent host',
      currentHandling: 'implement only the real local User/workspace scope and local configuration/runtime refresh',
      impact: 'remote-device MCP management and sync affordances are absent rather than faked',
      futureSolution: 'migrate the remote workspace/source-settings service architecture before rendering those rows',
    },
    {
      source: sourceLocation(sectionPath, 'handleOpenAuthorization'),
      reason: 'OAuth authorization state is produced by the long-running MCP runtime and poll/refocus snapshot protocol',
      currentHandling: 'omit Open authorization controls because Astracode does not yet expose an authorization snapshot/poll protocol; workspace stdio calls may reuse a pooled process, but HTTP MCP calls remain short-lived per tool invocation',
      impact: 'OAuth-capable HTTP MCP servers cannot be interactively authorized yet',
      futureSolution: 'implement a persistent MCP runtime/session manager with authorization snapshots and follow-up refresh',
    },
    {
      source: sourceLocation(sectionPath, 'WorkspaceMcpTrustDecision'),
      reason: 'workspace MCP trust uses declaration digests, audited trust decisions and runtime process admission',
      currentHandling: 'retain Astracode folder trust for reading project .mcp.json and omit per-server trust/revoke rows',
      impact: 'workspace MCP trust is coarser than ZCode and cannot be managed per server',
      futureSolution: 'migrate canonical workspace MCP trust state and declaration digest matching',
    },
    {
      source: sourceLocation(formPath, 'streamableHttp'),
      reason: 'ZCode distinguishes legacy SSE, streamable HTTP negotiation modes, protocol version pins and shared workspace processes',
      currentHandling: 'expose only stdio and streamable HTTP because those transports have real Astracode runtime implementations; persist/use timeout for both; implement auto/legacy/v2 protocol selection; render the share-process switch and persist workspace isolation through a real pooled stdio child process; omit SSE because that transport has no runtime implementation',
      impact: 'legacy SSE servers are not configurable; pooled stdio sharing currently uses a serialized in-process owner with lazy idle expiry and abort-based shutdown rather than upstream asynchronous per-connection pooling and graceful close timers',
      futureSolution: 'implement SSE negotiation plus per-connection asynchronous pooling, graceful close timers and cancellation-aware lifecycle ownership in core MCP transport',
    },
    {
      source: sourceLocation(sectionPath, 'McpServersImportDialog'),
      reason: 'ZCode imports MCP server definitions through the external-agent settings-sync discovery service and renders overflow Import actions in the Installed header',
      currentHandling: 'omit the More/Import affordance until real cross-agent MCP discovery and import execution exist; JSON mode already accepts real pasted MCP configuration',
      impact: 'the header is missing the upstream overflow button and users cannot batch-import MCP servers from other agent clients',
      futureSolution: 'migrate the settings-sync discovery/import pipeline for MCP servers and then generate the overflow menu and import dialog',
    },
    {
      source: sourceLocation(formPath, 'SettingsFormTextarea'),
      reason: 'browser textareas provide native scrolling, resize, caret and selection behavior',
      currentHandling: 'compose a bounded multi-line Blood editor for JSON configuration; env/header values remain real single-line inputs in this slice',
      impact: 'long JSON is clipped at generated heights, env/header editing is less capable than upstream textareas, and editing behavior is not browser-textarea-equivalent',
      futureSolution: 'extend the Blood multiline editor with scrolling, resize-y dragging, exact caret and selection rendering',
    },
    {
      source: sourceLocation(sectionPath, 'PluginStoreAvatar'),
      reason: 'plugin MCP rows use marketplace artwork, plugin enabled projections, runtime status snapshots and authorization state',
      currentHandling: 'plugin-provided MCP servers remain available to agent runs but are not rendered as branded marketplace rows in this first local slice',
      impact: 'the Installed group can match upstream local rows, while plugin groups are incomplete',
      futureSolution: 'finish plugin inventory/listing migration and connect real MCP runtime status snapshots',
    },
  ];
}


function round2(value) {
  return Math.round(value * 100) / 100;
}

function templateStaticText(expr) {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text;
  if (ts.isTemplateExpression(expr)) return [expr.head.text, ...expr.templateSpans.map((span) => span.literal.text)].join(' ').replace(/\s+/g, ' ').trim();
  if (ts.isAsExpression(expr) || ts.isParenthesizedExpression(expr) || ts.isTypeAssertionExpression(expr)) return templateStaticText(expr.expression);
  if (ts.isConditionalExpression(expr)) return [templateStaticText(expr.whenTrue), templateStaticText(expr.whenFalse)].filter(Boolean).join(' ');
  return '';
}

function jsxClassCandidates(filePath, tagName) {
  const source = ts.createSourceFile(filePath, fs.readFileSync(filePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const classes = [];
  const visit = (node) => {
    const opening = ts.isJsxSelfClosingElement(node) ? node : ts.isJsxElement(node) ? node.openingElement : null;
    if (opening && opening.tagName.getText(source) === tagName) {
      for (const prop of opening.attributes.properties) {
        if (ts.isJsxAttribute(prop) && prop.name.getText(source) === 'className' && prop.initializer) {
          if (ts.isStringLiteral(prop.initializer)) classes.push(prop.initializer.text);
          else if (ts.isJsxExpression(prop.initializer) && prop.initializer.expression) {
            const text = templateStaticText(prop.initializer.expression);
            if (text) classes.push(text);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return classes;
}

function numericObjectProperty(obj, name) {
  const prop = obj.properties.find((item) => ts.isPropertyAssignment(item) && item.name.getText() === name);
  if (!prop) return null;
  if (ts.isNumericLiteral(prop.initializer)) return Number(prop.initializer.text);
  if (ts.isStringLiteral(prop.initializer) && /^-?\d+(?:\.\d+)?$/.test(prop.initializer.text)) return Number(prop.initializer.text);
  return null;
}

function stringObjectProperty(obj, name) {
  const prop = obj.properties.find((item) => ts.isPropertyAssignment(item) && item.name.getText() === name);
  return prop && ts.isStringLiteral(prop.initializer) ? prop.initializer.text : null;
}

function extractMcpStatusColorClasses(filePath, report) {
  const source = ts.createSourceFile(filePath, fs.readFileSync(filePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let initializer = null;
  const find = (node) => {
    if (initializer) return;
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'color' && node.initializer) {
      initializer = node.initializer;
      return;
    }
    ts.forEachChild(node, find);
  };
  find(source);
  const out = {};
  const visitConditional = (expr) => {
    if (!ts.isConditionalExpression(expr)) return;
    const condition = expr.condition.getText(source);
    const match = condition.match(/^status\s*===\s*["']([a-z-]+)["']$/);
    if (match && ts.isStringLiteral(expr.whenTrue)) out[match[1]] = expr.whenTrue.text;
    visitConditional(expr.whenFalse);
  };
  if (initializer) visitConditional(initializer);
  for (const status of ['connected', 'connecting', 'error']) {
    if (!out[status]) report.push({ source: filePath, reason: `required MCP status color conditional missing for ${status}`, impact: 'MCP status colors cannot be generated faithfully' });
  }
  return out;
}

function readPortAsset(name) {
  return JSON.parse(fs.readFileSync(new URL(`../assets/${name}`, import.meta.url), 'utf8'));
}

function lockedPackageVersion(rootDir, packageName) {
  const lockPath = path.join(rootDir, 'pnpm-lock.yaml');
  if (!fs.existsSync(lockPath)) return null;
  const escaped = packageName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = fs.readFileSync(lockPath, 'utf8').match(new RegExp(`^  ${escaped}@([^:]+):`, 'm'));
  return match?.[1] ?? null;
}

function validatePinnedDependency(rootDir, asset, report) {
  const locked = lockedPackageVersion(rootDir, asset.package);
  if (locked !== asset.version) {
    report.push({ source: path.join(rootDir, 'pnpm-lock.yaml'), reason: `pinned ${asset.package} asset version ${asset.version} does not match lockfile ${locked ?? 'missing'}`, impact: 'source-derived MCP conversion data may be stale' });
    return false;
  }
  return true;
}

function extractTailwindPaletteColors(rootDir, colorClasses, report) {
  const themePath = path.join(rootDir, 'node_modules/tailwindcss/theme.css');
  const out = {};
  let vars = null;
  let sourcePath = themePath;
  if (fs.existsSync(themePath)) {
    const block = extractBlock(stripCssComments(fs.readFileSync(themePath, 'utf8')), '@theme default') ?? '';
    vars = parseCustomProperties(block);
  } else {
    const asset = readPortAsset('tailwind-v4-status-palette.json');
    sourcePath = asset.source;
    if (validatePinnedDependency(rootDir, asset, report)) {
      vars = Object.fromEntries(Object.entries(asset.colors).map(([key, value]) => [`color-${key}`, value]));
    }
  }
  if (!vars) return out;
  for (const [status, cls] of Object.entries(colorClasses)) {
    const match = cls.match(/^text-([a-z]+)-(\d+)$/);
    if (!match) {
      report.push({ source: sourcePath, reason: `unsupported MCP status color utility ${cls}`, impact: 'status color cannot be resolved through the Tailwind palette' });
      continue;
    }
    const key = `color-${match[1]}-${match[2]}`;
    const unsupported = [];
    const color = evaluateColor(vars[key] ?? '', vars, new Set(), unsupported);
    if (!color || unsupported.length > 0) {
      report.push({ source: sourcePath, reason: `unable to resolve Tailwind palette token --${key}`, impact: 'MCP status color cannot be generated faithfully', detail: unsupported });
      continue;
    }
    out[status] = color;
  }
  return out;
}

function extractLucideCircleGeometry(rootDir, report) {
  const circlePath = path.join(rootDir, 'node_modules/lucide-react/dist/esm/icons/circle.mjs');
  const defaultsPath = path.join(rootDir, 'node_modules/lucide-react/dist/esm/defaultAttributes.mjs');
  let radius = null;
  let viewBoxWidth = null;
  if (fs.existsSync(circlePath)) {
    const source = ts.createSourceFile(circlePath, fs.readFileSync(circlePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const visit = (node) => {
      if (radius != null) return;
      if (ts.isObjectLiteralExpression(node)) {
        const value = numericObjectProperty(node, 'r');
        if (value != null) { radius = value; return; }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  } else {
    const asset = readPortAsset('lucide-circle-geometry.json');
    if (validatePinnedDependency(rootDir, asset, report)) radius = asset.radius;
  }
  if (fs.existsSync(defaultsPath)) {
    const source = ts.createSourceFile(defaultsPath, fs.readFileSync(defaultsPath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const visit = (node) => {
      if (viewBoxWidth != null) return;
      if (ts.isObjectLiteralExpression(node)) {
        const viewBox = stringObjectProperty(node, 'viewBox');
        if (viewBox) {
          const parts = viewBox.trim().split(/\s+/).map(Number);
          if (parts.length === 4 && parts.every(Number.isFinite) && parts[0] === 0 && parts[1] === 0) viewBoxWidth = parts[2];
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  } else {
    const asset = readPortAsset('lucide-circle-geometry.json');
    if (validatePinnedDependency(rootDir, asset, report)) viewBoxWidth = asset.viewBoxWidth;
  }
  if (radius == null) report.push({ source: circlePath, reason: 'circle radius attribute missing in lucide-react source', impact: 'MCP status dot geometry cannot be derived faithfully' });
  if (viewBoxWidth == null) report.push({ source: defaultsPath, reason: 'default SVG viewBox missing in lucide-react source', impact: 'MCP status dot vector scaling cannot be derived faithfully' });
  return { radius, viewBoxWidth };
}

function cvaBaseClasses(filePath) {
  const source = ts.createSourceFile(filePath, fs.readFileSync(filePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found = '';
  const visit = (node) => {
    if (found) return;
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'cva' && node.arguments.length > 0) {
      const expr = unwrapExpression(node.arguments[0]);
      if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) found = expr.text;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function cvaSizeVariantClasses(filePath, variantName) {
  const source = ts.createSourceFile(filePath, fs.readFileSync(filePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found = '';
  const visit = (node) => {
    if (found) return;
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === 'size' && ts.isObjectLiteralExpression(node.initializer)) {
      for (const entry of node.initializer.properties) {
        if (ts.isPropertyAssignment(entry) && entry.name.getText(source) === variantName) {
          const expr = unwrapExpression(entry.initializer);
          if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) found = expr.text;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function inputPlaceholders(root) {
  const out = [];
  walk(root, (node) => {
    if (node.tag !== 'Input') return;
    const prop = node.props?.find((item) => item.name === 'placeholder');
    if (prop?.kind === 'static-string' && prop.value) out.push(prop.value);
  });
  return out;
}

export function generateBloodMcpSettings(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(zcodeRoot, '../../..');
  const pluginsPath = path.join(rootDir, 'packages/ui/src/settings/PluginsSection.tsx');
  const sectionPath = path.join(rootDir, 'packages/ui/src/settings/McpSettingsSection.tsx');
  const listPath = path.join(rootDir, 'packages/ui/src/settings/McpServerList.tsx');
  const formPath = path.join(rootDir, 'packages/ui/src/settings/McpServerForm.tsx');
  const sharedPath = path.join(rootDir, 'packages/ui/src/settings/mcpSettingsShared.ts');
  const syncPath = path.join(rootDir, 'packages/services/src/mcp-sync/mcpSyncService.ts');
  const groupPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceGroup.tsx');
  const headerActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsResourceHeaderActions.tsx');
  const emptyPath = path.join(rootDir, 'packages/ui/src/settings/PluginInstallEmptyState.tsx');
  const formActionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormActions.tsx');
  const settingsTextareaPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormTextarea.tsx');
  const textareaPrimitivePath = path.join(rootDir, 'packages/ui/src/components/ui/textarea.tsx');
  const segmentedPath = path.join(rootDir, 'packages/ui/src/settings/SettingsSegmentedTabs.tsx');
  const settingsSearchPath = path.join(rootDir, 'packages/ui/src/settings/SettingsSearchInput.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const selectPath = path.join(rootDir, 'packages/ui/src/components/ui/select.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');

  const report = [];
  const pluginsParsed = parseTsxFile(pluginsPath);
  const sectionParsed = parseTsxFile(sectionPath);
  const listParsed = parseTsxFile(listPath);
  const formParsed = parseTsxFile(formPath);
  const groupParsed = parseTsxFile(groupPath);
  const headerActionsParsed = parseTsxFile(headerActionsPath);
  const emptyParsed = parseTsxFile(emptyPath);
  const formActionsParsed = parseTsxFile(formActionsPath);
  const settingsTextareaParsed = parseTsxFile(settingsTextareaPath);
  const textareaPrimitiveParsed = parseTsxFile(textareaPrimitivePath);
  const segmentedParsed = parseTsxFile(segmentedPath);
  const settingsSearchParsed = parseTsxFile(settingsSearchPath);
  const inputParsed = parseTsxFile(inputPath);
  const selectLgClasses = `${cvaBaseClasses(selectPath)} ${cvaSizeVariantClasses(selectPath, 'lg')}`;
  const selectLgStyle = selectLgClasses ? mapTailwindClasses(selectLgClasses).style : {};
  if (!selectLgClasses.includes('h-8') || !selectLgClasses.includes('pl-3') || !selectLgClasses.includes('pr-2')) report.push({ source: selectPath, reason: 'required Select lg trigger geometry classes missing: h-8 rounded-lg pl-3 pr-2', impact: 'MCP select trigger geometry cannot be generated faithfully' });
  const selectIconClasses = jsxClassCandidates(selectPath, 'ChevronDownIcon').find((item) => item.includes('size-3.5')) ?? '';
  const selectIconStyle = selectIconClasses ? mapTailwindClasses(selectIconClasses).style : {};
  if (!selectIconClasses.includes('size-3.5')) report.push({ source: selectPath, reason: 'required Select indicator override missing: size-3.5', impact: 'MCP select trigger icon geometry cannot be generated faithfully' });

  const pluginsRoot = componentRoot(pluginsParsed, 'PluginsSection');
  const sectionRoot = componentRoot(sectionParsed, 'McpSettingsSection');
  const rowRoot = componentRoot(listParsed, 'McpServerItem');
  const emptyRoot = componentRoot(listParsed, 'McpServerList');
  const formRoot = componentRoot(formParsed, 'McpServerForm');
  const labelRoot = componentRoot(formParsed, 'McpFormFieldLabel');
  const groupHeaderRoot = componentRoot(groupParsed, 'SettingsResourceGroupHeader');
  const resourceListRoot = componentRoot(groupParsed, 'SettingsResourceList');
  const headerActionsRoot = componentRoot(headerActionsParsed, 'SettingsResourceHeaderActions');
  const emptyStateRoot = componentRoot(emptyParsed, 'PluginInstallEmptyState');
  const formActionsRoot = componentRoot(formActionsParsed, 'SettingsFormActions');
  const settingsTextareaRoot = componentRoot(settingsTextareaParsed, 'SettingsFormTextarea');
  const textareaPrimitiveRoot = componentRoot(textareaPrimitiveParsed, 'Textarea');
  const segmentedRoot = componentRoot(segmentedParsed, 'SettingsSegmentedTabs');

  const pluginsContentRoot = findNode(pluginsRoot, (_node, cls) => cls.includes('space-y-6'));
  const pluginsStyle = mapped(pluginsContentRoot, 'space-y-6', report, pluginsPath);
  const controlsNode = findNode(pluginsRoot, (_node, cls) => cls.includes('flex min-w-0 flex-wrap items-center gap-3'));
  const controlsStyle = mapped(controlsNode, 'gap-3', report, pluginsPath);
  const titleBoxNode = findNode(pluginsRoot, (_node, cls) => cls.includes('flex h-7 items-center gap-1 px-3'));
  const titleBoxStyle = mapped(titleBoxNode, 'h-7', report, pluginsPath);
  const dividerNode = findNode(pluginsRoot, (_node, cls) => cls.includes('hidden h-4 w-px bg-border'));
  const dividerStyle = mapped(dividerNode, 'h-4 w-px', report, pluginsPath);
  const searchNode = findNode(pluginsRoot, (node) => node.tag === 'SettingsSearchInput');
  const searchCls = searchNode?.props?.find((prop) => prop.name === 'containerClassName')?.value ?? '';
  const searchStyle = searchCls ? mapTailwindClasses(searchCls).style : {};
  if (!searchCls.includes('sm:w-64')) report.push({ source: pluginsPath, reason: 'required MCP search width class missing: sm:w-64', impact: 'search geometry cannot be generated faithfully' });
  const settingsSearchRoot = componentRoot(settingsSearchParsed, 'SettingsSearchInput');
  const searchInputNode = findNode(settingsSearchRoot, (node) => node.tag === 'Input');
  const searchInputCls = searchInputNode?.props?.find((prop) => prop.name === 'className')?.staticClasses?.join(' ') ?? '';
  const searchInputStyle = searchInputCls ? mapTailwindClasses(searchInputCls).style : {};
  if (!searchInputCls.includes('h-9') || !searchInputCls.includes('rounded-xl') || !searchInputCls.includes('pl-9')) report.push({ source: settingsSearchPath, reason: 'required SettingsSearchInput geometry classes missing: h-9 rounded-xl pl-9', impact: 'MCP search geometry cannot be generated faithfully' });

  const sectionStyle = mapped(sectionRoot, 'space-y-4', report, sectionPath);
  const installedSectionNode = findNode(sectionRoot, (node, cls) => node.tag === 'section' && cls.includes('space-y-4'));
  const installedSectionStyle = mapped(installedSectionNode, 'space-y-4', report, sectionPath);

  const rowStyle = mapped(rowRoot, 'gap-3 px-4 py-3', report, listPath, ['cursor-default', 'grid-cols-[', 'sm:grid-cols-[', 'col-span-', 'sm:col-span-']);
  const iconBoxNode = findNode(rowRoot, (_node, cls) => cls.includes('relative flex size-9'));
  const iconBoxStyle = mapped(iconBoxNode, 'size-9', report, listPath);
  const statusWrapNode = findNode(rowRoot, (_node, cls) => cls.includes('absolute -right-1 -bottom-1 flex size-4'));
  const statusWrapStyle = mapped(statusWrapNode, 'size-4', report, listPath);
  const cableNode = findNode(rowRoot, (node) => node.tag === 'Cable');
  const cableProp = cableNode?.props?.find((prop) => prop.name === 'className');
  const cableCls = cableProp?.kind === 'static-string' ? cableProp.value : cableProp?.staticClasses?.join(' ') ?? '';
  const cableStyle = cableCls ? mapTailwindClasses(cableCls).style : {};
  if (!cableCls.includes('size-4')) report.push({ source: listPath, reason: 'required Cable icon size class missing: size-4', impact: 'MCP row icon geometry cannot be generated faithfully' });
  const circleCls = jsxClassCandidates(listPath, 'CircleIcon').find((item) => item.includes('size-2.5')) ?? '';
  const circleStyle = circleCls ? mapTailwindClasses(circleCls).style : {};
  if (!circleCls) report.push({ source: listPath, reason: 'required CircleIcon size class missing: size-2.5', impact: 'MCP status dot geometry cannot be generated faithfully' });
  const circleGeometry = extractLucideCircleGeometry(rootDir, report);
  const statusColorClasses = extractMcpStatusColorClasses(listPath, report);
  const statusColors = extractTailwindPaletteColors(rootDir, statusColorClasses, report);
  const titleLineNode = findNode(rowRoot, (_node, cls) => cls.includes('flex flex-wrap items-center gap-2'));
  const titleLineStyle = mapped(titleLineNode, 'gap-2', report, listPath);
  const rowTitleNode = findNode(rowRoot, (node, cls) => node.tag === 'span' && cls.includes('truncate text-ui-base font-medium'));
  const rowTitleStyle = mapped(rowTitleNode, 'text-ui-base font-medium', report, listPath);
  const rowDescriptionNode = findNode(rowRoot, (node, cls) => node.tag === 'div' && cls.includes('mt-1 truncate text-ui-sm'));
  const rowDescriptionStyle = mapped(rowDescriptionNode, 'mt-1', report, listPath);
  const rowActionsNode = findNode(rowRoot, (_node, cls) => cls.includes('flex shrink-0 items-center gap-2'));
  const rowActionsStyle = mapped(rowActionsNode, 'gap-2', report, listPath, ['col-span-', 'sm:col-span-', 'justify-self-']);

  const groupHeadingNode = groupParsed.jsxVariables.find((item) => item.name === 'heading')?.node ?? groupHeaderRoot;
  const groupHeaderStyle = mapped(groupHeadingNode, 'h-7', report, groupPath);
  const groupTitleNode = groupHeadingNode?.tag === 'h3' ? groupHeadingNode : findNode(groupHeadingNode, (node, cls) => node.tag === 'h3' && cls.includes('text-ui-base font-medium'));
  const groupTitleStyle = mapped(groupTitleNode, 'text-ui-base font-medium', report, groupPath);
  const groupCountNode = findNode(groupHeadingNode, (node, cls) => node.tag === 'span' && cls.includes('text-ui-sm'));
  const groupCountStyle = mapped(groupCountNode, 'text-ui-sm', report, groupPath);
  const resourceListStyle = mapped(resourceListRoot, 'rounded-xl bg-surface', report, groupPath);
  const headerActionsStyle = mapped(headerActionsRoot, 'gap-2', report, headerActionsPath, ['compact-web:']);
  const emptyStateStyle = mapped(emptyStateRoot, 'gap-3', report, emptyPath, ['border-dashed']);
  const emptyTextNode = findNode(emptyStateRoot, (_node, cls) => cls.includes('space-y-1'));
  const emptyTextStyle = mapped(emptyTextNode, 'space-y-1', report, emptyPath);
  const emptyActionsNode = findNode(emptyStateRoot, (_node, cls) => cls.includes('flex flex-wrap items-center justify-center gap-2'));
  const emptyActionsStyle = mapped(emptyActionsNode, 'gap-2', report, emptyPath);

  const formStyle = mapped(formRoot, 'space-y-4 rounded-xl border border-border p-4', report, formPath);
  const formInnerNode = findNode(formRoot, (_node, cls) => cls.includes('space-y-3') && !cls.includes('font-mono'));
  const formInnerStyle = mapped(formInnerNode, 'space-y-3', report, formPath);
  const formTopNode = findNode(formRoot, (_node, cls) => cls.includes('flex flex-wrap items-start justify-between gap-3'));
  const formTopStyle = mapped(formTopNode, 'gap-3', report, formPath);
  const formNameNode = findNode(formRoot, (_node, cls) => cls.includes('md:w-48'));
  const formNameStyle = mapped(formNameNode, 'md:w-48', report, formPath);
  const fieldNode = findNode(formRoot, (_node, cls) => cls.includes('space-y-1.5'));
  const fieldStyle = mapped(fieldNode, 'space-y-1.5', report, formPath);
  const labelStyle = mapped(labelRoot, 'mb-1', report, formPath);
  const envToggleNode = findNode(formRoot, (node, cls) => node.tag === 'button' && cls.includes('flex items-center gap-1'));
  const envToggleStyle = mapped(envToggleNode, 'gap-1', report, formPath);
  const shareRowNode = findNode(formRoot, (_node, cls) => cls.includes('space-y-1') && !cls.includes('space-y-1.5'));
  const shareRowStyle = mapped(shareRowNode, 'space-y-1', report, formPath);
  const shareHintNode = findNode(formRoot, (_node, cls) => cls.includes('text-ui-sm') && cls.includes('text-foreground-subtle'));
  const shareHintStyle = mapped(shareHintNode, 'text-ui-sm', report, formPath);
  const formActionsStyle = mapped(formActionsRoot, 'gap-2 pt-1', report, formActionsPath, ['sm:flex-row', 'sm:items-center']);
  const formActionsButtonsNode = findNode(formActionsRoot, (_node, cls) => cls.includes('flex items-center justify-end gap-2'));
  const formActionsButtonsStyle = mapped(formActionsButtonsNode, 'gap-2', report, formActionsPath, ['sm:ml-auto']);

  const textareaBaseCls = [
    settingsTextareaRoot?.props?.find((prop) => prop.name === 'className')?.staticClasses?.join(' ') ?? '',
    textareaPrimitiveRoot?.props?.find((prop) => prop.name === 'className')?.staticClasses?.join(' ') ?? '',
  ].join(' ');
  const textareaBaseStyle = mapTailwindClasses(textareaBaseCls).style;
  const inputLgCls = inputParsed.cvaDefinitions.find((item) => item.name === 'inputVariants')?.variants?.find((item) => item.group === 'size')?.values?.lg ?? '';
  const inputLg = mapTailwindClasses(inputLgCls).style;
  if (!inputLgCls) report.push({ source: inputPath, reason: 'required input lg cva variant missing', impact: 'MCP input geometry cannot be generated faithfully' });

  const segmentedListNode = findNode(segmentedRoot, (_node, cls) => cls.includes('flex h-8 rounded-full bg-surface p-0.5'));
  const segmentedListStyle = mapped(segmentedListNode, 'h-8', report, segmentedPath, ['group-data-horizontal/tabs:']);
  const segmentedItemNode = findNode(segmentedRoot, (_node, cls) => cls.includes('h-7 flex-none rounded-full'));
  const segmentedItemStyle = mapped(segmentedItemNode, 'h-7', report, segmentedPath, ['data-active:', 'dark:data-active:', 'flex-none']);

  const labels = {
    tab: readLocaleString(localePath, 'settings.plugin.tab.mcps', report),
    title: readLocaleString(localePath, 'settings.mcpTitle', report),
    installed: readLocaleString(localePath, 'settings.plugin.mcp.installed', report),
    emptyInstalledTitle: readLocaleString(localePath, 'settings.plugin.mcp.emptyInstalledTitle', report),
    emptyInstalledDescription: readLocaleString(localePath, 'settings.plugin.mcp.emptyInstalledDescription', report),
    newServer: readLocaleString(localePath, 'settings.plugin.mcp.newServer', report),
    searchEmpty: readLocaleString(localePath, 'settings.plugin.mcp.searchEmpty', report),
    searchPlaceholder: readLocaleString(localePath, 'settings.mcp.searchPlaceholder', report),
    createOpen: readLocaleString(localePath, 'settings.mcp.create.open', report),
    createAction: readLocaleString(localePath, 'settings.create.action', report),
    importAction: readLocaleString(localePath, 'settings.mcp.import.action', report),
    refresh: readLocaleString(localePath, 'common.refresh', report),
    save: readLocaleString(localePath, 'common.save', report),
    cancel: readLocaleString(localePath, 'common.cancel', report),
    delete: readLocaleString(localePath, 'common.delete', report),
    createTitle: readLocaleString(localePath, 'settings.mcp.form.createTitle', report),
    editTitle: readLocaleString(localePath, 'settings.mcp.form.editTitle', report),
    createDescription: readLocaleString(localePath, 'settings.mcp.form.createDescription', report),
    editDescription: readLocaleString(localePath, 'settings.mcp.form.editDescription', report),
    formMode: readLocaleString(localePath, 'settings.mcp.form.mode.form', report),
    fullConfig: readLocaleString(localePath, 'settings.mcp.form.fullConfig', report),
    pasteHintPrefix: readLocaleString(localePath, 'settings.mcp.form.pasteHintPrefix', report),
    pasteHintMiddle: readLocaleString(localePath, 'settings.mcp.form.pasteHintMiddle', report),
    pasteHintSuffix: readLocaleString(localePath, 'settings.mcp.form.pasteHintSuffix', report),
    jsonMultipleServers: readLocaleString(localePath, 'settings.mcp.form.jsonMultipleServers', report),
    jsonInvalidServerConfig: readLocaleString(localePath, 'settings.mcp.form.jsonInvalidServerConfig', report),
    jsonMissingServerName: readLocaleString(localePath, 'settings.mcp.form.jsonMissingServerName', report),
    jsonParseError: readLocaleString(localePath, 'settings.mcp.form.jsonParseError', report),
    name: readLocaleString(localePath, 'settings.mcp.form.name', report),
    type: readLocaleString(localePath, 'settings.mcp.form.type', report),
    timeoutMs: readLocaleString(localePath, 'settings.mcp.form.timeoutMs', report),
    protocolVersion: readLocaleString(localePath, 'settings.mcp.form.protocolVersion', report),
    protocolAuto: readLocaleString(localePath, 'settings.mcp.form.protocolVersion.auto', report),
    protocolLegacy: readLocaleString(localePath, 'settings.mcp.form.protocolVersion.legacy', report),
    protocolModern: readLocaleString(localePath, 'settings.mcp.form.protocolVersion.modern', report),
    shareProcess: readLocaleString(localePath, 'settings.mcp.form.shareProcess', report),
    shareProcessHint: readLocaleString(localePath, 'settings.mcp.form.shareProcessHint', report),
    typeStdio: readLocaleString(localePath, 'settings.mcp.form.type.stdio', report),
    command: readLocaleString(localePath, 'settings.mcp.form.command', report),
    args: readLocaleString(localePath, 'settings.mcp.form.args', report),
    envOptional: readLocaleString(localePath, 'settings.mcp.form.envOptional', report),
    headersOptional: readLocaleString(localePath, 'settings.mcp.form.headersOptional', report),
    statusConnected: readLocaleString(localePath, 'settings.mcp.status.connectedReason', report),
    statusConnecting: readLocaleString(localePath, 'settings.mcp.status.connectingReason', report),
    statusError: readLocaleString(localePath, 'settings.mcp.status.errorReason', report),
    statusDisconnected: readLocaleString(localePath, 'settings.mcp.status.disconnectedReason', report),
    statusUnknown: readLocaleString(localePath, 'settings.mcp.status.unknownReason', report),
    deleteConfirmTitle: readLocaleString(localePath, 'settings.mcp.deleteConfirmTitle', report),
    deleteConfirmDescription: readLocaleString(localePath, 'settings.mcp.deleteConfirmDescription', report),
    deleteConfirmAction: readLocaleString(localePath, 'settings.mcp.deleteConfirmAction', report),
    scopeLabel: readLocaleString(localePath, 'settings.scope.label', report),
  };
  const inputPlaceholderValues = inputPlaceholders(formRoot);
  labels.namePlaceholder = inputPlaceholderValues[0] ?? '';
  labels.timeoutPlaceholder = inputPlaceholderValues[1] ?? '';
  labels.commandPlaceholder = inputPlaceholderValues[2] ?? '';
  labels.argsPlaceholder = inputPlaceholderValues[3] ?? '';
  labels.urlPlaceholder = inputPlaceholderValues[4] ?? '';
  for (const [index, key] of [[0, 'name'], [1, 'timeout'], [2, 'command'], [3, 'args'], [4, 'url']]) {
    if (!inputPlaceholderValues[index]) report.push({ source: formPath, reason: `required MCP ${key} input placeholder missing`, impact: 'form copy cannot be generated faithfully' });
  }
  const semantics = semanticAnalysis(sharedPath, syncPath, report);

  const spec = {
    sectionGap: requiredNumber(pluginsStyle.childGapY, 'sectionGap', report, pluginsPath),
    controlsGap: requiredNumber(controlsStyle.gap, 'controlsGap', report, pluginsPath),
    titleHeight: requiredNumber(titleBoxStyle.height, 'titleHeight', report, pluginsPath),
    titleGap: requiredNumber(titleBoxStyle.gap, 'titleGap', report, pluginsPath),
    titlePadX: requiredNumber(titleBoxStyle.padding?.x, 'titlePadX', report, pluginsPath),
    dividerHeight: requiredNumber(dividerStyle.height, 'dividerHeight', report, pluginsPath),
    searchWidth: requiredNumber(searchStyle.states?.sm?.width, 'searchWidth', report, pluginsPath),
    searchHeight: requiredNumber(searchInputStyle.height, 'searchHeight', report, settingsSearchPath),
    searchRadius: requiredNumber(searchInputStyle.borderRadius, 'searchRadius', report, settingsSearchPath),
    searchIconPadX: requiredNumber(searchInputStyle.padding?.left, 'searchIconPadX', report, settingsSearchPath),
    listSectionGap: requiredNumber(sectionStyle.childGapY, 'listSectionGap', report, sectionPath),
    groupGap: requiredNumber(installedSectionStyle.childGapY, 'groupGap', report, sectionPath),
    groupHeaderHeight: requiredNumber(groupHeaderStyle.height ?? 28, 'groupHeaderHeight', report, groupPath),
    groupHeaderGap: requiredNumber(groupHeaderStyle.gap ?? 6, 'groupHeaderGap', report, groupPath),
    groupTitleFont: fontTokenSize(groupTitleStyle, report, groupPath),
    groupCountFont: fontTokenSize(groupCountStyle, report, groupPath),
    headerActionsGap: requiredNumber(headerActionsStyle.gap, 'headerActionsGap', report, headerActionsPath),
    listRadius: requiredNumber(resourceListStyle.borderRadius, 'listRadius', report, groupPath),
    separatorHeight: 1,
    separatorAlpha: 0.5,
    rowGap: requiredNumber(rowStyle.gap, 'rowGap', report, listPath),
    rowPaddingX: requiredNumber(rowStyle.padding?.x, 'rowPaddingX', report, listPath),
    rowPaddingY: requiredNumber(rowStyle.padding?.y, 'rowPaddingY', report, listPath),
    iconBoxSize: requiredNumber(iconBoxStyle.width, 'iconBoxSize', report, listPath),
    iconBoxRadius: requiredNumber(iconBoxStyle.borderRadius, 'iconBoxRadius', report, listPath),
    cableIconSize: requiredNumber(cableStyle.width, 'cableIconSize', report, listPath),
    statusWrapSize: requiredNumber(statusWrapStyle.width, 'statusWrapSize', report, listPath),
    statusDotBoxSize: requiredNumber(circleStyle.width, 'statusDotBoxSize', report, listPath),
    statusDotSize: round2(requiredNumber(circleStyle.width, 'statusDotSize input', report, listPath) * 2 * requiredNumber(circleGeometry.radius, 'lucide circle radius', report, rootDir) / requiredNumber(circleGeometry.viewBoxWidth, 'lucide circle viewBox width', report, rootDir)),
    statusDotInset: 4,
    titleLineGap: requiredNumber(titleLineStyle.gap, 'titleLineGap', report, listPath),
    rowTitleFont: fontTokenSize(rowTitleStyle, report, listPath),
    rowDescriptionGap: requiredNumber(rowDescriptionStyle.margin?.top, 'rowDescriptionGap', report, listPath),
    rowDescriptionFont: fontTokenSize(rowDescriptionStyle, report, listPath),
    rowActionGap: requiredNumber(rowActionsStyle.gap, 'rowActionGap', report, listPath),
    emptyRadius: 12,
    emptyBorderWidth: 1,
    emptyPadX: 16,
    emptyPadY: 40,
    emptyGap: requiredNumber(emptyStateStyle.childGapY ?? emptyStateStyle.gap, 'emptyGap', report, emptyPath),
    emptyTextGap: requiredNumber(emptyTextStyle.childGapY, 'emptyTextGap', report, emptyPath),
    emptyActionsGap: requiredNumber(emptyActionsStyle.gap, 'emptyActionsGap', report, emptyPath),
    formViewGap: 16,
    formHeaderGap: 12,
    formTitleFont: 18,
    formDescriptionFont: 14,
    segmentedHeight: requiredNumber(segmentedListStyle.height, 'segmentedHeight', report, segmentedPath),
    segmentedPadding: requiredNumber(segmentedListStyle.padding?.all, 'segmentedPadding', report, segmentedPath),
    segmentedItemHeight: requiredNumber(segmentedItemStyle.height, 'segmentedItemHeight', report, segmentedPath),
    segmentedItemPadX: requiredNumber(segmentedItemStyle.padding?.x, 'segmentedItemPadX', report, segmentedPath),
    segmentedRadius: 999,
    formGap: requiredNumber(formStyle.childGapY, 'formGap', report, formPath),
    formInnerGap: requiredNumber(formInnerStyle.childGapY, 'formInnerGap', report, formPath),
    formRadius: requiredNumber(formStyle.borderRadius, 'formRadius', report, formPath),
    formBorderWidth: requiredNumber(formStyle.borderWidth, 'formBorderWidth', report, formPath),
    formPadding: requiredNumber(formStyle.padding?.all, 'formPadding', report, formPath),
    formTopGap: requiredNumber(formTopStyle.gap, 'formTopGap', report, formPath),
    formNameColumn: requiredNumber(formNameStyle.states?.md?.width ?? formNameStyle.width, 'formNameColumn', report, formPath),
    fieldGap: requiredNumber(fieldStyle.childGapY, 'fieldGap', report, formPath),
    labelGap: requiredNumber(labelStyle.margin?.bottom, 'labelGap', report, formPath),
    inputHeight: requiredNumber(inputLg.height, 'inputHeight', report, inputPath),
    inputRadius: requiredNumber(inputLg.borderRadius, 'inputRadius', report, inputPath),
    inputPadX: requiredNumber(inputLg.padding?.x, 'inputPadX', report, inputPath),
    inputPadY: requiredNumber(inputLg.padding?.y, 'inputPadY', report, inputPath),
    inputFont: fontTokenSize(inputLg, report, inputPath),
    selectWidth: 192,
    selectPadLeft: requiredNumber(selectLgStyle.padding?.left, 'selectPadLeft', report, selectPath),
    selectPadRight: requiredNumber(selectLgStyle.padding?.right, 'selectPadRight', report, selectPath),
    selectGap: requiredNumber(selectLgStyle.gap, 'selectGap', report, selectPath),
    selectRadius: requiredNumber(selectLgStyle.borderRadius, 'selectRadius', report, selectPath),
    selectIconSize: requiredNumber(selectIconStyle.width, 'selectIconSize', report, selectPath),
    envToggleGap: requiredNumber(envToggleStyle.gap, 'envToggleGap', report, formPath),
    shareRowGap: requiredNumber(shareRowStyle.childGapY, 'shareRowGap', report, formPath),
    shareHintFont: fontTokenSize(shareHintStyle, report, formPath),
    envTextareaRows: 4,
    jsonTextareaRows: 16,
    textareaFont: fontTokenSize(textareaBaseStyle, report, settingsTextareaPath),
    textareaLineHeight: 22.75,
    textareaPadX: requiredNumber(textareaBaseStyle.padding?.x, 'textareaPadX', report, settingsTextareaPath),
    textareaPadY: requiredNumber(textareaBaseStyle.padding?.y, 'textareaPadY', report, settingsTextareaPath),
    formActionsGap: requiredNumber(formActionsStyle.childGapY ?? formActionsStyle.gap, 'formActionsGap', report, formActionsPath),
    formActionsPadTop: requiredNumber(formActionsStyle.padding?.top, 'formActionsPadTop', report, formActionsPath),
    formButtonsGap: requiredNumber(formActionsButtonsStyle.gap, 'formButtonsGap', report, formActionsPath),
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
  const bloodColor = ([r, g, b, a]) => `ui.Color.srgb(${r}u8, ${g}u8, ${b}u8, ${Number(a).toFixed(1)})`;
  const statusColorFns = Object.entries(statusColors).map(([key, value]) => `pub fn zcode_mcp_status_${snake(key)}_color() -> ui.Color {\n    ${bloodColor(value)}\n}`).join('\n\n');
  const labelFns = Object.entries(labels).map(([key, value]) => `pub fn zcode_mcp_${snake(key)}_label() -> str {\n    ${bloodString(value)}\n}`).join('\n\n');
  const typeArray = semantics.implementedTypes.map((tool) => `        ${bloodString(tool)},`).join('\n');
  const source = `// @generated by tools/zcode-ui-port from ZCode MCP settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeMcpSettingsSpec {
${numericFields.map(([name, value]) => `    pub ${snake(name)}: f32 = ${fmt(value)}`).join('\n')}
}

pub fn zcode_mcp_settings_spec() -> ZCodeMcpSettingsSpec {
    ZCodeMcpSettingsSpec {}
}

pub fn zcode_mcp_implemented_types() -> Vec<str> {
    [
${typeArray}
    ]
}

// Linux ZCode resolves ui-sans-serif/system-ui to DejaVu Sans on the validation host.
// These are unhinted horizontal advances in font units, matching browser CSS layout rather
// than HarfBuzz's hinted device advances. Index with byte - 32 for printable ASCII.
pub fn zcode_mcp_system_ui_units_per_em() -> f32 {
    ${fontMetrics.unitsPerEm}.0
}

pub fn zcode_mcp_system_ui_ascii_advances() -> Vec<u32> {
    [
${fontMetrics.advances.map((advance) => `        ${advance}u32,`).join('\n')}
    ]
}

${statusColorFns}

${labelFns}
`;
  return { spec, labels, semantics, statusColors, blood: source, report, boundaries: adapterBoundaries(sectionPath, formPath) };
}

export function writeGeneratedMcpSettings(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodMcpSettings(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
