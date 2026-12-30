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
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'workspace file search geometry cannot be generated faithfully' });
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
  if (token === 'text-ui-base') return 14;
  if (token === 'text-ui-sm') return 12;
  if (token === 'text-ui-xs') return 10;
  if (typeof style?.fontSize === 'number') return style.fontSize;
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'workspace file search typography cannot be generated faithfully' });
  return 0;
}

function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function readLocaleString(localePath, key, report) {
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`"${escaped}"\\s*:\\s*\\n?\\s*"((?:\\\\.|[^"\\\\])*)"`));
  if (!match) {
    report.push({ source: localePath, reason: `required locale string missing: ${key}`, impact: 'falling back would hide a conversion failure' });
    return '';
  }
  try {
    return JSON.parse(`"${match[1]}"`).replaceAll('.zcodeignore', '.astracodeignore');
  } catch {
    report.push({ source: localePath, reason: `locale string escape unsupported: ${key}`, impact: 'generated copy may not exactly match upstream' });
    return match[1].replaceAll('.zcodeignore', '.astracodeignore');
  }
}

function adapterBoundaries(filePath, textareaPath, servicePath, navigationPath) {
  return [
    {
      source: sourceLocation(filePath, 'workspacePath?: string | null'),
      reason: 'ZCode supports local and remote workspace service resolution and hides reveal for remote workspaces',
      currentHandling: 'Astracode desktop currently edits only local workspaces and resolves rules synchronously on disk, so no remote-service loading chain is fabricated',
      impact: 'local behavior is real and immediate; remote workspace ignore editing remains out of scope until Astracode has a remote workspace host',
      futureSolution: 'route read/write/transform through a versioned workspace service when remote workspace support exists',
    },
    {
      source: sourceLocation(servicePath, 'atomicWriteIgnoreFile'),
      reason: 'ZCode uses a Node atomic write helper and npm ignore parsing package',
      currentHandling: 'Astracode writes through Blood std.sys.write_text atomic durable private writes and evaluates rules with the mature Blood walk.Ignore gitignore engine',
      impact: 'atomic local persistence and real gitignore semantics are preserved, but cross-process FIFO lock arbitration is not present',
      futureSolution: 'add cross-process write arbitration if multiple Astracode instances can edit one workspace concurrently',
    },
    {
      source: sourceLocation(textareaPath, 'field-sizing-content'),
      reason: 'the browser textarea is one DOM control with native selection, wrapping and field-sizing behavior',
      currentHandling: 'the Blood adapter composes native single-line field rows inside a scrollable extracted-height shell',
      impact: 'newline editing, Ctrl+S, paste and persistence are real, but long unbroken lines clip and selection/focus chrome is row-scoped rather than textarea-scoped',
      futureSolution: 'finish a Blood scene-level multiline document primitive and regenerate this adapter against it',
    },
    {
      source: sourceLocation(textareaPath, 'bg-input/20'),
      reason: 'Chromium composites input/20 in encoded sRGB while Blood composes alpha in linear space',
      currentHandling: 'the desktop adapter composites the extracted input token over the opaque card surface using browser-style encoded-sRGB blending',
      impact: 'the measured Linux raster matches the reference; token generation for other translucent surfaces still needs systematic background-aware emission',
      futureSolution: 'teach the token compiler to emit background-aware encoded-sRGB composites automatically',
    },
    {
      source: sourceLocation(filePath, 'openInFileManager'),
      reason: 'ZCode delegates reveal-in-file-manager to a platform service',
      currentHandling: 'Astracode invokes the platform file-manager reveal command only after the ignore file exists: Freedesktop FileManager1 ShowItems on Linux, open -R on macOS, and explorer /select on Windows',
      impact: 'Linux reveal was validated end-to-end through Dolphin selecting the real workspace ignore file; macOS and Windows still require platform-runner validation',
      futureSolution: 'validate and tune the exact native reveal behavior on macOS and Windows runners',
    },
    {
      source: sourceLocation(navigationPath, '"workspaceFileSearch"'),
      reason: 'upstream ZCode currently lists Workspace File Search in HIDDEN_SETTINGS_SECTIONS while retaining the editor implementation and active rules file',
      currentHandling: 'Astracode intentionally exposes the completed local Workspace Search Scope settings entry so users can edit the active rules file without manual filesystem work',
      impact: 'the page behavior and raster are measured against the real upstream editor, but Astracode settings navigation intentionally differs from the current upstream hidden-entry state',
      futureSolution: 'reassess exposure if upstream unhides or removes the section; keep the rules-core behavior either way',
    },
  ];
}

