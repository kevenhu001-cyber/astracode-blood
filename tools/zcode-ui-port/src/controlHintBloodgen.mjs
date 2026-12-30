import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { mapTailwindClasses } from './tailwind.mjs';
import { loadZCodeThemes } from './cssTokens.mjs';

function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function bloodFloat(value) {
  let out = Number(value).toFixed(3).replace(/0+$/, '');
  if (out.endsWith('.')) out += '0';
  return out;
}
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value)) report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function visitNodes(filePath, visit) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const walk = (node) => {
    visit(node, source);
    ts.forEachChild(node, walk);
  };
  walk(source);
}
function findStringLiteral(filePath, needle) {
  let found = '';
  visitNodes(filePath, (node) => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text.includes(needle) && !found) found = node.text;
  });
  return found;
}
function numericParameterDefault(filePath, functionName, parameterName) {
  let value = 0;
  visitNodes(filePath, (node, source) => {
    if (!ts.isFunctionDeclaration(node) || node.name?.getText(source) !== functionName) return;
    for (const param of node.parameters ?? []) {
      if (!ts.isObjectBindingPattern(param.name)) continue;
      for (const element of param.name.elements) {
        const name = element.propertyName?.getText(source) ?? element.name.getText(source);
        if (name === parameterName && element.initializer && ts.isNumericLiteral(element.initializer)) value = Number(element.initializer.text);
      }
    }
  });
  return value;
}
function uiFontSize(stylesPath, offset) {
  const text = fs.readFileSync(stylesPath, 'utf8');
  const base = Number(text.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1]);
  return Number.isFinite(base) ? base - offset : 0;
}
function bloodColor(color) {
  const [r, g, b, a] = color ?? [0, 0, 0, 0];
  return `ui.Color.srgb(${Math.round(r)}u8, ${Math.round(g)}u8, ${Math.round(b)}u8, ${bloodFloat(a)})`;
}
function adapterBoundaries(filePath, badgePath) {
  return [
    {
      source: sourceLocation(filePath, 'description\n            ?'),
      reason: 'ControlHintTooltip has a separate rich description layout with title/description rows and relaxed body text',
      currentHandling: 'the adapter implements the no-description shortcut tooltip used by compact navigation controls',
      impact: 'compact shortcut tooltips match; description-bearing control hints are not yet rendered in the rich two-row form',
      futureSolution: 'extend the generated IR with the description branch and Astracode action metadata for descriptions',
    },
    {
      source: sourceLocation(filePath, 'whitespace-pre-line break-words'),
      reason: 'CSS allows natural wrapping and explicit line breaks inside the viewport-safe maximum width',
      currentHandling: 'the adapter measures a single-line title and clamps the outer width without wrapping the text',
      impact: 'ordinary short shortcut tooltips match exactly; unusually long titles are clipped by the existing text path instead of wrapping',
      futureSolution: 'reuse the deterministic wrapped-text layout adapter for tooltip title lines',
    },
    {
      source: sourceLocation(filePath, 'open={open} onOpenChange={onOpenChange}'),
      reason: 'ZCode supports controlled open state, touch activation, focus behavior, and sidebar-specific delayed tooltip providers',
      currentHandling: 'the adapter retains the existing immediate pointer-hover lifecycle',
      impact: 'mouse hover rendering matches the default compact case; focus/touch/control-state and 300ms sidebar delay behavior are not yet identical',
      futureSolution: 'model tooltip open state and provider delay metadata explicitly in the Blood desktop input layer',
    },
    {
      source: sourceLocation(badgePath, 'isAppleKeyboardPlatform'),
      reason: 'ZCode uses platform-specific shortcut presentation: Apple system font/tracking on macOS and medium monospace elsewhere, while Blood currently exposes a regular-weight system monospace slot on Linux',
      currentHandling: 'the adapter uses the Linux monospace badge face and caller-supplied Ctrl-style labels; it does not synthesize medium mono weight or switch labels/glyphs for macOS',
      impact: 'Linux geometry is close and measurements are exact for advance width, but badge stroke weight is lighter than medium and macOS shortcut presentation is not yet platform-adaptive',
      futureSolution: 'add a Blood medium/semibold monospace face or controlled synthetic emboldening, plus platform-aware shortcut label formatting',
    },
    {
      source: sourceLocation(filePath, 'collisionPadding={collisionPadding}'),
      reason: 'Radix collision handling can flip and shift tooltips using full floating-ui middleware',
      currentHandling: 'the adapter uses the simpler vertical above/below fallback shared with the base tooltip primitive',
      impact: 'normal desktop placements match; edge cases near small or constrained windows can differ',
      futureSolution: 'extend Blood overlay placement with side-aware floating collision behavior',
    },
  ];
}

