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
    report.push({ source, reason: `required node/class missing: ${needle}`, impact: 'provider detail geometry cannot be generated faithfully' });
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
  if (token === 'text-ui-lg') return 16;
  if (token === 'text-ui-base') return 14;
  if (token === 'text-ui-sm') return 12;
  if (typeof style?.fontSize === 'number') return style.fontSize;
  report.push({ source, reason: `required UI font token missing or unsupported: ${token ?? 'none'}`, impact: 'provider detail typography cannot be generated faithfully' });
  return 0;
}
function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function adapterBoundaries(sectionsPath, apiKeyPath) {
  return [
    {
      source: sourceLocation(sectionsPath, 'DropdownMenu'),
      reason: 'ZCode places rename and destructive provider actions in a More dropdown instead of persistent row buttons',
      currentHandling: 'the first Astracode port keeps explicit Save/Delete controls visible because Blood text fields do not yet expose reliable blur-commit callbacks for ZCode-style autosave',
      impact: 'the provider detail remains slightly busier than ZCode even after geometry alignment',
      futureSolution: 'add field blur/commit events or a generated More menu plus real provider rename semantics, then remove the transitional action row',
    },
    {
      source: sourceLocation(sectionsPath, 'ProviderApiFormatSelect'),
      reason: 'ZCode uses a typed API format select rather than free-form provider kind text',
      currentHandling: 'Astracode still exposes its real provider kind as editable text to avoid dropping openai-compatible/gemini configurability before a native select is generated',
      impact: 'the control shape is not yet 1:1 even though its geometry is aligned',
      futureSolution: 'convert ProviderApiFormatSelect and map it losslessly to Astracode provider kinds',
    },
    {
      source: sourceLocation(apiKeyPath, 'type={visible && !readOnly ? "text" : "password"}'),
      reason: 'Blood single-line TextField currently has no password masking mode',
      currentHandling: 'do not fake a visibility toggle; keep the real API key field and reserve extracted overlay geometry for the native implementation',
      impact: 'API key visibility behavior is not yet ZCode-compatible',
      futureSolution: 'extend Blood TextField with password display masking and editing semantics, then generate the eye/eye-off overlay button',
    },
    {
      source: sourceLocation(sectionsPath, 'onBlur={onBaseUrlBlur}'),
      reason: 'ZCode saves connection edits on blur/keyboard commit rather than through a persistent Save button',
      currentHandling: 'Astracode keeps its explicit real Save path because Blood TextField does not currently emit blur commit messages',
      impact: 'interaction flow differs from ZCode even when dimensions match',
      futureSolution: 'add blur commit events to Blood fields and autosave valid provider drafts',
    },
  ];
}

