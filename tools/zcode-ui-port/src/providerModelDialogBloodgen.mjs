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
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'provider model dialog geometry cannot be generated faithfully' });
    return { classes: cls, style: {} };
  }
  return { classes: cls, style: mapTailwindClasses(cls).style };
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
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'provider model dialog typography cannot be generated faithfully' });
  return 0;
}
function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function adapterBoundaries(dialogPath, actionsPath) {
  return [
    {
      source: sourceLocation(dialogPath, 'ProviderModelInputModalityOptions'),
      reason: 'ZCode edits rich input/output modality and capability metadata that Astracode ModelConfig does not yet represent',
      currentHandling: 'the first Blood dialog exposes only real persisted Astracode fields: backend model id, display name, context window, token costs, reasoning and enabled state',
      impact: 'modality/capability/reasoning-level mapping editing is absent rather than visually faked',
      futureSolution: 'extend ModelConfig with schema-compatible capability metadata, then generate the advanced sections from ZCode source',
    },
    {
      source: sourceLocation(dialogPath, 'useRecommendedConfigValue'),
      reason: 'ZCode inherits recommended provider/model defaults and tracks per-field overrides',
      currentHandling: 'Blood edits concrete persisted values directly and does not show a misleading recommended-config switch',
      impact: 'users cannot yet inherit or reset provider model defaults field-by-field',
      futureSolution: 'add an inherited/default model resolution layer in core and then port ModelSmartConfigSwitch and override affordances',
    },
    {
      source: sourceLocation(dialogPath, 'grid-rows-[auto_minmax(0,1fr)_auto_auto]'),
      reason: 'Blood native layout does not expose CSS grid template rows',
      currentHandling: 'use an equivalent vertical native column with a scrolling body and fixed footer',
      impact: 'visual layout is close, but intrinsic sizing edge cases can differ from CSS grid',
      futureSolution: 'extend Blood grid layout or add a generated adapter for this fixed four-row dialog pattern',
    },
    {
      source: sourceLocation(actionsPath, 'ModelConfigRestoreButton'),
      reason: 'ZCode restore depends on inherited recommended/default configuration state',
      currentHandling: 'omit Restore until the real inheritance model exists',
      impact: 'the footer only has Cancel and Save in the first honest implementation',
      futureSolution: 'restore the extracted ghost underline action after model default resolution lands',
    },
  ];
}

