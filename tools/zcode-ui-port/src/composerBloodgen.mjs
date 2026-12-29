import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';
import { extractBlock, extractZCodeThemes, parseCustomProperties } from './cssTokens.mjs';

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

function staticClassOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  return prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '';
}

function mapped(node, needle, report, source) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'composer geometry cannot be generated faithfully' });
    return {};
  }
  return mapTailwindClasses(staticClassOf(node) || cls).style;
}

function requiredNumber(style, key, report, source) {
  const value = style?.[key];
  if (typeof value !== 'number') report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' ? value : 0;
}

function firstComponent(parsed) {
  return parsed.components[0]?.root ?? null;
}

function extractCssSupportsComposer(cssText, report) {
  const selector = '[data-composer-layout]';
  const supportsAt = cssText.indexOf('@supports (corner-shape: squircle)');
  if (supportsAt < 0) {
    report.push({ source: 'packages/ui/src/styles.css', reason: 'squircle @supports block missing', impact: 'composer squircle radius is not upstream-verified' });
    return { squircleRadius: 0, cornerShape: '' };
  }
  const selectorAt = cssText.indexOf(selector, supportsAt);
  const openAt = cssText.indexOf('{', selectorAt);
  let depth = 1;
  let closeAt = openAt + 1;
  while (closeAt < cssText.length && depth > 0) {
    if (cssText[closeAt] === '{') depth += 1;
    if (cssText[closeAt] === '}') depth -= 1;
    closeAt += 1;
  }
  const body = depth === 0 ? cssText.slice(openAt + 1, closeAt - 1) : '';
  const declarations = new Map(body.split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
    const colon = part.indexOf(':');
    return colon < 0 ? [part, ''] : [part.slice(0, colon).trim(), part.slice(colon + 1).trim()];
  }));
  const radiusText = declarations.get('border-radius') ?? '';
  const radius = radiusText.endsWith('px') ? Number.parseFloat(radiusText) : 0;
  if (!radius) report.push({ source: 'packages/ui/src/styles.css', reason: 'squircle border-radius declaration missing or unsupported unit', impact: 'native composer radius cannot be upstream-verified' });
  return { squircleRadius: radius, cornerShape: declarations.get('corner-shape') ?? '' };
}

function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function composerAdapterBoundaries({ conversationFile, promptEditorFile, lexicalFile, modeFile, stylesFile, errorBannerFile }) {
  return [
    {
      source: sourceLocation(stylesFile, '@supports (corner-shape: squircle)'),
      reason: 'Blood PaintRect currently provides circular corner radii but not CSS corner-shape: squircle',
      currentHandling: 'use the extracted 16px circular shell radius as the closest native approximation',
      impact: 'composer corners are slightly less squircle-shaped than ZCode',
      futureSolution: 'add a generated canvas/SDF squircle adapter or native Blood corner-shape support',
    },
    {
      source: sourceLocation(conversationFile, 'bg-surface shadow-xl/5'),
      reason: 'Blood alpha compositing is linear-light while CSS compositing follows sRGB visual expectations',
      currentHandling: 'precompose bg-surface over the known opaque ZCode background as #212121 dark / #f1f1f1 light',
      impact: 'default draft surface matches the reference color, but overlapping translucent shadows may differ',
      futureSolution: 'teach the converter to emit precomposited surface tokens or make Blood compositing sRGB-correct',
    },
    {
      source: sourceLocation(lexicalFile, 'contentEditable'),
      reason: 'Lexical rich-text editing, decorators, structured mention pills and editor-state JSON are browser/React-specific',
      currentHandling: 'use the existing Blood multiline plain-text composer and render markdown mention chips after submission',
      impact: 'draft-time composer does not yet show structured mention pills or rich editor behavior',
      futureSolution: 'build a generated-layout-native rich text editor adapter backed by AstraCode mention state',
    },
    {
      source: sourceLocation(lexicalFile, 'max-h-40 overflow-y-auto'),
      reason: 'the current Blood adapter owns multiline fields as discrete rows and lacks exact contenteditable scrolling/caret geometry',
      currentHandling: 'cap at the extracted eight visible lines and window rows around the active line',
      impact: 'long-draft scrolling and caret following are functionally usable but not pixel-identical',
      futureSolution: 'integrate Blood Scroll/VList or a native editor viewport with deterministic scroll-to-caret',
    },
    {
      source: sourceLocation(errorBannerFile, 'onOpenUpgrade'),
      reason: "ZCode coding-plan upgrade is vendor-account-specific and conflicts with Astracode's explicit BYOK/no-login product constraint",
      currentHandling: 'keep the source-copied missing-model banner shell but expose only the real Set action that opens provider/model settings',
      impact: 'the upgrade action and subscription copy are intentionally absent',
      futureSolution: 'none for cloud upgrade; continue investing in provider/model management parity',
    },
    {
      source: sourceLocation(modeFile, 'DropdownMenuContent'),
      reason: 'Radix floating-ui collision detection, portal layering and focus restoration are not automatically portable to Blood',
      currentHandling: 'use manually anchored Blood composer overlays with zoom/fade motion and real state actions',
      impact: 'normal placement matches, but viewport collision and browser focus edge cases can differ',
      futureSolution: 'extend the generated overlay adapter with constraint solving and focus ownership',
    },
  ];
}

