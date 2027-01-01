import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function bloodFloat(value) {
  let out = Number(value).toFixed(4).replace(/0+$/, '');
  if (out.endsWith('.')) out += '0';
  return out;
}
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) {
    report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'toast conversion would silently lose upstream geometry' });
    return 0;
  }
  return value;
}
function numericConst(filePath, sourceText, name, report) {
  const source = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let value = 0;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer && ts.isNumericLiteral(node.initializer)) {
      value = Number(node.initializer.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return requiredNumber(value, name, report, filePath);
}
function extractClassLiteral(text, marker, report, filePath) {
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`"([^"]*${escaped}[^"]*)"`));
  if (!match) {
    report.push({ source: filePath, reason: `toast class marker missing: ${marker}`, impact: 'toast geometry cannot be generated faithfully' });
    return '';
  }
  return match[1];
}
function pxWidthFromMin(classes, key, report, filePath) {
  const match = classes.match(/w-\[min\(([0-9.]+)px,calc\(100vw-([0-9.]+)rem\)\)\]/);
  if (!match) {
    report.push({ source: filePath, reason: `required min viewport width missing: ${key}`, impact: 'toast responsive width cannot be generated faithfully' });
    return { width: 0, viewportMargin: 0 };
  }
  return { width: Number(match[1]), viewportMargin: Number(match[2]) * 16 };
}
function mappedNumber(classes, pathSpec, key, report, filePath) {
  const mapped = mapTailwindClasses(classes);
  let value = mapped.style;
  for (const part of pathSpec) value = value?.[part];
  return requiredNumber(value, key, report, filePath);
}
function uiFontSize(stylesPath) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  if (!Number.isFinite(base)) return 0;
  return base;
}
function tailwindRatio(zcodeRoot, variable, report) {
  const filePath = path.join(zcodeRoot, 'node_modules/tailwindcss/index.css');
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const escaped = variable.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const plain = text.match(new RegExp(`${escaped}:\\s*([0-9.]+)`));
  if (plain) return Number(plain[1]);
  const calc = text.match(new RegExp(`${escaped}:\\s*calc\\(([0-9.]+)\\s*/\\s*([0-9.]+)\\)`));
  if (calc) return Number(calc[1]) / Number(calc[2]);
  report.push({ source: filePath, reason: `Tailwind ratio missing: ${variable}`, impact: 'toast text line heights cannot be generated faithfully' });
  return 0;
}

function tailwindShadowFirstLayer(zcodeRoot, report) {
  const filePath = path.join(zcodeRoot, 'node_modules/tailwindcss/theme.css');
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const decl = text.match(/--shadow-lg:\s*([^;]+);/);
  const first = decl?.[1]?.split(/,(?![^()]*\))/)[0]?.trim() ?? '';
  const match = first.match(/(-?[0-9.]+)(?:px)?\s+(-?[0-9.]+)px\s+(-?[0-9.]+)px\s+(-?[0-9.]+)px\s+rgb\([^/]+\/\s*([0-9.]+)\)/);
  if (!match) {
    report.push({ source: filePath, reason: 'Tailwind shadow-lg first layer missing or unsupported', impact: 'toast elevation cannot be generated faithfully' });
    return { offsetY: 0, blur: 0, spread: 0, alpha: 0 };
  }
  return { offsetY: Number(match[2]), blur: Number(match[3]), spread: Number(match[4]), alpha: Number(match[5]) };
}

