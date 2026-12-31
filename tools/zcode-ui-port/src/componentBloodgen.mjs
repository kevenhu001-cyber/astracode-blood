import fs from 'node:fs';

function transparent() {
  return 'ui.Color.srgb(0u8, 0u8, 0u8, 0.0)';
}

function tokenField(token) {
  return token.replaceAll('-', '_');
}

const KNOWN_COLOR_FIELDS = new Set([
  'background', 'sidebar', 'panel', 'card', 'popover', 'input', 'border', 'border_hover', 'foreground',
  'foreground_subtle', 'foreground_subtlest', 'primary', 'primary_foreground', 'secondary', 'hover',
  'selected', 'menu', 'menu_hover', 'tab', 'tab_active', 'surface', 'user_message_bubble', 'destructive',
  'destructive_foreground', 'destructive_surface', 'destructive_surface_foreground', 'warning', 'warning_foreground',
  'success', 'diff_added', 'diff_removed', 'git_modified', 'git_added', 'git_deleted', 'git_renamed', 'git_untracked',
]);

function colorExpr(value, report, context) {
  if (!value) return transparent();
  if (value.token === 'transparent') return transparent();
  const field = tokenField(value.token);
  if (!KNOWN_COLOR_FIELDS.has(field)) {
    report.push({ context, token: value.token, reason: 'color token is not in generated semantic ZCodeTheme; using transparent' });
    return transparent();
  }
  const base = `z.${field}`;
  if (value.alpha == null || value.alpha === 1) return base;
  return `${base}.with_alpha(${Number(value.alpha.toFixed(4))})`;
}

function fontSizeExpr(mapped, fallback = 'z.text_ui_base') {
  const token = mapped?.fontSizeToken;
  if (!token) return fallback;
  const field = token.replaceAll('-', '_');
  if (['text_ui_settings_title', 'text_ui_xl', 'text_ui_lg', 'text_ui_base', 'text_ui_caption', 'text_ui_sm', 'text_ui_xs'].includes(field)) return `z.${field}`;
  return fallback;
}

function mergeStyle(base, override) {
  const out = { ...base };
  for (const [key, value] of Object.entries(override ?? {})) {
    if (key === 'states') {
      out.states = { ...(out.states ?? {}) };
      for (const [state, stateValue] of Object.entries(value ?? {})) out.states[state] = { ...(out.states[state] ?? {}), ...stateValue };
    } else if (value && typeof value === 'object' && !Array.isArray(value) && !('token' in value)) out[key] = { ...(out[key] ?? {}), ...value };
    else out[key] = value;
  }
  return out;
}

function svgState(style) {
  const entries = Object.entries(style.states ?? {}).filter(([item]) => item.includes('_svg'));
  const withWidth = entries.find(([, value]) => typeof value?.width === 'number');
  return withWidth?.[1] ?? entries[0]?.[1] ?? {};
}

function iconSize(style) {
  return svgState(style).width ?? 16;
}

function iconPad(style, side) {
  const key = side === 'left' ? 'has-data-[icon=inline-start]' : 'has-data-[icon=inline-end]';
  return style.states?.[key]?.padding?.[side] ?? style.padding?.[side] ?? style.padding?.x ?? style.padding?.all ?? 0;
}

function specConstructor(style, report, context) {
  const hover = style.states?.hover ?? {};
  return `ZCodeButtonSpec {
            height: ${(style.height ?? 28).toFixed(1)}
            width: ${(style.width ?? 0).toFixed(1)}
            gap: ${(style.gap ?? 0).toFixed(1)}
            pad_x: ${(style.padding?.x ?? style.padding?.all ?? 0).toFixed(1)}
            icon_size: ${iconSize(style).toFixed(1)}
            icon_start_pad_x: ${iconPad(style, 'left').toFixed(1)}
            icon_end_pad_x: ${iconPad(style, 'right').toFixed(1)}
            radius: ${(style.borderRadius ?? 6).toFixed(1)}
            font_size: ${fontSizeExpr(style)}
            bg: ${colorExpr(style.background, report, `${context}.bg`)}
            hover_bg: ${colorExpr(hover.background ?? style.background, report, `${context}.hover_bg`)}
            fg: ${colorExpr(style.color, report, `${context}.fg`)}
            hover_fg: ${colorExpr(hover.color ?? style.color, report, `${context}.hover_fg`)}
            border: ${colorExpr(style.borderColor, report, `${context}.border`)}
            hover_border: ${colorExpr(hover.borderColor ?? style.borderColor, report, `${context}.hover_border`)}
            border_w: ${(style.borderWidth ?? 1).toFixed(1)}
        }`;
}

// Tailwind v4 utility order observed in ZCode's generated stylesheet. Equal-specificity
// radius utilities are cascade-order dependent rather than cva-argument-order dependent.
const RADIUS_CASCADE_POSITION = {
  DEFAULT: 1316,
  '2xl': 1317,
  '3xl': 1319,
  full: 1333,
  lg: 1334,
  md: 1335,
  none: 1336,
  sm: 1337,
  xl: 1338,
  xs: 1339,
};

function radiusUtility(classes) {
  for (const item of classes.split(/\s+/)) {
    const match = item.match(/^rounded(?:-(none|xs|sm|md|lg|xl|2xl|3xl|full))?$/);
    if (match) return match[1] ?? 'DEFAULT';
  }
  return null;
}