function stringLiteralsInFile(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const source = ts.createSourceFile(filePath, fs.readFileSync(filePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const values = [];
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) values.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
}

export function generateBloodComposer(zcodeRoot, upstream) {
  const report = [];
  const conversationFile = path.join(zcodeRoot, 'packages/ui/src/v4/ConversationComposer.tsx');
  const promptEditorFile = path.join(zcodeRoot, 'packages/ui/src/prompt-editor/ChatPromptEditor.tsx');
  const lexicalFile = path.join(zcodeRoot, 'packages/ui/src/LexicalChatInput.tsx');
  const modeFile = path.join(zcodeRoot, 'packages/ui/src/v4/composer/V4ComposerModeControls.tsx');
  const errorBannerFile = path.join(zcodeRoot, 'packages/ui/src/ChatErrorBanner.tsx');
  const stylesFile = path.join(zcodeRoot, 'packages/ui/src/styles.css');
  const mobileTextFile = path.join(zcodeRoot, 'packages/ui/src/lib/mobileTextInput.ts');

  const conversationRoot = firstComponent(parseTsxFile(conversationFile));
  const promptRoot = firstComponent(parseTsxFile(promptEditorFile));
  const lexicalParsed = parseTsxFile(lexicalFile);
  const modeRoot = firstComponent(parseTsxFile(modeFile));
  const errorBannerRoot = firstComponent(parseTsxFile(errorBannerFile));

  const centeredConditional = conversationRoot?.props?.find((p) => p.name === 'className')?.conditionalClasses?.find((c) => c.condition === 'centered');
  const centeredWidth = mapTailwindClasses((centeredConditional?.whenTrue ?? []).join(' ')).style.maxWidth ?? 0;
  if (!centeredWidth) report.push({ source: conversationFile, reason: 'centered max-w-2xl conditional missing', impact: 'draft composer width is not upstream-verified' });

  const surfaceNode = findNode(conversationRoot, (_n, cls) => cls.includes('chat-composer-input-surface'));
  const surfaceConditional = surfaceNode?.props?.find((p) => p.name === 'className')?.conditionalClasses?.find((c) => c.condition === 'contextHeader');
  const surfaceStyle = mapTailwindClasses((surfaceConditional?.whenTrue ?? []).join(' ')).style;
  if (!surfaceStyle.borderRadius) report.push({ source: conversationFile, reason: 'draft input surface rounded-2xl conditional missing', impact: 'outer composer radius is not upstream-verified' });

  const contextNode = findNode(conversationRoot, (_n, cls) => cls.includes('relative z-10 p-1.5 flex min-w-0 flex-wrap items-center gap-0'));
  const contextStyle = mapped(contextNode, 'p-1.5', report, conversationFile);

  const shellNode = findNode(promptRoot, (_n, cls) => cls.includes('overflow-hidden rounded-2xl border-[0.5px] border-input-border bg-input p-3'));
  const shellStyle = mapped(shellNode, 'bg-input p-3', report, promptEditorFile);
  const toolbarNode = findNode(promptRoot, (_n, cls) => cls.includes('group/toolbar flex items-end gap-3'));
  const toolbarStyle = mapped(toolbarNode, 'group/toolbar', report, promptEditorFile);

  const editorNode = lexicalParsed.jsxVariables?.find((item) => item.name === 'contentEditable')?.node ?? null;
  const editorStyle = mapped(editorNode, 'min-h-10 max-h-40', report, lexicalFile);
  const editorTextClass = stringLiteralsInFile(mobileTextFile).find((value) => value === 'text-ui-base leading-5');
  const editorTextStyle = editorTextClass ? mapTailwindClasses(editorTextClass).style : {};
  if (!editorTextClass) report.push({ source: mobileTextFile, reason: 'text-ui-base leading-5 editor text class missing', impact: 'composer editor typography is not upstream-verified' });

  const errorWrapNode = findNode(conversationRoot, (_n, cls) => cls.includes('mb-6 w-full shrink-0'));
  const errorWrapStyle = mapped(errorWrapNode, 'mb-6', report, conversationFile);
  const errorBannerNode = findNode(errorBannerRoot, (_n, cls) => cls.includes('w-full flex flex-wrap items-center gap-2 rounded-xl bg-surface'));
  const errorBannerStyle = mapped(errorBannerNode, 'rounded-xl bg-surface', report, errorBannerFile);
  const errorIconNode = findNode(errorBannerRoot, (node, cls) => node.tag === 'InfoIcon' && cls.includes('size-4'));
  const errorIconStyle = mapped(errorIconNode, 'size-4', report, errorBannerFile);

  const modeTriggerNode = findNode(modeRoot, (_n, cls) => cls.includes('group/mode h-7 gap-1 rounded-lg px-2'));
  const modeTriggerStyle = mapped(modeTriggerNode, 'group/mode h-7', report, modeFile);
  const modeMenuNode = findNode(modeRoot, (node, cls) => node.tag === 'DropdownMenuContent' && cls.includes('w-64'));
  const modeMenuStyle = mapped(modeMenuNode, 'w-64', report, modeFile);
  const modeItemNode = findNode(modeRoot, (_n, cls) => cls.includes('min-h-13 items-start gap-3 py-2'));
  const modeItemStyle = mapped(modeItemNode, 'min-h-13', report, modeFile);

  const cssText = fs.existsSync(stylesFile) ? fs.readFileSync(stylesFile, 'utf8') : '';
  const css = extractCssSupportsComposer(cssText, report);
  const themeTokens = cssText ? extractZCodeThemes(cssText) : null;
  const rootStart = cssText.startsWith(':root {') ? 0 : cssText.indexOf('\n:root {') + 1;
  const rootVars = parseCustomProperties(rootStart >= 0 ? extractBlock(cssText.slice(rootStart), ':root') ?? '' : '');
  const uiFontSizeText = rootVars['ui-font-size'] ?? themeTokens?.themes?.defaultLight?.resolved?.['ui-font-size'] ?? '';
  const editorFontSize = uiFontSizeText.endsWith('px') ? Number.parseFloat(uiFontSizeText) : 0;
  if (!editorFontSize) report.push({ source: stylesFile, reason: '--ui-font-size px token missing', impact: 'composer editor font size is not upstream-verified' });

  const spec = {
    centeredMaxWidth: centeredWidth,
    outerRadius: surfaceStyle.borderRadius ?? 0,
    outerPadding: contextStyle.padding?.all ?? contextStyle.padding?.x ?? 0,
    contextControlHeight: 28,
    shellRadius: shellStyle.borderRadius ?? 0,
    shellSquircleRadius: css.squircleRadius,
    shellCornerShape: css.cornerShape,
    shellGap: shellStyle.gap ?? 0,
    shellPadding: shellStyle.padding?.all ?? 0,
    shellBorderWidth: typeof shellStyle.borderWidth === 'number' ? shellStyle.borderWidth : shellStyle.borderWidth?.all ?? 0,
    editorMinHeight: editorStyle.minHeight ?? 0,
    editorMaxHeight: editorStyle.maxHeight ?? 0,
    editorFontSize,
    editorLineHeight: editorTextStyle.lineHeight ?? 0,
    errorBannerMarginBottom: errorWrapStyle.margin?.bottom ?? 0,
    errorBannerRadius: errorBannerStyle.borderRadius ?? 0,
    errorBannerBorderWidth: typeof errorBannerStyle.borderWidth === 'number' ? errorBannerStyle.borderWidth : errorBannerStyle.borderWidth?.all ?? 0,
    errorBannerPaddingY: errorBannerStyle.padding?.y ?? 0,
    errorBannerPaddingLeft: errorBannerStyle.padding?.left ?? errorBannerStyle.padding?.x ?? 0,
    errorBannerPaddingRight: errorBannerStyle.padding?.right ?? errorBannerStyle.padding?.x ?? 0,
    errorBannerGap: errorBannerStyle.gap ?? 0,
    errorBannerIconSize: errorIconStyle.width ?? 0,
    toolbarGap: toolbarStyle.gap ?? 0,
    modeTriggerHeight: modeTriggerStyle.height ?? 0,
    modeTriggerGap: modeTriggerStyle.gap ?? 0,
    modeTriggerRadius: modeTriggerStyle.borderRadius ?? 0,
    modeTriggerPaddingX: modeTriggerStyle.padding?.x ?? 0,
    modeMenuWidth: modeMenuStyle.width ?? 0,
    modeItemMinHeight: modeItemStyle.minHeight ?? 0,
    modeItemGap: modeItemStyle.gap ?? 0,
    modeItemPaddingY: modeItemStyle.padding?.y ?? 0,
  };

  const blood = `// @generated by tools/zcode-ui-port from ZCode composer sources. Do not edit by hand.
// Source: ${upstream.repository} @ ${upstream.commit}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeComposerSpec {
    pub centered_max_width: f32 = ${spec.centeredMaxWidth.toFixed(1)}
    pub outer_radius: f32 = ${spec.outerRadius.toFixed(1)}
    pub outer_padding: f32 = ${spec.outerPadding.toFixed(1)}
    pub context_control_height: f32 = ${spec.contextControlHeight.toFixed(1)}
    pub shell_radius: f32 = ${spec.shellRadius.toFixed(1)}
    pub shell_squircle_radius: f32 = ${spec.shellSquircleRadius.toFixed(1)}
    pub shell_gap: f32 = ${spec.shellGap.toFixed(1)}
    pub shell_padding: f32 = ${spec.shellPadding.toFixed(1)}
    pub shell_border_width: f32 = ${spec.shellBorderWidth.toFixed(1)}
    pub editor_min_height: f32 = ${spec.editorMinHeight.toFixed(1)}
    pub editor_max_height: f32 = ${spec.editorMaxHeight.toFixed(1)}
    pub editor_font_size: f32 = ${spec.editorFontSize.toFixed(1)}
    pub editor_line_height: f32 = ${spec.editorLineHeight.toFixed(1)}
    pub error_banner_margin_bottom: f32 = ${spec.errorBannerMarginBottom.toFixed(1)}
    pub error_banner_radius: f32 = ${spec.errorBannerRadius.toFixed(1)}
    pub error_banner_border_width: f32 = ${spec.errorBannerBorderWidth.toFixed(1)}
    pub error_banner_padding_y: f32 = ${spec.errorBannerPaddingY.toFixed(1)}
    pub error_banner_padding_left: f32 = ${spec.errorBannerPaddingLeft.toFixed(1)}
    pub error_banner_padding_right: f32 = ${spec.errorBannerPaddingRight.toFixed(1)}
    pub error_banner_gap: f32 = ${spec.errorBannerGap.toFixed(1)}
    pub error_banner_icon_size: f32 = ${spec.errorBannerIconSize.toFixed(1)}
    pub toolbar_gap: f32 = ${spec.toolbarGap.toFixed(1)}
    pub mode_trigger_height: f32 = ${spec.modeTriggerHeight.toFixed(1)}
    pub mode_trigger_gap: f32 = ${spec.modeTriggerGap.toFixed(1)}
    pub mode_trigger_radius: f32 = ${spec.modeTriggerRadius.toFixed(1)}
    pub mode_trigger_padding_x: f32 = ${spec.modeTriggerPaddingX.toFixed(1)}
    pub mode_menu_width: f32 = ${spec.modeMenuWidth.toFixed(1)}
    pub mode_item_min_height: f32 = ${spec.modeItemMinHeight.toFixed(1)}
    pub mode_item_gap: f32 = ${spec.modeItemGap.toFixed(1)}
    pub mode_item_padding_y: f32 = ${spec.modeItemPaddingY.toFixed(1)}
}

pub fn zcode_composer_spec() -> ZCodeComposerSpec { ZCodeComposerSpec {} }
`;
  const boundaries = composerAdapterBoundaries({ conversationFile, promptEditorFile, lexicalFile, modeFile, stylesFile, errorBannerFile });
  return { spec, blood, report, boundaries };
}

export function writeGeneratedComposer(zcodeRoot, outFile, upstream) {
  const generated = generateBloodComposer(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, generated.blood);
  return generated;
}
