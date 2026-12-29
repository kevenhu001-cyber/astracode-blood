import fs from 'node:fs';

function num(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`invalid numeric value ${value}`);
  return n.toFixed(4).replace(/0+$/u, '').replace(/\.$/u, '.0');
}

function findElement(node, predicate) {
  if (!node) return null;
  if (node.type === 'element' && predicate(node)) return node;
  for (const child of node.children ?? []) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

function prop(node, name) {
  return node?.props?.find((x) => x.name === name)?.value;
}

function tokenizePath(d) {
  return String(d).match(/[AaCcHhLlMmQqSsTtVvZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/gu) ?? [];
}

export function parseSvgPath(d, report = [], context = 'svg-path') {
  const tokens = tokenizePath(d);
  const segments = [];
  let i = 0;
  let command = null;
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  const number = () => {
    if (i >= tokens.length || /[A-Za-z]/u.test(tokens[i])) throw new Error(`${context}: expected number at token ${i}`);
    return Number(tokens[i++]);
  };
  while (i < tokens.length) {
    if (/[A-Za-z]/u.test(tokens[i])) command = tokens[i++];
    if (!command) throw new Error(`${context}: path does not start with a command`);
    const rel = command === command.toLowerCase();
    const cmd = command.toUpperCase();
    if (rel) {
      report.push({ context, command, reason: 'relative SVG path commands are not yet lowered to absolute coordinates' });
      break;
    }
    if (!['M', 'L', 'H', 'V', 'C', 'Z'].includes(cmd)) {
      report.push({ context, command, reason: 'unsupported SVG path command' });
      while (i < tokens.length && !/[A-Za-z]/u.test(tokens[i])) i += 1;
      continue;
    }
    if (cmd === 'Z') {
      if (x !== startX || y !== startY) segments.push({ type: 'line', x0: x, y0: y, x1: startX, y1: startY });
      x = startX;
      y = startY;
      command = null;
      continue;
    }
    if (cmd === 'M') {
      x = number();
      y = number();
      startX = x;
      startY = y;
      command = 'L';
      continue;
    }
    if (cmd === 'L') {
      const x1 = number();
      const y1 = number();
      segments.push({ type: 'line', x0: x, y0: y, x1, y1 });
      x = x1;
      y = y1;
      continue;
    }
    if (cmd === 'H') {
      const x1 = number();
      segments.push({ type: 'line', x0: x, y0: y, x1, y1: y });
      x = x1;
      continue;
    }
    if (cmd === 'V') {
      const y1 = number();
      segments.push({ type: 'line', x0: x, y0: y, x1: x, y1 });
      y = y1;
      continue;
    }
    if (cmd === 'C') {
      const c1x = number();
      const c1y = number();
      const c2x = number();
      const c2y = number();
      const x1 = number();
      const y1 = number();
      segments.push({ type: 'cubic', x0: x, y0: y, c1x, c1y, c2x, c2y, x1, y1 });
      x = x1;
      y = y1;
    }
  }
  return segments;
}


function hexChannel(hex, offset) {
  return parseInt(hex.slice(offset, offset + 2), 16);
}

function gradientAt(t, stops) {
  const clamped = Math.max(0, Math.min(1, t));
  let left = stops[0];
  let right = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i += 1) {
    if (clamped >= stops[i].offset && clamped <= stops[i + 1].offset) {
      left = stops[i];
      right = stops[i + 1];
      break;
    }
  }
  const span = right.offset - left.offset;
  const local = span <= 0 ? 0 : (clamped - left.offset) / span;
  const mix = (a, b) => a + (b - a) * local;
  return {
    r: Math.round(mix(left.r, right.r)),
    g: Math.round(mix(left.g, right.g)),
    b: Math.round(mix(left.b, right.b)),
    a: mix(left.a, right.a),
  };
}

function parseSvgGradientStops(svgText, gradientId) {
  const match = svgText.match(new RegExp(`<linearGradient[^>]*id="${gradientId}"[^>]*>([\\s\\S]*?)</linearGradient>`));
  if (!match) return null;
  const stops = [];
  for (const stop of match[1].matchAll(/<stop([^>]*)\/>/gu)) {
    const attrs = stop[1];
    const offset = attrs.match(/offset="([^"]+)"/u)?.[1] ?? '0';
    const color = attrs.match(/stop-color="#([0-9a-fA-F]{6})"/u)?.[1];
    const alpha = attrs.match(/stop-opacity="([^"]+)"/u)?.[1] ?? '1';
    if (!color) continue;
    stops.push({ offset: Number(offset), r: hexChannel(color, 0), g: hexChannel(color, 2), b: hexChannel(color, 4), a: Number(alpha) });
  }
  return stops.length >= 2 ? stops : null;
}