export function generateBloodWorkspaceFileSearch(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.dirname(path.dirname(path.dirname(path.dirname(zcodeRoot))));
  const filePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/settings/WorkspaceFileSearchSection.tsx')
    : zcodeRoot;
  const textareaPath = path.join(rootDir, 'packages/ui/src/components/ui/textarea.tsx');
  const cardPath = path.join(rootDir, 'packages/ui/src/settings/SettingsPageParts.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const servicePath = path.join(rootDir, 'packages/client/node_modules/@zcode/services/src/file/workspaceFileIgnore.ts');
  const navigationPath = path.join(rootDir, 'packages/ui/src/lib/settingsNavigation.ts');
  const report = [];
  const parsed = parseTsxFile(filePath);
  const textareaParsed = parseTsxFile(textareaPath);
  const cardParsed = parseTsxFile(cardPath);
  const root = componentRoot(parsed, 'ActiveWorkspaceFileSearchEditor');
  const textareaRoot = componentRoot(textareaParsed, 'Textarea');
  const cardRoot = componentRoot(cardParsed, 'SettingsGroupCard');

  const rootMapped = mapped(root, 'space-y-3', report, filePath);
  const descriptionNode = findNode(root, (node, cls) => node.tag === 'div' && cls.includes('font-medium text-foreground-subtle'));
  const descriptionMapped = mapped(descriptionNode, 'text-ui-base', report, filePath);
  const cardMapped = mapped(cardRoot, 'rounded-xl border border-border bg-card', report, cardPath);
  const innerNode = findNode(root, (_node, cls) => cls.includes('space-y-3 px-4 py-3'));
  const innerMapped = mapped(innerNode, 'space-y-3 px-4 py-3', report, filePath);
  const templateHintNode = findNode(root, (_node, cls) => cls.includes('leading-6'));
  const templateHintMapped = mapped(templateHintNode, 'text-ui-base leading-6', report, filePath);
  const editorNode = findNode(root, (node) => node.tag === 'Textarea');
  const editorMapped = mapped(editorNode, 'min-h-64 w-full font-mono text-ui-base', report, filePath);
  const textareaMapped = mapped(textareaRoot, 'rounded-md border border-input bg-input/20 px-2 py-2 text-ui-base', report, textareaPath);
  const actionsNode = findNode(root, (_node, cls) => cls.includes('flex items-center gap-2'));
  const actionsMapped = mapped(actionsNode, 'flex items-center gap-2', report, filePath);
  const unsavedNode = findNode(root, (node, cls) => node.tag === 'span' && cls.includes('text-ui-base text-foreground-subtle'));
  const unsavedMapped = mapped(unsavedNode, 'text-ui-base text-foreground-subtle', report, filePath);
  const iconNode = findNode(root, (node, cls) => ['Save', 'RotateCcw', 'Undo2', 'FolderOpen'].includes(node.tag) && cls.includes('size-4'));
  const iconMapped = mapped(iconNode, 'size-4', report, filePath);

  const labels = {
    title: readLocaleString(localePath, 'settings.workspaceFileSearch.title', report),
    description: readLocaleString(localePath, 'settings.workspaceFileSearch.description', report),
    templateHint: readLocaleString(localePath, 'settings.workspaceFileSearch.templateHint', report),
    editorLabel: readLocaleString(localePath, 'settings.workspaceFileSearch.editorLabel', report),
    save: readLocaleString(localePath, 'settings.workspaceFileSearch.save', report),
    saved: readLocaleString(localePath, 'settings.workspaceFileSearch.saved', report),
    saveFailed: readLocaleString(localePath, 'settings.workspaceFileSearch.saveFailed', report),
    loadFailed: readLocaleString(localePath, 'settings.workspaceFileSearch.loadFailed', report),
    resync: readLocaleString(localePath, 'settings.workspaceFileSearch.resync', report),
    restoreDefaults: readLocaleString(localePath, 'settings.workspaceFileSearch.restoreDefaults', report),
    transformFailed: readLocaleString(localePath, 'settings.workspaceFileSearch.transformFailed', report),
    reveal: readLocaleString(localePath, 'settings.workspaceFileSearch.reveal', report),
    revealHint: readLocaleString(localePath, 'settings.workspaceFileSearch.revealHint', report),
    unsaved: readLocaleString(localePath, 'settings.workspaceFileSearch.unsaved', report),
    noWorkspace: readLocaleString(localePath, 'settings.workspaceFileSearch.noWorkspace', report),
  };

  const editorFont = fontTokenSize(editorMapped.style, report, filePath);
  const spec = {
    sectionGap: requiredNumber(rootMapped.style.childGapY, 'sectionGap', report, filePath),
    descriptionFont: fontTokenSize(descriptionMapped.style, report, filePath),
    descriptionFontWeight: requiredNumber(descriptionMapped.style.fontWeight, 'descriptionFontWeight', report, filePath),
    cardRadius: requiredNumber(cardMapped.style.borderRadius, 'cardRadius', report, cardPath),
    cardBorderWidth: requiredNumber(cardMapped.style.borderWidth, 'cardBorderWidth', report, cardPath),
    innerGap: requiredNumber(innerMapped.style.childGapY, 'innerGap', report, filePath),
    innerPadX: requiredNumber(innerMapped.style.padding?.x, 'innerPadX', report, filePath),
    innerPadY: requiredNumber(innerMapped.style.padding?.y, 'innerPadY', report, filePath),
    templateHintLineHeight: requiredNumber(templateHintMapped.style.lineHeight, 'templateHintLineHeight', report, filePath),
    editorMinHeight: requiredNumber(editorMapped.style.minHeight, 'editorMinHeight', report, filePath),
    editorRadius: requiredNumber(textareaMapped.style.borderRadius, 'editorRadius', report, textareaPath),
    editorBorderWidth: requiredNumber(textareaMapped.style.borderWidth, 'editorBorderWidth', report, textareaPath),
    editorPaddingX: requiredNumber(textareaMapped.style.padding?.x, 'editorPaddingX', report, textareaPath),
    editorPaddingY: requiredNumber(textareaMapped.style.padding?.y, 'editorPaddingY', report, textareaPath),
    editorFont,
    editorLineHeight: editorFont * (textareaMapped.style.states?.md?.lineHeightEm ?? textareaMapped.style.lineHeightEm ?? 1.5),
    editorMono: editorMapped.style.fontFamily === 'mono' ? 1 : 0,
    editorInputAlpha: typeof textareaMapped.style.background?.alpha === 'number' ? textareaMapped.style.background.alpha : -1,
    actionsGap: requiredNumber(actionsMapped.style.gap, 'actionsGap', report, filePath),
    actionIconSize: requiredNumber(iconMapped.style.width, 'actionIconSize', report, filePath),
    unsavedFont: fontTokenSize(unsavedMapped.style, report, filePath),
    textareaFocusRingWidth: typeof textareaMapped.style.states?.['focus-visible']?.ringWidth === 'number' ? textareaMapped.style.states['focus-visible'].ringWidth : -1,
    editorFullWidth: editorMapped.style.width === 'full' ? 1 : 0,
  };
  if (spec.editorMono !== 1) report.push({ source: filePath, reason: 'editor is not mono', impact: 'workspace ignore rules require monospace editing' });
  if (spec.editorFullWidth !== 1) report.push({ source: filePath, reason: 'editor is not full width', impact: 'workspace file search geometry cannot be generated faithfully' });
  if (spec.editorInputAlpha !== 0.2) report.push({ source: textareaPath, reason: 'editor input alpha is not input/20', impact: 'editor surface color cannot be generated faithfully' });

  const numericFields = [
    ['section_gap', spec.sectionGap],
    ['description_font', spec.descriptionFont],
    ['description_font_weight', spec.descriptionFontWeight],
    ['card_radius', spec.cardRadius],
    ['card_border_width', spec.cardBorderWidth],
    ['inner_gap', spec.innerGap],
    ['inner_pad_x', spec.innerPadX],
    ['inner_pad_y', spec.innerPadY],
    ['template_hint_line_height', spec.templateHintLineHeight],
    ['editor_min_height', spec.editorMinHeight],
    ['editor_radius', spec.editorRadius],
    ['editor_border_width', spec.editorBorderWidth],
    ['editor_padding_x', spec.editorPaddingX],
    ['editor_padding_y', spec.editorPaddingY],
    ['editor_font', spec.editorFont],
    ['editor_line_height', spec.editorLineHeight],
    ['editor_mono', spec.editorMono],
    ['editor_input_alpha', spec.editorInputAlpha],
    ['actions_gap', spec.actionsGap],
    ['action_icon_size', spec.actionIconSize],
    ['unsaved_font', spec.unsavedFont],
    ['textarea_focus_ring_width', spec.textareaFocusRingWidth],
    ['editor_full_width', spec.editorFullWidth],
  ];
  const labelFields = [
    ['title', labels.title],
    ['description', labels.description],
    ['template_hint', labels.templateHint],
    ['editor_label', labels.editorLabel],
    ['save', labels.save],
    ['saved', labels.saved],
    ['save_failed', labels.saveFailed],
    ['load_failed', labels.loadFailed],
    ['resync', labels.resync],
    ['restore_defaults', labels.restoreDefaults],
    ['transform_failed', labels.transformFailed],
    ['reveal', labels.reveal],
    ['reveal_hint', labels.revealHint],
    ['unsaved', labels.unsaved],
    ['no_workspace', labels.noWorkspace],
  ];
  const bloodNumber = (value) => Number.isInteger(value) ? `${value}.0` : `${value}`;
  const bloodString = (value) => JSON.stringify(value).replace(/\$/g, '$$$$');
  const source = `// @generated by tools/zcode-ui-port from ZCode workspace file search sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeWorkspaceFileSearchSpec {
${numericFields.map(([name, value]) => `    pub ${name}: f32 = ${bloodNumber(Number(value))}`).join('\n')}
}

pub fn zcode_workspace_file_search_spec() -> ZCodeWorkspaceFileSearchSpec {
    ZCodeWorkspaceFileSearchSpec {}
}

${labelFields.map(([name, value]) => `pub fn zcode_workspace_file_search_${name}_label() -> str {\n    ${bloodString(value)}.clone()\n}`).join('\n\n')}
`;
  return { spec, labels, blood: source, report, boundaries: adapterBoundaries(filePath, textareaPath, servicePath, navigationPath) };
}

export function writeGeneratedWorkspaceFileSearch(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodWorkspaceFileSearch(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
