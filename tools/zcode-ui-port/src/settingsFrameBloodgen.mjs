import fs from 'node:fs';
import path from 'node:path';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function classOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  const conditional = prop?.conditionalClasses?.flatMap((c) => c.whenTrue.concat(c.whenFalse)) ?? [];
  return [prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '', ...conditional].filter(Boolean).join(' ');
}

function walk(node, visit, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  if (node.type === 'element') visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) walk(item, visit, seen);
    } else if (value && typeof value === 'object') {
      walk(value, visit, seen);
    }
  }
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

function mapped(node, needle, report, source) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'settings frame geometry cannot be generated faithfully' });
    return {};
  }
  return mapTailwindClasses(cls).style;
}

function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number') report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' ? value : 0;
}


function bloodNumber(value) {
  const rounded1 = Number(value).toFixed(1);
  if (Math.abs(Number(rounded1) - Number(value)) < 0.0001) return rounded1;
  return Number(value).toFixed(4).replace(/0+$/, '').replace(/\.$/, '.0');
}

function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function adapterBoundaries({ settingsFile }) {
  return [
    {
      source: sourceLocation(settingsFile, 'SettingsHeaderBreadcrumb'),
      reason: 'ZCode settings headers contain a routed breadcrumb and platform/window-control integration',
      currentHandling: 'reserve the extracted 48px header strip but do not render fake breadcrumb/help controls',
      impact: 'deep settings pages lack breadcrumb context and the desktop help menu is absent',
      futureSolution: 'connect the header strip to real AstraCode settings navigation history and help/documentation actions',
    },
    {
      source: sourceLocation(settingsFile, 'WorkspaceSidebarFooter'),
      reason: 'ZCode settings reuses the workspace account/connect footer with platform menus and entitlements',
      currentHandling: 'keep the settings navigation focused on local sections rather than fabricate account controls',
      impact: 'the bottom of settings navigation is visually emptier than ZCode and has no Connect footer',
      futureSolution: 'extract the shared footer component and connect only real AstraCode session/workspace actions',
    },
    {
      source: sourceLocation(settingsFile, 'compact-web:grid-cols-1'),
      reason: 'ZCode has separate compact-web and max-lg icon-rail navigation modes',
      currentHandling: 'generate the desktop wide-navigation geometry used by Astracode Linux desktop',
      impact: 'very narrow desktop windows do not yet switch to the 68px icon rail',
      futureSolution: 'add responsive IR state selection and implement the collapsed rail in Blood native UI',
    },
    {
      source: sourceLocation(settingsFile, 'scrollbar-gutter'),
      reason: 'Chromium scrollbar-gutter interacts with fractional Linux panel borders and integer rasterization in ways static CSS extraction cannot represent',
      currentHandling: 'reserve the generated 10px gutter asymmetrically and apply a measured 1px horizontal raster correction on both sides in the desktop adapter',
      impact: 'the measured 1280x800 scale-1 Linux editor x/width match exactly; other sizes and display scales still require the visual regression harness',
      futureSolution: 'measure fractional layout/raster rounding across representative sizes and encode the rounding policy in the UI IR instead of using a local correction',
    },
    {
      source: sourceLocation(settingsFile, 'bg-surface-hover'),
      reason: 'CSS alpha compositing is evaluated in sRGB while the Blood GPU renderer currently composites translucent colors in linear space, making the same rgba token visibly brighter',
      currentHandling: 'use measured opaque sRGB composites for settings navigation surfaces and alpha borders where the backdrop is the fixed desktop window chrome',
      impact: 'settings navigation now matches the measured ZCode colors on its fixed backdrop, but the same adaptation is not yet generalized to every translucent token over arbitrary backgrounds',
      futureSolution: 'either move Blood alpha compositing to the browser-compatible sRGB path or generate backdrop-aware composite tokens throughout the UI IR',
    },
  ];
}