export function generateBloodProviderDetail(zcodeRoot, upstream = {}) {
  const sectionsPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/settings/model-provider-section/ProviderCardSections.tsx')
    : zcodeRoot;
  const sectionDir = path.dirname(sectionsPath);
  const apiKeyPath = path.join(sectionDir, 'ApiKeyInput.tsx');
  const inlinePath = path.join(sectionDir, 'InlineEditableProviderCard.tsx');
  const inputPath = path.resolve(sectionDir, '../../components/ui/input.tsx');
  const report = [];
  const sectionsParsed = parseTsxFile(sectionsPath);
  const apiKeyParsed = parseTsxFile(apiKeyPath);
  const inlineParsed = parseTsxFile(inlinePath);
  const inputParsed = parseTsxFile(inputPath);
  const headerRoot = sectionsParsed.components.find((item) => item.name === 'ProviderCardHeader')?.root ?? null;
  const connectionRoot = sectionsParsed.components.find((item) => item.name === 'ProviderConnectionSection')?.root ?? null;
  const apiSectionRoot = sectionsParsed.components.find((item) => item.name === 'ProviderApiKeySection')?.root ?? null;
  const inlineRoot = inlineParsed.components.find((item) => item.name === 'InlineEditableProviderCard')?.root ?? null;
  const apiInputRoot = apiKeyParsed.components.find((item) => item.name === 'ApiKeyInput')?.root ?? null;

  const outerNode = findNode(inlineRoot, (_n, cls) => cls === 'space-y-3');
  const outerStyle = mapped(outerNode, 'space-y-3', report, inlinePath);
  const headerStyle = mapped(headerRoot, 'gap-3', report, sectionsPath);
  const titleRowNode = findNode(headerRoot, (_n, cls) => cls.includes('flex min-w-0 items-center gap-2'));
  const titleRowStyle = mapped(titleRowNode, 'gap-2', report, sectionsPath);
  const titleNode = findNode(headerRoot, (node, cls) => node.tag === 'div' && cls.includes('text-ui-lg font-semibold'));
  const titleStyle = mapped(titleNode, 'text-ui-lg', report, sectionsPath);
  const actionRowNode = findNode(headerRoot, (_n, cls) => cls.includes('flex shrink-0 items-center gap-2'));
  const actionRowStyle = mapped(actionRowNode, 'gap-2', report, sectionsPath);
  const labelNode = findNode(connectionRoot, (node, cls) => node.tag === 'label' && cls.includes('mb-1 block text-ui-base text-foreground-subtle'));
  const labelStyle = mapped(labelNode, 'mb-1', report, sectionsPath);
  const apiLabelRowNode = findNode(apiSectionRoot, (_n, cls) => cls.includes('mb-1 flex items-center justify-between gap-2'));
  const apiLabelRowStyle = mapped(apiLabelRowNode, 'gap-2', report, sectionsPath);

  const inputCva = inputParsed.cvaDefinitions.find((item) => item.name === 'inputVariants');
  const lgClasses = inputCva?.variants.find((group) => group.group === 'size')?.values?.lg;
  if (!lgClasses) report.push({ source: inputPath, reason: 'inputVariants size lg missing', impact: 'provider detail input geometry cannot be generated faithfully' });
  const inputStyle = mapTailwindClasses(lgClasses ?? '').style;
  const apiInputNode = findNode(apiInputRoot, (node) => node.tag === 'Input');
  const apiInputOverride = mapped(apiInputNode, 'min-h-9', report, apiKeyPath);
  const apiButtonNode = findNode(apiInputRoot, (node) => node.tag === 'Button');
  const apiButtonStyle = mapped(apiButtonNode, 'top-1/2', report, apiKeyPath);
  const eyeIconNode = findNode(apiInputRoot, (node) => node.tag === 'EyeIcon');
  const eyeIconStyle = mapped(eyeIconNode, 'size-3.5', report, apiKeyPath);

  const spec = {
    sectionGap: requiredNumber(outerStyle.childGapY, 'outer space-y', report, sectionsPath),
    headerGap: requiredNumber(headerStyle.gap, 'header gap', report, sectionsPath),
    titleRowGap: requiredNumber(titleRowStyle.gap, 'title row gap', report, sectionsPath),
    titleFont: fontTokenSize(titleStyle, report, sectionsPath),
    actionRowGap: requiredNumber(actionRowStyle.gap, 'header action gap', report, sectionsPath),
    labelMarginBottom: requiredNumber(labelStyle.margin?.bottom, 'label margin bottom', report, sectionsPath),
    labelFont: fontTokenSize(labelStyle, report, sectionsPath),
    // Tailwind preflight sets html line-height: 1.5; connection labels inherit that body line box.
    labelLineHeight: fontTokenSize(labelStyle, report, sectionsPath) * 1.5,
    apiLabelGap: requiredNumber(apiLabelRowStyle.gap, 'api label row gap', report, sectionsPath),
    inputHeight: requiredNumber(inputStyle.height, 'input lg height', report, inputPath),
    inputRadius: requiredNumber(inputStyle.borderRadius, 'input lg radius', report, inputPath),
    inputPaddingX: requiredNumber(inputStyle.padding?.x, 'input lg padding x', report, inputPath),
    inputPaddingY: requiredNumber(inputStyle.padding?.y, 'input lg padding y', report, inputPath),
    inputFont: fontTokenSize(inputStyle, report, inputPath),
    apiKeyMinHeight: requiredNumber(apiInputOverride.minHeight, 'api key min height', report, apiKeyPath),
    apiKeyPaddingRight: requiredNumber(apiInputOverride.padding?.right, 'api key padding right', report, apiKeyPath),
    apiKeyButtonRight: requiredNumber(apiButtonStyle.right, 'api key button right inset', report, apiKeyPath),
    apiKeyIconSize: requiredNumber(eyeIconStyle.width, 'api key eye icon size', report, apiKeyPath),
    providerLogoSize: 20,
    providerMenuIconSize: 16,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode provider detail sources. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeProviderDetailSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_provider_detail_spec() -> ZCodeProviderDetailSpec {
    ZCodeProviderDetailSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(sectionsPath, apiKeyPath) };
}

export function writeGeneratedProviderDetail(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodProviderDetail(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
