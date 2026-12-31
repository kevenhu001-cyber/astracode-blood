import fs from 'node:fs';

const NAMED_COLORS = {
  white: [255, 255, 255, 1],
  black: [0, 0, 0, 1],
  transparent: [0, 0, 0, 0],
};

// Tailwind v4/default palette values needed by ZCode's semantic tokens. ZCode's
// active Zai theme mostly pins exact hex values; these built-ins remain necessary
// for var(--color-neutral-*) and status palettes referenced by the generic themes.
const PALETTE = {
  neutral: {
    50: '#fafafa', 100: '#f5f5f5', 200: '#e5e5e5', 300: '#d4d4d4', 400: '#a3a3a3',
    500: '#737373', 600: '#525252', 700: '#404040', 800: '#262626', 900: '#171717', 950: '#0a0a0a',
  },
  slate: {
    50: '#f8fafc', 100: '#f1f5f9', 200: '#e2e8f0', 300: '#cbd5e1', 400: '#94a3b8',
    500: '#64748b', 600: '#475569', 700: '#334155', 800: '#1e293b', 900: '#0f172a', 950: '#020617',
  },
  sky: {
    50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8',
    500: '#0ea5e9', 600: '#0284c7', 700: '#0369a1', 800: '#075985', 900: '#0c4a6e', 950: '#082f49',
  },
  green: {
    50: '#f0fdf4', 100: '#dcfce7', 200: '#bbf7d0', 300: '#86efac', 400: '#4ade80',
    500: '#22c55e', 600: '#16a34a', 700: '#15803d', 800: '#166534', 900: '#14532d', 950: '#052e16',
  },
  red: {
    50: '#fef2f2', 100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5', 400: '#f87171',
    500: '#ef4444', 600: '#dc2626', 700: '#b91c1c', 800: '#991b1b', 900: '#7f1d1d', 950: '#450a0a',
  },
  yellow: {
    50: '#fefce8', 100: '#fef9c3', 200: '#fef08a', 300: '#fde047', 400: '#facc15',
    500: '#eab308', 600: '#ca8a04', 700: '#a16207', 800: '#854d0e', 900: '#713f12', 950: '#422006',
  },
  blue: {
    50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd', 400: '#60a5fa',
    500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af', 900: '#1e3a8a', 950: '#172554',
  },
  teal: {
    50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4', 400: '#2dd4bf',
    500: '#14b8a6', 600: '#0d9488', 700: '#0f766e', 800: '#115e59', 900: '#134e4a', 950: '#042f2e',
  },
  violet: {
    50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa',
    500: '#8b5cf6', 600: '#7c3aed', 700: '#6d28d9', 800: '#5b21b6', 900: '#4c1d95', 950: '#2e1065',
  },
  fuchsia: {
    50: '#fdf4ff', 100: '#fae8ff', 200: '#f5d0fe', 300: '#f0abfc', 400: '#e879f9',
    500: '#d946ef', 600: '#c026d3', 700: '#a21caf', 800: '#86198f', 900: '#701a75', 950: '#4a044e',
  },
  cyan: {
    50: '#ecfeff', 100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9', 400: '#22d3ee',
    500: '#06b6d4', 600: '#0891b2', 700: '#0e7490', 800: '#155e75', 900: '#164e63', 950: '#083344',
  },
  amber: {
    50: '#fffbeb', 100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24',
    500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e', 900: '#78350f', 950: '#451a03',
  },
  rose: {
    50: '#fff1f2', 100: '#ffe4e6', 200: '#fecdd3', 300: '#fda4af', 400: '#fb7185',
    500: '#f43f5e', 600: '#e11d48', 700: '#be123c', 800: '#9f1239', 900: '#881337', 950: '#4c0519',
  },
  indigo: {
    50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc', 400: '#818cf8',
    500: '#6366f1', 600: '#4f46e5', 700: '#4338ca', 800: '#3730a3', 900: '#312e81', 950: '#1e1b4b',
  },
};

for (const [family, values] of Object.entries(PALETTE)) {
  for (const [step, hex] of Object.entries(values)) NAMED_COLORS[`${family}-${step}`] = parseHexColor(hex);
}

export function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '');
}

export function extractBlock(css, selector) {
  const at = css.indexOf(selector);
  if (at < 0) return null;
  const open = css.indexOf('{', at);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return null;
}

export function parseCustomProperties(block) {
  const out = {};
  const re = /--([A-Za-z0-9-]+)\s*:\s*([^;]+);/g;
  let match;
  while ((match = re.exec(block))) out[match[1]] = match[2].trim().replace(/\s+/g, ' ');
  return out;
}