function preflightLineHeightScale(zcodeRoot, report) {
  const filePath = path.join(zcodeRoot, 'node_modules/tailwindcss/preflight.css');
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const match = text.match(/line-height:\s*([0-9.]+)/);
  if (!match) {
    report.push({ source: filePath, reason: 'Tailwind preflight line-height missing', impact: 'default toast text height cannot be generated faithfully' });
    return 0;
  }
  return Number(match[1]);
}
function parseCubic(classes, report, filePath) {
  const match = classes.match(/ease-\[cubic-bezier\(([-0-9.]+),([-0-9.]+),([-0-9.]+),([-0-9.]+)\)\]/);
  if (!match) {
    report.push({ source: filePath, reason: 'toast cubic-bezier easing missing', impact: 'toast motion timing cannot be generated faithfully' });
    return [0, 0, 0, 0];
  }
  return match.slice(1).map(Number);
}
function sourceLocation(filePath, needle) {
  const text = fs.readFileSync(filePath, 'utf8');
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function xmlEscape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}
function svgAttributeName(name) {
  if (name === 'viewBox') return name;
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}
function lucideDefaultAttributes(zcodeRoot, report) {
  const modulePath = path.join(zcodeRoot, 'node_modules/lucide-react/dist/esm/defaultAttributes.mjs');
  const text = fs.existsSync(modulePath) ? fs.readFileSync(modulePath, 'utf8') : '';
  const attrs = {};
  for (const match of text.matchAll(/(\w+):\s*(?:"([^"]*)"|([0-9.]+))/g)) attrs[svgAttributeName(match[1])] = match[2] ?? match[3];
  if (!attrs.width || !attrs.height || !attrs.viewBox || !attrs.stroke) report.push({ source: modulePath, reason: 'lucide default SVG attributes incomplete', impact: 'toast icons cannot be generated faithfully' });
  return attrs;
}
function parseLucideIconModule(modulePath, report) {
  const text = fs.readFileSync(modulePath, 'utf8');
  const source = ts.createSourceFile(modulePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  let initializer = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === '__iconNode' && node.initializer && ts.isArrayLiteralExpression(node.initializer)) initializer = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!initializer) {
    report.push({ source: modulePath, reason: 'lucide __iconNode array missing', impact: 'toast icon cannot be generated faithfully' });
    return [];
  }
  const nodes = [];
  for (const element of initializer.elements) {
    if (!ts.isArrayLiteralExpression(element) || element.elements.length < 2 || !ts.isStringLiteral(element.elements[0]) || !ts.isObjectLiteralExpression(element.elements[1])) continue;
    const attrs = {};
    for (const prop of element.elements[1].properties) {
      if (!ts.isPropertyAssignment(prop) || prop.name.getText(source) === 'key') continue;
      const name = prop.name.getText(source).replace(/^['"]|['"]$/g, '');
      const init = prop.initializer;
      if (ts.isStringLiteral(init) || ts.isNumericLiteral(init)) attrs[svgAttributeName(name)] = init.text;
    }
    nodes.push({ tag: element.elements[0].text, attrs });
  }
  if (nodes.length === 0) report.push({ source: modulePath, reason: 'lucide __iconNode array is empty or unsupported', impact: 'toast icon cannot be generated faithfully' });
  return nodes;
}
function extractLucideSvg(zcodeRoot, iconName, outDir, report) {
  const modulePath = path.join(zcodeRoot, 'node_modules/lucide-react/dist/esm/icons', `${iconName}.mjs`);
  if (!fs.existsSync(modulePath)) {
    report.push({ source: modulePath, reason: 'pinned lucide-react icon module missing', impact: 'toast icon cannot be generated faithfully' });
    return;
  }
  const defaults = lucideDefaultAttributes(zcodeRoot, report);
  const nodes = parseLucideIconModule(modulePath, report);
  if (nodes.length === 0) return;
  const body = nodes.map((node) => {
    const attrs = Object.entries(node.attrs).map(([name, value]) => ` ${name}="${xmlEscape(value)}"`).join('');
    return `<${node.tag}${attrs}/>`;
  }).join('');
  const attrs = Object.entries(defaults).map(([name, value]) => ` ${name}="${xmlEscape(value)}"`).join('');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${iconName}.svg`), `<!-- @license lucide-react - ISC; extracted from pinned ZCode node_modules -->\n<svg${attrs}>${body}</svg>\n`);
}
function adapterBoundaries(filePath) {
  return [
    {
      source: sourceLocation(filePath, 'backdrop-blur-xl'),
      reason: 'CSS backdrop-filter samples and blurs the already-composited page behind the toast',
      currentHandling: 'the Blood adapter uses a corrected browser-composited translucent surface but no backdrop blur, because the prior glass/frost approximation distorted flat-source colors',
      impact: 'surface color and opacity match the token contract, but live content behind the toast is not optically blurred exactly as Chromium renders it',
      futureSolution: 'extend pkg/ui/compositor with a real backdrop blur effect or validate the platform-specific glass approximation numerically',
    },
    {
      source: sourceLocation(filePath, 'shadow-lg'),
      reason: 'Tailwind shadow-lg is a multi-layer CSS box shadow with browser-specific compositing',
      currentHandling: 'the adapter extracts and applies the dominant first shadow layer offset/blur/alpha through the single Blood shadow property; the negative spread and second layer remain unsupported',
      impact: 'elevation is visually close but not bit-identical in edge falloff',
      futureSolution: 'add multi-layer box shadows and exact CSS shadow geometry to pkg/ui',
    },
    {
      source: sourceLocation(filePath, 'translate-x-[calc(100%+1rem)]'),
      reason: 'upstream positional entrance/exit animation combines opacity with direction-specific CSS translation; top-right uses width-plus-16px horizontal translation and other positions use 4px vertical translation',
      currentHandling: 'the Blood adapter implements extracted opacity/scale easing with an exact wall-clock cubic-bezier clock and preserves the upstream top-right no-scale rule, but does not yet reproduce translation because pkg/ui has no general manual translate property',
      impact: 'final geometry, opacity/scale timing, and settled values are correct, but the directional motion path is not yet bit-identical during the transition',
      futureSolution: 'add a native translate transform property to pkg/ui and drive it from the same extracted cubic-bezier wall-clock state machine',
    },
    {
      source: sourceLocation(filePath, 'origin-bottom-left'),
      reason: 'upstream motion-reduce removes transform motion while preserving the opacity transition',
      currentHandling: 'the Blood adapter applies the extracted scale/opacity curve with the correct bottom-left update transform origin, but does not yet expose a reduced-motion transform override',
      impact: 'settled states and normal-motion transform origins are correct; reduced-motion users can still see scale motion',
      futureSolution: 'thread platform reduced-motion state through the adapter and suppress transform motion while preserving opacity',
    },
    {
      source: sourceLocation(filePath, 'anchorId'),
      reason: 'upstream supports anchored top-center toast stacks that track a DOM anchor with ResizeObserver, MutationObserver, scroll and resize listeners',
      currentHandling: 'the Blood adapter implements the four global stack positions but not anchor-tracked stacks',
      impact: 'unanchored toast behavior is covered; anchored UI surfaces cannot yet request source-faithful anchored placement',
      futureSolution: 'expose stable native anchor ids in pkg/ui and port the observer/synchronization state machine',
    },
    {
      source: sourceLocation(filePath, 'transition-colors'),
      reason: 'update and source-server-update action buttons use CSS transition-colors for hover/press color interpolation',
      currentHandling: 'the Blood adapter applies corrected browser-composited hover colors immediately because pkg/ui paint-only hover states do not reproduce the extracted CSS color-transition curve',
      impact: 'resting and fully hovered colors match, but the short color interpolation path is instant rather than browser-bit-identical',
      futureSolution: 'extend pkg/ui paint-state color interpolation with extracted CSS transition duration/easing or drive the colors through a native wall-clock state machine',
    },
    {
      source: sourceLocation(filePath, 'max-w-1/2 self-center shrink-0 whitespace-normal break-words'),
      reason: 'the notice action is inline text that can wrap within half the notice width instead of a fixed box button',
      currentHandling: 'the Blood adapter renders the same underlined action treatment and measures short action labels exactly, but does not yet implement multi-line wrapping of very long action labels',
      impact: 'ordinary short actions match; unusually long team/project names can diverge in height and wrapping',
      futureSolution: 'reuse the CSSish wrapping pipeline inside the notice action and enforce the extracted max-width-half constraint',
    },
    {
      source: sourceLocation(filePath, 'LoaderCircle'),
      reason: 'upstream icons are resolution-independent SVG vectors while the original Astracode icon pipeline uses fixed-size bitmap slots',
      currentHandling: 'the adapter draws info, success and loader icons as native vector canvas primitives using the extracted Lucide geometry; the warning triangle uses the same source coordinates but approximates its tiny rounded SVG corner arcs with round-cap line joins',
      impact: 'notice icons remain sharp at the extracted 16px size and do not consume the limited bitmap image slots; warning corner curvature can differ at subpixel level',
      futureSolution: 'extend the automated Lucide extractor with a full SVG path-to-canvas cubic/arc converter, including endpoint arcs and line-join semantics',
    },
    {
      source: sourceLocation(filePath, 'updateToast'),
      reason: 'upstream updateToast can patch an existing item before or after mount while preserving identity',
      currentHandling: 'the Blood adapter implements a native arbitrary-field patch message with identity preservation and exact duration-timer restart/invalidation; pending-before-mount ordering is unnecessary because the native host is already mounted, but anchorId remains unported with anchored stacks',
      impact: 'progressive update-in-place semantics work for the native toast fields covered by the adapter; anchored toast patches cannot express anchorId',
      futureSolution: 'add anchorId to the native patch once stable native anchor ids and anchored stacks are implemented',
    },
    {
      source: sourceLocation(filePath, 'onPointerDown'),
      reason: 'upstream toast has no swipe/drag dismissal behavior in this source version; some Astracode notes use swipe language aspirationally',
      currentHandling: 'only source-verified click actions, auto-dismiss, manual close and duration lifecycle are ported',
      impact: 'no unsupported gesture is falsely claimed',
      futureSolution: 'if upstream adds gesture semantics, extract and port the exact pointer state machine',
    },
  ];
}

export function generateBloodToast(zcodeRoot, upstream = {}, assetsOut = null) {
  const filePath = path.join(zcodeRoot, 'packages/ui/src/components/ui/toast.tsx');
  const stylesPath = path.join(zcodeRoot, 'packages/ui/src/styles.css');
  const report = [];
  const text = fs.readFileSync(filePath, 'utf8');
  const parsed = parseTsxFile(filePath);
  for (const name of ['ToastContainer', 'ToastMessage', 'ToastMessageView']) {
    if (!parsed.components.some((component) => component.name === name)) {
      report.push({ source: filePath, reason: `toast component missing: ${name}`, impact: 'toast conversion no longer follows upstream component structure' });
    }
  }
  if (!text.includes('export function upsertToastItem') || !text.includes('export function updateToast') || !text.includes('export function dismissToast')) {
    report.push({ source: filePath, reason: 'toast lifecycle exports missing', impact: 'dedupe/update/dismiss semantics cannot be generated faithfully' });
  }

  const baseClasses = extractClassLiteral(text, 'rounded-2xl border bg-toast/60', report, filePath);
  const noticeClasses = extractClassLiteral(text, 'flex min-w-0 items-center gap-4 px-4', report, filePath);
  const noticeContentClasses = extractClassLiteral(text, 'flex min-w-0 flex-[1_0_0] items-start gap-4 py-3 text-sm', report, filePath);
  const progressContentClasses = extractClassLiteral(text, 'flex min-w-0 flex-[1_0_0] flex-col gap-1.5 py-3 text-sm', report, filePath);
  const updateClasses = extractClassLiteral(text, 'grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2.5 py-2', report, filePath);
  const sourceClasses = extractClassLiteral(text, 'flex min-w-0 items-start gap-3 px-4 py-3', report, filePath);
  const noticeWidth = pxWidthFromMin(extractClassLiteral(text, 'w-[min(536px,calc(100vw-2rem))]', report, filePath), 'notice width', report, filePath);
  const updateWidth = pxWidthFromMin(extractClassLiteral(text, 'w-[min(300px,calc(100vw-1rem))]', report, filePath), 'update width', report, filePath);
  const sourceWidth = pxWidthFromMin(extractClassLiteral(text, 'w-[min(480px,calc(100vw-2rem))]', report, filePath), 'source server update width', report, filePath);
  const ease = parseCubic(baseClasses, report, filePath);
  const baseFont = requiredNumber(uiFontSize(stylesPath), 'toast base font size', report, stylesPath);
  const smallFont = baseFont - 2;
  const preflightScale = requiredNumber(preflightLineHeightScale(zcodeRoot, report), 'preflight line-height scale', report, path.join(zcodeRoot, 'node_modules/tailwindcss/preflight.css'));
  const snugScale = requiredNumber(tailwindRatio(zcodeRoot, '--leading-snug', report), 'leading-snug scale', report, path.join(zcodeRoot, 'node_modules/tailwindcss/index.css'));
  const textSmScale = requiredNumber(tailwindRatio(zcodeRoot, '--text-sm--line-height', report), 'text-sm line-height scale', report, path.join(zcodeRoot, 'node_modules/tailwindcss/index.css'));
  const explicitLeading5 = mappedNumber('leading-5', ['lineHeight'], 'leading-5 line height', report, filePath);
  const explicitLeading4 = mappedNumber('leading-4', ['lineHeight'], 'leading-4 line height', report, filePath);
  const shadowFirst = tailwindShadowFirstLayer(zcodeRoot, report);
  const spec = {
    defaultDurationMs: numericConst(filePath, text, 'DEFAULT_TOAST_DURATION_MS', report),
    transitionDurationMs: numericConst(filePath, text, 'TOAST_TRANSITION_DURATION_MS', report),
    radius: mappedNumber(baseClasses, ['borderRadius'], 'toast radius', report, filePath),
    borderWidth: mappedNumber(baseClasses, ['borderWidth'], 'toast border width', report, filePath),
    shadowFirstOffsetY: shadowFirst.offsetY,
    shadowFirstBlur: shadowFirst.blur,
    shadowFirstSpread: shadowFirst.spread,
    shadowFirstAlpha: shadowFirst.alpha,
    fontSize: baseFont,
    smallFontSize: smallFont,
    titleLineHeight: explicitLeading5,
    updateTitleLineHeight: baseFont * preflightScale,
    updateBodyLineHeight: explicitLeading4,
    defaultTextLineHeight: baseFont * preflightScale,
    noticeActionLineHeight: baseFont * snugScale,
    progressLabelLineHeight: smallFont * textSmScale,
    defaultPaddingX: mappedNumber('px-4 py-3', ['padding', 'x'], 'default toast horizontal padding', report, filePath),
    defaultPaddingY: mappedNumber('px-4 py-3', ['padding', 'y'], 'default toast vertical padding', report, filePath),
    noticeWidth: noticeWidth.width,
    noticeViewportMargin: noticeWidth.viewportMargin,
    noticePaddingX: mappedNumber(noticeClasses, ['padding', 'x'], 'notice horizontal padding', report, filePath),
    noticeOuterGap: mappedNumber(noticeClasses, ['gap'], 'notice outer gap', report, filePath),
    noticeContentGap: mappedNumber(noticeContentClasses, ['gap'], 'notice content gap', report, filePath),
    noticeContentPaddingY: mappedNumber(noticeContentClasses, ['padding', 'y'], 'notice content vertical padding', report, filePath),
    noticeIconSize: mappedNumber('size-4', ['width'], 'notice icon size', report, filePath),
    noticeBodyGap: 2,
    noticeCloseSize: mappedNumber('size-6', ['width'], 'notice close size', report, filePath),
    closeIconSize: mappedNumber('size-3.5', ['width'], 'toast close icon size', report, filePath),
    progressGap: mappedNumber(progressContentClasses, ['gap'], 'toast progress content gap', report, filePath),
    progressHeight: 4,
    progressRadius: 6,
    updateWidth: updateWidth.width,
    updateViewportMargin: updateWidth.viewportMargin,
    updatePaddingX: mappedNumber(updateClasses, ['padding', 'x'], 'update horizontal padding', report, filePath),
    updatePaddingY: mappedNumber(updateClasses, ['padding', 'y'], 'update vertical padding', report, filePath),
    updateGap: mappedNumber(updateClasses, ['gap'], 'update gap', report, filePath),
    updateDotSize: mappedNumber('size-2', ['width'], 'update dot size', report, filePath),
    updateRingWidth: mappedNumber('ring-4', ['ringWidth'], 'update ring width', report, filePath),
    updateActionHeight: mappedNumber('h-7 max-w-14 px-2', ['height'], 'update action height', report, filePath),
    updateActionPaddingX: mappedNumber('h-7 max-w-14 px-2', ['padding', 'x'], 'update action horizontal padding', report, filePath),
    updateActionMaxWidth: mappedNumber('h-7 max-w-14 px-2', ['maxWidth'], 'update action max width', report, filePath),
    sourceWidth: sourceWidth.width,
    sourceViewportMargin: sourceWidth.viewportMargin,
    sourcePaddingX: mappedNumber(sourceClasses, ['padding', 'x'], 'source update horizontal padding', report, filePath),
    sourcePaddingY: mappedNumber(sourceClasses, ['padding', 'y'], 'source update vertical padding', report, filePath),
    sourceGap: mappedNumber(sourceClasses, ['gap'], 'source update gap', report, filePath),
    sourceDotSize: mappedNumber('size-2', ['width'], 'source update dot size', report, filePath),
    sourceDotMarginTop: mappedNumber('mt-1.5 size-2 ring-4', ['margin', 'top'], 'source update dot top margin', report, filePath),
    sourceRingWidth: mappedNumber('ring-4', ['ringWidth'], 'source update ring width', report, filePath),
    sourceActionHeight: mappedNumber('h-8 px-3', ['height'], 'source update action height', report, filePath),
    sourceActionPaddingX: mappedNumber('h-8 px-3', ['padding', 'x'], 'source update action horizontal padding', report, filePath),
    sourceCloseSize: mappedNumber('size-7', ['width'], 'source update close size', report, filePath),
    stackGap: 8,
    topInset: 64,
    edgeInset: 16,
    hiddenTranslateY: 4,
    hiddenScale: 0.98,
    topRightHiddenExtraX: 16,
    motionEaseX1: ease[0],
    motionEaseY1: ease[1],
    motionEaseX2: ease[2],
    motionEaseY2: ease[3],
  };
  if (assetsOut) {
    for (const icon of ['info', 'triangle-alert', 'circle-check', 'x', 'loader-circle']) extractLucideSvg(zcodeRoot, icon, assetsOut, report);
  }

  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const blood = `// @generated by tools/zcode-ui-port from ZCode toast source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeToastSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_toast_spec() -> ZCodeToastSpec {
    ZCodeToastSpec {}
}
`;
  return { spec, blood, report, boundaries: adapterBoundaries(filePath) };
}

export function writeGeneratedToast(zcodeRoot, outPath, upstream = {}) {
  const assetsOut = path.basename(path.dirname(outPath)) === 'desktop' ? path.resolve(path.dirname(outPath), '../assets/icons/lucide-source') : null;
  const generated = generateBloodToast(zcodeRoot, upstream, assetsOut);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
