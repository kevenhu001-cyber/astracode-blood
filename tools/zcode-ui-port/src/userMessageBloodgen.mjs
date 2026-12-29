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
  if (typeof value !== 'number') report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' ? value : 0;
}
function adapterBoundaries(filePath) {
  return [
    {
      source: sourceLocation(filePath, 'ConversationUserInputContent'),
      reason: 'ZCode user bubbles can contain rich structured content parts, image attachments, and context attachment presentation',
      currentHandling: 'Astracode renders real markdown text and real file mention chips but does not yet reproduce every attachment/content-part variant',
      impact: 'plain user prompts align visually, while rich attachment bubbles remain simplified',
      futureSolution: 'convert ConversationUserInputContent and ChannelContentPart renderers after the attachment model is fully mapped',
    },
    {
      source: sourceLocation(filePath, 'ConversationUserInputBody'),
      reason: 'Blood multiline text measurement applies explicit line boxes, but Linux wrapped-run emission currently advances glyphs at the host natural line pitch',
      currentHandling: 'the adapter performs deterministic word wrapping and renders each visual line in a generated 21px line row, including explicit newlines',
      impact: 'line pitch and bubble height match ZCode for normal prose, while browser-specific hyphenation and complex Unicode line breaking remain approximations',
      futureSolution: 'use native wrapped-run pitch once the Blood text emitter propagates explicit line-height correctly on Linux',
    },
    {
      source: sourceLocation(filePath, 'text-ui-base'),
      reason: 'ZCode derives text-ui-base from the user-configurable --ui-font-size token while the current Blood adapter renders the default 14px size',
      currentHandling: 'the generated spec records the default 14px/21px typography used by the measured reference configuration',
      impact: 'default ZCode geometry is exact, but changing the ZCode UI font-size preference is not yet mirrored as the same semantic token in Astracode',
      futureSolution: 'expose a real Astracode UI font-size setting and regenerate typography tokens rather than hard-coding per-component sizes',
    },
    {
      source: sourceLocation(filePath, 'ConversationUserInputEpilogue'),
      reason: 'ZCode supports a user-input epilogue inside the same bubble',
      currentHandling: 'Astracode does not yet have an equivalent user-input epilogue concept and therefore does not render a fake one',
      impact: 'no visual or functional difference for ordinary prompts; epilogue-bearing remote/shared states are absent',
      futureSolution: 'add the real epilogue state to Astracode session projection before rendering it',
    },
  ];
}

export function generateBloodUserMessage(zcodeRoot, upstream = {}) {
  const filePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/v4/ConversationUserInputBubble.tsx')
    : zcodeRoot;
  const report = [];
  const parsed = parseTsxFile(filePath);
  const root = parsed.components.find((item) => item.name === 'ConversationUserInputBubble')?.root ?? null;
  const cls = classOf(root);
  if (!root || !cls.includes('rounded-tr-xs')) {
    report.push({ source: filePath, reason: 'ConversationUserInputBubble root class missing', impact: 'user message bubble geometry cannot be generated faithfully' });
  }
  const mapped = mapTailwindClasses(cls);
  const style = mapped.style;
  const query = Object.keys(style.states ?? {}).find((key) => key.startsWith('@min-['));
  const containerMinWidth = query ? Number(query.match(/^@min-\[([0-9.]+)px\]/)?.[1]) : NaN;
  const responsiveMaxWidth = query ? style.states[query]?.maxWidth : NaN;
  const spec = {
    gap: requiredNumber(style.gap, 'bubble gap', report, filePath),
    radius: requiredNumber(style.borderRadius, 'bubble radius', report, filePath),
    topRightRadius: requiredNumber(style.borderRadiusCorners?.topRight, 'bubble top-right radius', report, filePath),
    borderWidth: requiredNumber(style.borderWidth, 'bubble border width', report, filePath),
    paddingX: requiredNumber(style.padding?.x, 'bubble padding x', report, filePath),
    paddingY: requiredNumber(style.padding?.y, 'bubble padding y', report, filePath),
    fontSize: requiredNumber(style.fontSizeToken === 'text-ui-base' ? 14 : style.fontSize, 'bubble font size', report, filePath),
    // Tailwind preflight sets html line-height: 1.5; ZCode does not override it for ordinary user-bubble text.
    lineHeight: requiredNumber((style.fontSizeToken === 'text-ui-base' ? 14 : style.fontSize) * 1.5, 'bubble line height', report, filePath),
    containerMinWidth: requiredNumber(containerMinWidth, 'bubble container query width', report, filePath),
    maxWidth: requiredNumber(responsiveMaxWidth, 'bubble responsive max width', report, filePath),
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode user message bubble source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeUserMessageSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_user_message_spec() -> ZCodeUserMessageSpec {
    ZCodeUserMessageSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(filePath) };
}

export function writeGeneratedUserMessage(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodUserMessage(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
