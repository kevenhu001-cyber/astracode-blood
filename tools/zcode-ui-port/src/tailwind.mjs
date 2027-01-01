const SPACING_PATTERN = /^([0-9]+(?:\.[0-9]+)?)$/;
const FONT_WEIGHTS = { thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900 };
const RADII = { none: 0, xs: 2, sm: 4, DEFAULT: 4, md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24, full: 9999 };
const MAX_WIDTHS = { xs: 320, sm: 384, md: 448, lg: 512, xl: 576, '2xl': 672, '3xl': 768, '4xl': 896, '5xl': 1024, '6xl': 1152, '7xl': 1280, full: 'full' };
const TEXT_SIZES = { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36 };
const TRACKING_EMS = { tighter: -0.05, tight: -0.025, normal: 0, wide: 0.025, wider: 0.05, widest: 0.1 };

function pxValue(raw) {
  let value = raw;
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1).replaceAll('_', ' ');
  if (value === 'px') return 1;
  if (SPACING_PATTERN.test(value)) return parseFloat(value) * 4;
  const px = value.match(/^([0-9.]+)px$/);
  if (px) return parseFloat(px[1]);
  const rem = value.match(/^([0-9.]+)rem$/);
  if (rem) return parseFloat(rem[1]) * 16;
  return null;
}

function arbitraryValue(cls, prefix) {
  if (!cls.startsWith(`${prefix}-[`)) return undefined;
  const inner = cls.slice(prefix.length + 2, -1);
  return inner.replaceAll('_', ' ');
}

function mergeDeep(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      target[key] = mergeDeep(target[key] && typeof target[key] === 'object' ? target[key] : {}, value);
    } else target[key] = value;
  }
  return target;
}

function assignSize(style, axis, value) {
  if (axis === 'w') style.width = value;
  if (axis === 'h') style.height = value;
  if (axis === 'size') { style.width = value; style.height = value; }
}

function parseSpacingClass(cls, style) {
  const negative = cls.startsWith('-');
  const body = negative ? cls.slice(1) : cls;
  const m = body.match(/^(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap-x|gap-y|gap)-(.+)$/);
  if (!m) return false;
  const [, prop, raw] = m;
  const parsed = pxValue(raw);
  if (parsed == null) return false;
  const value = negative ? -parsed : parsed;
  const put = (target, key, v) => { style[target] ??= {}; style[target][key] = v; };
  if (prop === 'p') style.padding = { all: value };
  if (prop === 'px') { put('padding', 'x', value); }
  if (prop === 'py') { put('padding', 'y', value); }
  if (prop === 'pt') put('padding', 'top', value);
  if (prop === 'pr') put('padding', 'right', value);
  if (prop === 'pb') put('padding', 'bottom', value);
  if (prop === 'pl') put('padding', 'left', value);
  if (prop === 'm') style.margin = { all: value };
  if (prop === 'mx') put('margin', 'x', value);
  if (prop === 'my') put('margin', 'y', value);
  if (prop === 'mt') put('margin', 'top', value);
  if (prop === 'mr') put('margin', 'right', value);
  if (prop === 'mb') put('margin', 'bottom', value);
  if (prop === 'ml') put('margin', 'left', value);
  if (prop === 'gap') style.gap = value;
  if (prop === 'gap-x') style.gapX = value;
  if (prop === 'gap-y') style.gapY = value;
  return true;
}

function parseColorClass(cls, style) {
  const m = cls.match(/^(bg|text|border|fill|stroke|decoration|ring)-(.+)$/);
  if (!m) return false;
  const [, prop, raw] = m;
  if (prop === 'border' && /^[trbl](?:-(?:0|2|4|8))?$/.test(raw)) return false;
  if (/^(transparent|current|inherit)$/.test(raw)) return true;
  if (!/^[a-z]+(?:-[a-z0-9]+)*(?:\/[0-9.]+)?$/.test(raw)) return false;
  const [name, alpha] = raw.split('/');
  const value = { token: name, alpha: alpha == null ? 1 : parseFloat(alpha) / 100 };
  if (prop === 'bg') style.background = value;
  if (prop === 'text') style.color = value;
  if (prop === 'border') style.borderColor = value;
  if (prop === 'fill') style.fill = value;
  if (prop === 'stroke') style.stroke = value;
  if (prop === 'decoration') style.textDecorationColor = value;
  if (prop === 'ring') style.ringColor = value;
  return true;
}

