import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

const require = createRequire(import.meta.url);
const ts = require('typescript');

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
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'appearance settings geometry cannot be generated faithfully' });
    return {};
  }
  const mappedClass = mapTailwindClasses(cls);
  for (const item of mappedClass.unsupported) {
    if (!item.startsWith('compact-web:') && !item.includes('data-slot=select-trigger') && !item.includes('appearance') && !item.includes('::-webkit')) {
      const handled = {
        'sm:grid-cols-2': 'native adapter uses the upstream two-column desktop preview grid at the measured desktop viewport',
        'inset-y-0': 'native adapter centers the px suffix vertically inside the numeric input',
        'z-[60]': 'native adapter places the select menu in the application overlay layer',
        'shadow-md': 'native adapter renders a native Blood drop shadow; kernel shape is not bit-identical to Chromium box-shadow',
        'duration-100': 'native adapter uses the shared Blood popover spring timing rather than the CSS 100ms keyframe clock',
        'data-open:animate-in': 'native adapter implements popover enter fade/scale through Blood motion',
        'data-open:fade-in-0': 'native adapter implements popover enter fade through Blood motion',
        'data-open:zoom-in-95': 'native adapter implements popover enter scale through Blood motion',
        'data-[side=bottom]:slide-in-from-top-2': 'native adapter applies an upward native enter offset for bottom-opening appearance select menus',
      }[item];
      report.push({
        source,
        reason: `unsupported important Tailwind utility in appearance settings: ${item}`,
        currentHandling: handled ?? 'not converted; the native adapter omits this behavior rather than substituting a blank region',
        impact: handled ?? 'select menu collision, animation, shadow, clipping, cursor, or focus details may diverge',
        futureSolution: 'extend the Tailwind IR mapper and Blood native adapter with the missing primitive, then validate it against the live ZCode DOM and screenshot',
      });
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
  if (token === 'text-ui-lg') return 16;
  if (token === 'text-ui-base') return 14;
  if (token === 'text-ui-sm') return 12;
  if (token === 'text-ui-xs') return 10;
  if (typeof style?.fontSize === 'number') return style.fontSize;
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'appearance settings typography cannot be generated faithfully' });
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
    report.push({ source: localePath, reason: `locale string missing: ${key}`, impact: 'generated appearance copy cannot be faithful' });
    return '';
  }
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    report.push({ source: localePath, reason: `locale string is not valid escaped JSON: ${key}`, impact: 'generated appearance copy cannot be faithful' });
    return '';
  }
}

function bloodString(value) {
  return JSON.stringify(value);
}

