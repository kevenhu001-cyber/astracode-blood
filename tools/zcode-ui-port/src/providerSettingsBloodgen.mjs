import fs from 'node:fs';
import path from 'node:path';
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

function componentRoot(parsed, name) {
  return parsed.components.find((component) => component.name === name)?.root ?? null;
}

function mapped(node, needle, report, source) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'provider settings geometry cannot be generated faithfully' });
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
  if (token === 'text-ui-base') return 14;
  if (token === 'text-ui-sm') return 12;
  if (token === 'text-ui-xs') return 10;
  if (typeof style?.fontSize === 'number') return style.fontSize;
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'provider settings typography cannot be generated faithfully' });
  return 0;
}

function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function adapterBoundaries({ layoutFile, navigationFile, detailFile }) {
  return [
    {
      source: sourceLocation(navigationFile, 'DndContext'),
      reason: 'ZCode provider ordering uses dnd-kit pointer/keyboard sensors and optimistic reorder semantics',
      currentHandling: 'render the extracted navigation geometry with real Astracode provider selection, without drag reordering',
      impact: 'providers cannot yet be reordered in the settings navigation',
      futureSolution: 'add a Blood drag-order adapter with vertical-axis constraints and persistent display order in core config',
    },
    {
      source: sourceLocation(detailFile, 'ModelProviderSectionDetail'),
      reason: 'the complete provider detail tree includes vendor plans, OAuth, connectivity probes, metadata dialogs, effective/personal model tables and many asynchronous service states',
      currentHandling: 'place Astracode\'s real provider form and actions inside the extracted ZCode split-panel shell',
      impact: 'the shell/navigation now match, but detail density and advanced provider capabilities are not yet 1:1',
      futureSolution: 'extend the converter with form-section extraction and connect each section to real AstraCode provider/model registry behavior',
    },
    {
      source: sourceLocation(layoutFile, 'navigationGroups'),
      reason: 'ZCode preset/coding-plan provider groups are tied to vendor accounts and hosted entitlements',
      currentHandling: 'show only real custom Astracode providers rather than fake preset vendor entries',
      impact: 'the navigation is shorter when few providers exist and has no coding-plan status cards',
      futureSolution: 'keep the BYOK catalog honest and add local provider templates/status independently of vendor login',
    },
    {
      source: sourceLocation(layoutFile, 'min-h-[36rem]'),
      reason: "Blood's current row/fill combination does not yet provide a stable content-dependent CSS min-height expansion for this nested split panel",
      currentHandling: 'use the extracted 576px height as a fixed panel height and keep the bounded detail form in a static detail column',
      impact: 'very tall future provider details neither expand the card nor use the ZCode inner detail scrollbar yet',
      futureSolution: 'fix or adapt nested-scroll hit routing inside the outer settings scroll, then restore the detail ScrollArea and intrinsic min-height expansion',
    },
    {
      source: sourceLocation(navigationFile, 'ProviderLogo'),
      reason: 'ZCode provider brand logos are assets with separate third-party notice and licensing considerations',
      currentHandling: "use the same Lucide package fallback shape as ZCode while preserving the extracted row geometry and real status projection",
      impact: 'provider rows do not yet carry vendor brand logos',
      futureSolution: 'audit THIRD-PARTY-NOTICES and either copy only redistributable assets or generate local neutral provider marks',
    },
  ];
}