function radiusWins(baseClasses, overrideClasses) {
  const base = radiusUtility(baseClasses);
  const override = radiusUtility(overrideClasses);
  if (!base || !override) return true;
  return (RADIUS_CASCADE_POSITION[override] ?? 0) > (RADIUS_CASCADE_POSITION[base] ?? 0);
}

function applySizeLines(sizes, report, baseClasses) {
  const lines = [];
  for (const [name, entry] of Object.entries(sizes)) {
    if (name === 'default') continue;
    const st = entry.mapped.style;
    const assignments = [];
    if (st.height != null) assignments.push(`spec.height = ${st.height.toFixed(1)}`);
    if (st.width != null) assignments.push(`spec.width = ${st.width.toFixed(1)}`);
    if (st.gap != null) assignments.push(`spec.gap = ${st.gap.toFixed(1)}`);
    if (st.padding?.x != null) assignments.push(`spec.pad_x = ${st.padding.x.toFixed(1)}`);
    if (st.padding?.all != null) assignments.push(`spec.pad_x = ${st.padding.all.toFixed(1)}`);
    if (svgState(st).width != null) assignments.push(`spec.icon_size = ${svgState(st).width.toFixed(1)}`);
    if (st.states?.['has-data-[icon=inline-start]']?.padding?.left != null) assignments.push(`spec.icon_start_pad_x = ${st.states['has-data-[icon=inline-start]'].padding.left.toFixed(1)}`);
    if (st.states?.['has-data-[icon=inline-end]']?.padding?.right != null) assignments.push(`spec.icon_end_pad_x = ${st.states['has-data-[icon=inline-end]'].padding.right.toFixed(1)}`);
    if (st.borderRadius != null && radiusWins(baseClasses, entry.raw ?? '')) assignments.push(`spec.radius = ${st.borderRadius.toFixed(1)}`);
    if (st.fontSizeToken) assignments.push(`spec.font_size = ${fontSizeExpr(st)}`);
    if (!assignments.length) report.push({ context: `size.${name}`, reason: 'size variant had no convertible dimensional classes' });
    lines.push(`    if size == "${name}" {\n        ${assignments.join('\n        ')}\n    }`);
  }
  return lines.join('\n');
}

export function generateBloodButton(ir, upstream) {
  const report = [];
  const def = ir.cvaDefinitions.find((x) => x.name === 'buttonVariants');
  if (!def) throw new Error('buttonVariants cva definition not found in IR');
  const variantGroup = def.variants.find((x) => x.group === 'variant');
  const sizeGroup = def.variants.find((x) => x.group === 'size');
  if (!variantGroup || !sizeGroup) throw new Error('buttonVariants missing variant or size group');
  const base = def.baseMapped.style;
  const variants = {};
  for (const [name, entry] of Object.entries(variantGroup.values)) variants[name] = entry;
  const sizes = {};
  for (const [name, entry] of Object.entries(sizeGroup.values)) sizes[name] = entry;
  const order = ['default', 'outline', 'secondary', 'ghost', 'destructive', 'warning', 'link'].filter((x) => variants[x]);
  const branches = [];
  for (const name of order.slice(1)) {
    const style = mergeStyle(mergeStyle(base, variants[name].mapped.style), sizes.default?.mapped.style ?? {});
    branches.push(`if variant == "${name}" {\n        ${specConstructor(style, report, `variant.${name}`)}\n    }`);
  }
  const defaultStyle = mergeStyle(mergeStyle(base, variants.default?.mapped.style ?? {}), sizes.default?.mapped.style ?? {});
  const chain = branches.length ? `${branches.join(' else ')} else {\n        ${specConstructor(defaultStyle, report, 'variant.default')}\n    }` : specConstructor(defaultStyle, report, 'variant.default');
  const source = `// @generated by tools/zcode-ui-port from ZCode button.tsx. Do not edit by hand.
// Source: ${upstream.repository} @ ${upstream.commit}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeButtonSpec {
    pub height: f32 = 28.0
    pub width: f32 = 0.0
    pub gap: f32 = 0.0
    pub pad_x: f32 = 0.0
    pub icon_size: f32 = 16.0
    pub icon_start_pad_x: f32 = 0.0
    pub icon_end_pad_x: f32 = 0.0
    pub radius: f32 = 6.0
    pub font_size: f32 = 14.0
    pub bg: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 0.0)
    pub hover_bg: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 0.0)
    pub fg: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 1.0)
    pub hover_fg: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 1.0)
    pub border: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 0.0)
    pub hover_border: ui.Color = ui.Color.srgb(0u8, 0u8, 0u8, 0.0)
    pub border_w: f32 = 1.0
}

pub fn zcode_button_spec(z: ZCodeTheme, variant: str, size: str) -> ZCodeButtonSpec {
    let spec = ${chain}
${applySizeLines(sizes, report, def.base)}
    spec
}
`;
  return { source, report };
}

export function writeGeneratedButton(irPath, outPath, upstream) {
  const ir = JSON.parse(fs.readFileSync(irPath, 'utf8'));
  const generated = generateBloodButton(ir, upstream);
  fs.mkdirSync(outPath.split('/').slice(0, -1).join('/') || '.', { recursive: true });
  fs.writeFileSync(outPath, generated.source);
  return generated;
}
