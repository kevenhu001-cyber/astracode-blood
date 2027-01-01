import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}

function numericConstants(filePath, names, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const values = {};
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const name = node.name.text;
      if (names.includes(name)) {
        if (ts.isNumericLiteral(node.initializer)) values[name] = Number(node.initializer.text);
        else report.push({ source: filePath, reason: `required numeric constant is not a numeric literal: ${name}`, impact: 'side pane full-view geometry cannot be generated faithfully' });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const name of names) {
    if (typeof values[name] !== 'number') report.push({ source: filePath, reason: `required numeric constant missing: ${name}`, impact: 'side pane full-view geometry cannot be generated faithfully' });
  }
  return values;
}

function stringConstants(filePath, names, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const values = {};
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const name = node.name.text;
      if (names.includes(name) && ts.isStringLiteral(node.initializer)) values[name] = node.initializer.text;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return values;
}

function objectLiteralStringConstant(filePath, objectName, property, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let found = '';
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === objectName && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      for (const prop of node.initializer.properties) {
        if (ts.isPropertyAssignment(prop) && prop.name.getText(source) === property && ts.isStringLiteral(prop.initializer)) found = prop.initializer.text;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!found) report.push({ source: filePath, reason: `required object string constant missing: ${objectName}.${property}`, impact: 'side pane full-view state semantics cannot be generated faithfully' });
  return found;
}

function classLiterals(filePath, needle, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const visit = (node) => {
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text.includes(needle)) out.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (out.length === 0) report.push({ source: filePath, reason: `required class literal missing: ${needle}`, impact: 'side pane full-view component geometry cannot be generated faithfully' });
  return out;
}


function jsxClassText(filePath, tagName, needle, report) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let found = '';
  const stringsIn = (node, out) => {
    if (!node) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) out.push(node.text);
    ts.forEachChild(node, (child) => stringsIn(child, out));
  };
  const inspectOpening = (opening) => {
    if (found || opening.tagName.getText(source) !== tagName) return;
    for (const prop of opening.attributes.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== 'className' || !prop.initializer) continue;
      const parts = [];
      stringsIn(prop.initializer, parts);
      const joined = parts.join(' ');
      if (joined.includes(needle)) found = joined;
    }
  };
  const visit = (node) => {
    if (ts.isJsxElement(node)) inspectOpening(node.openingElement);
    if (ts.isJsxSelfClosingElement(node)) inspectOpening(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!found) report.push({ source: filePath, reason: `required JSX class missing: ${tagName} containing ${needle}`, impact: 'side pane full-view component geometry cannot be generated faithfully' });
  return found;
}

function canonicalClasses(classes) {
  return classes.replace(/(^|\s)!([A-Za-z][\w-]*)/g, (_all, prefix, name) => `${prefix}${name}`);
}

function cssEaseOutControlPoints(easing, report, source, label) {
  const cssEasingControlPoints = {
    'ease-out': [0, 0, 0.2, 1],
  };
  const points = cssEasingControlPoints[easing];
  if (points) return points;
  report.push({ source, reason: `${label} easing keyword has no extracted cubic-bezier control points: ${easing}`, impact: `${label} timing cannot be generated faithfully` });
  return [0, 0, 0, 0];
}

function cssKeywordControlPoints(keyword) {
  const points = {
    ease: [0.25, 0.1, 0.25, 1],
    'ease-out': [0, 0, 0.2, 1],
  };
  return points[keyword] ?? null;
}

