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

function findNodeInRoots(roots, predicate) {
  for (const root of roots) {
    const found = findNode(root, predicate);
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
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'memory settings geometry cannot be generated faithfully' });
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'memory settings typography cannot be generated faithfully' });
  return 0;
}

function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function adapterBoundaries(filePath) {
  return [
    {
      source: sourceLocation(filePath, 'PluginScopeMenu'),
      reason: 'ZCode memory is catalogued per workspace and uses a workspace scope menu backed by project memory services',
      currentHandling: 'show the real Astracode user-level persistent memory scope without inventing per-workspace memory files',
      impact: 'the memory viewer is useful and honest, but does not yet group memories by workspace',
      futureSolution: 'extend core memory entries with workspace identity and migrate existing user memory with a compatibility scope',
    },
    {
      source: sourceLocation(filePath, 'WorkspaceEditorButtonGroup'),
      reason: 'ZCode memory rows open file-backed MEMORY.md documents in workspace editor actions',
      currentHandling: 'use the extracted row geometry for real memory.jsonl entries and provide persistent delete instead of fake editor actions',
      impact: 'memory entries cannot yet be opened or edited as files from this page',
      futureSolution: 'add file-backed memory editing or an in-place Blood multiline editor and then restore the full editor action group',
    },
    {
      source: sourceLocation(filePath, 'border-dashed'),
      reason: 'Blood native Style does not currently expose dashed borders',
      currentHandling: 'use the extracted empty-state dimensions and a solid low-contrast border',
      impact: 'empty states are slightly more solid than ZCode',
      futureSolution: 'add dashed border support to Blood canvas or draw the empty-state border with a custom generated canvas adapter',
    },
  ];
}

