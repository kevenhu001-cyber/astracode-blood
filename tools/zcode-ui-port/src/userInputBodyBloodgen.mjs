import fs from 'node:fs';
import path from 'node:path';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function classOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  return prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '';
}
function sourceLocation(filePath, needle) {
  if (!fs.existsSync(filePath)) return { file: filePath, line: 0 };
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value)) report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
  for (const branch of [node.whenTrue, node.whenFalse]) {
    if (branch?.child) walk(branch.child, visit);
    else walk(branch, visit);
  }
}
function findFirst(node, predicate) {
  let found = null;
  walk(node, (item) => {
    if (!found && predicate(item)) found = item;
  });
  return found;
}
function adapterBoundaries(filePath) {
  return [
    {
      source: sourceLocation(filePath, 'transition-[max-height]'),
      reason: 'ZCode animates max-height with a 300ms CSS ease-out curve while Blood native layout motion is spring-based',
      currentHandling: 'the adapter uses Blood spring_size with a generated 300ms zero-bounce spring so the expansion is real native motion rather than a Web timing imitation',
      impact: 'the duration matches, while the exact easing curve differs subtly because Blood uses physical springs',
      futureSolution: 'add a native cubic-bezier size track to Blood or accept the platform-native spring curve as the intended native rendering',
    },
    {
      source: sourceLocation(filePath, 'mask-image:linear-gradient'),
      reason: 'Blood does not yet expose a general alpha-mask compositing operation equivalent to CSS mask-image',
      currentHandling: 'the adapter clips the content viewport and paints an opaque bottom fade in the uniform user-bubble fill color',
      impact: 'plain text bubbles match visually, while rich image/attachment content would not fade with true alpha-mask semantics',
      futureSolution: 'extend the Blood GPU compositor with mask-image or offscreen alpha erosion and remove the overlay approximation',
    },
    {
      source: sourceLocation(filePath, 'content.scrollHeight'),
      reason: 'browser scrollHeight includes rich attachment/content-part layout while the Astracode adapter currently measures deterministic markdown line rows',
      currentHandling: 'collapse is enabled only from the real measured visual-line count of the rendered markdown text',
      impact: 'plain multiline prompts collapse at the correct threshold; rich attachment bubbles remain simplified as in the user-bubble adapter',
      futureSolution: 'route every rich content renderer through a shared measured layout IR before calculating collapse overflow',
    },
  ];
}

export function generateBloodUserInputBody(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const filePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/v4/ConversationUserInputBody.tsx')
    : zcodeRoot;
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const report = [];
  const parsed = parseTsxFile(filePath);
  const component = parsed.components.find((item) => item.name === 'ConversationUserInputBody');
  const root = component?.root ?? null;
  if (!root) report.push({ source: filePath, reason: 'ConversationUserInputBody component missing', impact: 'collapse geometry cannot be generated faithfully' });
  const contentNode = root?.children?.find((child) => child.type === 'element' && child.props?.some((prop) => prop.name === 'data-v4-user-input-collapsible-content')) ?? null;
  const contentProp = contentNode?.props?.find((prop) => prop.name === 'className');
  const contentClasses = [...(contentProp?.staticClasses ?? []), ...(contentProp?.conditionalClasses?.flatMap((item) => item.whenTrue) ?? [])].join(' ');
  const durationMs = Number(contentClasses.match(/duration-([0-9.]+)/)?.[1]);
  const fadePercents = [...contentClasses.matchAll(/black_([0-9.]+)%|transparent_([0-9.]+)%/g)].map((match) => Number(match[1] ?? match[2]));
  const buttonContainer = findFirst(root, (node) => node.type === 'element' && node.tag === 'div' && (node.props?.find((prop) => prop.name === 'className')?.conditionalClasses?.some((item) => item.whenTrue?.includes('w-full pt-2')) ?? false));
  const containerProp = buttonContainer?.props?.find((prop) => prop.name === 'className');
  const expandedClasses = containerProp?.conditionalClasses?.find((item) => item.condition === 'expanded')?.whenTrue?.join(' ') ?? '';
  const expandedPaddingTop = mapTailwindClasses(expandedClasses).style.padding?.top;
  const buttonNode = findFirst(root, (node) => node.type === 'element' && node.tag === 'Button');
  const buttonSize = buttonNode?.props?.find((prop) => prop.name === 'size')?.value ?? 'sm';
  const buttonClass = classOf(buttonNode);
  const buttonParsed = parseTsxFile(buttonPath);
  const cva = buttonParsed.cvaDefinitions.find((item) => item.name === 'buttonVariants');
  const sizeClass = cva?.variants?.find((group) => group.group === 'size')?.values?.[buttonSize] ?? '';
  const sizeStyle = mapTailwindClasses(sizeClass).style;
  const baseStyle = mapTailwindClasses(cva?.base ?? '').style;
  const overrideStyle = mapTailwindClasses(buttonClass).style;
  const iconNode = findFirst(buttonNode, (node) => node.type === 'element' && /Chevron/.test(node.tag));
  const iconStyle = mapTailwindClasses(classOf(iconNode)).style;
  const spec = {
    collapsedMaxHeight: requiredNumber(parsed.constDeclarations.COLLAPSED_USER_INPUT_CONTENT_MAX_HEIGHT_PX, 'collapsed max height', report, filePath),
    overflowTolerance: requiredNumber(parsed.constDeclarations.USER_INPUT_CONTENT_OVERFLOW_TOLERANCE_PX, 'overflow tolerance', report, filePath),
    transitionDurationMs: requiredNumber(durationMs, 'max-height transition duration', report, filePath),
    maskFadeStartPercent: requiredNumber(fadePercents[1], 'mask fade start percent', report, filePath),
    maskFadeEndPercent: requiredNumber(fadePercents[2], 'mask fade end percent', report, filePath),
    expandedToggleTopPadding: requiredNumber(expandedPaddingTop, 'expanded toggle top padding', report, filePath),
    toggleHeight: requiredNumber(sizeStyle.height, 'toggle button height', report, buttonPath),
    togglePaddingX: requiredNumber(sizeStyle.padding?.x, 'toggle button horizontal padding', report, buttonPath),
    toggleIconSize: requiredNumber(iconStyle.height ?? iconStyle.width, 'toggle icon size', report, filePath),
    toggleBorderWidth: requiredNumber(baseStyle.borderWidth, 'toggle border width', report, buttonPath),
    toggleRadius: requiredNumber(overrideStyle.borderRadius, 'toggle radius', report, filePath),
  };
  spec.toggleWidth = spec.toggleIconSize + spec.togglePaddingX * 2 + spec.toggleBorderWidth * 2;
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode user input body source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeUserInputBodySpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_user_input_body_spec() -> ZCodeUserInputBodySpec {
    ZCodeUserInputBodySpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(filePath) };
}

export function writeGeneratedUserInputBody(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodUserInputBody(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