function snakeCase(value) {
  return value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function numericConst(filePath, name, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const match = text.match(new RegExp(`export\\s+const\\s+${name}\\s*=\\s*(\\d+)`));
  if (!match) {
    report.push({ source: filePath, reason: `required numeric constant missing: ${name}`, impact: 'appearance bounds/default cannot be generated faithfully' });
    return 0;
  }
  return Number(match[1]);
}

function numericJsxAttribute(filePath, component, attribute, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const matches = [...text.matchAll(new RegExp(`<${component}[\\s\\S]*?${attribute}=\\{(\\d+)\\}`, 'g'))];
  if (!matches.length) {
    report.push({ source: filePath, reason: `required numeric JSX attribute missing: ${component}.${attribute}`, impact: 'appearance bounds cannot be generated faithfully' });
    return 0;
  }
  return Number(matches[matches.length - 1][1]);
}

function hexToU32(hex) {
  let normalized = String(hex ?? '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(normalized)) normalized = [...normalized].map((digit) => digit + digit).join('');
  if (/^[0-9a-fA-F]{8}$/.test(normalized)) normalized = normalized.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return `0x${normalized.toLowerCase()}u32`;
}

function padAll(style) {
  return style?.padding?.all ?? style?.padding?.x ?? style?.padding?.y ?? 0;
}

function padX(style) {
  return style?.padding?.x ?? padAll(style);
}

function padLeft(style) {
  return style?.padding?.left ?? padX(style);
}

function padRight(style) {
  return style?.padding?.right ?? padX(style);
}

function extractObjectArrayConst(filePath, name, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let result = [];
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
      result = node.initializer.elements.filter(ts.isObjectLiteralExpression).map((object) => {
        const row = {};
        for (const prop of object.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const key = prop.name.getText(source).replace(/^['\"]|['\"]$/g, '');
          const init = prop.initializer;
          if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) row[key] = init.text;
        }
        return row;
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (result.length === 0) report.push({ source: filePath, reason: `required object array missing or unsupported: ${name}`, impact: 'theme options cannot be generated faithfully' });
  return result;
}

function extractArrayConst(filePath, name, report) {
  const parsed = parseTsxFile(filePath);
  const value = parsed.constDeclarations?.[name];
  if (!Array.isArray(value)) report.push({ source: filePath, reason: `required array constant missing: ${name}`, impact: 'dark theme classification cannot be generated faithfully' });
  return Array.isArray(value) ? value : [];
}

function loadShikiTheme(zcodeRoot, themeName, report) {
  const candidates = [
    path.join(zcodeRoot, 'node_modules/@shikijs/themes/dist', `${themeName}.mjs`),
    path.join(zcodeRoot, 'node_modules/shiki/node_modules/@shikijs/themes/dist', `${themeName}.mjs`),
  ];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) {
    report.push({ source: candidates[0], reason: `shiki theme file missing: ${themeName}`, impact: 'syntax colors cannot be generated faithfully' });
    return null;
  }
  const text = fs.readFileSync(file, 'utf8');
  const match = text.match(/JSON\.parse\("((?:\\.|[^"\\])*)"\)/);
  if (!match) {
    report.push({ source: file, reason: `shiki theme JSON envelope unsupported: ${themeName}`, impact: 'syntax colors cannot be generated faithfully' });
    return null;
  }
  try {
    return { file, theme: JSON.parse(JSON.parse(`"${match[1]}"`)) };
  } catch (error) {
    report.push({ source: file, reason: `shiki theme JSON parse failed: ${error.message}`, impact: 'syntax colors cannot be generated faithfully' });
    return null;
  }
}

function scopeList(scope) {
  return Array.isArray(scope) ? scope : [scope ?? ''];
}

function tokenColor(theme, predicate) {
  for (const item of theme.tokenColors ?? []) {
    const scopes = scopeList(item.scope);
    if (scopes.some((scope) => predicate(scope))) return item.settings?.foreground ?? null;
  }
  return null;
}

function exactScopeColor(theme, wanted) {
  for (const item of theme.tokenColors ?? []) {
    const scopes = scopeList(item.scope);
    if (scopes.includes(wanted)) return item.settings?.foreground ?? null;
  }
  return null;
}

function syntaxPalette(zcodeRoot, themeName, report) {
  const loaded = loadShikiTheme(zcodeRoot, themeName, report);
  if (!loaded) return null;
  const theme = loaded.theme;
  const fg = theme.colors?.['editor.foreground'] ?? '#000000';
  const keyword = exactScopeColor(theme, 'keyword') ?? tokenColor(theme, (s) => s === 'keyword') ?? fg;
  const type = tokenColor(theme, (s) => s === 'entity' || s === 'entity.name' || s === 'entity.name.type' || s === 'support.type.primitive') ?? fg;
  const variable = exactScopeColor(theme, 'variable.other') ?? tokenColor(theme, (s) => s === 'variable.other' || s === 'variable') ?? fg;
  return {
    background: theme.colors?.['editor.background'] ?? '#ffffff',
    foreground: fg,
    lineNumber: theme.colors?.['editorLineNumber.foreground'] ?? fg,
    keyword,
    storage: exactScopeColor(theme, 'storage') ?? keyword,
    string: exactScopeColor(theme, 'string') ?? tokenColor(theme, (s) => s === 'string') ?? fg,
    comment: tokenColor(theme, (s) => s === 'comment') ?? fg,
    number: tokenColor(theme, (s) => s === 'constant.numeric' || s === 'number' || s === 'constant') ?? fg,
    type,
    variable,
  };
}

function extractShikiPreviewTokens(zcodeRoot, code, themeNames, report) {
  const script = `
import { codeToTokens } from 'shiki';
const code = ${JSON.stringify(code)};
const themes = ${JSON.stringify(themeNames)};
const out = {};
for (const theme of themes) {
  const result = await codeToTokens(code, { lang: 'typescript', theme });
  out[theme] = result.tokens.map((line) => line.map((token) => [token.content, token.color]));
}
process.stdout.write(JSON.stringify(out));
`;
  try {
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: zcodeRoot,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return JSON.parse(stdout);
  } catch (error) {
    report.push({
      source: sourceLocation(path.join(zcodeRoot, 'packages/ui/src/settings/SettingsPageParts.tsx'), 'SETTINGS_PREVIEW_CODE'),
      reason: `Shiki runtime token extraction failed: ${error.message}`,
      currentHandling: 'fall back to category palettes and the simple native tokenizer',
      impact: 'preview token colors are still real theme colors but token boundaries may diverge in non-default themes',
      futureSolution: 'run the pinned Shiki grammar/tokenizer in the conversion environment or port the required TypeScript grammar tokens',
    });
    return null;
  }
}

function adapterBoundaries(settingsPath, partsPath) {
  return [
    {
      source: sourceLocation(settingsPath, 'isMacDesktop'),
      reason: 'font smoothing is only rendered by upstream on macOS desktop and requires platform font rasterizer control',
      currentHandling: 'omit the row on Linux/Windows exactly as upstream does; persist no fake no-op preference',
      impact: 'Linux geometry matches upstream Linux; macOS still needs the real row when packaged',
      futureSolution: 'wire the macOS desktop build to the native font smoothing setting and render the conditional row only there',
    },
    {
      source: sourceLocation(partsPath, 'CodeBlock'),
      reason: 'upstream code rendering uses Shiki plus the @pierre/diffs Shadow DOM engine with browser layout, annotations, and horizontal scroll mechanics',
      currentHandling: 'use exact Shiki-extracted preview token colors/segments, the upstream fixed 20px preview line grid, and measured native paint-text clipping for the fixed settings preview; other code uses the native Blood syntax renderer',
      impact: 'settings preview is faithful for the fixed upstream sample; arbitrary code remains a native highlighter rather than a full TextMate engine',
      futureSolution: 'port the pinned Shiki grammar pipeline or implement a compatible native token engine and diff layout primitive',
    },
    {
      source: sourceLocation(settingsPath, 'applyUiFontSizePx'),
      reason: 'upstream updates a root CSS typography variable across the whole web application without scaling icons or layout dimensions',
      currentHandling: 'Astracode scales the generated ZCode typography token values in native UI surfaces that consume those tokens; fixed numeric legacy controls are migrated progressively',
      impact: 'the Appearance page and migrated ZCode surfaces respond really, but some older hard-coded desktop text remains fixed until converted',
      futureSolution: 'finish replacing hard-coded font sizes with generated typography tokens across the desktop UI',
    },
    {
      source: sourceLocation(partsPath, 'data-overflow'),
      reason: 'the upstream preview uses browser overflow scrolling and a custom horizontal scrollbar affordance inside the Shadow DOM diff renderer',
      currentHandling: 'the fixed five-line upstream preview fits at default width; enlarged glyphs are painted at measured width and clipped at the native viewport without fake ellipsis, but Blood does not yet draw the horizontal arrows/scrollbar or support scrolling',
      impact: 'default measured geometry and colors match, but overflow interaction and the visible bottom scrollbar affordance are absent',
      futureSolution: 'implement a native horizontal scroll container and custom scrollbar primitive, then validate it against live ZCode overflow states',
    },
    {
      source: sourceLocation(settingsPath, 'wrapLongLines'),
      reason: 'upstream wrapping is applied by the full @pierre/diffs document layout engine to every code/diff rendering surface',
      currentHandling: 'the preference is real and persisted; file preview wrapping is connected immediately, while inline/session diff wrapping is only partially implemented',
      impact: 'the setting is not decorative, but some long inline diff lines can still overflow instead of wrapping',
      futureSolution: 'extend the native diff layout engine with measured line wrapping and validate against ZCode wrap/nowrap fixtures',
    },
    {
      source: sourceLocation(settingsPath, 'FontSizeInput'),
      reason: 'Radix Select owns keyboard typeahead, focus restoration, collision-aware positioning, and exit animation state machines',
      currentHandling: 'Blood implements real pointer selection, item-aligned positioning, enter motion, Escape/backdrop close, and persistence; the remaining Radix keyboard/collision/exit behaviors are not yet complete',
      impact: 'mouse use and measured menu geometry match; advanced keyboard/collision behavior can diverge',
      futureSolution: 'generalize the native select overlay state machine and validate keyboard and viewport-edge fixtures against ZCode',
    },
  ];
}

export function generateBloodAppearanceSettings(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(zcodeRoot, '../../..');
  const settingsPath = path.join(rootDir, 'packages/ui/src/settingsCodePreview.tsx');
  const partsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsPageParts.tsx');
  const inputPath = path.join(rootDir, 'packages/ui/src/components/ui/input.tsx');
  const selectPath = path.join(rootDir, 'packages/ui/src/components/ui/select.tsx');
  const cardPath = path.join(rootDir, 'packages/ui/src/components/ui/card.tsx');
  const prefsPath = path.join(rootDir, 'packages/ui/src/lib/codePreviewPreferences.ts');
  const report = [];
  const uiFontPath = path.join(rootDir, 'packages/ui/src/lib/uiFontSize.ts');
  const codeSettingsPath = path.join(rootDir, 'packages/ui/src/lib/codePreviewSettings.ts');
  const minUiFontSize = numericConst(uiFontPath, 'MIN_UI_FONT_SIZE_PX', report);
  const maxUiFontSize = numericConst(uiFontPath, 'MAX_UI_FONT_SIZE_PX', report);
  const defaultUiFontSize = numericConst(uiFontPath, 'DEFAULT_UI_FONT_SIZE_PX', report);
  const codeSettingsText = fs.readFileSync(codeSettingsPath, 'utf8');
  const defaultCodeFontSize = Number(codeSettingsText.match(/fontSizePx:\s*(\d+)/)?.[1] ?? 0);
  if (!defaultCodeFontSize) report.push({ source: codeSettingsPath, reason: 'required default fontSizePx missing', impact: 'appearance default cannot be generated faithfully' });
  const minCodeFontSize = numericJsxAttribute(settingsPath, 'FontSizeInput', 'min', report);
  const maxCodeFontSize = numericJsxAttribute(settingsPath, 'FontSizeInput', 'max', report);
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const settings = parseTsxFile(settingsPath);
  const parts = parseTsxFile(partsPath);
  const inputParsed = parseTsxFile(inputPath);
  const selectParsed = parseTsxFile(selectPath);
  const cardParsed = parseTsxFile(cardPath);

  const appearance = settings.components.find((item) => item.name === 'AppearanceSectionContent');
  const rootChildren = appearance?.root?.children ?? [];
  const interfaceRoot = rootChildren[0] ?? null;
  const codeOuter = rootChildren[1] ?? null;
  const codeSection = codeOuter?.children?.[0] ?? null;
  const previewSection = codeOuter?.children?.[1] ?? null;
  const interfaceStyle = mapped(interfaceRoot, 'space-y-3', report, settingsPath);
  const codeOuterStyle = mapped(codeOuter, 'space-y-6', report, settingsPath);
  const previewStyle = mapped(previewSection, 'space-y-4', report, settingsPath);
  const previewGrid = previewSection?.children?.find((node) => classOf(node).includes('grid gap-4 sm:grid-cols-2'));
  const previewGridStyle = mapped(previewGrid, 'grid gap-4', report, settingsPath);

  const interfaceHeader = interfaceRoot?.children?.[0] ?? null;
  const interfaceH3 = interfaceHeader?.children?.find((node) => node.tag === 'h3') ?? null;
  const interfaceP = interfaceHeader?.children?.find((node) => node.tag === 'p') ?? null;
  const codeHeader = codeSection?.children?.[0] ?? null;
  const previewHeader = previewSection?.children?.[0] ?? null;
  const h3Style = mapped(interfaceH3, 'text-ui-lg font-semibold', report, settingsPath);
  const pStyle = mapped(interfaceP, 'mt-1 text-ui-base leading-6', report, settingsPath);
  const previewH3Node = previewHeader?.children?.find((node) => node.tag === 'h3') ?? null;
  const previewH3Style = mapped(previewH3Node, 'text-ui-base font-semibold', report, settingsPath);

  const rowComponent = parts.components.find((item) => item.name === 'SettingsRow');
  const rowRoot = rowComponent?.root ?? null;
  const rowStyle = mapped(rowRoot, 'border-t border-border px-4 py-3 first:border-t-0', report, partsPath);
  const gridNode = rowRoot?.children?.find((node) => node.tag === 'div' && classOf(node).includes('grid items-center gap-4'));
  const gridProp = gridNode?.props?.find((prop) => prop.name === 'className');
  const gridBase = mapTailwindClasses(gridProp?.staticClasses?.join(' ') ?? '').style;
  const conditional = gridProp?.conditionalClasses?.find((item) => item.condition?.includes('controlLayout'));
  const defaultStyle = mapTailwindClasses((conditional?.whenFalse ?? []).join(' ')).style;
  const labelNode = findNode(rowRoot, (_node, cls) => cls.includes('text-ui-base font-medium text-foreground'));
  const labelStyle = mapped(labelNode, 'text-ui-base font-medium', report, partsPath);
  const descriptionNode = findNode(rowRoot, (_node, cls) => cls.includes('mt-1 text-ui-base leading-6 text-foreground-subtle'));
  const descriptionStyle = mapped(descriptionNode, 'leading-6', report, partsPath);
  const controlNode = findNode(rowRoot, (_node, cls) => cls.includes('flex w-full flex-nowrap items-center justify-end gap-2'));
  const controlStyle = mapped(controlNode, 'justify-end gap-2', report, partsPath);

  const cardComponent = cardParsed.components.find((item) => item.name === 'Card');
  const cardBase = cardComponent?.root?.props?.find((prop) => prop.name === 'className')?.staticClasses?.join(' ') ?? '';
  const cardStyle = mapTailwindClasses(cardBase).style;
  const interfaceCard = interfaceRoot?.children?.find((node) => node.tag === 'Card') ?? null;
  const interfaceCardStyle = mapped(interfaceCard, 'border border-border bg-card py-0 shadow-none', report, settingsPath);
  const previewCardComponent = parts.components.find((item) => item.name === 'ThemePreviewCard');
  const previewCardRoot = previewCardComponent?.root ?? null;
  const previewCardStyle = mapped(previewCardRoot, 'overflow-hidden rounded-xl border border-border bg-card', report, partsPath);
  const previewHeaderNode = previewCardRoot?.children?.[0] ?? null;
  const previewHeaderStyle = mapped(previewHeaderNode, 'border-b border-border px-4 py-3', report, partsPath);
  const previewBodyNode = previewCardRoot?.children?.[1] ?? null;
  const previewBodyStyle = mapped(previewBodyNode, 'p-2', report, partsPath);
  const previewBadgeNode = findNode(previewCardRoot, (_node, cls) => cls.includes('rounded-md px-2.5 py-1 text-ui-xs font-medium'));
  const previewBadgeStyle = mapped(previewBadgeNode, 'px-2.5 py-1', report, partsPath);

  const inputDefault = mapTailwindClasses(inputParsed.cvaDefinitions.find((item) => item.name === 'inputVariants')?.variants?.find((item) => item.group === 'size')?.values?.default ?? '',).style;
  const fontInputComponent = settings.components.find((item) => item.name === 'FontSizeInput');
  const fontInputRoot = fontInputComponent?.root ?? null;
  const fontInputWrapStyle = mapped(fontInputRoot, 'relative w-28', report, settingsPath);
  const fontInputNode = fontInputRoot?.children?.find((node) => node.tag === 'Input') ?? null;
  const fontInputClass = fontInputNode?.props?.find((prop) => prop.name === 'className')?.value ?? '';
  const fontInputStyle = mapTailwindClasses(fontInputClass).style;
  const pxNode = fontInputRoot?.children?.find((node) => node.tag === 'span') ?? null;
  const pxStyle = mapped(pxNode, 'right-2', report, settingsPath);

  const selectTriggerCva = selectParsed.cvaDefinitions.find((item) => item.name === 'selectTriggerVariants');
  const selectBase = mapTailwindClasses(selectTriggerCva?.base ?? '').style;
  const selectLg = mapTailwindClasses(selectTriggerCva?.variants?.find((item) => item.group === 'size')?.values?.lg ?? '').style;
  const selectSourceText = fs.readFileSync(selectPath, 'utf8');
  const chevronClass = selectSourceText.match(/ChevronDownIcon[^\n]*className="([^"]*size-3\.5[^"]*)"/)?.[1] ?? '';
  const selectIndicatorSize = mapTailwindClasses(chevronClass).style.iconSize ?? mapTailwindClasses(chevronClass).style.width ?? 0;
  const selectInputVariant = mapTailwindClasses(selectTriggerCva?.variants?.find((item) => item.group === 'variant')?.values?.input ?? '').style;
  const selectContentComponent = selectParsed.components.find((item) => item.name === 'SelectContent');
  const selectContentNode = selectContentComponent?.root?.children?.find((node) => node.tag === 'SelectPrimitive.Content') ?? selectContentComponent?.root;
  const selectContentStyle = mapped(selectContentNode, 'rounded-lg border border-popover-border bg-menu p-1', report, selectPath);
  const selectItemComponent = selectParsed.components.find((item) => item.name === 'SelectItem');
  const selectItemStyle = mapped(selectItemComponent?.root, 'min-h-7', report, selectPath);

  const themeOptions = extractObjectArrayConst(prefsPath, 'CODE_PREVIEW_THEME_OPTIONS', report);
  const darkThemes = extractArrayConst(prefsPath, 'DARK_CODE_PREVIEW_THEMES', report);
  const previewCode = parseTsxFile(prefsPath).constDeclarations?.SETTINGS_PREVIEW_CODE ?? '';
  const labels = {
    interfaceTitle: readLocaleString(localePath, 'settings.appearance.interfaceTitle', report),
    interfaceDescription: readLocaleString(localePath, 'settings.appearance.interfaceDescription', report),
    codeTitle: readLocaleString(localePath, 'settings.appearance.codeTitle', report),
    codeDescription: readLocaleString(localePath, 'settings.appearance.codeDescription', report),
    appTheme: readLocaleString(localePath, 'settings.themeMode', report),
    appThemeDescription: readLocaleString(localePath, 'settings.themeModeDescription', report),
    themeSystem: readLocaleString(localePath, 'settings.themeMode.system', report),
    themeLight: readLocaleString(localePath, 'settings.themeMode.zai-light', report),
    themeDark: readLocaleString(localePath, 'settings.themeMode.zai-dark', report),
    uiFontSize: readLocaleString(localePath, 'settings.uiFontSize', report),
    uiFontSizeDescription: readLocaleString(localePath, 'settings.uiFontSizeDescription', report),
    lightTheme: readLocaleString(localePath, 'settings.lightTheme', report),
    lightThemeDescription: readLocaleString(localePath, 'settings.lightThemeDescription', report),
    darkTheme: readLocaleString(localePath, 'settings.darkTheme', report),
    darkThemeDescription: readLocaleString(localePath, 'settings.darkThemeDescription', report),
    showLineNumbers: readLocaleString(localePath, 'settings.showLineNumbers', report),
    showLineNumbersDescription: readLocaleString(localePath, 'settings.showLineNumbersDescription', report),
    wrapLongLines: readLocaleString(localePath, 'settings.wrapLongLines', report),
    wrapLongLinesDescription: readLocaleString(localePath, 'settings.wrapLongLinesDescription', report),
    fontSize: readLocaleString(localePath, 'settings.fontSize', report),
    fontSizeDescription: readLocaleString(localePath, 'settings.fontSizeDescription', report),
    previewTitle: readLocaleString(localePath, 'settings.previewSectionTitle', report),
    previewDescription: readLocaleString(localePath, 'settings.previewDescription', report),
    previewLight: readLocaleString(localePath, 'settings.previewLight', report),
    previewDark: readLocaleString(localePath, 'settings.previewDark', report),
    previewActive: readLocaleString(localePath, 'settings.previewBadge.active', report),
    previewBadgeLight: readLocaleString(localePath, 'settings.previewBadge.light', report),
    previewBadgeDark: readLocaleString(localePath, 'settings.previewBadge.dark', report),
  };

  const palettes = Object.fromEntries(themeOptions.map((option) => [option.value, syntaxPalette(rootDir, option.value, report)]));
  const exactTokens = extractShikiPreviewTokens(rootDir, previewCode, themeOptions.map((option) => option.value), report);

  const spec = {
    sectionGap: requiredNumber(interfaceStyle.childGapY, 'sectionGap', report, settingsPath),
    codeOuterGap: requiredNumber(codeOuterStyle.childGapY, 'codeOuterGap', report, settingsPath),
    previewSectionGap: requiredNumber(previewStyle.childGapY, 'previewSectionGap', report, settingsPath),
    previewGridGap: requiredNumber(previewGridStyle.gap, 'previewGridGap', report, settingsPath),
    headingFont: fontTokenSize(h3Style, report, settingsPath),
    headingLineHeight: fontTokenSize(h3Style, report, settingsPath) * 1.5,
    sectionDescriptionGap: requiredNumber(pStyle.margin?.top, 'sectionDescriptionGap', report, settingsPath),
    sectionDescriptionFont: fontTokenSize(pStyle, report, settingsPath),
    sectionDescriptionLineHeight: requiredNumber(pStyle.lineHeight, 'sectionDescriptionLineHeight', report, settingsPath),
    previewHeadingFont: fontTokenSize(previewH3Style, report, settingsPath),
    previewHeadingLineHeight: fontTokenSize(previewH3Style, report, settingsPath) * 1.5,
    cardRadius: requiredNumber(cardStyle.borderRadius, 'cardRadius', report, cardPath),
    cardBorderWidth: requiredNumber(interfaceCardStyle.borderWidth ?? cardStyle.borderWidth, 'cardBorderWidth', report, settingsPath),
    rowBorderWidth: requiredNumber(rowStyle.borderWidth?.t, 'rowBorderWidth', report, partsPath),
    rowPaddingX: requiredNumber(padX(rowStyle), 'rowPaddingX', report, partsPath),
    rowPaddingY: requiredNumber(rowStyle.padding?.y ?? rowStyle.padding?.top ?? rowStyle.padding?.bottom,  'rowPaddingY', report, partsPath),
    rowGridGap: requiredNumber(gridBase.gap, 'rowGridGap', report, partsPath),
    controlWidth: requiredNumber(defaultStyle.gridLastColumn, 'controlWidth', report, partsPath),
    controlGap: requiredNumber(controlStyle.gap, 'controlGap', report, partsPath),
    labelFont: fontTokenSize(labelStyle, report, partsPath),
    labelLineHeight: fontTokenSize(labelStyle, report, partsPath) * 1.625,
    descriptionGap: requiredNumber(descriptionStyle.margin?.top, 'descriptionGap', report, partsPath),
    descriptionFont: fontTokenSize(descriptionStyle, report, partsPath),
    descriptionLineHeight: requiredNumber(descriptionStyle.lineHeight, 'descriptionLineHeight', report, partsPath),
    selectHeight: requiredNumber(selectLg.height, 'selectHeight', report, selectPath),
    selectRadius: requiredNumber(selectLg.borderRadius, 'selectRadius', report, selectPath),
    selectPadLeft: requiredNumber(padLeft(selectLg), 'selectPadLeft', report, selectPath),
    selectPadRight: requiredNumber(padRight(selectLg), 'selectPadRight', report, selectPath),
    selectFont: fontTokenSize(selectLg, report, selectPath),
    selectGap: requiredNumber(selectBase.gap, 'selectGap', report, selectPath),
    selectIconSize: requiredNumber(selectLg.iconSize ?? 16, 'selectIconSize', report, selectPath),
    selectIndicatorSize: requiredNumber(selectIndicatorSize, 'selectIndicatorSize', report, selectPath),
    selectMenuRadius: requiredNumber(selectContentStyle.borderRadius, 'selectMenuRadius', report, selectPath),
    selectMenuPad: requiredNumber(padX(selectContentStyle), 'selectMenuPad', report, selectPath),
    selectMenuGap: 2,
    selectItemHeight: requiredNumber(selectItemStyle.minHeight, 'selectItemHeight', report, selectPath),
    selectItemRadius: requiredNumber(selectItemStyle.borderRadius, 'selectItemRadius', report, selectPath),
    selectItemPadX: requiredNumber(padX(selectItemStyle), 'selectItemPadX', report, selectPath),
    selectItemPadY: requiredNumber(selectItemStyle.padding?.y ?? selectItemStyle.padding?.top ?? selectItemStyle.padding?.bottom, 'selectItemPadY', report, selectPath),
    numberInputWidth: requiredNumber(fontInputWrapStyle.width, 'numberInputWidth', report, settingsPath),
    numberInputHeight: requiredNumber(inputDefault.height, 'numberInputHeight', report, inputPath),
    numberInputRadius: requiredNumber(inputDefault.borderRadius, 'numberInputRadius', report, inputPath),
    numberInputPadX: requiredNumber(padX(inputDefault), 'numberInputPadX', report, inputPath),
    numberInputPadY: requiredNumber(inputDefault.padding?.y ?? inputDefault.padding?.top ?? inputDefault.padding?.bottom, 'numberInputPadY', report, inputPath),
    numberInputFont: fontTokenSize(inputDefault, report, inputPath),
    numberInputLineHeight: fontTokenSize(inputDefault, report, inputPath) * 1.625,
    numberInputPadRight: requiredNumber(padRight(fontInputStyle) || 32, 'numberInputPadRight', report, settingsPath),
    pxRight: requiredNumber(pxStyle.right, 'pxRight', report, settingsPath),
    pxFont: fontTokenSize(pxStyle, report, settingsPath),
    previewCardRadius: requiredNumber(previewCardStyle.borderRadius, 'previewCardRadius', report, partsPath),
    previewHeaderPadX: requiredNumber(padX(previewHeaderStyle), 'previewHeaderPadX', report, partsPath),
    previewHeaderPadY: requiredNumber(previewHeaderStyle.padding?.y ?? previewHeaderStyle.padding?.top ?? previewHeaderStyle.padding?.bottom, 'previewHeaderPadY', report, partsPath),
    previewHeaderGap: requiredNumber(previewHeaderStyle.gap, 'previewHeaderGap', report, partsPath),
    previewHeaderBorderWidth: requiredNumber(previewHeaderStyle.borderWidth?.b ?? previewHeaderStyle.borderWidth?.t ?? 1, 'previewHeaderBorderWidth', report, partsPath),
    previewBodyPad: requiredNumber(padX(previewBodyStyle), 'previewBodyPad', report, partsPath),
    previewBadgeRadius: requiredNumber(previewBadgeStyle.borderRadius, 'previewBadgeRadius', report, partsPath),
    previewBadgePadX: requiredNumber(padX(previewBadgeStyle), 'previewBadgePadX', report, partsPath),
    previewBadgePadY: requiredNumber(previewBadgeStyle.padding?.y ?? previewBadgeStyle.padding?.top ?? previewBadgeStyle.padding?.bottom, 'previewBadgePadY', report, partsPath),
    previewBadgeFont: fontTokenSize(previewBadgeStyle, report, partsPath),
    previewBadgeLineHeight: fontTokenSize(previewBadgeStyle, report, partsPath) * 1.5,
    minUiFontSize,
    maxUiFontSize,
    minCodeFontSize,
    maxCodeFontSize,
    defaultUiFontSize,
    defaultCodeFontSize,
  };

  const numericFields = Object.entries(spec).map(([name, value]) => [snakeCase(name), value]);
  const escapeBlood = (value) => bloodString(value).replaceAll('"\\n"', '"\\\\n"');
  const labelEntries = Object.entries(labels);
  const themeEntries = themeOptions.map((option, index) => ({ index, value: option.value, label: option.label }));
  const colorEntry = (name, value) => {
    const literal = hexToU32(value);
    if (!literal) report.push({ source: prefsPath, reason: `required syntax color is not a 6-digit hex color: ${name}=${value}`, impact: 'syntax color cannot be generated faithfully' });
    return literal ?? '0x000000u32';
  };
  const paletteField = (themeName, field) => colorEntry(`${themeName}.${field}`, palettes[themeName]?.[field]);

  const tokenLines = exactTokens ? themeOptions.map((option) => ({ theme: option.value, lines: exactTokens[option.value] ?? [] })) : [];
  const bloodTokenFunctions = exactTokens ? `
pub fn zcode_appearance_preview_line_count() -> u64 {
    ${Math.max(0, ...Object.values(exactTokens).map((lines) => lines.length))}u64
}

pub fn zcode_appearance_preview_line_tokens(theme: str, line: u64) -> Vec<(str, u32)> {
    let out: Vec<(str, u32)> = []
${tokenLines.map(({ theme, lines }) => `    if theme == ${bloodString(theme)} {\n${lines.map((line, lineIndex) => `        if line == ${lineIndex}u64 {\n${line.map(([text, color]) => `            out.push((${bloodString(text)}, ${hexToU32(color) ?? '0x000000u32'}))`).join('\n')}\n            return out\n        }`).join('\n')}\n    }`).join('\n')}
    if line == 0u64 {
        out.push(("const themePreview: ThemeConfig = {", 0x000000u32))
    }
    out
}
` : `
pub fn zcode_appearance_preview_line_count() -> u64 {
    5u64
}

pub fn zcode_appearance_preview_line_tokens(theme: str, line: u64) -> Vec<(str, u32)> {
    let out: Vec<(str, u32)> = []
    if line == 0u64 { out.push(("const themePreview: ThemeConfig = {", 0x000000u32)) }
    out
}
`;

  const source = `// @generated by tools/zcode-ui-port from ZCode appearance settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeAppearanceSettingsSpec {
${numericFields.map(([name, value]) => `    pub ${name}: f32 = ${Number.isInteger(Number(value)) ? Number(value).toFixed(1) : Number(value).toFixed(2).replace(/0+$/, '').replace(/\.$/, '.0')}`).join('\n')}
}

pub fn zcode_appearance_settings_spec() -> ZCodeAppearanceSettingsSpec {
    ZCodeAppearanceSettingsSpec {}
}

pub fn zcode_appearance_theme_option_count() -> u64 {
    ${themeEntries.length}u64
}

pub fn zcode_appearance_theme_option_key(index: u64) -> str {
${themeEntries.map(({ index, value }) => `    if index == ${index}u64 { return ${bloodString(value)} }`).join('\n')}
    "github-light"
}

pub fn zcode_appearance_theme_option_label(index: u64) -> str {
${themeEntries.map(({ index, label }) => `    if index == ${index}u64 { return ${bloodString(label)} }`).join('\n')}
    "GitHub Light"
}

pub fn zcode_appearance_theme_label_for_key(key: str) -> str {
${themeEntries.map(({ value, label }) => `    if key == ${bloodString(value)} { return ${bloodString(label)} }`).join('\n')}
    key.clone()
}

pub fn zcode_appearance_theme_index_for_key(key: str) -> u64 {
${themeEntries.map(({ index, value }) => `    if key == ${bloodString(value)} { return ${index}u64 }`).join('\n')}
    zcode_appearance_theme_option_count()
}

pub fn zcode_appearance_theme_is_dark(key: str) -> bool {
${darkThemes.map((value) => `    if key == ${bloodString(value)} { return true }`).join('\n')}
    false
}

pub fn zcode_appearance_syntax_background(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'background')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_foreground(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'foreground')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_line_number(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'lineNumber')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_keyword(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'keyword')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_string(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'string')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_comment(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'comment')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_number(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'number')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_type(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'type')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

pub fn zcode_appearance_syntax_variable(theme: str) -> ui.Color {
    ui.Color.from_rgb(${themeEntries.map(({ value }) => `if theme == ${bloodString(value)} { ${paletteField(value, 'variable')} } else`).join(' ')} { 0x000000u32 }, 1.0)
}

${bloodTokenFunctions}
${labelEntries.map(([name, value]) => `pub fn zcode_appearance_${name.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}_label() -> str {\n    ${escapeBlood(value)}.clone()\n}`).join('\n\n')}
`;
  return { spec, labels, themeOptions, darkThemes, palettes, exactTokens, previewCode, blood: source, report, boundaries: adapterBoundaries(settingsPath, partsPath) };
}

export function writeGeneratedAppearanceSettings(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodAppearanceSettings(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
