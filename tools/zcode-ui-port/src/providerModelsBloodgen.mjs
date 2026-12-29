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
  walk(root, (node) => { if (!found && predicate(node, classOf(node))) found = node; });
  return found;
}
function mapped(node, needle, report, source) {
  const cls = classOf(node);
  if (!node || !cls.includes(needle)) {
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'provider model table geometry cannot be generated faithfully' });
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'provider model typography cannot be generated faithfully' });
  return 0;
}
function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function adapterBoundaries(sectionPath, rowPath) {
  return [
    {
      source: sourceLocation(rowPath, 'ProviderModelMetadataDialog'),
      reason: 'ZCode opens a rich metadata dialog for editing model id, context window, input/output capabilities, reasoning levels, and inherited defaults',
      currentHandling: 'the Add model button routes to Astracode’s real transitional model catalog form and row edits are limited to enable/delete',
      impact: 'metadata editing, connectivity testing, vision badges, and inherited model defaults are not yet available in the provider detail table',
      futureSolution: 'convert ProviderModelMetadataDialog and useProviderModelDraft into a generated Blood dialog backed by Astracode ModelConfig extensions',
    },
    {
      source: sourceLocation(sectionPath, 'SortableProviderModelList'),
      reason: 'ZCode supports pointer and keyboard drag reordering through dnd-kit sortable rows',
      currentHandling: 'render rows in config order without drag reordering',
      impact: 'users cannot yet reorder provider models in this page',
      futureSolution: 'implement native Blood drag ordering for the generated row container and persist model order explicitly',
    },
    {
      source: sourceLocation(rowPath, 'onTest'),
      reason: 'ZCode can run provider/model connectivity probes with pending/success/failure feedback',
      currentHandling: 'do not show a test button because Astracode does not yet have an equivalent non-destructive probe abstraction for every provider kind',
      impact: 'the row is visually simpler and lacks connectivity validation',
      futureSolution: 'add a real provider probe API in core, then restore the extracted ghost icon button',
    },
    {
      source: sourceLocation(rowPath, 'border-dashed'),
      reason: 'Blood native Style does not currently expose dashed borders',
      currentHandling: 'use the extracted empty-state dimensions with a solid low-contrast border',
      impact: 'empty state border is slightly more solid than ZCode',
      futureSolution: 'add dashed border drawing support to Blood UI or a generated canvas adapter',
    },
  ];
}

export function generateBloodProviderModels(zcodeRoot, upstream = {}) {
  const sectionPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/settings/model-provider-section/ProviderCardSections.tsx')
    : zcodeRoot;
  const rowPath = path.join(path.dirname(sectionPath), 'ProviderFormControls.tsx');
  const report = [];
  const sectionParsed = parseTsxFile(sectionPath);
  const rowParsed = parseTsxFile(rowPath);
  const sectionRoot = sectionParsed.components.find((item) => item.name === 'ProviderModelsSection')?.root ?? null;
  const rowRoot = rowParsed.components.find((item) => item.name === 'ModelRowInput')?.root ?? null;

  const headerNode = findNode(sectionRoot, (_n, cls) => cls.includes('mb-1 flex flex-wrap items-center justify-between gap-3'));
  const headerStyle = mapped(headerNode, 'gap-3', report, sectionPath);
  const titleNode = findNode(sectionRoot, (node, cls) => node.tag === 'span' && cls.includes('text-ui-base text-foreground-subtle'));
  const titleStyle = mapped(titleNode, 'text-ui-base', report, sectionPath);
  const listNode = findNode(sectionRoot, (_n, cls) => cls.includes('overflow-hidden rounded-lg border border-input-border bg-input'));
  const listStyle = mapped(listNode, 'rounded-lg', report, sectionPath);
  const emptyNode = findNode(sectionRoot, (_n, cls) => cls.includes('mt-1 flex h-12 items-center justify-start gap-2 rounded-lg'));
  const emptyStyle = mapped(emptyNode, 'h-12', report, sectionPath);

  const rowStyle = mapped(rowRoot, 'px-3 py-2', report, rowPath);
  const firstRowNode = findNode(rowRoot, (_n, cls) => cls === 'flex items-center gap-2');
  const firstRowStyle = mapped(firstRowNode, 'gap-2', report, rowPath);
  const badgeNode = findNode(rowRoot, (node, cls) => node.tag === 'span' && cls.includes('h-5 max-w-20'));
  const badgeStyle = mapped(badgeNode, 'max-w-20', report, rowPath);

  const spec = {
    headerMarginBottom: requiredNumber(headerStyle.margin?.bottom, 'header margin-bottom', report, sectionPath),
    headerGap: requiredNumber(headerStyle.gap, 'header gap', report, sectionPath),
    titleFont: fontTokenSize(titleStyle, report, sectionPath),
    listRadius: requiredNumber(listStyle.borderRadius, 'list border radius', report, sectionPath),
    listBorderWidth: requiredNumber(listStyle.borderWidth, 'list border width', report, sectionPath),
    rowPaddingX: requiredNumber(rowStyle.padding?.x, 'row padding x', report, rowPath),
    rowPaddingY: requiredNumber(rowStyle.padding?.y, 'row padding y', report, rowPath),
    rowGap: requiredNumber(firstRowStyle.gap, 'row gap', report, rowPath),
    contextBadgeHeight: requiredNumber(badgeStyle.height, 'context badge height', report, rowPath),
    contextBadgeMaxWidth: requiredNumber(badgeStyle.maxWidth, 'context badge max width', report, rowPath),
    contextBadgeRadius: requiredNumber(badgeStyle.borderRadius, 'context badge radius', report, rowPath),
    contextBadgeBorderWidth: requiredNumber(badgeStyle.borderWidth, 'context badge border width', report, rowPath),
    contextBadgePaddingX: requiredNumber(badgeStyle.padding?.x, 'context badge padding x', report, rowPath),
    contextBadgeFont: fontTokenSize(badgeStyle, report, rowPath),
    emptyMarginTop: requiredNumber(emptyStyle.margin?.top, 'empty margin top', report, sectionPath),
    emptyHeight: requiredNumber(emptyStyle.height, 'empty height', report, sectionPath),
    emptyGap: requiredNumber(emptyStyle.gap, 'empty gap', report, sectionPath),
    emptyRadius: requiredNumber(emptyStyle.borderRadius, 'empty radius', report, sectionPath),
    emptyBorderWidth: requiredNumber(emptyStyle.borderWidth, 'empty border width', report, sectionPath),
    emptyPaddingX: requiredNumber(emptyStyle.padding?.x, 'empty padding x', report, sectionPath),
    emptyFont: fontTokenSize(emptyStyle, report, sectionPath),
    actionIconSize: 14,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode provider model table sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeProviderModelsSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_provider_models_spec() -> ZCodeProviderModelsSpec {
    ZCodeProviderModelsSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(sectionPath, rowPath) };
}

export function writeGeneratedProviderModels(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodProviderModels(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
