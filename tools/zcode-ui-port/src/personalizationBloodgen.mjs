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
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'personalization settings geometry cannot be generated faithfully' });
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'personalization typography cannot be generated faithfully' });
  return 0;
}

function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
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
    return JSON.parse(`"${match[1]}"`);
  } catch {
    report.push({ source: localePath, reason: `locale string escape unsupported: ${key}`, impact: 'generated copy may not exactly match upstream' });
    return match[1];
  }
}

function readMaxBytes(sharedPath, report) {
  const text = fs.readFileSync(sharedPath, 'utf8');
  const match = text.match(/USER_INSTRUCTIONS_MAX_BYTES\s*=\s*(\d+)\s*\*\s*(\d+)/);
  if (!match) {
    report.push({ source: sharedPath, reason: 'USER_INSTRUCTIONS_MAX_BYTES constant missing or not a simple multiplication', impact: 'the byte limit cannot be generated faithfully' });
    return 0;
  }
  return Number(match[1]) * Number(match[2]);
}

function adapterBoundaries(filePath, textareaPath, actionsPath) {
  return [
    {
      source: sourceLocation(filePath, 'usePersonalizationDraftStore'),
      reason: 'ZCode uses a module-level zustand store with service-generation and asynchronous load invalidation',
      currentHandling: 'Astracode keeps the draft and baseline in its persistent DesktopState and reloads synchronously when the section opens; dirty drafts survive section switches and external file changes win',
      impact: 'equivalent desktop-local user behavior for draft survival, without cross-host remote invalidation because Astracode has no remote-control host boundary',
      futureSolution: 'if Astracode gains multi-window or remote editing, version the file load/save pipeline and preserve in-flight drafts across connections',
    },
    {
      source: sourceLocation(filePath, 'saveUserInstructions'),
      reason: 'ZCode serializes FIFO atomic private writes through a host setting service',
      currentHandling: 'Astracode writes the single user-level AGENTS.md synchronously through Blood std.sys.write_text, whose SystemFs implementation uses a sibling temporary file, durable atomic rename, 0600 creation mode and preservation of existing permission bits',
      impact: 'local save is real, durable, atomic and private, but multi-process concurrent writes do not yet have upstream-style FIFO lock arbitration',
      futureSolution: 'add cross-process FIFO/lock arbitration around the existing atomic private write path if concurrent editors become supported',
    },
    {
      source: sourceLocation(textareaPath, 'focus-visible:border-input-border-focused'),
      reason: 'Blood multiline text editing is composed from native single-line field rows, so focus is per-row rather than a single textarea DOM element',
      currentHandling: 'use the extracted textarea geometry, colors, padding and font with real multiline row editing; row-level focus/caret remains native',
      impact: 'visual focus chrome may differ subtly from a single focused textarea, and long unbroken lines are clipped rather than textarea-wrapped even though newline editing behavior is real',
      futureSolution: 'finish Blood SharedDocument multiline editor input routing or add a scene-level textarea primitive that exposes one focus owner',
    },
    {
      source: sourceLocation(textareaPath, 'text-ui-base'),
      reason: 'a browser textarea uses UA form-control line-height:normal rather than the inherited Tailwind body line box; static Tailwind extraction cannot derive the platform font metric',
      currentHandling: 'the desktop adapter uses 22.75px rows plus a measured 2px optical top offset from the real ZCode Linux desktop reference at deviceScaleFactor=1',
      impact: 'the measured Linux line pitch and glyph placement match the reference raster, but other platforms may need their own system-ui metric measurement',
      futureSolution: 'add a platform system-ui metric probe to the visual acceptance harness and emit per-platform line-height data into the UI IR',
    },
    {
      source: sourceLocation(filePath, 'text-ui-base text-foreground-subtle'),
      reason: 'Blood automatic wrapped-text rendering currently uses the host font natural pitch inside a wrapped run even when an explicit CSS-like line box is requested',
      currentHandling: 'the adapter performs greedy measured word wrapping and lays out each visual line in an explicit 21px native row',
      impact: 'the real Linux measurements match the browser wrapping point and 21px pitch for the reference width; the adapter is more imperative than a declarative textarea/text node',
      futureSolution: 'fix pkg/ui wrapped-run baseline pitch so automatic wrapping can replace the measured-row adapter without visual regression',
    },
    {
      source: sourceLocation(actionsPath, 'sm:ml-auto'),
      reason: 'Blood native layout has flex row justification but no exact responsive sm:ml-auto utility primitive',
      currentHandling: 'desktop-width rendering uses the extracted row direction, alignment and gap with right-aligned actions',
      impact: 'the measured desktop layout matches; narrow/mobile responsive behavior is not applicable to the current fixed-size desktop shell',
      futureSolution: 'extend the layout IR/compiler with responsive utility state semantics if Astracode adds narrow adaptive layouts',
    },
    {
      source: sourceLocation(filePath, 'text-foreground-subtle'),
      reason: 'Chromium composites translucent text in encoded sRGB while the Blood GPU renderer composites straight-alpha colors in linear space',
      currentHandling: 'the desktop adapter composites foreground-subtle/subtlest text over the measured opaque panel or input surface using browser-style encoded-sRGB blending',
      impact: 'the Linux raster no longer has the tens-of-channels linear alpha wash-out; dominant glyph colors match within the explicit one-channel font-raster tolerance',
      futureSolution: 'teach the token compiler to emit background-aware encoded-sRGB text colors wherever ZCode uses translucent foreground tokens',
    },
    {
      source: sourceLocation(textareaPath, 'font-sans'),
      reason: 'the browser font stack is ui-sans-serif/system-ui and its concrete face is platform and fontconfig dependent rather than a static asset',
      currentHandling: 'the Linux adapter uses Blood system font faces because direct reference measurements resolved system-ui rather than the bundled Inter assets',
      impact: 'Linux glyph positions and widths match the measured reference closely, but macOS/Windows still need platform-specific visual measurements',
      futureSolution: 'extend the cross-platform visual harness to measure system-ui concrete faces and tune font fallback per platform',
    },
  ];
}