export function generateBloodMemorySettings(zcodeRoot, upstream = {}) {
  const filePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/settings/MemorySettingsViewer.tsx')
    : zcodeRoot;
  const report = [];
  const parsed = parseTsxFile(filePath);
  const component = parsed.components.find((item) => item.name === 'MemorySettingsViewer');
  const root = component?.root ?? null;
  const roots = component?.returnRoots?.length ? component.returnRoots : [root];

  const rootStyle = mapped(root, 'space-y-4', report, filePath);
  const topNode = findNode(root, (_n, cls) => cls.includes('flex-wrap items-center justify-between gap-3'));
  const topStyle = mapped(topNode, 'gap-3', report, filePath);
  const countNode = findNode(root, (node, cls) => node.tag === 'span' && cls.includes('shrink-0 text-ui-sm text-foreground-subtle'));
  const countStyle = mapped(countNode, 'text-ui-sm', report, filePath);
  const searchNode = findNode(root, (node) => node.tag === 'SettingsSearchInput');
  const searchCls = searchNode?.props?.find((p) => p.name === 'containerClassName')?.value ?? '';
  const searchStyle = searchCls ? mapTailwindClasses(searchCls).style : {};
  if (!searchCls.includes('sm:w-64')) report.push({ source: filePath, reason: 'required memory search width class missing: sm:w-64', impact: 'memory settings geometry cannot be generated faithfully' });
  const filesHeaderNode = findNode(root, (_n, cls) => cls.includes('flex min-h-7 flex-wrap items-center justify-between gap-3'));
  const filesHeaderStyle = mapped(filesHeaderNode, 'min-h-7', report, filePath);
  const listNode = findNode(root, (_n, cls) => cls.includes('overflow-hidden rounded-xl bg-surface'));
  const listStyle = mapped(listNode, 'rounded-xl', report, filePath);
  const separatorNode = findNode(root, (_n, cls) => cls.includes('h-px bg-border/50'));
  const separatorStyle = mapped(separatorNode, 'h-px', report, filePath);
  const rowNode = findNode(root, (_n, cls) => cls.includes('flex min-w-0 flex-1 items-center gap-3 px-4 py-3'));
  const rowStyle = mapped(rowNode, 'px-4 py-3', report, filePath);
  const iconBoxNode = findNode(root, (_n, cls) => cls.includes('flex size-9 shrink-0 items-center justify-center rounded-xl bg-background'));
  const iconBoxStyle = mapped(iconBoxNode, 'size-9', report, filePath);
  const titleNode = findNode(root, (_n, cls) => cls.includes('block truncate text-ui-base font-medium text-foreground'));
  const titleStyle = mapped(titleNode, 'text-ui-base', report, filePath);
  const metaNode = findNode(root, (_n, cls) => cls.includes('mt-0.5 block truncate text-ui-sm text-foreground-subtle'));
  const metaStyle = mapped(metaNode, 'mt-0.5', report, filePath);
  const emptyNode = findNodeInRoots(roots, (_n, cls) => cls.includes('rounded-xl border border-dashed border-border bg-transparent px-4 py-8'));
  const emptyStyle = mapped(emptyNode, 'px-4 py-8', report, filePath);

  const spec = {
    sectionGap: requiredNumber(rootStyle.childGapY, 'sectionGap', report, filePath),
    headerGap: requiredNumber(topStyle.gap, 'headerGap', report, filePath),
    countFont: fontTokenSize(countStyle, report, filePath),
    searchWidth: requiredNumber(searchStyle.states?.sm?.width, 'searchWidth', report, filePath),
    filesHeaderMinHeight: requiredNumber(filesHeaderStyle.minHeight, 'filesHeaderMinHeight', report, filePath),
    listRadius: requiredNumber(listStyle.borderRadius, 'listRadius', report, filePath),
    separatorHeight: requiredNumber(separatorStyle.height, 'separatorHeight', report, filePath),
    separatorAlpha: typeof separatorStyle.background?.alpha === 'number' ? separatorStyle.background.alpha : 0,
    rowGap: requiredNumber(rowStyle.gap, 'rowGap', report, filePath),
    rowPaddingX: requiredNumber(rowStyle.padding?.x, 'rowPaddingX', report, filePath),
    rowPaddingY: requiredNumber(rowStyle.padding?.y, 'rowPaddingY', report, filePath),
    iconBoxSize: requiredNumber(iconBoxStyle.width, 'iconBoxSize', report, filePath),
    iconBoxRadius: requiredNumber(iconBoxStyle.borderRadius, 'iconBoxRadius', report, filePath),
    titleFont: fontTokenSize(titleStyle, report, filePath),
    metaGap: requiredNumber(metaStyle.margin?.top, 'metaGap', report, filePath),
    metaFont: fontTokenSize(metaStyle, report, filePath),
    emptyRadius: requiredNumber(emptyStyle.borderRadius, 'emptyRadius', report, filePath),
    emptyBorderWidth: requiredNumber(emptyStyle.borderWidth, 'emptyBorderWidth', report, filePath),
    emptyPaddingX: requiredNumber(emptyStyle.padding?.x, 'emptyPaddingX', report, filePath),
    emptyPaddingY: requiredNumber(emptyStyle.padding?.y, 'emptyPaddingY', report, filePath),
  };
  if (spec.separatorAlpha === 0) report.push({ source: filePath, reason: 'required separator alpha missing: bg-border/50', impact: 'memory list separators cannot be generated faithfully' });

  const fields = [
    ['section_gap', spec.sectionGap],
    ['header_gap', spec.headerGap],
    ['count_font', spec.countFont],
    ['search_width', spec.searchWidth],
    ['files_header_min_height', spec.filesHeaderMinHeight],
    ['list_radius', spec.listRadius],
    ['separator_height', spec.separatorHeight],
    ['separator_alpha', spec.separatorAlpha],
    ['row_gap', spec.rowGap],
    ['row_padding_x', spec.rowPaddingX],
    ['row_padding_y', spec.rowPaddingY],
    ['icon_box_size', spec.iconBoxSize],
    ['icon_box_radius', spec.iconBoxRadius],
    ['title_font', spec.titleFont],
    ['meta_gap', spec.metaGap],
    ['meta_font', spec.metaFont],
    ['empty_radius', spec.emptyRadius],
    ['empty_border_width', spec.emptyBorderWidth],
    ['empty_padding_x', spec.emptyPaddingX],
    ['empty_padding_y', spec.emptyPaddingY],
  ];
  const source = `// @generated by tools/zcode-ui-port from ZCode memory settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeMemorySettingsSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_memory_settings_spec() -> ZCodeMemorySettingsSpec {
    ZCodeMemorySettingsSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(filePath) };
}

export function writeGeneratedMemorySettings(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodMemorySettings(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