export function parseHexColor(value) {
  const hex = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    return [...hex.slice(1)].map((c) => parseInt(c + c, 16)).concat(1);
  }
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 1];
  if (/^#[0-9a-fA-F]{8}$/.test(hex)) return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), parseInt(hex.slice(7, 9), 16) / 255];
  return null;
}

function splitTopLevel(input, delimiter = ',') {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const c = input[i];
    if (c === '(') depth += 1;
    else if (c === ')') depth -= 1;
    else if (c === delimiter && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(input.slice(start).trim());
  return parts;
}

function srgbToLinear(c) {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(x) {
  const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

function srgbToOklab([r, g, b, a]) {
  const lr = srgbToLinear(r); const lg = srgbToLinear(g); const lb = srgbToLinear(b);
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
  const l3 = Math.cbrt(l); const m3 = Math.cbrt(m); const s3 = Math.cbrt(s);
  return [
    0.2104542553 * l3 + 0.793617785 * m3 - 0.0040720468 * s3,
    1.9779984951 * l3 - 2.428592205 * m3 + 0.4505937099 * s3,
    0.0259040371 * l3 + 0.7827717662 * m3 - 0.808675766 * s3,
    a,
  ];
}

function oklabToSrgb([L, A, B, alpha]) {
  const l3 = L + 0.3963377774 * A + 0.2158037573 * B;
  const m3 = L - 0.1055613458 * A - 0.0638541729 * B;
  const s3 = L - 0.0894841775 * A - 1.291485548 * B;
  const l = l3 ** 3; const m = m3 ** 3; const s = s3 ** 3;
  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb), alpha];
}


function parseOklchFunction(value) {
  const m = value.match(/^oklch\((.*)\)$/i);
  if (!m) return null;
  const slash = splitTopLevel(m[1], '/');
  const parts = slash[0].trim().split(/\s+/).filter(Boolean);
  if (parts.length < 3) return null;
  const lightness = parts[0].endsWith('%') ? parseFloat(parts[0]) / 100 : parseFloat(parts[0]);
  const chroma = parts[1].endsWith('%') ? parseFloat(parts[1]) * 0.004 : parseFloat(parts[1]);
  const hue = parseFloat(parts[2]) * Math.PI / 180;
  if (![lightness, chroma, hue].every(Number.isFinite)) return null;
  const alpha = slash.length > 1 ? parseAlpha(slash[1]) : 1;
  return oklabToSrgb([lightness, chroma * Math.cos(hue), chroma * Math.sin(hue), alpha]);
}

function parseRgbFunction(value) {
  const m = value.match(/^rgba?\((.*)\)$/i);
  if (!m) return null;
  const inner = m[1].trim();
  const slash = splitTopLevel(inner, '/');
  const channels = splitTopLevel(slash[0], ',').length > 1 ? splitTopLevel(slash[0], ',') : slash[0].split(/\s+/).filter(Boolean);
  if (channels.length < 3) return null;
  const channel = (x) => x.endsWith('%') ? Math.round(parseFloat(x) * 2.55) : Math.round(parseFloat(x));
  let alpha = 1;
  if (slash.length > 1) alpha = parseAlpha(slash[1]);
  else if (channels.length > 3) alpha = parseAlpha(channels[3]);
  return [channel(channels[0]), channel(channels[1]), channel(channels[2]), alpha];
}

function parseAlpha(value) {
  const x = value.trim();
  if (x.endsWith('%')) return Math.max(0, Math.min(1, parseFloat(x) / 100));
  return Math.max(0, Math.min(1, parseFloat(x)));
}

function parseColorLiteral(value, vars, resolving, unsupported) {
  const input = value.trim().toLowerCase();
  if (NAMED_COLORS[input]) return [...NAMED_COLORS[input]];
  const hex = parseHexColor(input);
  if (hex) return hex;
  const rgb = parseRgbFunction(value);
  if (rgb) return rgb;
  const oklch = parseOklchFunction(value);
  if (oklch) return oklch;
  const vm = input.match(/^var\((--[a-z0-9-]+)\)$/);
  if (vm) return resolveColorVar(vm[1].replace(/^--/, ''), vars, resolving, unsupported);
  return null;
}

function resolveColorVar(name, vars, resolving = new Set(), unsupported = []) {
  if (resolving.has(name)) {
    unsupported.push({ token: name, reason: 'cyclic var() reference' });
    return null;
  }
  if (!(name in vars)) {
    if (name === 'color-white') return [255, 255, 255, 1];
    if (name === 'color-black') return [0, 0, 0, 1];
    const builtin = name.match(/^color-([a-z]+)-(\d+)$/);
    if (builtin && PALETTE[builtin[1]]?.[builtin[2]]) return parseHexColor(PALETTE[builtin[1]][builtin[2]]);
    return null;
  }
  resolving.add(name);
  const parsed = evaluateColor(vars[name], vars, resolving, unsupported);
  resolving.delete(name);
  return parsed;
}

function parseColorComponent(part, vars, resolving, unsupported) {
  const pieces = part.trim().split(/\s+/);
  let percent = null;
  let colorText = part;
  const last = pieces[pieces.length - 1];
  if (last?.endsWith('%')) {
    percent = parseFloat(last);
    colorText = pieces.slice(0, -1).join(' ');
  }
  const color = parseColorLiteral(colorText, vars, resolving, unsupported);
  return color ? { color, weight: percent == null ? null : percent / 100 } : null;
}

export function evaluateColor(raw, vars, resolving = new Set(), unsupported = []) {
  const value = raw.trim();
  const direct = parseColorLiteral(value, vars, resolving, unsupported);
  if (direct) return direct;
  const cm = value.match(/^color-mix\((.*)\)$/i);
  if (!cm) {
    unsupported.push({ token: value, reason: 'unsupported color syntax' });
    return null;
  }
  const parts = splitTopLevel(cm[1]);
  if (parts.length !== 3 || !/^in\s+(srgb|oklab)$/i.test(parts[0])) {
    unsupported.push({ token: value, reason: 'unsupported color-mix form' });
    return null;
  }
  const a = parseColorComponent(parts[1], vars, resolving, unsupported);
  const b = parseColorComponent(parts[2], vars, resolving, unsupported);
  if (!a || !b) {
    unsupported.push({ token: value, reason: 'unresolved color-mix component' });
    return null;
  }
  if (a.weight == null && b.weight == null) {
    a.weight = 0.5;
    b.weight = 0.5;
  } else if (a.weight == null) {
    a.weight = Math.max(0, 1 - b.weight);
  } else if (b.weight == null) {
    b.weight = Math.max(0, 1 - a.weight);
  }
  // CSS Color treats `transparent` in color-mix as the other color's channels with
  // alpha zero, not as opaque black with alpha zero. Without this, subtle text and
  // translucent surfaces become far too dark when rendered natively.
  const aTransparent = parts[1].trim().toLowerCase().startsWith('transparent');
  const bTransparent = parts[2].trim().toLowerCase().startsWith('transparent');
  if (aTransparent && !bTransparent) a.color = [b.color[0], b.color[1], b.color[2], 0];
  if (bTransparent && !aTransparent) b.color = [a.color[0], a.color[1], a.color[2], 0];
  const total = a.weight + b.weight;
  const wa = total === 0 ? 0 : a.weight / total;
  const wb = total === 0 ? 0 : b.weight / total;
  const space = parts[0].toLowerCase().includes('oklab') ? 'oklab' : 'srgb';
  let mixed;
  if (space === 'oklab') {
    const aa = srgbToOklab(a.color); const bb = srgbToOklab(b.color);
    mixed = oklabToSrgb([
      aa[0] * wa + bb[0] * wb,
      aa[1] * wa + bb[1] * wb,
      aa[2] * wa + bb[2] * wb,
      aa[3] * wa + bb[3] * wb,
    ]);
  } else {
    mixed = [
      Math.round(a.color[0] * wa + b.color[0] * wb),
      Math.round(a.color[1] * wa + b.color[1] * wb),
      Math.round(a.color[2] * wa + b.color[2] * wb),
      a.color[3] * wa + b.color[3] * wb,
    ];
  }
  return mixed;
}

function mergeVars(base, override) {
  return { ...base, ...override };
}

export function extractZCodeThemes(cssText) {
  const css = stripCssComments(cssText);
  const themeBlock = extractBlock(css, '@theme') ?? '';
  const base = parseCustomProperties(themeBlock);
  const selectors = {
    defaultLight: '@theme',
    defaultDark: '.dark',
    zaiLight: '.theme-zai-light',
    zaiDark: '.theme-zai-dark',
  };
  const themes = {};
  const unsupported = [];
  for (const [name, selector] of Object.entries(selectors)) {
    const override = selector === '@theme' ? {} : parseCustomProperties(extractBlock(css, selector) ?? '');
    const vars = mergeVars(base, override);
    const resolved = {};
    const raw = {};
    for (const [key, value] of Object.entries(vars)) {
      raw[key] = value;
      if (key.startsWith('color-')) {
        const color = evaluateColor(value, vars, new Set(), unsupported);
        if (color) resolved[key] = color;
      } else {
        resolved[key] = value;
      }
    }
    themes[name] = { raw, resolved };
  }
  return { themes, unsupported };
}

export function loadZCodeThemes(stylesPath) {
  return extractZCodeThemes(fs.readFileSync(stylesPath, 'utf8'));
}

export function colorToCss([r, g, b, a]) {
  if (a >= 0.999) return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(4))})`;
}