function parseOne(cls) {
  const style = {};
  const unsupported = [];
  const states = [];
  let base = cls;
  for (;;) {
    const idx = base.indexOf(':');
    if (idx <= 0) break;
    states.push(base.slice(0, idx));
    base = base.slice(idx + 1);
  }
  const out = {};
  if (states.length === 0 && base.endsWith('!')) base = base.slice(0, -1);
  let handled = false;
  if (base.startsWith('text-ui-')) {
    const parts = base.slice(5).split('/');
    const key = parts[0];
    out.fontSizeToken = `text-${key}`;
    if (parts[1] === 'relaxed') out.lineHeightEm = 1.625;
    if (parts[1] === 'normal') out.lineHeightEm = 1.5;
    handled = true;
  }
  if (!handled) handled = parseSpacingClass(base, out);
  if (!handled && base.startsWith('space-y-')) {
    const value = pxValue(base.slice(8));
    if (value != null) { out.childGapY = value; handled = true; }
  }
  if (!handled && base.startsWith('space-x-')) {
    const value = pxValue(base.slice(8));
    if (value != null) { out.childGapX = value; handled = true; }
  }
  if (!handled && base.startsWith('grid-cols-[') && base.endsWith(']')) {
    const template = base.slice('grid-cols-['.length, -1).replaceAll('_', ' ');
    const firstFixed = template.match(/^([0-9.]+)px\s/);
    const lastFixed = template.match(/\s([0-9.]+)px$/);
    if (firstFixed) { out.gridFirstColumn = parseFloat(firstFixed[1]); handled = true; }
    if (!handled && lastFixed) { out.gridLastColumn = parseFloat(lastFixed[1]); handled = true; }
  }
  if (!handled && base === 'grid-cols-1') { out.gridColumnCount = 1; handled = true; }
  if (!handled && /^(text-center|text-left|text-right|text-justify|text-start|text-end)$/.test(base)) { out.textAlign = base.slice(5); handled = true; }
  if (!handled && base === 'border-dashed') { out.borderStyle = 'dashed'; handled = true; }
  if (!handled && base === 'border-solid') { out.borderStyle = 'solid'; handled = true; }
  if (!handled) handled = parseColorClass(base, out);
  const size = base.match(/^(w|h|size|min-w|min-h|max-w|max-h)-(.+)$/);
  if (!handled && size) {
    const raw = size[2];
    const normalized = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1).replaceAll('_', ' ') : raw;
    let value = pxValue(raw);
    if (normalized === 'full') value = 'full';
    if (size[1] === 'max-w' && normalized in MAX_WIDTHS) value = MAX_WIDTHS[normalized];
    const minViewport = normalized.match(/^min\((\d+(?:\.\d+)?)vw,(\d+(?:\.\d+)?)rem\)$/u);
    if (minViewport) value = { minViewportFraction: Number(minViewport[1]) / 100, maxPx: Number(minViewport[2]) * 16 };
    const percent = normalized.match(/^([0-9]+(?:\.[0-9]+)?)%$/);
    if (percent && size[1].startsWith('max-')) {
      out[size[1] === 'max-w' ? 'maxWidthPercent' : 'maxHeightPercent'] = Number(percent[1]);
      handled = true;
    }
    if (!handled && value != null) {
      if (size[1].startsWith('min-')) out[size[1] === 'min-w' ? 'minWidth' : 'minHeight'] = value;
      else if (size[1].startsWith('max-')) out[size[1] === 'max-w' ? 'maxWidth' : 'maxHeight'] = value;
      else assignSize(out, size[1], value);
      handled = true;
    }
  }
  if (!handled && base === 'flex') { out.display = 'flex'; handled = true; }
  if (!handled && base === 'inline-flex') { out.display = 'inline-flex'; handled = true; }
  if (!handled && base === 'grid') { out.display = 'grid'; handled = true; }
  if (!handled && base === 'block') { out.display = 'block'; handled = true; }
  if (!handled && base === 'hidden') { out.display = 'none'; handled = true; }
  if (!handled && base === 'flex-col') { out.flexDirection = 'column'; handled = true; }
  if (!handled && base === 'flex-nowrap') { out.flexWrap = 'nowrap'; handled = true; }
  if (!handled && base === 'flex-wrap') { out.flexWrap = 'wrap'; handled = true; }
  if (!handled && base === 'shadow-none') { out.boxShadow = 'none'; handled = true; }
  if (!handled && base === 'flex-row') { out.flexDirection = 'row'; handled = true; }
  if (!handled && base === 'flex-1') { out.flexGrow = 1; handled = true; }
  if (!handled && base === 'shrink-0') { out.flexShrink = 0; handled = true; }
  if (!handled && base === 'grow') { out.flexGrow = 1; handled = true; }
  if (!handled && base.startsWith('items-')) { out.alignItems = base.slice(6); handled = true; }
  if (!handled && base.startsWith('justify-')) { out.justifyContent = base.slice(8); handled = true; }
  if (!handled && base.startsWith('self-')) { out.alignSelf = base.slice(5); handled = true; }
  if (!handled && base.startsWith('rounded')) {
    const part = base === 'rounded' ? 'DEFAULT' : base.slice(8);
    if (part in RADII) { out.borderRadius = RADII[part]; handled = true; }
    if (!handled) {
      const corner = part.match(/^(tr|tl|br|bl|t|r|b|l)-(.+)$/);
      if (corner && corner[2] in RADII) {
        out.borderRadiusCorners ??= {};
        const radius = RADII[corner[2]];
        if (corner[1] === 'tr') out.borderRadiusCorners.topRight = radius;
        if (corner[1] === 'tl') out.borderRadiusCorners.topLeft = radius;
        if (corner[1] === 'br') out.borderRadiusCorners.bottomRight = radius;
        if (corner[1] === 'bl') out.borderRadiusCorners.bottomLeft = radius;
        if (corner[1] === 't') { out.borderRadiusCorners.topLeft = radius; out.borderRadiusCorners.topRight = radius; }
        if (corner[1] === 'r') { out.borderRadiusCorners.topRight = radius; out.borderRadiusCorners.bottomRight = radius; }
        if (corner[1] === 'b') { out.borderRadiusCorners.bottomLeft = radius; out.borderRadiusCorners.bottomRight = radius; }
        if (corner[1] === 'l') { out.borderRadiusCorners.topLeft = radius; out.borderRadiusCorners.bottomLeft = radius; }
        handled = true;
      }
    }
  }
  if (!handled && base.match(/^border(?:-(0|2|4|8))?$/)) {
    out.borderWidth = base.includes('-') ? parseFloat(base.split('-')[1]) : 1;
    handled = true;
  }
  if (!handled && base.match(/^border-\[[0-9.]+px\]$/)) {
    out.borderWidth = parseFloat(base.slice('border-['.length, -3));
    handled = true;
  }
  if (!handled && base.match(/^border-[trbl]-\[[0-9.]+px\]$/)) {
    const direction = base.slice(7, 8);
    out.borderWidth = { ...(typeof out.borderWidth === 'object' ? out.borderWidth : {}), [direction]: parseFloat(base.slice(base.indexOf('[') + 1, -3)) };
    handled = true;
  }
  if (!handled && base.match(/^border-[trbl](?:-(0|2|4|8))?$/)) {
    const parts = base.split('-');
    const width = parts.length > 2 ? parseFloat(parts[2]) : 1;
    out.borderWidth = { ...(typeof out.borderWidth === 'object' ? out.borderWidth : {}), [parts[1][0]]: width };
    handled = true;
  }
  if (!handled && base.startsWith('font-') && FONT_WEIGHTS[base.slice(5)]) {
    out.fontWeight = FONT_WEIGHTS[base.slice(5)]; handled = true;
  }
  if (!handled && base === 'font-mono') { out.fontFamily = 'mono'; handled = true; }
  if (!handled && base === 'font-sans') { out.fontFamily = 'sans'; handled = true; }
  if (!handled && base.startsWith('text-ui-')) {
    const key = base.slice(5).split('/')[0];
    out.fontSizeToken = `text-${key}`; handled = true;
  }
  if (!handled && base.startsWith('tracking-') && TRACKING_EMS[base.slice(9)] != null) {
    out.letterSpacingEm = TRACKING_EMS[base.slice(9)]; handled = true;
  }
  if (!handled && base.startsWith('leading-')) {
    const raw = base.slice(8);
    if (raw === 'none') {
      out.lineHeightMultiplier = 1;
    } else {
      const numeric = Number(raw);
      out.lineHeight = Number.isFinite(numeric) ? numeric * 4 : raw;
    }
    handled = true;
  }
  if (!handled && base === 'whitespace-nowrap') { out.whiteSpace = 'nowrap'; handled = true; }
  if (!handled && base === 'overflow-hidden') { out.overflow = 'hidden'; handled = true; }
  if (!handled && base === 'overflow-y-auto') { out.overflowY = 'auto'; handled = true; }
  if (!handled && base === 'overflow-x-auto') { out.overflowX = 'auto'; handled = true; }
  if (!handled && base === 'truncate') { out.textOverflow = 'ellipsis'; out.overflow = 'hidden'; out.whiteSpace = 'nowrap'; handled = true; }
  if (!handled && base.match(/^line-clamp-[0-9]+$/)) { out.lineClamp = Number(base.slice('line-clamp-'.length)); out.overflow = 'hidden'; handled = true; }
  if (!handled && base === 'transition-colors') { out.transition = { properties: ['color', 'background-color', 'border-color'], durationMs: 150 }; handled = true; }
  if (!handled && base === 'transition-all') { out.transition = { properties: ['all'], durationMs: 150 }; handled = true; }
  if (!handled && base === 'transition-transform') { out.transition = { properties: ['transform'], durationMs: 150 }; handled = true; }
  if (!handled && base.match(/^ring-(?:[0-9]+(?:\.[0-9]+)?)$/)) {
    out.ringWidth = parseFloat(base.slice(5)); handled = true;
  }
  if (!handled && base === 'translate-x-0') { out.translateX = 0; handled = true; }
  if (!handled && base.startsWith('translate-x-[calc(')) {
    const calc = base.slice('translate-x-[calc('.length, -2);
    out.translateX = { calc };
    handled = true;
  }
  if (!handled && /^(?:-)?translate-[xy]-1\/2$/.test(base)) {
    const negative = base.startsWith('-');
    const body = negative ? base.slice(1) : base;
    out[body.startsWith('translate-x') ? 'translateX' : 'translateY'] = { fraction: negative ? -0.5 : 0.5 };
    handled = true;
  }
  if (!handled && /^(left|top|right|bottom)-1\/2$/.test(base)) {
    out[base.split('-')[0]] = { fraction: 0.5 };
    handled = true;
  }
  if (!handled) {
    const negative = base.startsWith('-');
    const body = negative ? base.slice(1) : base;
    const position = body.match(/^(left|top|right|bottom)-(.+)$/);
    const parsed = position ? pxValue(position[2]) : null;
    if (position && parsed != null) {
      out[position[1]] = negative ? -parsed : parsed;
      handled = true;
    }
  }
  if (!handled && base.startsWith('inset-x-')) {
    const value = pxValue(base.slice(8));
    if (value != null) { out.insetX = value; handled = true; }
  }
  if (!handled && base.startsWith('aspect-[') && base.endsWith(']')) {
    const ratio = base.slice(8, -1);
    const parts = ratio.split('/');
    if (parts.length === 2 && Number(parts[0]) > 0 && Number(parts[1]) > 0) {
      out.aspectRatio = Number(parts[0]) / Number(parts[1]);
      handled = true;
    }
  }
  if (!handled && /^text-(xs|sm|base|lg|xl|2xl|3xl|4xl)(?:\/.+)?$/.test(base)) {
    out.fontSize = TEXT_SIZES[base.match(/^text-([^/]+)/)[1]];
    const line = base.match(/\/(.+)$/);
    if (line) out.lineHeight = line[1].replaceAll('[', '').replaceAll(']', '');
    handled = true;
  }
  if (!handled && base.startsWith('text-[length:var(')) {
    const fallback = base.match(/,([0-9.]+)px\)/);
    if (fallback) { out.fontSize = parseFloat(fallback[1]); handled = true; }
  }
  if (!handled && base === 'inline-block') { out.display = 'inline-block'; handled = true; }
  if (!handled && base === 'invisible') { out.visibility = 'hidden'; handled = true; }
  if (!handled && base === 'z-10') { out.zIndex = 10; handled = true; }
  if (!handled && base.startsWith('opacity-')) {
    const value = parseFloat(base.slice(8));
    if (Number.isFinite(value)) { out.opacity = value / 100; handled = true; }
  }
  if (!handled && base === 'select-none') { out.userSelect = 'none'; handled = true; }
  if (!handled && base === 'pointer-events-none') { out.pointerEvents = 'none'; handled = true; }
  if (!handled && base === 'relative') { out.position = 'relative'; handled = true; }
  if (!handled && base === 'absolute') { out.position = 'absolute'; handled = true; }
  if (!handled && base === 'fixed') { out.position = 'fixed'; handled = true; }
  if (!handled && base === 'inset-0') { out.inset = 0; handled = true; }
  if (!handled && base === 'z-50') { out.zIndex = 50; handled = true; }
  if (!handled && base === 'opacity-0') { out.opacity = 0; handled = true; }
  if (!handled && base === 'opacity-50') { out.opacity = 0.5; handled = true; }
  if (!handled && base === 'opacity-100') { out.opacity = 1; handled = true; }
  if (!handled) unsupported.push(base);
  if (!handled) return { style: {}, unsupported: [cls] };
  if (states.length === 0) return { style: out, unsupported };
  return { style: { states: { [states.join(':')]: out } }, unsupported };
}

export function mapTailwindClasses(input) {
  const classes = String(input ?? '').split(/\s+/).filter(Boolean);
  const style = {};
  const unsupported = [];
  const seen = [];
  for (const cls of classes) {
    const mapped = parseOne(cls);
    if (mapped.unsupported.length) unsupported.push(...mapped.unsupported);
    else mergeDeep(style, mapped.style);
    seen.push(cls);
  }
  return { classes: seen, style, unsupported };
}