export function generateBloodControlHint(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const filePath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/ControlHintTooltip.tsx')
    : zcodeRoot;
  const badgePath = path.join(rootDir, 'packages/ui/src/ControlShortcutBadge.tsx');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const report = [];
  const outerClasses = findStringLiteral(filePath, 'max-w-[min(28rem,calc(100vw-1rem))]');
  const titleClasses = findStringLiteral(filePath, 'whitespace-pre-line break-words');
  const badgeClasses = findStringLiteral(badgePath, 'bg-tooltip-tag');
  if (!outerClasses) report.push({ source: filePath, reason: 'no-description ControlHintTooltip class literal missing', impact: 'compact control-hint geometry cannot be generated faithfully' });
  if (!badgeClasses) report.push({ source: badgePath, reason: 'ControlShortcutBadge class literal missing', impact: 'shortcut badge geometry cannot be generated faithfully' });
  const outerMapped = mapTailwindClasses(outerClasses);
  const titleMapped = mapTailwindClasses(titleClasses);
  const badgeMapped = mapTailwindClasses(badgeClasses);
  const outerStyle = outerMapped.style;
  const badgeStyle = badgeMapped.style;
  const maxClass = outerClasses.split(/\s+/).find((item) => item.startsWith('max-w-[')) ?? '';
  const maxMatch = maxClass.match(/min\((\d+)rem,calc\(100vw-(\d+)rem\)\)/);
  const fontSize = uiFontSize(stylesPath, 2);
  const badgeFontSize = uiFontSize(stylesPath, 4);
  const spec = {
    paddingX: requiredNumber(outerStyle.padding?.x, 'control hint horizontal padding', report, filePath),
    paddingY: requiredNumber(outerStyle.padding?.y, 'control hint vertical padding', report, filePath),
    kbdRightPadding: requiredNumber(outerStyle.states?.['has-data-[slot=kbd]']?.padding?.right, 'control hint kbd right padding', report, filePath),
    gap: requiredNumber(outerStyle.gap, 'control hint gap', report, filePath),
    maxWidth: requiredNumber(maxMatch ? Number(maxMatch[1]) * 16 : 0, 'control hint max width', report, filePath),
    viewportMargin: requiredNumber(maxMatch ? Number(maxMatch[2]) * 16 : 0, 'control hint viewport margin', report, filePath),
    sideOffset: requiredNumber(numericParameterDefault(filePath, 'ControlHintTooltip', 'sideOffset'), 'control hint side offset', report, filePath),
    fontSize: requiredNumber(fontSize, 'control hint font size', report, stylesPath),
    lineHeight: requiredNumber(fontSize * 1.5, 'control hint line height', report, stylesPath),
    titleFontWeight: requiredNumber(titleMapped.style.fontWeight, 'control hint title font weight', report, filePath),
    badgeHeight: requiredNumber(badgeStyle.height, 'shortcut badge height', report, badgePath),
    badgeRadius: requiredNumber(badgeStyle.borderRadius, 'shortcut badge radius', report, badgePath),
    badgePaddingX: requiredNumber(badgeStyle.padding?.x, 'shortcut badge horizontal padding', report, badgePath),
    badgeFontSize: requiredNumber(badgeFontSize, 'shortcut badge font size', report, stylesPath),
    badgeLineHeight: requiredNumber(badgeFontSize * 1.5, 'shortcut badge line height', report, stylesPath),
    badgeFontWeight: requiredNumber(badgeStyle.fontWeight, 'shortcut badge font weight', report, badgePath),
    badgeUsesMono: findStringLiteral(badgePath, 'font-mono') ? 1 : 0,
  };
  spec.borderBoxHeight = spec.lineHeight + spec.paddingY * 2 + 2.0;
  const themes = loadZCodeThemes(stylesPath).themes;
  const darkBadge = themes.zaiDark?.resolved?.['color-tooltip-tag'];
  const darkBadgeFg = themes.zaiDark?.resolved?.['color-tooltip-tag-foreground'];
  const lightBadge = themes.zaiLight?.resolved?.['color-tooltip-tag'];
  const lightBadgeFg = themes.zaiLight?.resolved?.['color-tooltip-tag-foreground'];
  if (!darkBadge || !darkBadgeFg || !lightBadge || !lightBadgeFg) report.push({ source: stylesPath, reason: 'tooltip-tag theme token missing', impact: 'shortcut badge colors cannot be generated faithfully' });
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode control-hint tooltip source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeControlHintSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_control_hint_spec() -> ZCodeControlHintSpec {
    ZCodeControlHintSpec {}
}

pub fn zcode_control_hint_badge_bg(theme: ui.tokens.Theme) -> ui.Color {
    if theme is .Dark { ${bloodColor(darkBadge)} } else { ${bloodColor(lightBadge)} }
}

pub fn zcode_control_hint_badge_fg(theme: ui.tokens.Theme) -> ui.Color {
    if theme is .Dark { ${bloodColor(darkBadgeFg)} } else { ${bloodColor(lightBadgeFg)} }
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(filePath, badgePath) };
}

export function writeGeneratedControlHint(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodControlHint(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