export function generateBloodPersonalization(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.dirname(path.dirname(path.dirname(path.dirname(zcodeRoot))));
  const filePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/settings/PersonalizationSection.tsx')
    : zcodeRoot;
  const textareaPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormTextarea.tsx');
  const actionsPath = path.join(rootDir, 'packages/ui/src/settings/SettingsFormActions.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const sharedPath = path.join(rootDir, 'packages/shared/src/userInstructions.ts');
  const report = [];
  const parsed = parseTsxFile(filePath);
  const textareaParsed = parseTsxFile(textareaPath);
  const actionsParsed = parseTsxFile(actionsPath);
  const root = componentRoot(parsed, 'DesktopPersonalizationEditor');
  const textareaRoot = componentRoot(textareaParsed, 'SettingsFormTextarea');
  const actionsRoot = componentRoot(actionsParsed, 'SettingsFormActions');

  const rootMapped = mapped(root, 'space-y-4', report, filePath);
  const descriptionNode = findNode(root, (node, cls) => node.tag === 'p' && cls.includes('text-ui-base text-foreground-subtle'));
  const descriptionMapped = mapped(descriptionNode, 'text-ui-base', report, filePath);
  const editorNode = findNode(root, (node) => node.tag === 'SettingsFormTextarea');
  const editorMapped = mapped(editorNode, 'min-h-64 w-full text-ui-base', report, filePath);
  const textareaMapped = mapped(textareaRoot, 'rounded-lg border border-input-border bg-input px-2 py-2 text-ui-base', report, textareaPath);
  const countRowNode = findNode(root, (_node, cls) => cls.includes('flex items-start justify-between gap-3'));
  const countRowMapped = mapped(countRowNode, 'gap-3', report, filePath);
  const sizeCountNode = findNode(root, (node, cls) => node.tag === 'span' && cls.includes('text-ui-sm'));
  const sizeCountMapped = mapped(sizeCountNode, 'text-ui-sm', report, filePath);
  const actionsMapped = mapped(actionsRoot, 'flex flex-col gap-2 pt-1 sm:flex-row sm:items-center', report, actionsPath);
  const actionButtonsNode = findNode(actionsRoot, (_node, cls) => cls.includes('flex items-center justify-end gap-2'));
  const actionButtonsMapped = mapped(actionButtonsNode, 'gap-2', report, actionsPath);
  const unsavedNode = findNode(root, (_node, cls) => cls.includes('self-center text-ui-base text-foreground-subtle'));
  const unsavedMapped = mapped(unsavedNode, 'self-center text-ui-base', report, filePath);

  const labels = {
    title: readLocaleString(localePath, 'settings.personalization.title', report),
    description: readLocaleString(localePath, 'settings.personalization.description', report),
    placeholder: readLocaleString(localePath, 'settings.personalization.placeholder', report),
    editorLabel: readLocaleString(localePath, 'settings.personalization.editorLabel', report),
    saved: readLocaleString(localePath, 'settings.personalization.saved', report),
    saveFailed: readLocaleString(localePath, 'settings.personalization.saveFailed', report),
    loadFailed: readLocaleString(localePath, 'settings.personalization.loadFailed', report),
    unsaved: readLocaleString(localePath, 'settings.personalization.unsaved', report),
    sizeOverLimit: readLocaleString(localePath, 'settings.personalization.sizeOverLimit', report),
    save: readLocaleString(localePath, 'common.save', report),
    cancel: readLocaleString(localePath, 'common.cancel', report),
    retry: readLocaleString(localePath, 'common.retry', report),
  };

  const spec = {
    sectionGap: requiredNumber(rootMapped.style.childGapY, 'sectionGap', report, filePath),
    descriptionFont: fontTokenSize(descriptionMapped.style, report, filePath),
    editorMinHeight: requiredNumber(editorMapped.style.minHeight, 'editorMinHeight', report, filePath),
    editorRadius: requiredNumber(textareaMapped.style.borderRadius, 'editorRadius', report, textareaPath),
    editorBorderWidth: requiredNumber(textareaMapped.style.borderWidth, 'editorBorderWidth', report, textareaPath),
    editorPaddingX: requiredNumber(textareaMapped.style.padding?.x, 'editorPaddingX', report, textareaPath),
    editorPaddingY: requiredNumber(textareaMapped.style.padding?.y, 'editorPaddingY', report, textareaPath),
    editorFont: fontTokenSize(editorMapped.style, report, filePath),
    countRowGap: requiredNumber(countRowMapped.style.gap, 'countRowGap', report, filePath),
    sizeCountFont: fontTokenSize(sizeCountMapped.style, report, filePath),
    actionsGap: requiredNumber(actionsMapped.style.gap, 'actionsGap', report, actionsPath),
    actionsPaddingTop: requiredNumber(actionsMapped.style.padding?.top, 'actionsPaddingTop', report, actionsPath),
    actionButtonsGap: requiredNumber(actionButtonsMapped.style.gap, 'actionButtonsGap', report, actionsPath),
    unsavedFont: fontTokenSize(unsavedMapped.style, report, filePath),
    maxBytes: readMaxBytes(sharedPath, report),
    textareaFocusRingWidth: typeof textareaMapped.style.states?.['focus-visible']?.ringWidth === 'number' ? textareaMapped.style.states['focus-visible'].ringWidth : -1,
    desktopRowActions: actionsMapped.style.states?.sm?.flexDirection === 'row' && actionsMapped.style.states?.sm?.alignItems === 'center' ? 1 : 0,
    editorFullWidth: editorMapped.style.width === 'full' ? 1 : 0,
    placeholderSubtlest: textareaMapped.style.states?.placeholder?.color?.token === 'foreground-subtlest' ? 1 : 0,
  };
  if (spec.editorFullWidth !== 1) report.push({ source: filePath, reason: 'editor is not full width', impact: 'personalization geometry cannot be generated faithfully' });
  if (spec.desktopRowActions !== 1) report.push({ source: actionsPath, reason: 'desktop sm row actions state missing', impact: 'personalization action layout cannot be generated faithfully' });
  if (spec.placeholderSubtlest !== 1) report.push({ source: textareaPath, reason: 'placeholder subtlest token missing', impact: 'personalization placeholder color cannot be generated faithfully' });

  const numericFields = [
    ['section_gap', spec.sectionGap],
    ['description_font', spec.descriptionFont],
    ['editor_min_height', spec.editorMinHeight],
    ['editor_radius', spec.editorRadius],
    ['editor_border_width', spec.editorBorderWidth],
    ['editor_padding_x', spec.editorPaddingX],
    ['editor_padding_y', spec.editorPaddingY],
    ['editor_font', spec.editorFont],
    ['count_row_gap', spec.countRowGap],
    ['size_count_font', spec.sizeCountFont],
    ['actions_gap', spec.actionsGap],
    ['actions_padding_top', spec.actionsPaddingTop],
    ['action_buttons_gap', spec.actionButtonsGap],
    ['unsaved_font', spec.unsavedFont],
    ['max_bytes', spec.maxBytes],
    ['textarea_focus_ring_width', spec.textareaFocusRingWidth],
    ['desktop_row_actions', spec.desktopRowActions],
    ['editor_full_width', spec.editorFullWidth],
    ['placeholder_subtlest', spec.placeholderSubtlest],
  ];
  const labelFields = [
    ['title', labels.title],
    ['description', labels.description],
    ['placeholder', labels.placeholder],
    ['editor_label', labels.editorLabel],
    ['saved', labels.saved],
    ['save_failed', labels.saveFailed],
    ['load_failed', labels.loadFailed],
    ['unsaved', labels.unsaved],
    ['size_over_limit', labels.sizeOverLimit],
    ['save', labels.save],
    ['cancel', labels.cancel],
    ['retry', labels.retry],
  ];
  const bloodString = (value) => JSON.stringify(value).replace(/\$/g, '$$$$');
  const source = `// @generated by tools/zcode-ui-port from ZCode personalization settings sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodePersonalizationSpec {
${numericFields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_personalization_spec() -> ZCodePersonalizationSpec {
    ZCodePersonalizationSpec {}
}

${labelFields.map(([name, value]) => `pub fn zcode_personalization_${name}_label() -> str {\n    ${bloodString(value)}.clone()\n}`).join('\n\n')}
`;
  return { spec, labels, blood: source, report, boundaries: adapterBoundaries(filePath, textareaPath, actionsPath) };
}

export function writeGeneratedPersonalization(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodPersonalization(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
