import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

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
function numericParameterDefault(filePath, functionName, parameterName) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let value = 0;
  const visit = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.getText(source) === functionName) {
      for (const param of node.parameters ?? []) {
        if (!ts.isObjectBindingPattern(param.name)) continue;
        for (const element of param.name.elements) {
          const name = element.propertyName?.getText(source) ?? element.name.getText(source);
          if (name === parameterName && element.initializer && ts.isNumericLiteral(element.initializer)) value = Number(element.initializer.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return value;
}
function uiFontSize(stylesPath) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  const sm = text.match(/--text-ui-sm:\s*calc\(var\(--ui-font-size\)\s*-\s*([0-9.]+)px\)/);
  if (!Number.isFinite(base) || !sm) return 0;
  return base - Number(sm[1]);
}
function bloodFloat(value) {
  let out = Number(value).toFixed(3).replace(/0+$/, '');
  if (out.endsWith('.')) out += '0';
  return out;
}
function adapterBoundaries(filePath) {
  return [
    {
      source: sourceLocation(filePath, 'origin-(--radix-tooltip-content-transform-origin)'),
      reason: 'Radix computes a side-specific transform origin and collision-aware placement at runtime',
      currentHandling: 'the adapter preserves the measured scale/opacity motion but uses Blood center scaling and the existing above/below placement fallback',
      impact: 'resting geometry matches; entry motion can scale from the center rather than the exact side-specific origin, and advanced collision edges are simplified',
      futureSolution: 'extend Blood overlay placement with side-aware transform origins and Radix-equivalent collision metadata',
    },
    {
      source: sourceLocation(filePath, 'animate-in'),
      reason: 'tw-animate-css uses a continuous 150ms CSS ease curve, while the Blood adapter quantizes motion into nine 16ms native frames with a cubic-out approximation',
      currentHandling: 'the adapter preserves the generated 95% scale, fade, and 8px directional slide over approximately 144ms at the native frame quantum',
      impact: 'motion has the same distance/scale contract and is within one native frame of the reference duration, but the exact CSS cubic-bezier curve is not frame-identical',
      futureSolution: 'drive tooltip motion from wall-clock time and evaluate the exact CSS cubic-bezier curve instead of integer frame ticks',
    },
    {
      source: sourceLocation(filePath, 'data-closed:zoom-out-95'),
      reason: 'Astracode tooltips are currently unmounted immediately on pointer leave for ordinary labels',
      currentHandling: 'the adapter implements the real enter zoom/fade but does not yet retain ordinary tooltips for a reverse exit animation',
      impact: 'opening motion is close to ZCode; closing is shorter than the reference',
      futureSolution: 'add a timed tooltip close lifecycle shared with the dialog close motion system',
    },
    {
      source: sourceLocation(filePath, 'max-w-xs'),
      reason: 'CSS inline-flex max-width uses rich text wrapping and intrinsic sizing rules',
      currentHandling: 'the adapter clamps the measured single-line tooltip to the generated 320px maximum width and does not yet implement multi-line tooltip wrapping',
      impact: 'ordinary short tooltips match exactly; very long tooltip text is truncated by the existing single-line text path rather than wrapped',
      futureSolution: 'route tooltip text through the same deterministic wrapped text IR as markdown content',
    },
    {
      source: sourceLocation(filePath, 'has-data-[slot=kbd]'),
      reason: 'ZCode supports keyboard shortcut kbd chips inside tooltip content, and common ControlHintTooltip usages override the base padding/gap/max-width geometry',
      currentHandling: 'the adapter currently ports the base plain-text TooltipContent contract used by Astracode controls',
      impact: 'base tooltips match; rich control-hint tooltips with shortcut chips and their overridden 28px geometry are not rendered until shortcut metadata and that component variant exist',
      futureSolution: 'model shortcut metadata in Astracode actions and add a generated kbd chip child renderer',
    },
  ];
}

export function generateBloodTooltip(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const filePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/components/ui/tooltip.tsx')
    : zcodeRoot;
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const report = [];
  const parsed = parseTsxFile(filePath);
  const contentVariable = parsed.jsxVariables.find((item) => item.name === 'content' && item.node?.tag === 'TooltipPrimitive.Content');
  if (!contentVariable) report.push({ source: filePath, reason: 'TooltipPrimitive.Content jsx variable missing', impact: 'tooltip geometry cannot be generated faithfully' });
  const classProp = contentVariable?.node?.props?.find((prop) => prop.name === 'className');
  const classes = (classProp?.staticClasses ?? []).join(' ');
  const mapped = mapTailwindClasses(classes);
  const style = mapped.style;
  const fontSize = uiFontSize(stylesPath);
  const spec = {
    paddingX: requiredNumber(style.padding?.x, 'tooltip horizontal padding', report, filePath),
    paddingY: requiredNumber(style.padding?.y, 'tooltip vertical padding', report, filePath),
    radius: requiredNumber(style.borderRadius, 'tooltip radius', report, filePath),
    borderWidth: requiredNumber(style.borderWidth, 'tooltip border width', report, filePath),
    gap: requiredNumber(style.gap, 'tooltip content gap', report, filePath),
    maxWidth: requiredNumber(style.maxWidth, 'tooltip max width', report, filePath),
    fontSize: requiredNumber(fontSize, 'tooltip font size', report, stylesPath),
    // Tailwind preflight sets html line-height: 1.5; ZCode does not override it for tooltip text.
    lineHeight: requiredNumber(fontSize * 1.5, 'tooltip line height', report, stylesPath),
    sideOffset: requiredNumber(numericParameterDefault(filePath, 'TooltipContent', 'sideOffset'), 'tooltip side offset', report, filePath),
    enterScale: requiredNumber(classes.includes('zoom-in-95') ? 0.95 : 0, 'tooltip enter scale', report, filePath),
    exitScale: requiredNumber(classes.includes('zoom-out-95') ? 0.95 : 0, 'tooltip exit scale', report, filePath),
    slideDistance: requiredNumber(classes.includes('slide-in-from-top-2') ? 8 : 0, 'tooltip slide distance', report, filePath),
    // tw-animate-css animate-in/animate-out default to .15s unless a duration utility overrides it.
    motionDurationMs: requiredNumber(classes.includes('animate-in') ? 150 : 0, 'tooltip motion duration', report, filePath),
  };
  spec.borderBoxHeight = spec.lineHeight + spec.paddingY * 2 + spec.borderWidth * 2;
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode tooltip source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeTooltipSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_tooltip_spec() -> ZCodeTooltipSpec {
    ZCodeTooltipSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(filePath) };
}

export function writeGeneratedTooltip(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodTooltip(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