function floatingCrossingKeyframe(hostPath, report) {
  const text = fs.readFileSync(hostPath, 'utf8');
  const source = ts.createSourceFile(hostPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const result = { scaleStart: 0, scaleEnd: 0, opacityStart: 0, opacityEnd: 0, durationMs: 0, easing: '', easeX1: 0, easeY1: 0, easeX2: 0, easeY2: 0 };
  const objectProp = (object, name) => {
    for (const prop of object.properties) {
      if (ts.isPropertyAssignment(prop) && prop.name.getText(source) === name) return prop.initializer;
    }
    return null;
  };
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'animate' && node.arguments.length >= 2) {
      const frames = node.arguments[0];
      const options = node.arguments[1];
      if (ts.isArrayLiteralExpression(frames) && frames.elements.length >= 2 && ts.isObjectLiteralExpression(frames.elements[0]) && ts.isObjectLiteralExpression(frames.elements[1]) && ts.isObjectLiteralExpression(options)) {
        const first = frames.elements[0];
        const second = frames.elements[1];
        const transform = objectProp(first, 'transform');
        const opacityStart = objectProp(first, 'opacity');
        const opacityEnd = objectProp(second, 'opacity');
        const transformEnd = objectProp(second, 'transform');
        const duration = objectProp(options, 'duration');
        const easing = objectProp(options, 'easing');
        const scaleMatch = transform && ts.isStringLiteral(transform) ? transform.text.match(/^scale\((\d+(?:\.\d+)?)\)$/) : null;
        if (scaleMatch && opacityStart && ts.isNumericLiteral(opacityStart) && opacityEnd && ts.isNumericLiteral(opacityEnd) && duration && ts.isNumericLiteral(duration) && easing && ts.isStringLiteral(easing)) {
          result.scaleStart = Number(scaleMatch[1]);
          result.opacityStart = Number(opacityStart.text);
          result.opacityEnd = Number(opacityEnd.text);
          result.durationMs = Number(duration.text);
          result.easing = easing.text;
          const scaleEndMatch = transformEnd && ts.isStringLiteral(transformEnd) ? transformEnd.text.match(/^scale\((\d+(?:\.\d+)?)\)$/) : null;
          if (scaleEndMatch) result.scaleEnd = Number(scaleEndMatch[1]);
          if (!scaleEndMatch) report.push({ source: hostPath, reason: 'floating crossing keyframe no longer ends at a literal scale()', impact: 'crossing transform end state cannot be generated faithfully' });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!(result.scaleStart > 0) || !(result.scaleEnd > 0) || result.opacityStart !== 0 || result.opacityEnd !== 1 || !(result.durationMs > 0) || result.easing !== 'ease-out') {
    report.push({ source: hostPath, reason: 'floating crossing opacity/scale keyframes are missing or no longer match upstream', impact: 'minimized crossing transform cannot be generated faithfully' });
  }
  [result.easeX1, result.easeY1, result.easeX2, result.easeY2] = cssEaseOutControlPoints(result.easing, report, hostPath, 'crossing transform');
  return result;
}

function floatingTransformOriginContract(modelPath, report) {
  const text = fs.readFileSync(modelPath, 'utf8');
  const start = text.indexOf('export function resolveFloatingTransformOrigin');
  const end = start >= 0 ? text.indexOf('\n}', start) : -1;
  const body = start >= 0 && end > start ? text.slice(start, end) : '';
  const markers = [
    'anchor.includes("left")',
    'anchor.includes("right")',
    'anchor.startsWith("top")',
    'anchor.startsWith("bottom")',
  ];
  const missing = markers.filter((marker) => !body.includes(marker));
  if (missing.length > 0 || !body.includes('return `${x} ${y}`')) {
    report.push({ source: modelPath, reason: 'floating transform-origin anchor resolution no longer matches upstream left/right/center and top/bottom/center contract', impact: 'crossing scale origin cannot be adapted faithfully' });
  }
  return { xLeftRightCenterContract: missing.length === 0, templateReturn: body.includes('return `${x} ${y}`') };
}

function readLocaleString(localePath, key, report) {
  const text = fs.readFileSync(localePath, 'utf8');
  const pattern = new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}":\\s*"((?:[^"\\\\]|\\\\.)*)"`);
  const match = text.match(pattern);
  if (!match) {
    report.push({ source: localePath, reason: `locale string missing: ${key}`, impact: 'generated full-view copy cannot be faithful' });
    return '';
  }
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    report.push({ source: localePath, reason: `locale string is not valid escaped JSON: ${key}`, impact: 'generated full-view copy cannot be faithful' });
    return '';
  }
}

function cvaVariant(parsed, name, group, value, report, source) {
  const classes = parsed.cvaDefinitions.find((item) => item.name === name)?.variants?.find((item) => item.group === group)?.values?.[value] ?? '';
  if (!classes) report.push({ source, reason: `required cva variant missing: ${name}.${group}.${value}`, impact: 'full-view toggle geometry cannot be generated faithfully' });
  return classes;
}

function extractIconPaths(iconPath, report) {
  const text = fs.readFileSync(iconPath, 'utf8');
  const source = ts.createSourceFile(iconPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const result = {};
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isCallExpression(node.initializer)) {
      const iconName = node.name.text;
      if (iconName !== 'PanelFullViewEnter' && iconName !== 'PanelFullViewExit') return;
      const paths = [];
      const scan = (child) => {
        if (ts.isArrayLiteralExpression(child)) {
          const first = child.elements[0];
          if (first && ts.isStringLiteral(first) && first.text === 'path') {
            const second = child.elements[1];
            if (second && ts.isObjectLiteralExpression(second)) {
              for (const prop of second.properties) {
                if (ts.isPropertyAssignment(prop) && prop.name.getText(source) === 'd' && ts.isStringLiteral(prop.initializer)) paths.push(prop.initializer.text);
              }
            }
          }
        }
        ts.forEachChild(child, scan);
      };
      scan(node.initializer);
      result[iconName] = paths;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const name of ['PanelFullViewEnter', 'PanelFullViewExit']) {
    if ((result[name] ?? []).length !== 2) report.push({ source: iconPath, reason: `expected exactly two vector paths for ${name}`, impact: 'full-view toggle icon cannot be generated faithfully' });
  }
  return result;
}


const SIDE_PANE_LUCIDE_IMPORTS = [
  ['ChevronDownIcon', 'chevron-down', 'lucide_chevron_down'],
  ['ChevronUpIcon', 'chevron-up', 'lucide_chevron_up'],
  ['GripVerticalIcon', 'grip-vertical', 'lucide_grip_vertical'],
  ['LoaderCircle', 'loader-circle', 'lucide_loader_circle'],
  ['Maximize2Icon', 'maximize-2', 'lucide_maximize_2'],
  ['MessageCircleIcon', 'message-circle', 'lucide_message_circle'],
  ['MinusIcon', 'minus', 'lucide_minus'],
  ['XIcon', 'x', 'lucide_x'],
];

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
    report.push({ source: modulePath, reason: 'Lucide __iconNode array missing', impact: 'floating composer icon vectors cannot be extracted faithfully' });
    return [];
  }
  const nodes = [];
  for (const element of initializer.elements) {
    if (!ts.isArrayLiteralExpression(element) || element.elements.length < 2) {
      report.push({ source: modulePath, reason: 'unsupported Lucide __iconNode element shape', impact: 'a floating composer icon vector element cannot be extracted faithfully' });
      continue;
    }
    const tagNode = element.elements[0];
    const attrsNode = element.elements[1];
    if (!ts.isStringLiteral(tagNode) || !ts.isObjectLiteralExpression(attrsNode)) {
      report.push({ source: modulePath, reason: 'unsupported Lucide __iconNode tag or attribute object', impact: 'a floating composer icon vector element cannot be extracted faithfully' });
      continue;
    }
    const attrs = {};
    for (const prop of attrsNode.properties) {
      if (!ts.isPropertyAssignment(prop)) {
        report.push({ source: modulePath, reason: 'unsupported Lucide vector attribute property kind', impact: 'a floating composer icon vector attribute cannot be extracted faithfully' });
        continue;
      }
      const name = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : prop.name.getText(source);
      if (name === 'key') continue;
      if (ts.isStringLiteral(prop.initializer) || ts.isNumericLiteral(prop.initializer)) attrs[name] = prop.initializer.text;
      else report.push({ source: modulePath, reason: `unsupported Lucide vector attribute value for ${name}`, impact: 'a floating composer icon vector attribute cannot be extracted faithfully' });
    }
    nodes.push({ tag: tagNode.text, attrs });
  }
  if (nodes.length === 0) report.push({ source: modulePath, reason: 'Lucide __iconNode array contained no vector nodes', impact: 'floating composer icon vectors cannot be extracted faithfully' });
  return nodes;
}

function xmlEscape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

function svgAttributeName(name) {
  if (name === 'viewBox') return name;
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function lucideSvgFromNodes(nodes, defaults) {
  const body = nodes.map((node) => {
    const attrs = Object.entries(node.attrs).map(([name, value]) => ` ${name}="${xmlEscape(value)}"`).join('');
    return `<${node.tag}${attrs}/>`;
  }).join('');
  const attrs = Object.entries(defaults.attrs).map(([name, value]) => ` ${name}="${xmlEscape(value)}"`).join('');
  return `<!-- @license lucide-react - ISC; extracted from pinned ZCode node_modules -->
<svg${attrs}>${body}</svg>
`;
}

function lucideImportsFromSource(hostPath) {
  const text = fs.readFileSync(hostPath, 'utf8');
  const source = ts.createSourceFile(hostPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const imports = new Set();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== 'lucide-react') continue;
    const named = statement.importClause?.namedBindings;
    if (!named || !ts.isNamedImports(named)) continue;
    for (const element of named.elements) imports.add(element.name.text);
  }
  return imports;
}

function lucideDefaultAttributes(zcodeRoot, report) {
  const modulePath = path.join(zcodeRoot, 'node_modules/lucide-react/dist/esm/defaultAttributes.mjs');
  const text = fs.readFileSync(modulePath, 'utf8');
  const source = ts.createSourceFile(modulePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const result = { attrs: {}, width: 0, strokeWidth: 0 };
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'defaultAttributes' && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
      for (const prop of node.initializer.properties) {
        if (!ts.isPropertyAssignment(prop)) continue;
        const name = prop.name.getText(source);
        if (ts.isStringLiteral(prop.initializer) || ts.isNumericLiteral(prop.initializer)) result.attrs[svgAttributeName(name)] = prop.initializer.text;
        if ((name === 'width' || name === 'strokeWidth') && ts.isNumericLiteral(prop.initializer)) result[name] = Number(prop.initializer.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!(result.width > 0) || !(result.strokeWidth > 0) || !result.attrs.viewBox) report.push({ source: modulePath, reason: 'Lucide default width/strokeWidth/viewBox attributes missing', impact: 'floating composer SVG assets and loader vector metrics cannot be generated faithfully' });
  return result;
}


function parseLoaderCircleArc(d, report, source) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.\d+|\.\d+|\d+)(?:e[+-]?\d+)?/gi) ?? [];
  const unsupported = (reason) => {
    report.push({ source, reason, impact: 'floating running loader arc geometry cannot be generated faithfully' });
    return { radius: 0, centerX: 0, centerY: 0, startRad: 0, spanRad: 0 };
  };
  if (tokens.length !== 11 || tokens[0] !== 'M' || tokens[3] !== 'a') return unsupported(`unsupported loader-circle path commands: ${d}`);
  const nums = [tokens[1], tokens[2], tokens[4], tokens[5], tokens[6], tokens[7], tokens[8], tokens[9], tokens[10]].map(Number);
  if (nums.some((value) => !Number.isFinite(value))) return unsupported(`unsupported loader-circle path numbers: ${d}`);
  const [sx, sy, rx, ry, xRotation, largeArc, sweep, dx, dy] = nums;
  if (!(rx > 0) || rx !== ry || xRotation !== 0 || largeArc !== 1 || sweep !== 1) return unsupported(`unsupported loader-circle elliptical arc parameters: ${d}`);
  const ex = sx + dx;
  const ey = sy + dy;
  const chord = Math.hypot(ex - sx, ey - sy);
  if (!(chord > 0) || chord > rx * 2 + 0.01) return unsupported(`unsupported loader-circle arc chord: ${d}`);
  const mx = (sx + ex) / 2;
  const my = (sy + ey) / 2;
  const ux = (ex - sx) / chord;
  const uy = (ey - sy) / chord;
  const h = Math.sqrt(Math.max(0, rx * rx - (chord / 2) ** 2));
  const candidates = [
    { x: mx - uy * h, y: my + ux * h },
    { x: mx + uy * h, y: my - ux * h },
  ];
  const tau = Math.PI * 2;
  const measured = candidates.map((center) => {
    const start = Math.atan2(sy - center.y, sx - center.x);
    const end = Math.atan2(ey - center.y, ex - center.x);
    let span = (end - start) % tau;
    if (span < 0) span += tau;
    const radiusError = Math.max(Math.abs(Math.hypot(sx - center.x, sy - center.y) - rx), Math.abs(Math.hypot(ex - center.x, ey - center.y) - rx));
    return { center, start, span, large: span > Math.PI, radiusError };
  }).filter((candidate) => candidate.radiusError < 0.01);
  const matching = measured.filter((candidate) => candidate.large === (largeArc === 1));
  if (matching.length !== 1) return unsupported(`ambiguous loader-circle arc center: ${d}`);
  const chosen = matching[0];
  return { radius: rx, centerX: chosen.center.x, centerY: chosen.center.y, startRad: chosen.start, spanRad: chosen.span };
}

function loaderCircleMetrics(zcodeRoot, report) {
  const defaults = lucideDefaultAttributes(zcodeRoot, report);
  const modulePath = path.join(zcodeRoot, 'node_modules/lucide-react/dist/esm/icons/loader-circle.mjs');
  const nodes = fs.existsSync(modulePath) ? parseLucideIconModule(modulePath, report) : [];
  const d = nodes.find((node) => node.tag === 'path')?.attrs?.d ?? '';
  const arc = parseLoaderCircleArc(d, report, modulePath);
  const radius = arc.radius;
  const themePath = path.join(zcodeRoot, 'node_modules/tailwindcss/theme.css');
  const themeText = fs.existsSync(themePath) ? fs.readFileSync(themePath, 'utf8') : '';
  const spinSeconds = Number((themeText.match(/--animate-spin:\s*spin\s+(\d+(?:\.\d+)?)s\s+linear\s+infinite/) ?? [])[1] ?? 0);
  if (!(spinSeconds > 0)) report.push({ source: themePath, reason: 'Tailwind animate-spin duration missing', impact: 'floating running loader motion cannot be generated faithfully' });
  return { viewBox: defaults.width, strokeWidth: defaults.strokeWidth, radius, centerX: arc.centerX, centerY: arc.centerY, startRad: arc.startRad, spanRad: arc.spanRad, spinMs: spinSeconds * 1000 };
}

function extractSidePaneLucideIcons(zcodeRoot, hostPath, outDir, report) {
  const hostImports = lucideImportsFromSource(hostPath);
  const defaults = lucideDefaultAttributes(zcodeRoot, report);
  const extracted = {};
  fs.mkdirSync(outDir, { recursive: true });
  for (const [component, moduleName, stem] of SIDE_PANE_LUCIDE_IMPORTS) {
    if (!hostImports.has(component)) {
      report.push({ source: hostPath, reason: `ConversationHost no longer imports ${component} from lucide-react`, impact: 'floating composer icon extraction no longer follows upstream source' });
      continue;
    }
    const modulePath = path.join(zcodeRoot, 'node_modules/lucide-react/dist/esm/icons', `${moduleName}.mjs`);
    if (!fs.existsSync(modulePath)) {
      report.push({ source: modulePath, reason: 'pinned lucide-react icon module missing', impact: 'floating composer icon vectors cannot be extracted faithfully' });
      continue;
    }
    const nodes = parseLucideIconModule(modulePath, report);
    const svg = lucideSvgFromNodes(nodes, defaults);
    const outPath = path.join(outDir, `${moduleName}.svg`);
    fs.writeFileSync(outPath, svg);
    extracted[stem] = { component, moduleName, nodes, svgBytes: Buffer.byteLength(svg) };
  }
  return extracted;
}

function parseSimpleIconPath(d, report, source) {
  const match = d.match(/^M(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)H(\d+(?:\.\d+)?)V(\d+(?:\.\d+)?)$/);
  if (!match) {
    report.push({ source, reason: `unsupported icon path geometry: ${d}`, impact: 'full-view toggle icon cannot be generated faithfully' });
    return [0, 0, 0, 0];
  }
  return match.slice(1).map(Number);
}

function bloodString(value) {
  return JSON.stringify(value);
}

function adapterBoundaries(modelPath, hostPath, panelPath, dropdownPath) {
  return [
    {
      source: sourceLocation(hostPath, 'reportFloatingStatus'),
      reason: 'the upstream floating composer is a multi-state surface with answer bubbles, blocking-interaction restore, running-duration placeholder semantics, and exact focus-within/no-remount behavior',
      currentHandling: 'the Blood adaptation implements real collapsed/expanded/minimized states, focus drawer, drag/menu interactions, running spinner, transcript reuse, per-owner answer bubbles, blocking-interaction restore, and a running-duration placeholder; source-extracted focusout relatedTarget containment is approximated with immediate internal grip/menu ownership cancellation and a one-millisecond native focus-settling window, while exact DOM event.relatedTarget delivery, ConversationTimeline turn keys/duration source, and no-remount behavior remain explicit boundaries',
      impact: 'core floating-window interactions and answer surfacing are real and measured, but exact upstream status reporting fidelity is not yet 1:1',
      futureSolution: 'extract ConversationTimeline turn reporting and ConversationHost status reducers into the generator, connect them to Astracode core run state, and expose native focus-transition related-target metadata in pkg/ui',
    },
    {
      source: sourceLocation(panelPath, 'data-side-pane-content-slot'),
      reason: 'upstream keeps one SessionPane instance alive and projects it between docked, full-width conversation, and floating hosts without remounting',
      currentHandling: 'Blood state is centralized so draft text and session data survive, but the composer/conversation visual subtree is re-parented and may lose focus/scroll-local state',
      impact: 'business data is real, while exact no-remount DOM continuity cannot be claimed',
      futureSolution: 'add a stable host/projection primitive to pkg/ui or keep a fixed keyed native conversation subtree across layout modes',
    },
    {
      source: sourceLocation(dropdownPath, "[&_svg:not([class*='size-'])]:size-4"),
      reason: 'the upstream dropdown renders SVG icons as resolution-independent browser vectors at 16px',
      currentHandling: 'the Blood adaptation uses source-extracted Lucide vector assets through the existing pkg/ui bitmap image pipeline; thin horizontal strokes can alias when the 48px asset is minified to 16px',
      impact: 'icon geometry and provenance are real, but very thin strokes are not yet bit-identical to browser vector rasterization',
      futureSolution: 'add mipmapped or size-specific image upload generation, or a native vector path primitive, and use it for extracted Lucide icons',
    },
    {
      source: sourceLocation(dropdownPath, '!shadow-md'),
      reason: 'the upstream dropdown uses the two-layer Tailwind shadow-md definition with negative spread values',
      currentHandling: 'the Blood adaptation extracts the shadow contract into generated metrics and applies the dominant first layer natively; pkg/ui has no spread or per-node multi-shadow primitive yet',
      impact: 'menu elevation is close but not bit-identical at the outermost shadow edge',
      futureSolution: 'extend pkg/ui shadow painting with spread and multiple shadow layers, then consume both extracted layers directly',
    },
    {
      source: sourceLocation(hostPath, 'DropdownMenuContent'),
      reason: 'the upstream grip uses Radix DropdownMenu semantics with keyboard highlight/typeahead, collision-aware positioning, focus management, and animated menu content',
      currentHandling: 'the Blood adaptation extracts the shared dropdown, host width, trigger size/inset, side offset, Radix avoidCollisions/collisionPadding, and shift-before-flip contracts into generated metrics; it implements real wrap/home/end/typeahead keyboard highlighting, native content/item focus movement, extracted entrance and closing exit motion, immediate non-modal outside dismissal, horizontal shift clamping, top/bottom flip, and best-fit constrained-viewport placement; complete Unicode typeahead, collision-boundary/scroll-area behavior, and multi-item scroll buttons remain open',
      impact: 'visible menu geometry, primary keyboard/mouse/focus operation, and the collision cases reachable from this two-item floating grip menu are real and measured; full generic Radix menu behavior cannot yet be claimed',
      futureSolution: 'port the remaining Radix Unicode typeahead, collision-boundary, scroll-area, and reusable scroll-button state machine',
    },
    {
      source: sourceLocation(modelPath, 'resolveNearestFloatingAnchor'),
      reason: 'upstream animates drag snap and minimize/restore transitions',
      currentHandling: 'Blood implements real drag tracking, clamping, seven-point nearest-anchor snapping, persistent global anchor preference, and independent wall-clock cubic-bezier left/top/width/height transition state machines for expand/collapse, answer-click expansion, drag-release snap, focus, composer-line, permission, and viewport retargeting using the source-extracted CSS ease-out control points; each property keeps its own start time, duration, reversing start, and shortening factor, so unchanged properties continue while interrupted properties retarget independently; geometry snaps while dragging and across minimized crossings, while the source-extracted opacity 0 / scale 0.92 to opacity 1 / scale 1 minimized-crossing transform uses the extracted crossing curve',
      impact: 'positions, persistence, measured explicit/focus/permission/viewport geometry timing, mixed partial retargeting, independent per-property reverse shortening, crossing geometry snapping, and crossing scale/fade timing/curve are real; exact keyed no-remount host projection remains an explicit boundary',
      futureSolution: 'connect the per-property CSS transition state machines to an exact keyed no-remount host projection',
    },
  ];
}

export function generateBloodSidePaneFullView(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(zcodeRoot, '../../..');
  const modelPath = path.join(rootDir, 'packages/ui/src/side-pane-full-view/model.ts');
  const memoryPath = path.join(rootDir, 'packages/ui/src/lib/taskSidePaneMemory.ts');
  const tabPath = path.join(rootDir, 'packages/ui/src/side-pane-full-view/ConversationTab.tsx');
  const togglePath = path.join(rootDir, 'packages/ui/src/side-pane-full-view/ToggleButton.tsx');
  const panelPath = path.join(rootDir, 'packages/ui/src/app-shell/AnimatedSidePanePanel.tsx');
  const hostPath = path.join(rootDir, 'packages/ui/src/side-pane-full-view/ConversationHost.tsx');
  const anchorPreferencePath = path.join(rootDir, 'packages/ui/src/side-pane-full-view/anchorPreference.ts');
  const promptEditorPath = path.join(rootDir, 'packages/ui/src/prompt-editor/ChatPromptEditor.tsx');
  const iconsPath = path.join(rootDir, 'packages/ui/src/components/icons/windowIcons.ts');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const dropdownPath = path.join(rootDir, 'packages/ui/src/components/ui/dropdown-menu.tsx');
  const popperPath = path.join(rootDir, 'node_modules/@radix-ui/react-popper/dist/index.mjs');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];

  const numeric = numericConstants(modelPath, [
    'FLOATING_MARGIN_PX',
    'FLOATING_WIDTH_PX',
    'FLOATING_EXPANDED_MAX_HEIGHT_PX',
    'FLOATING_MINIMIZED_SIZE_PX',
    'FLOATING_DRAG_CLICK_THRESHOLD_PX',
  ], report);
  const memoryNumeric = numericConstants(memoryPath, [
    'TASK_SIDE_PANE_MEMORY_MAX_ENTRIES',
  ], report);
  const hostNumeric = numericConstants(hostPath, [
    'FLOATING_HEADER_HEIGHT_PX',
    'DRAWER_TUCK_UNDER_COMPOSER_PX',
  ], report);
  const enterSurface = objectLiteralStringConstant(modelPath, 'SIDE_PANE_FULL_VIEW_ENTER_STATE', 'surface', report);
  const enterFloating = objectLiteralStringConstant(modelPath, 'SIDE_PANE_FULL_VIEW_ENTER_STATE', 'floating', report);
  const anchor = stringConstants(modelPath, ['DEFAULT_FLOATING_ANCHOR'], report).DEFAULT_FLOATING_ANCHOR ?? '';
  const anchorPreferenceKey = stringConstants(anchorPreferencePath, ['FLOATING_ANCHOR_STORAGE_KEY'], report).FLOATING_ANCHOR_STORAGE_KEY ?? '';

  const tabClass = canonicalClasses(jsxClassText(tabPath, 'div', 'max-w-60', report));
  const tabMapped = mapTailwindClasses(tabClass);
  const tabTitleClass = jsxClassText(tabPath, 'span', 'mask-image', report);
  if (!tabClass.includes('h-7')) report.push({ source: tabPath, reason: 'conversation tab no longer uses upstream h-7 geometry', impact: 'tab height cannot be generated faithfully' });
  const tabBarClass = canonicalClasses(jsxClassText(panelPath, 'TabsList', '!h-12', report));
  const tabBarMapped = mapTailwindClasses(tabBarClass);
  if (!tabBarClass.includes('h-12') && !tabBarClass.includes('!h-12')) report.push({ source: panelPath, reason: 'side pane tab strip no longer uses upstream h-12 geometry', impact: 'tab strip height cannot be generated faithfully' });

  const buttonParsed = parseTsxFile(buttonPath);
  const defaultButton = mapTailwindClasses(cvaVariant(buttonParsed, 'buttonVariants', 'size', 'default', report, buttonPath)).style;
  const iconButton = mapTailwindClasses(cvaVariant(buttonParsed, 'buttonVariants', 'size', 'icon-md', report, buttonPath)).style;
  const smallIconButton = mapTailwindClasses(cvaVariant(buttonParsed, 'buttonVariants', 'size', 'icon-sm', report, buttonPath)).style;
  const toggleText = fs.readFileSync(togglePath, 'utf8');
  if (!toggleText.includes('active ? "default" : "icon-md"')) report.push({ source: togglePath, reason: 'toggle no longer switches between upstream default and icon-md sizes', impact: 'toggle active/inactive geometry cannot be verified' });

  const floatingShellClass = canonicalClasses(jsxClassText(promptEditorPath, 'div', 'shadow-(--shadow-composer-soft)', report));
  const floatingShellMapped = mapTailwindClasses(floatingShellClass);
  const floatingEditorClass = canonicalClasses(jsxClassText(promptEditorPath, 'div', 'contenteditable', report));
  const floatingEditorMapped = mapTailwindClasses(floatingEditorClass);
  if (!floatingShellClass.includes('flex-row') || !floatingShellClass.includes('p-2')) report.push({ source: promptEditorPath, reason: 'inline composer shell no longer uses upstream flex-row p-2 geometry', impact: 'floating composer inline geometry cannot be verified' });
  if (!floatingEditorClass.includes('py-1')) report.push({ source: promptEditorPath, reason: 'inline composer editor no longer uses upstream py-1 geometry', impact: 'floating composer editor geometry cannot be verified' });

  const hostSource = fs.readFileSync(hostPath, 'utf8');
  const focusWithinRelatedTarget = /event\.relatedTarget/.test(hostSource) && /currentTarget\.contains\(next\)/.test(hostSource) ? 1 : 0;
  if (!focusWithinRelatedTarget) report.push({ source: hostPath, reason: 'floating host no longer uses upstream focusout relatedTarget containment semantics', impact: 'focus drawer ownership cannot be generated faithfully' });
  const hostFloatingClass = canonicalClasses(jsxClassText(hostPath, 'div', 'transition-[left,top,width,height]', report));
  const floatingHeaderClass = canonicalClasses(jsxClassText(hostPath, 'div', 'flex h-10', report));
  const floatingHeaderMapped = mapTailwindClasses(floatingHeaderClass);
  const floatingMotionMs = Number((hostFloatingClass.match(/duration-(\d+(?:\.\d+)?)/) ?? [])[1] ?? 0);
  if (!(floatingMotionMs > 0) || !hostFloatingClass.includes('ease-out')) report.push({ source: hostPath, reason: 'floating host no longer exposes upstream duration/ease-out geometry transition classes', impact: 'floating motion timing cannot be generated faithfully' });
  const geometryEaseName = hostFloatingClass.includes('ease-out') ? 'ease-out' : '';
  const [geometryEaseX1, geometryEaseY1, geometryEaseX2, geometryEaseY2] = cssEaseOutControlPoints(geometryEaseName, report, hostPath, 'floating geometry');

  const crossingKeyframe = floatingCrossingKeyframe(hostPath, report);
  if (crossingKeyframe.durationMs !== floatingMotionMs) report.push({ source: hostPath, reason: 'floating crossing keyframe duration differs from host geometry duration', impact: 'crossing transform timing cannot be generated faithfully' });
  const transformOriginContract = floatingTransformOriginContract(modelPath, report);
  const loaderMetrics = loaderCircleMetrics(zcodeRoot, report);

  const answerBubbleClass = canonicalClasses(jsxClassText(hostPath, 'button', 'block w-full', report));
  const answerBubbleMapped = mapTailwindClasses(answerBubbleClass);
  const answerTextClass = canonicalClasses(jsxClassText(hostPath, 'span', 'line-clamp-2', report));
  const answerTextMapped = mapTailwindClasses(answerTextClass);
  const answerCloseClass = canonicalClasses(jsxClassText(hostPath, 'Button', '-top-2', report));
  const answerCloseMapped = mapTailwindClasses(answerCloseClass);
  const answerCloseIconClass = canonicalClasses(jsxClassText(hostPath, 'XIcon', 'size-3', report));
  const answerCloseIconMapped = mapTailwindClasses(answerCloseIconClass);
  const menuContentBaseClass = canonicalClasses(classLiterals(dropdownPath, 'min-w-32', report)[0] ?? '');
  const menuContentBaseMapped = mapTailwindClasses(menuContentBaseClass);
  const menuItemClass = canonicalClasses(classLiterals(dropdownPath, 'data-[highlighted]:bg-menu-hover', report)[0] ?? '');
  const menuItemMapped = mapTailwindClasses(menuItemClass);
  const menuContentHostClass = canonicalClasses(jsxClassText(hostPath, 'DropdownMenuContent', 'w-52', report));
  const menuContentHostMapped = mapTailwindClasses(menuContentHostClass);
  const menuSideOffset = (() => {
    const text = fs.readFileSync(dropdownPath, 'utf8');
    const match = text.match(/sideOffset\s*=\s*(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : 0;
  })();
  if (!(menuSideOffset > 0)) report.push({ source: dropdownPath, reason: 'DropdownMenuContent default sideOffset missing', impact: 'floating menu position cannot be generated faithfully' });
  const popperExists = fs.existsSync(popperPath);
  const popperText = popperExists ? fs.readFileSync(popperPath, 'utf8') : '';
  if (!popperExists) report.push({ source: popperPath, reason: 'pinned Radix Popper dependency artifact is missing', impact: 'floating menu collision behavior cannot be extracted reproducibly' });
  const popperAvoidCollisions = /avoidCollisions\s*=\s*true/.test(popperText) ? 1 : 0;
  const popperCollisionPadding = Number((popperText.match(/collisionPaddingProp\s*=\s*(\d+(?:\.\d+)?)/) ?? [])[1] ?? -1);
  const popperShiftIndex = popperText.indexOf('avoidCollisions && shift({');
  const popperFlipIndex = popperText.indexOf('avoidCollisions && flip({');
  if (!popperAvoidCollisions) report.push({ source: popperPath, reason: 'Radix Popper avoidCollisions default is no longer true', impact: 'floating menu collision behavior cannot be generated faithfully' });
  if (popperCollisionPadding < 0) report.push({ source: popperPath, reason: 'Radix Popper collisionPadding default missing', impact: 'floating menu collision padding cannot be generated faithfully' });
  if (!(popperShiftIndex >= 0 && popperFlipIndex > popperShiftIndex)) report.push({ source: popperPath, reason: 'Radix Popper shift-before-flip middleware order changed', impact: 'floating menu constrained-viewport behavior cannot be generated faithfully' });
  const animateCssPath = path.join(rootDir, 'node_modules/tw-animate-css/dist/tw-animate.css');
  const animateCss = fs.existsSync(animateCssPath) ? fs.readFileSync(animateCssPath, 'utf8') : '';
  const animateInMatch = animateCss.match(/--animate-in:\s*enter[^;]*var\(--tw-ease,([a-z-]+)\)/);
  const menuEaseKeyword = animateInMatch?.[1] ?? '';
  const menuEasePoints = cssKeywordControlPoints(menuEaseKeyword);
  if (!menuEasePoints) report.push({ source: animateCssPath, reason: `unsupported tw-animate enter easing keyword: ${menuEaseKeyword}`, impact: 'floating menu entrance timing cannot be generated faithfully' });
  const animateOutMatch = animateCss.match(/--animate-out:\s*exit[^;]*var\(--tw-ease,([a-z-]+)\)/);
  const menuExitEaseKeyword = animateOutMatch?.[1] ?? '';
  const menuExitEasePoints = cssKeywordControlPoints(menuExitEaseKeyword);
  if (!menuExitEasePoints) report.push({ source: animateCssPath, reason: `unsupported tw-animate exit easing keyword: ${menuExitEaseKeyword}`, impact: 'floating menu exit timing cannot be generated faithfully' });
  const menuSlideMatch = menuContentBaseClass.match(/data-\[side=top\]:slide-in-from-bottom-(\d+(?:\.\d+)?)/);
  const menuZoomMatch = menuContentBaseClass.match(/zoom-in-(\d+(?:\.\d+)?)/);
  const menuFadeMatch = menuContentBaseClass.match(/fade-in-(\d+(?:\.\d+)?)/);
  if (!menuSlideMatch || !menuZoomMatch || !menuFadeMatch) report.push({ source: dropdownPath, reason: 'dropdown entrance slide/zoom/fade class contract missing', impact: 'floating menu entrance animation cannot be generated faithfully' });
  const menuExitZoomMatch = menuContentBaseClass.match(/data-closed:zoom-out-(\d+(?:\.\d+)?)/);
  const menuExitFadeMatch = menuContentBaseClass.match(/data-closed:fade-out-(\d+(?:\.\d+)?)/);
  const menuExitOverflowHidden = menuContentBaseClass.includes('data-[state=closed]:overflow-hidden');
  if (!menuExitZoomMatch || !menuExitFadeMatch || !menuExitOverflowHidden) report.push({ source: dropdownPath, reason: 'dropdown exit zoom/fade/overflow class contract missing', impact: 'floating menu exit animation cannot be generated faithfully' });
  const tailwindThemePath = path.join(rootDir, 'node_modules/tailwindcss/theme.css');
  const tailwindTheme = fs.existsSync(tailwindThemePath) ? fs.readFileSync(tailwindThemePath, 'utf8') : '';
  const shadowMdMatch = tailwindTheme.match(/--shadow-md:\s*0\s+([0-9.]+)px\s+([0-9.]+)px\s+(-?[0-9.]+)px\s+rgb\(0\s+0\s+0\s*\/\s*([0-9.]+)\)/);
  if (!shadowMdMatch) report.push({ source: tailwindThemePath, reason: 'Tailwind shadow-md first-layer contract missing', impact: 'floating menu elevation cannot be generated faithfully' });
  const preflightPath = path.join(rootDir, 'node_modules/tailwindcss/preflight.css');
  const preflightText = fs.existsSync(preflightPath) ? fs.readFileSync(preflightPath, 'utf8') : '';
  const preflightLineHeight = Number((preflightText.match(/line-height:\s*([0-9.]+)/) ?? [])[1] ?? 0);
  if (!(preflightLineHeight > 0)) report.push({ source: preflightPath, reason: 'Tailwind preflight global line-height missing', impact: 'answer bubble text line height cannot be generated faithfully' });
  const modelText = fs.readFileSync(modelPath, 'utf8');
  for (const marker of ['replace(/```[\\s\\S]*?(```|$)/g', 'replace(/\\[([^\\]]*)\\]\\([^)]*\\)/g']) {
    if (!modelText.includes(marker)) report.push({ source: modelPath, reason: `floating answer markdown reducer marker missing: ${marker}`, impact: 'answer bubble text reduction cannot be verified as upstream-derived' });
  }
  if (!modelText.includes('resolveFloatingAnswerPreview')) report.push({ source: modelPath, reason: 'resolveFloatingAnswerPreview missing', impact: 'answer bubble text reduction cannot be generated faithfully' });

  const icons = extractIconPaths(iconsPath, report);
  const enterA = parseSimpleIconPath(icons.PanelFullViewEnter?.[0] ?? '', report, iconsPath);
  const enterB = parseSimpleIconPath(icons.PanelFullViewEnter?.[1] ?? '', report, iconsPath);
  const exitA = parseSimpleIconPath(icons.PanelFullViewExit?.[0] ?? '', report, iconsPath);
  const exitB = parseSimpleIconPath(icons.PanelFullViewExit?.[1] ?? '', report, iconsPath);

  const spec = {
    tab_bar_height: 48,
    tab_height: 28,
    tab_max_width: typeof tabMapped.style.maxWidth === 'number' ? tabMapped.style.maxWidth : 0,
    tab_gap: typeof tabMapped.style.gap === 'number' ? tabMapped.style.gap : 0,
    tab_pad_left: typeof tabMapped.style.padding?.x === 'number' ? tabMapped.style.padding.x : 0,
    tab_pad_right: typeof tabMapped.style.padding?.right === 'number' ? tabMapped.style.padding.right : 0,
    tab_radius: 8,
    tab_font: 14,
    tab_icon_size: 16,
    tab_title_mask_width: Number((tabTitleClass.match(/100%_-_(\d+(?:\.\d+)?)px/) ?? [])[1] ?? 0),
    floating_margin: numeric.FLOATING_MARGIN_PX ?? 0,
    floating_width: numeric.FLOATING_WIDTH_PX ?? 0,
    floating_expanded_max_height: numeric.FLOATING_EXPANDED_MAX_HEIGHT_PX ?? 0,
    floating_minimized_size: numeric.FLOATING_MINIMIZED_SIZE_PX ?? 0,
    floating_drag_threshold: numeric.FLOATING_DRAG_CLICK_THRESHOLD_PX ?? 0,
    floating_motion_ms: floatingMotionMs,
    floating_geometry_ease_x1: geometryEaseX1,
    floating_geometry_ease_y1: geometryEaseY1,
    floating_geometry_ease_x2: geometryEaseX2,
    floating_geometry_ease_y2: geometryEaseY2,
    floating_cross_scale_start: crossingKeyframe.scaleStart,
    floating_cross_scale_end: crossingKeyframe.scaleEnd,
    floating_cross_opacity_start: crossingKeyframe.opacityStart,
    floating_cross_opacity_end: crossingKeyframe.opacityEnd,
    floating_cross_ease_x1: crossingKeyframe.easeX1,
    floating_cross_ease_y1: crossingKeyframe.easeY1,
    floating_cross_ease_x2: crossingKeyframe.easeX2,
    floating_cross_ease_y2: crossingKeyframe.easeY2,
    floating_loader_viewbox_size: loaderMetrics.viewBox,
    floating_loader_radius: loaderMetrics.radius,
    floating_loader_stroke_width: loaderMetrics.strokeWidth,
    floating_loader_spin_ms: loaderMetrics.spinMs,
    floating_loader_center_x: loaderMetrics.centerX,
    floating_loader_center_y: loaderMetrics.centerY,
    floating_loader_start_rad: loaderMetrics.startRad,
    floating_loader_span_rad: loaderMetrics.spanRad,
    memory_max_entries: memoryNumeric.TASK_SIDE_PANE_MEMORY_MAX_ENTRIES ?? 0,
    floating_header_height: hostNumeric.FLOATING_HEADER_HEIGHT_PX ?? 0,
    floating_drawer_tuck_height: hostNumeric.DRAWER_TUCK_UNDER_COMPOSER_PX ?? 0,
    toggle_default_height: typeof defaultButton.height === 'number' ? defaultButton.height : 0,
    toggle_default_gap: typeof defaultButton.gap === 'number' ? defaultButton.gap : 0,
    toggle_default_pad_x: typeof defaultButton.padding?.x === 'number' ? defaultButton.padding.x : 0,
    toggle_icon_size: typeof iconButton.width === 'number' ? iconButton.width : 0,
    toggle_icon_radius: typeof iconButton.borderRadius === 'number' ? iconButton.borderRadius : 0,
    toggle_glyph_size: 16,
    floating_shell_padding: typeof floatingShellMapped.style.padding?.all === 'number' ? floatingShellMapped.style.padding.all : 0,
    floating_shell_gap: typeof floatingShellMapped.style.gap === 'number' ? floatingShellMapped.style.gap : 0,
    floating_shell_radius: typeof floatingShellMapped.style.borderRadius === 'number' ? floatingShellMapped.style.borderRadius : 0,
    floating_shell_border_width: typeof floatingShellMapped.style.borderWidth === 'number' ? floatingShellMapped.style.borderWidth : 0,
    floating_editor_padding_y: typeof floatingEditorMapped.style.padding?.y === 'number' ? floatingEditorMapped.style.padding.y : 0,
    floating_editor_min_height: typeof floatingEditorMapped.style.states?.['[&_[contenteditable]]']?.minHeight === 'number' ? floatingEditorMapped.style.states['[&_[contenteditable]]'].minHeight : 0,
    answer_bubble_pad_x: typeof answerBubbleMapped.style.padding?.x === 'number' ? answerBubbleMapped.style.padding.x : 0,
    answer_bubble_pad_y: typeof answerBubbleMapped.style.padding?.y === 'number' ? answerBubbleMapped.style.padding.y : 0,
    answer_bubble_radius: typeof answerBubbleMapped.style.borderRadius === 'number' ? answerBubbleMapped.style.borderRadius : 0,
    answer_bubble_border_width: typeof answerBubbleMapped.style.borderWidth === 'number' ? answerBubbleMapped.style.borderWidth : 0,
    answer_bubble_gap: (() => { const raw = Number((fs.readFileSync(hostPath, 'utf8').match(/bottom-full mb-(\d+(?:\.\d+)?)/) ?? [])[1] ?? 0); return raw * 4; })(),
    answer_max_lines: typeof answerTextMapped.style.lineClamp === 'number' ? answerTextMapped.style.lineClamp : 0,
    answer_close_offset: typeof answerCloseMapped.style.top === 'number' ? -answerCloseMapped.style.top : 0,
    answer_close_size: typeof smallIconButton.width === 'number' ? smallIconButton.width : 0,
    answer_close_icon_size: typeof answerCloseIconMapped.style.width === 'number' ? answerCloseIconMapped.style.width : 0,
    answer_line_height_multiplier: preflightLineHeight,
    floating_menu_width: typeof menuContentHostMapped.style.width === 'number' ? menuContentHostMapped.style.width : 0,
    floating_menu_min_width: typeof menuContentBaseMapped.style.minWidth === 'number' ? menuContentBaseMapped.style.minWidth : 0,
    floating_menu_gap: typeof menuContentBaseMapped.style.gap === 'number' ? menuContentBaseMapped.style.gap : 0,
    floating_menu_padding: typeof menuContentBaseMapped.style.padding?.all === 'number' ? menuContentBaseMapped.style.padding.all : 0,
    floating_menu_radius: typeof menuContentBaseMapped.style.borderRadius === 'number' ? menuContentBaseMapped.style.borderRadius : 0,
    floating_menu_border_width: typeof menuContentBaseMapped.style.borderWidth === 'number' ? menuContentBaseMapped.style.borderWidth : 0,
    floating_menu_side_offset: menuSideOffset,
    floating_focus_within_related_target: focusWithinRelatedTarget,
    floating_menu_trigger_size: typeof smallIconButton.width === 'number' ? smallIconButton.width : 0,
    floating_menu_trigger_right_inset: typeof floatingHeaderMapped.style.padding?.x === 'number' ? floatingHeaderMapped.style.padding.x : 0,
    floating_menu_avoid_collisions: popperAvoidCollisions,
    floating_menu_collision_padding: popperCollisionPadding,
    floating_menu_shift_before_flip: popperShiftIndex >= 0 && popperFlipIndex > popperShiftIndex ? 1 : 0,
    floating_menu_motion_ms: Number((menuContentBaseClass.match(/duration-(\d+(?:\.\d+)?)/) ?? [])[1] ?? 0),
    floating_menu_slide_px: Number(menuSlideMatch?.[1] ?? 0) * 4,
    floating_menu_zoom_start: Number(menuZoomMatch?.[1] ?? 100) / 100,
    floating_menu_opacity_start: Number(menuFadeMatch?.[1] ?? 100) / 100,
    floating_menu_ease_x1: menuEasePoints?.[0] ?? 0,
    floating_menu_ease_y1: menuEasePoints?.[1] ?? 0,
    floating_menu_ease_x2: menuEasePoints?.[2] ?? 0,
    floating_menu_ease_y2: menuEasePoints?.[3] ?? 0,
    floating_menu_exit_zoom_end: Number(menuExitZoomMatch?.[1] ?? 100) / 100,
    floating_menu_exit_opacity_end: Number(menuExitFadeMatch?.[1] ?? 100) / 100,
    floating_menu_exit_ease_x1: menuExitEasePoints?.[0] ?? 0,
    floating_menu_exit_ease_y1: menuExitEasePoints?.[1] ?? 0,
    floating_menu_exit_ease_x2: menuExitEasePoints?.[2] ?? 0,
    floating_menu_exit_ease_y2: menuExitEasePoints?.[3] ?? 0,
    floating_menu_exit_overflow_hidden: menuExitOverflowHidden ? 1 : 0,
    floating_menu_shadow_dy: Number(shadowMdMatch?.[1] ?? 0),
    floating_menu_shadow_blur: Number(shadowMdMatch?.[2] ?? 0),
    floating_menu_shadow_spread: Number(shadowMdMatch?.[3] ?? 0),
    floating_menu_shadow_alpha: Number(shadowMdMatch?.[4] ?? 0),
    floating_menu_item_min_height: typeof menuItemMapped.style.minHeight === 'number' ? menuItemMapped.style.minHeight : 0,
    floating_menu_item_gap: typeof menuItemMapped.style.gap === 'number' ? menuItemMapped.style.gap : 0,
    floating_menu_item_pad_x: typeof menuItemMapped.style.padding?.x === 'number' ? menuItemMapped.style.padding.x : 0,
    floating_menu_item_pad_y: typeof menuItemMapped.style.padding?.y === 'number' ? menuItemMapped.style.padding.y : 0,
    floating_menu_item_radius: typeof menuItemMapped.style.borderRadius === 'number' ? menuItemMapped.style.borderRadius : 0,
    floating_menu_item_line_height_multiplier: typeof menuItemMapped.style.lineHeightEm === 'number' ? menuItemMapped.style.lineHeightEm : 0,
    enter_a_x: enterA[0], enter_a_y: enterA[1], enter_a_h: enterA[2], enter_a_v: enterA[3],
    enter_b_x: enterB[0], enter_b_y: enterB[1], enter_b_h: enterB[2], enter_b_v: enterB[3],
    exit_a_x: exitA[0], exit_a_y: exitA[1], exit_a_h: exitA[2], exit_a_v: exitA[3],
    exit_b_x: exitB[0], exit_b_y: exitB[1], exit_b_h: exitB[2], exit_b_v: exitB[3],
  };
  const labels = {
    enter: readLocaleString(localePath, 'sidePane.fullView.enter', report),
    exit: readLocaleString(localePath, 'sidePane.fullView.exit', report),
    openConversation: readLocaleString(localePath, 'sidePane.fullView.openConversation', report),
    minimize: readLocaleString(localePath, 'sidePane.fullView.minimize', report),
    restore: readLocaleString(localePath, 'sidePane.fullView.restore', report),
    expandMessages: readLocaleString(localePath, 'sidePane.fullView.expandMessages', report),
    collapseMessages: readLocaleString(localePath, 'sidePane.fullView.collapseMessages', report),
    statusRunning: readLocaleString(localePath, 'sidePane.fullView.statusRunning', report),
    statusIdle: readLocaleString(localePath, 'sidePane.fullView.statusIdle', report),
    workingFor: readLocaleString(localePath, 'chat.history.workingFor', report),
    durationDay: readLocaleString(localePath, 'chat.history.duration.day', report),
    durationHour: readLocaleString(localePath, 'chat.history.duration.hour', report),
    durationMinute: readLocaleString(localePath, 'chat.history.duration.minute', report),
    durationSecond: readLocaleString(localePath, 'chat.history.duration.second', report),
  };

  const bloodNumber = (value) => {
    const numeric = Number(value);
    const rounded = Number(numeric.toFixed(4));
    return Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded);
  };
  const fields = Object.entries(spec).map(([key, value]) => `    pub ${key}: f32 = ${bloodNumber(value)}`).join('\n');
  const values = `
pub fn zcode_side_pane_full_view_enter_surface() -> str {
    ${bloodString(enterSurface)}
}

pub fn zcode_side_pane_full_view_enter_floating() -> str {
    ${bloodString(enterFloating)}
}

pub fn zcode_side_pane_full_view_default_anchor() -> str {
    ${bloodString(anchor)}
}

pub fn zcode_side_pane_full_view_anchor_preference_key() -> str {
    ${bloodString(anchorPreferenceKey)}
}

pub fn zcode_side_pane_full_view_enter_label() -> str {
    ${bloodString(labels.enter)}
}

pub fn zcode_side_pane_full_view_exit_label() -> str {
    ${bloodString(labels.exit)}
}

pub fn zcode_side_pane_full_view_open_conversation_label() -> str {
    ${bloodString(labels.openConversation)}
}

pub fn zcode_side_pane_full_view_minimize_label() -> str {
    ${bloodString(labels.minimize)}
}

pub fn zcode_side_pane_full_view_restore_label() -> str {
    ${bloodString(labels.restore)}
}

pub fn zcode_side_pane_full_view_expand_messages_label() -> str {
    ${bloodString(labels.expandMessages)}
}

pub fn zcode_side_pane_full_view_collapse_messages_label() -> str {
    ${bloodString(labels.collapseMessages)}
}

pub fn zcode_side_pane_full_view_working_for_label() -> str {
    ${bloodString(labels.workingFor)}
}

pub fn zcode_side_pane_full_view_duration_day_label() -> str {
    ${bloodString(labels.durationDay)}
}

pub fn zcode_side_pane_full_view_duration_hour_label() -> str {
    ${bloodString(labels.durationHour)}
}

pub fn zcode_side_pane_full_view_duration_minute_label() -> str {
    ${bloodString(labels.durationMinute)}
}

pub fn zcode_side_pane_full_view_duration_second_label() -> str {
    ${bloodString(labels.durationSecond)}
}
`;
  const source = `// @generated by tools/zcode-ui-port from ZCode side-pane full-view source. Do not edit by hand.
// Source: https://github.com/zai-org/zcode @ ${upstream.commit ?? '82a618d43999f50b22115cfba5d602ec2c6b9e8b'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeSidePaneFullViewSpec {
${fields}
}

pub fn zcode_side_pane_full_view_spec() -> ZCodeSidePaneFullViewSpec {
    ZCodeSidePaneFullViewSpec {}
}
${values}`;
  return { spec, labels, semantics: { enterSurface, enterFloating, defaultAnchor: anchor, anchorPreferenceKey, enterIcon: icons.PanelFullViewEnter, exitIcon: icons.PanelFullViewExit, floatingTransformOriginContract: transformOriginContract }, report, boundaries: adapterBoundaries(modelPath, hostPath, panelPath, dropdownPath), source };
}

export function writeGeneratedSidePaneFullView(zcodeRoot, bloodOut, upstream = {}) {
  const generated = generateBloodSidePaneFullView(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(bloodOut), { recursive: true });
  fs.writeFileSync(bloodOut, generated.source);
  const hostPath = path.join(zcodeRoot, 'packages/ui/src/side-pane-full-view/ConversationHost.tsx');
  const lucideOut = path.join(path.dirname(path.dirname(bloodOut)), 'assets/icons/lucide-source');
  generated.semantics.lucideIcons = extractSidePaneLucideIcons(zcodeRoot, hostPath, lucideOut, generated.report);
  return generated;
}