export function generateBloodProviderModelDialog(zcodeRoot, upstream = {}) {
  const dialogPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/settings/model-provider-section/ProviderModelMetadataDialog.tsx')
    : zcodeRoot;
  const actionsPath = path.join(path.dirname(dialogPath), 'ProviderModelMetadataDialogActions.tsx');
  const groupsPath = path.join(path.dirname(dialogPath), 'ProviderModelSettingsGroups.tsx');
  const baseDialogPath = path.join(zcodeRoot, 'packages/ui/src/components/ui/dialog.tsx');
  const report = [];
  const dialogRoot = parseTsxFile(dialogPath).components.find((item) => item.name === 'ProviderModelMetadataDialog')?.root ?? null;
  const actionsParsed = parseTsxFile(actionsPath);
  const groupsRoot = parseTsxFile(groupsPath).components.find((item) => item.name === 'ModelSettingsGroup')?.root ?? null;
  const baseDialogRoot = fs.existsSync(baseDialogPath) ? parseTsxFile(baseDialogPath).components.find((item) => item.name === 'DialogContent')?.root ?? null : null;
  const actionsRoot = actionsParsed.components.find((item) => item.name === 'ProviderModelMetadataDialogActions')?.root ?? null;
  const smartRoot = actionsParsed.components.find((item) => item.name === 'ModelSmartConfigSwitch')?.root ?? null;
  const feedbackRoot = actionsParsed.components.find((item) => item.name === 'ModelConfigDraftFeedback')?.root ?? null;

  const contentNode = findNode(dialogRoot, (node, cls) => node.tag === 'DialogContent' && cls.includes('max-w-2xl'));
  const content = mapped(contentNode, 'max-w-2xl', report, dialogPath);
  const maxHeightMatch = content.classes.match(/max-h-\[min\((\d+(?:\.\d+)?)rem,calc\(100vh-(\d+(?:\.\d+)?)rem\)\)\]/);
  if (!maxHeightMatch) report.push({ source: dialogPath, reason: 'required dialog max-height arbitrary value missing', impact: 'dialog viewport clamp cannot be generated faithfully' });
  const headerNode = findNode(dialogRoot, (node, cls) => node.tag === 'DialogHeader' && cls.includes('pr-8'));
  const headerStyle = mapped(headerNode, 'pr-8', report, dialogPath).style;
  const bodyNode = findNode(dialogRoot, (node, cls) => cls.includes('space-y-4 overflow-y-auto pr-4'));
  const bodyStyle = mapped(bodyNode, 'space-y-4', report, dialogPath).style;
  const identityNode = findNode(dialogRoot, (_node, cls) => cls.includes('flex flex-col gap-4'));
  const identityStyle = mapped(identityNode, 'gap-4', report, dialogPath).style;
  const tokenSectionNode = findNode(dialogRoot, (_node, cls) => cls === 'space-y-3');
  const tokenSectionStyle = mapped(tokenSectionNode, 'space-y-3', report, dialogPath).style;
  const labelNode = findNode(dialogRoot, (node, cls) => node.tag === 'label' && cls.includes('mb-1 block text-ui-base text-foreground-subtle'));
  const labelStyle = mapped(labelNode, 'text-ui-base', report, dialogPath).style;
  const groupStyle = mapped(groupsRoot, 'space-y-4', report, groupsPath).style;
  const smartStyle = mapped(smartRoot, 'gap-2', report, actionsPath).style;
  const feedbackStyle = mapped(feedbackRoot, 'min-h-10', report, actionsPath).style;
  const feedbackTextNode = findNode(feedbackRoot, (node, cls) => node.tag === 'span' && cls.includes('text-ui-sm'));
  const feedbackTextStyle = mapped(feedbackTextNode, 'text-ui-sm', report, actionsPath).style;
  const footerStyle = mapped(actionsRoot, 'justify-between gap-2 pt-1', report, actionsPath).style;
  const footerButtonsNode = findNode(actionsRoot, (_node, cls) => cls === 'flex items-center gap-2');
  const footerButtonsStyle = mapped(footerButtonsNode, 'gap-2', report, actionsPath).style;
  const baseContentNode = findNode(baseDialogRoot, (node, cls) => node.tag === 'DialogPrimitive.Content' && cls.includes('rounded-2xl'));
  const baseContentStyle = mapped(baseContentNode, 'rounded-2xl', report, baseDialogPath).style;

  const spec = {
    panelGap: requiredNumber(baseContentStyle.gap, 'base dialog gap', report, baseDialogPath),
    panelRadius: requiredNumber(baseContentStyle.borderRadius, 'base dialog radius', report, baseDialogPath),
    panelBorderWidth: requiredNumber(baseContentStyle.borderWidth, 'base dialog border width', report, baseDialogPath),
    panelPadding: requiredNumber(baseContentStyle.padding?.all, 'base dialog padding', report, baseDialogPath),
    panelViewportMargin: 32,
    dialogMaxWidth: requiredNumber(content.style.maxWidth, 'dialog max width', report, dialogPath),
    dialogMaxHeight: maxHeightMatch ? parseFloat(maxHeightMatch[1]) * 16 : 0,
    dialogViewportMargin: maxHeightMatch ? parseFloat(maxHeightMatch[2]) * 16 : 0,
    headerPaddingRight: requiredNumber(headerStyle.padding?.right, 'header padding right', report, dialogPath),
    bodyGap: requiredNumber(bodyStyle.childGapY ?? bodyStyle.gap, 'body vertical gap', report, dialogPath),
    bodyPaddingRight: requiredNumber(bodyStyle.padding?.right, 'body padding right', report, dialogPath),
    bodyNegativeMarginRight: requiredNumber(bodyStyle.margin?.right, 'body negative margin right', report, dialogPath),
    groupGap: requiredNumber(groupStyle.childGapY ?? groupStyle.gap, 'group vertical gap', report, groupsPath),
    identityGap: requiredNumber(identityStyle.gap, 'identity gap', report, dialogPath),
    subsectionGap: requiredNumber(tokenSectionStyle.childGapY ?? tokenSectionStyle.gap, 'subsection vertical gap', report, dialogPath),
    labelMarginBottom: requiredNumber(labelStyle.margin?.bottom, 'label margin bottom', report, dialogPath),
    labelFont: fontTokenSize(labelStyle, report, dialogPath),
    smartGap: requiredNumber(smartStyle.gap, 'smart switch gap', report, actionsPath),
    smartPaddingTop: requiredNumber(smartStyle.padding?.top, 'smart switch padding top', report, actionsPath),
    smartFont: fontTokenSize(smartStyle, report, actionsPath),
    feedbackMinHeight: requiredNumber(feedbackStyle.minHeight, 'feedback min height', report, actionsPath),
    feedbackGap: requiredNumber(feedbackStyle.gap, 'feedback gap', report, actionsPath),
    feedbackRadius: requiredNumber(feedbackStyle.borderRadius, 'feedback radius', report, actionsPath),
    feedbackBorderWidth: requiredNumber(feedbackStyle.borderWidth, 'feedback border width', report, actionsPath),
    feedbackPaddingX: requiredNumber(feedbackStyle.padding?.x, 'feedback padding x', report, actionsPath),
    feedbackPaddingY: requiredNumber(feedbackStyle.padding?.y, 'feedback padding y', report, actionsPath),
    feedbackFont: fontTokenSize(feedbackTextStyle, report, actionsPath),
    footerGap: requiredNumber(footerStyle.gap, 'footer gap', report, actionsPath),
    footerPaddingTop: requiredNumber(footerStyle.padding?.top, 'footer padding top', report, actionsPath),
    footerActionsGap: requiredNumber(footerButtonsStyle.gap, 'footer actions gap', report, actionsPath),
    editIconSize: 14,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode provider model dialog sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeProviderModelDialogSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_provider_model_dialog_spec() -> ZCodeProviderModelDialogSpec {
    ZCodeProviderModelDialogSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(dialogPath, actionsPath) };
}

export function writeGeneratedProviderModelDialog(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodProviderModelDialog(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