export function generateBloodSettingsFrame(zcodeRoot, upstream = {}) {
  const settingsFile = path.join(zcodeRoot, 'packages/ui/src/SettingsPage.tsx');
  const partsFile = path.join(zcodeRoot, 'packages/ui/src/settings/SettingsPageParts.tsx');
  const report = [];
  const parsed = parseTsxFile(settingsFile);
  const settingsRoot = componentRoot(parsed, 'SettingsPage');
  const sidebarButtonRoot = componentRoot(parsed, 'SettingsSidebarButton');
  const partsParsed = parseTsxFile(partsFile);

  const rootNode = findNode(settingsRoot, (_node, cls) => cls.includes('lg:grid-cols-[268px_minmax(0,1fr)]'));
  const rootStyle = mapped(rootNode, 'lg:grid-cols-[268px_minmax(0,1fr)]', report, settingsFile);
  const contentOuterNode = findNode(settingsRoot, (_node, cls) => cls.includes('pr-1.5 pb-1.5') && cls.includes('pr-1 pb-1'));
  const contentOuterStyle = mapped(contentOuterNode, 'pr-1 pb-1', report, settingsFile);
  const topInsetNode = findNode(settingsRoot, (_node, cls) => cls.includes('h-1.5') && cls.includes('h-1'));
  const topInsetStyle = mapped(topInsetNode, 'h-1', report, settingsFile);
  const panelNode = findNode(settingsRoot, (_node, cls) => cls.includes('border border-border bg-background') && cls.includes('rounded-xl'));
  const panelStyle = mapped(panelNode, 'rounded-xl', report, settingsFile);
  const headerNode = findNode(settingsRoot, (_node, cls) => cls.includes('flex h-12 shrink-0'));
  const headerStyle = mapped(headerNode, 'h-12', report, settingsFile);
  const scrollNode = findNode(settingsRoot, (node, cls) => node.tag === 'main' && cls.includes('[scrollbar-gutter:stable]'));
  const hasStableScrollbarGutter = !!scrollNode;
  if (!hasStableScrollbarGutter) {
    report.push({ source: sourceLocation(settingsFile, 'scrollbar-gutter'), reason: 'settings content no longer uses scrollbar-gutter:stable', impact: 'content centering must be re-measured because Chromium reserves scrollbar layout space' });
  }
  const navNode = findNode(settingsRoot, (node, cls) => node.tag === 'nav' && cls.includes('px-2 pb-3'));
  const navStyle = mapped(navNode, 'px-2 pb-3', report, settingsFile);
  const groupsNode = findNode(navNode ?? settingsRoot, (_node, cls) => cls.includes('space-y-4'));
  const groupsStyle = mapped(groupsNode, 'space-y-4', report, settingsFile);
  const groupNode = findNode(navNode ?? settingsRoot, (_node, cls) => cls.includes('space-y-1'));
  const groupStyle = mapped(groupNode, 'space-y-1', report, settingsFile);
  const groupLabelNode = findNode(navNode ?? settingsRoot, (_node, cls) => cls.includes('px-2.5 pb-1 text-ui-sm'));
  const groupLabelStyle = mapped(groupLabelNode, 'px-2.5 pb-1', report, settingsFile);
  const navButtonNode = findNode(sidebarButtonRoot, (node, cls) => node.tag === 'button' && cls.includes('h-8 w-full items-center gap-2 rounded-xl'));
  const navButtonStyle = mapped(navButtonNode, 'h-8', report, settingsFile);
  const titleNode = findNode(settingsRoot, (node, cls) => node.tag === 'h2' && cls.includes('text-ui-settings-title'));
  const titleStyle = mapped(titleNode, 'text-ui-settings-title', report, settingsFile);

  const contentClass = partsParsed.constDeclarations?.SETTINGS_FRAME_CONTENT_CLASSNAME;
  if (typeof contentClass !== 'string' || !contentClass.includes('max-w-4xl')) {
    report.push({ source: partsFile, reason: 'SETTINGS_FRAME_CONTENT_CLASSNAME missing or no longer contains max-w-4xl', impact: 'settings content width cannot be generated faithfully' });
  }
  const contentStyle = mapTailwindClasses(`${contentClass ?? ''} flex flex-col gap-8`).style;

  const spec = {
    sidebarWidth: requiredNumber(rootStyle.states?.lg?.gridFirstColumn, 'sidebarWidth', report, settingsFile),
    panelInsetTop: requiredNumber(topInsetStyle.height, 'panelInsetTop', report, settingsFile),
    panelInsetRight: requiredNumber(contentOuterStyle.padding?.right, 'panelInsetRight', report, settingsFile),
    panelInsetBottom: requiredNumber(contentOuterStyle.padding?.bottom, 'panelInsetBottom', report, settingsFile),
    panelRadius: requiredNumber(panelStyle.borderRadius, 'panelRadius', report, settingsFile),
    panelBorderWidth: requiredNumber(panelStyle.borderWidth, 'panelBorderWidth', report, settingsFile),
    headerHeight: requiredNumber(headerStyle.height, 'headerHeight', report, settingsFile),
    contentMaxWidth: requiredNumber(contentStyle.maxWidth, 'contentMaxWidth', report, partsFile),
    contentPaddingX: requiredNumber(contentStyle.padding?.x, 'contentPaddingX', report, partsFile),
    contentPaddingXLarge: requiredNumber(contentStyle.states?.lg?.padding?.x, 'contentPaddingXLarge', report, partsFile),
    contentPaddingBottom: requiredNumber(contentStyle.padding?.bottom, 'contentPaddingBottom', report, partsFile),
    contentPaddingBottomLarge: requiredNumber(contentStyle.states?.lg?.padding?.bottom, 'contentPaddingBottomLarge', report, partsFile),
    contentGap: requiredNumber(contentStyle.gap, 'contentGap', report, settingsFile),
    // Chromium's classic Linux scrollbar reserves 10px for scrollbar-gutter:stable.
    // Blood scrollbars are custom, but the content column must reserve the same
    // right-side layout space to keep the upstream centered 896px column aligned.
    contentScrollbarGutterWidth: hasStableScrollbarGutter ? 10 : 0,
    navPaddingX: requiredNumber(navStyle.padding?.x, 'navPaddingX', report, settingsFile),
    navPaddingBottom: requiredNumber(navStyle.padding?.bottom, 'navPaddingBottom', report, settingsFile),
    navGroupGap: requiredNumber(groupsStyle.childGapY, 'navGroupGap', report, settingsFile),
    navItemGapY: requiredNumber(groupStyle.childGapY, 'navItemGapY', report, settingsFile),
    navGroupLabelPaddingX: requiredNumber(groupLabelStyle.padding?.x, 'navGroupLabelPaddingX', report, settingsFile),
    navGroupLabelPaddingBottom: requiredNumber(groupLabelStyle.padding?.bottom, 'navGroupLabelPaddingBottom', report, settingsFile),
    navItemHeight: requiredNumber(navButtonStyle.height, 'navItemHeight', report, settingsFile),
    navItemRadius: requiredNumber(navButtonStyle.borderRadius, 'navItemRadius', report, settingsFile),
    navItemPaddingX: requiredNumber(navButtonStyle.padding?.x, 'navItemPaddingX', report, settingsFile),
    navItemGap: requiredNumber(navButtonStyle.gap, 'navItemGap', report, settingsFile),
    navIconSize: 16,
    titleFontWeight: requiredNumber(titleStyle.fontWeight, 'titleFontWeight', report, settingsFile),
    titleLetterSpacingEm: requiredNumber(titleStyle.letterSpacingEm, 'titleLetterSpacingEm', report, settingsFile),
  };

  const fields = [
    ['sidebar_width', spec.sidebarWidth],
    ['panel_inset_top', spec.panelInsetTop],
    ['panel_inset_right', spec.panelInsetRight],
    ['panel_inset_bottom', spec.panelInsetBottom],
    ['panel_radius', spec.panelRadius],
    ['panel_border_width', spec.panelBorderWidth],
    ['header_height', spec.headerHeight],
    ['content_max_width', spec.contentMaxWidth],
    ['content_padding_x', spec.contentPaddingX],
    ['content_padding_x_large', spec.contentPaddingXLarge],
    ['content_padding_bottom', spec.contentPaddingBottom],
    ['content_padding_bottom_large', spec.contentPaddingBottomLarge],
    ['content_gap', spec.contentGap],
    ['content_scrollbar_gutter_width', spec.contentScrollbarGutterWidth],
    ['nav_padding_x', spec.navPaddingX],
    ['nav_padding_bottom', spec.navPaddingBottom],
    ['nav_group_gap', spec.navGroupGap],
    ['nav_item_gap_y', spec.navItemGapY],
    ['nav_group_label_padding_x', spec.navGroupLabelPaddingX],
    ['nav_group_label_padding_bottom', spec.navGroupLabelPaddingBottom],
    ['nav_item_height', spec.navItemHeight],
    ['nav_item_radius', spec.navItemRadius],
    ['nav_item_padding_x', spec.navItemPaddingX],
    ['nav_item_gap', spec.navItemGap],
    ['nav_icon_size', spec.navIconSize],
    ['title_font_weight', spec.titleFontWeight],
    ['title_letter_spacing_em', spec.titleLetterSpacingEm],
  ];
  const source = `// @generated by tools/zcode-ui-port from ZCode settings frame sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeSettingsFrameSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodNumber(value)}`).join('\n')}
}

pub fn zcode_settings_frame_spec() -> ZCodeSettingsFrameSpec {
    ZCodeSettingsFrameSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries({ settingsFile }) };
}

export function writeGeneratedSettingsFrame(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodSettingsFrame(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