function bloodInk(color) {
  return `ui.Color.srgb(${color.r}u8, ${color.g}u8, ${color.b}u8, ${num(color.a)})`;
}

function pt(x, y) {
  return `zcode_empty_logo_pt(${num(x)}, ${num(y)}, scale)`;
}

export function generateBloodDraftEmptyState(ir, upstream) {
  const report = [];
  const component = ir.components.find((x) => x.name === 'ConversationDraftEmptyState');
  const logoComponent = ir.components.find((x) => x.name === 'ZCodeEmptyStateLogo');
  if (!component || !logoComponent) throw new Error('ConversationDraftEmptyState or ZCodeEmptyStateLogo missing from IR');
  const root = component.root.tailwind?.style ?? {};
  const logoWrap = component.root.children?.find((x) => x.tag === 'div');
  const greetingNode = component.root.children?.find((x) => x.tag === 'p');
  const logoStyle = logoWrap?.tailwind?.style ?? {};
  const greetingStyle = greetingNode?.tailwind?.style ?? {};
  const svg = findElement(logoComponent.root, (x) => x.tag === 'svg');
  const path = findElement(logoComponent.root, (x) => x.tag === 'path');
  const width = Number(prop(svg, 'width') ?? 400);
  const height = Number(prop(svg, 'height') ?? 320);
  const d = prop(path, 'd');
  if (!d) throw new Error('ZCode empty-state logo path missing');
  const segments = parseSvgPath(d, report, 'ConversationDraftEmptyState.logo');
  let darkGradient = [
    { offset: 0, r: 68, g: 68, b: 68, a: 0.6 },
    { offset: 0.5, r: 42, g: 42, b: 42, a: 0.3 },
    { offset: 1, r: 26, g: 26, b: 26, a: 0.1 },
  ];
  const assetPath = upstream.localCheckout ? `${upstream.localCheckout}/packages/ui/src/assets/Z.svg` : null;
  if (assetPath && fs.existsSync(assetPath)) {
    const assetText = fs.readFileSync(assetPath, 'utf8');
    darkGradient = parseSvgGradientStops(assetText, 'paint1_linear_5488_3806') ?? darkGradient;
  } else {
    report.push({ context: 'ConversationDraftEmptyState.logo.dark', reason: 'Z.svg asset was not readable; using recorded gradient fallback' });
  }
  const darkImg = findElement(logoComponent.root, (x) => x.tag === 'img');
  if (darkImg) report.push({ context: 'ConversationDraftEmptyState.logo.dark', reason: 'dark theme gradient stroke is ported as segmented native canvas strokes; Gaussian blur and mask/filter compositing remain approximated' });
  for (const cls of svg?.tailwind?.unsupported ?? []) {
    report.push({ context: 'ConversationDraftEmptyState.logo', className: cls, reason: 'SVG opacity/mask treatment not yet represented in Blood canvas' });
  }
  const constants = ir.constDeclarations ?? {};
  const lines = [];
  for (const segment of segments) {
    if (segment.type === 'line') {
      lines.push(`    c.line(${pt(segment.x0, segment.y0)}, ${pt(segment.x1, segment.y1)}, st)`);
    } else {
      lines.push(`    c.cubic_bezier(${pt(segment.x0, segment.y0)}, ${pt(segment.c1x, segment.c1y)}, ${pt(segment.c2x, segment.c2y)}, ${pt(segment.x1, segment.y1)}, st)`);
    }
  }
  const darkLines = [];
  segments.forEach((segment, index) => {
    const yValues = segment.type === 'line'
      ? [segment.y0, segment.y1]
      : [segment.y0, segment.c1y, segment.c2y, segment.y1];
    const midY = yValues.reduce((a, b) => a + b, 0) / yValues.length;
    const ink = bloodInk(gradientAt(midY / height, darkGradient));
    const name = `dark_st${index}`;
    darkLines.push(`    let ${name} = ui.canvas.StrokeStyle { width: scale, ink: ${ink}, caps: 0u32 }`);
    if (segment.type === 'line') {
      darkLines.push(`    c.line(${pt(segment.x0, segment.y0)}, ${pt(segment.x1, segment.y1)}, ${name})`);
    } else {
      darkLines.push(`    c.cubic_bezier(${pt(segment.x0, segment.y0)}, ${pt(segment.c1x, segment.c1y)}, ${pt(segment.c2x, segment.c2y)}, ${pt(segment.x1, segment.y1)}, ${name})`);
    }
  });
  const source = `// @generated by tools/zcode-ui-port from ZCode ConversationDraftEmptyState.tsx. Do not edit by hand.
// Source: ${upstream.repository} @ ${upstream.commit}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeDraftEmptyStateSpec {
    pub max_width: f32 = ${num(root.maxWidth ?? 672)}
    pub gap: f32 = ${num(root.gap ?? 24)}
    pub margin_bottom: f32 = ${num(root.margin?.bottom ?? 40)}
    pub small_margin_bottom: f32 = ${num(root.states?.sm?.margin?.bottom ?? 32)}
    pub logo_aspect: f32 = ${num(logoStyle.aspectRatio ?? width / height)}
    pub logo_viewport_fraction: f32 = ${num(logoStyle.width?.minViewportFraction ?? 0.72)}
    pub logo_max_width: f32 = ${num(logoStyle.width?.maxPx ?? width)}
    pub logo_source_width: f32 = ${num(width)}
    pub logo_source_height: f32 = ${num(height)}
    pub logo_center_x_fraction: f32 = ${num(logoStyle.left?.fraction ?? 0.5)}
    pub logo_center_y_fraction: f32 = ${num(logoStyle.top?.fraction ?? 0.5)}
    pub logo_margin_top: f32 = ${num(logoStyle.margin?.top ?? -40)}
    pub greeting_min_font: f32 = ${num(constants.GREETING_MIN_FONT_SIZE_PX ?? 20)}
    pub greeting_max_font: f32 = ${num(constants.GREETING_MAX_FONT_SIZE_PX ?? 30)}
    pub greeting_line_height: f32 = 1.2
    pub greeting_padding_x: f32 = ${num(greetingStyle.padding?.x ?? 16)}
}

pub fn zcode_draft_empty_state_spec() -> ZCodeDraftEmptyStateSpec { ZCodeDraftEmptyStateSpec {} }

fn zcode_empty_logo_pt(x: f32, y: f32, scale: f32) -> ui.canvas.Pt { ui.canvas.Pt.new(x * scale, y * scale) }

pub fn zcode_empty_logo_stroke(mut c: ui.canvas.Ctx, scale: f32, ink: ui.Color) {
    let st = ui.canvas.StrokeStyle { width: scale, ink, caps: 0u32 }
${lines.join('\n')}
}

pub fn zcode_empty_logo_stroke_dark(mut c: ui.canvas.Ctx, scale: f32) {
${darkLines.join('\n')}
}
`;
  return { source, report };
}

export function writeGeneratedDraftEmptyState(irPath, outPath, upstream) {
  const ir = JSON.parse(fs.readFileSync(irPath, 'utf8'));
  const generated = generateBloodDraftEmptyState(ir, upstream);
  fs.mkdirSync(outPath.split('/').slice(0, -1).join('/') || '.', { recursive: true });
  fs.writeFileSync(outPath, generated.source);
  return generated;
}