export function generateBloodProviderSettings(zcodeRoot, upstream = {}) {
  const layoutFile = path.join(zcodeRoot, 'packages/ui/src/settings/model-provider-section/SectionLayout.tsx');
  const navigationFile = path.join(zcodeRoot, 'packages/ui/src/settings/model-provider-section/Navigation.tsx');
  const actionsFile = path.join(zcodeRoot, 'packages/ui/src/settings/SettingsResourceHeaderActions.tsx');
  const detailFile = path.join(zcodeRoot, 'packages/ui/src/settings/model-provider-section/Detail.tsx');
  const report = [];
  const layoutRoot = componentRoot(parseTsxFile(layoutFile), 'ModelProviderSectionLayout');
  const navParsed = parseTsxFile(navigationFile);
  const navRoot = componentRoot(navParsed, 'ModelProviderSectionNavigation');
  const navButtonRoot = componentRoot(navParsed, 'ModelProviderNavigationButton');
  const actionsRoot = componentRoot(parseTsxFile(actionsFile), 'SettingsResourceHeaderActions');

  const rootStyle = mapped(layoutRoot, 'space-y-4', report, layoutFile);
  const headerNode = findNode(layoutRoot, (_n, cls) => cls.includes('flex items-start justify-between gap-3'));
  const headerStyle = mapped(headerNode, 'gap-3', report, layoutFile);
  const cardNode = findNode(layoutRoot, (_n, cls) => cls.includes('overflow-clip rounded-xl border border-border bg-card'));
  const cardStyle = mapped(cardNode, 'rounded-xl', report, layoutFile);
  const splitNode = findNode(layoutRoot, (_n, cls) => cls.includes('grid-cols-[56px_minmax(0,1fr)]'));
  const splitStyle = mapped(splitNode, 'md:grid-cols-[224px_minmax(0,1fr)]', report, layoutFile);
  const detailNode = findNode(layoutRoot, (_n, cls) => cls.includes('p-4 pb-20'));
  const detailStyle = mapped(detailNode, 'sm:p-6 sm:pb-24', report, layoutFile);

  const asideStyle = mapped(navRoot, 'px-1.5 py-3', report, navigationFile);
  const groupsNode = findNode(navRoot, (_n, cls) => cls.includes('flex min-h-0 flex-col gap-3'));
  const groupsStyle = mapped(groupsNode, 'gap-3', report, navigationFile);
  const titleRowNode = findNode(navRoot, (_n, cls) => cls.includes('flex h-7 items-center justify-between px-2 py-1'));
  const titleRowStyle = mapped(titleRowNode, 'h-7', report, navigationFile);
  const titleTextNode = findNode(navRoot, (node, cls) => node.tag === 'h3' && cls.includes('text-ui-sm'));
  const titleTextStyle = mapped(titleTextNode, 'text-ui-sm', report, navigationFile);
  const navButtonNode = findNode(navButtonRoot, (node, cls) => node.tag === 'button' && cls.includes('h-8 w-full items-center gap-2 rounded-lg'));
  const navButtonStyle = mapped(navButtonNode, 'h-8', report, navigationFile);
  const actionsStyle = mapped(actionsRoot, 'flex flex-wrap items-center gap-2', report, actionsFile);

  const spec = {
    sectionGap: requiredNumber(rootStyle.childGapY, 'sectionGap', report, layoutFile),
    headerGap: requiredNumber(headerStyle.gap, 'headerGap', report, layoutFile),
    actionsGap: requiredNumber(actionsStyle.gap, 'actionsGap', report, actionsFile),
    cardRadius: requiredNumber(cardStyle.borderRadius, 'cardRadius', report, layoutFile),
    cardBorderWidth: requiredNumber(cardStyle.borderWidth, 'cardBorderWidth', report, layoutFile),
    splitMinHeight: requiredNumber(splitStyle.minHeight, 'splitMinHeight', report, layoutFile),
    navWidth: requiredNumber(splitStyle.states?.md?.gridFirstColumn, 'navWidth', report, layoutFile),
    detailPadding: requiredNumber(detailStyle.states?.sm?.padding?.all, 'detailPadding', report, layoutFile),
    detailBottomPadding: requiredNumber(detailStyle.states?.sm?.padding?.bottom, 'detailBottomPadding', report, layoutFile),
    navPaddingX: requiredNumber(asideStyle.states?.md?.padding?.x, 'navPaddingX', report, navigationFile),
    navPaddingY: requiredNumber(asideStyle.states?.md?.padding?.y, 'navPaddingY', report, navigationFile),
    navGroupGap: requiredNumber(groupsStyle.gap, 'navGroupGap', report, navigationFile),
    navGroupTitleHeight: requiredNumber(titleRowStyle.height, 'navGroupTitleHeight', report, navigationFile),
    navGroupTitlePaddingX: requiredNumber(titleRowStyle.padding?.x, 'navGroupTitlePaddingX', report, navigationFile),
    navGroupTitlePaddingY: requiredNumber(titleRowStyle.padding?.y, 'navGroupTitlePaddingY', report, navigationFile),
    navGroupTitleFont: fontTokenSize(titleTextStyle, report, navigationFile),
    navItemHeight: requiredNumber(navButtonStyle.height, 'navItemHeight', report, navigationFile),
    navItemGap: requiredNumber(navButtonStyle.gap, 'navItemGap', report, navigationFile),
    navItemRadius: requiredNumber(navButtonStyle.borderRadius, 'navItemRadius', report, navigationFile),
    navItemBorderWidth: requiredNumber(navButtonStyle.borderWidth, 'navItemBorderWidth', report, navigationFile),
    navItemPaddingX: requiredNumber(navButtonStyle.padding?.x, 'navItemPaddingX', report, navigationFile),
    navItemPaddingY: requiredNumber(navButtonStyle.padding?.y, 'navItemPaddingY', report, navigationFile),
    navItemFont: fontTokenSize(navButtonStyle, report, navigationFile),
  };

  const fields = [
    ['section_gap', spec.sectionGap],
    ['header_gap', spec.headerGap],
    ['actions_gap', spec.actionsGap],
    ['card_radius', spec.cardRadius],
    ['card_border_width', spec.cardBorderWidth],
    ['split_min_height', spec.splitMinHeight],
    ['nav_width', spec.navWidth],
    ['detail_padding', spec.detailPadding],
    ['detail_bottom_padding', spec.detailBottomPadding],
    ['nav_padding_x', spec.navPaddingX],
    ['nav_padding_y', spec.navPaddingY],
    ['nav_group_gap', spec.navGroupGap],
    ['nav_group_title_height', spec.navGroupTitleHeight],
    ['nav_group_title_padding_x', spec.navGroupTitlePaddingX],
    ['nav_group_title_padding_y', spec.navGroupTitlePaddingY],
    ['nav_group_title_font', spec.navGroupTitleFont],
    ['nav_item_height', spec.navItemHeight],
    ['nav_item_gap', spec.navItemGap],
    ['nav_item_radius', spec.navItemRadius],
    ['nav_item_border_width', spec.navItemBorderWidth],
    ['nav_item_padding_x', spec.navItemPaddingX],
    ['nav_item_padding_y', spec.navItemPaddingY],
    ['nav_item_font', spec.navItemFont],
  ];
  const source = `// @generated by tools/zcode-ui-port from ZCode provider settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeProviderSettingsSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_provider_settings_spec() -> ZCodeProviderSettingsSpec {
    ZCodeProviderSettingsSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries({ layoutFile, navigationFile, detailFile }) };
}

export function writeGeneratedProviderSettings(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodProviderSettings(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
