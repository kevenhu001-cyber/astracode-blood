import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function classOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  return prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '';
}
function allClassText(prop) {
  return [
    ...(prop?.staticClasses ?? []),
    ...(prop?.conditionalClasses?.flatMap((item) => [...(item.whenTrue ?? []), ...(item.whenFalse ?? [])]) ?? []),
  ].join(' ');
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
function numericTailwind(classes, pick) {
  const mapped = mapTailwindClasses(classes);
  return pick(mapped.style);
}
function messageActionDefaults(messagePath) {
  const text = fs.readFileSync(messagePath, 'utf8');
  const source = ts.createSourceFile(messagePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const defaults = { variant: null, size: null };
  const visit = (node) => {
    if ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && node.name?.getText(source) === 'MessageAction') {
      const fn = ts.isVariableDeclaration(node) ? node.initializer : node;
      for (const param of fn.parameters ?? []) {
        if (!ts.isObjectBindingPattern(param.name)) continue;
        for (const element of param.name.elements) {
          const name = element.propertyName?.getText(source) ?? element.name.getText(source);
          if ((name === 'variant' || name === 'size') && element.initializer && ts.isStringLiteral(element.initializer)) {
            defaults[name] = element.initializer.text;
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return defaults;
}
function copyResetTimeout(rowPath) {
  const text = fs.readFileSync(rowPath, 'utf8');
  const source = ts.createSourceFile(rowPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let timeout = 0;
  const visit = (node) => {
    if (ts.isCallExpression(node) && node.expression.getText(source) === 'window.setTimeout' && node.arguments.length >= 2) {
      const value = node.arguments[1];
      if (ts.isNumericLiteral(value)) timeout = Number(value.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return timeout;
}
function adapterBoundaries(rowPath) {
  return [
    {
      source: sourceLocation(rowPath, 'onEdit && row.entityId'),
      reason: 'ZCode edit enters a composer edit/rewind session with entity identity and optional workspace rewind, which Astracode Core does not yet model losslessly',
      currentHandling: 'the adapter exposes only the real copy action and does not render a fake edit affordance',
      impact: 'users can copy user prompts with exact ZCode geometry, but cannot yet edit an already submitted prompt in place',
      futureSolution: 'implement session entity ids, composer edit state, resubmission semantics, and workspace rewind in Astracode Core before enabling the generated edit action',
    },
    {
      source: sourceLocation(rowPath, 'group-hover/user-row:opacity-100'),
      reason: 'CSS group-hover is declarative parent-state styling while Blood exposes explicit retained hit routing',
      currentHandling: 'the adapter attaches a transparent native hit control to the row shell, drives opacity through hover_within, and uses a visually indistinguishable 0.00001 alpha floor so opacity-hidden actions remain hit-testable exactly as in CSS',
      impact: 'desktop pointer behavior matches, including actions remaining visible while the pointer is over the action buttons themselves',
      futureSolution: 'none required for desktop; revisit only if Blood adds declarative ancestor hover selectors',
    },
    {
      source: sourceLocation(rowPath, 'focus-within:opacity-100'),
      reason: 'ZCode keeps actions visible when keyboard focus is inside the row, while Blood currently exposes ancestor hover inheritance but no equivalent ancestor focus-within query',
      currentHandling: 'the adapter implements pointer group-hover exactly and does not fake keyboard focus-within visibility',
      impact: 'mouse behavior is exact; keyboard-only users may not see the copy action after focus moves into it',
      futureSolution: 'add a Blood focus-within query or inherited focus state and use it alongside hover_within',
    },
    {
      source: sourceLocation(rowPath, 'transition-opacity'),
      reason: 'ZCode uses a 150ms CSS opacity transition with the browser default easing while Blood native style motion is spring-based',
      currentHandling: 'the adapter preserves the extracted 150ms duration and drives opacity through a zero-bounce native spring',
      impact: 'the action row fades in over the same nominal duration, with a subtly different physical easing curve',
      futureSolution: 'add cubic-bezier style-property tracks to Blood or accept the platform-native spring as the intended native motion',
    },
    {
      source: sourceLocation(rowPath, 'CopyRowAction'),
      reason: 'ZCode copies the canonical row text including engine epilogue and rich structured content metadata',
      currentHandling: 'Astracode copies the visible markdown prompt text stored in the session row',
      impact: 'plain prompts are exact; hidden engine epilogues and rich attachment serialization are not invented',
      futureSolution: 'persist canonical user-input row payloads and copy those once rich prompt parts are represented in Astracode Core',
    },
  ];
}

export function generateBloodUserRowActions(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const rowPath = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory()
    ? path.join(zcodeRoot, 'packages/ui/src/v4/ConversationRowView.tsx')
    : zcodeRoot;
  const messagePath = path.join(rootDir, 'packages/ui/src/components/ai-elements/message.tsx');
  const buttonPath = path.join(rootDir, 'packages/ui/src/components/ui/button.tsx');
  const report = [];
  const rowParsed = parseTsxFile(rowPath);
  const userRow = rowParsed.components.find((item) => item.name === 'SingleUserInputRowView');
  const copyRow = rowParsed.components.find((item) => item.name === 'CopyRowAction');
  if (!userRow?.root) report.push({ source: rowPath, reason: 'SingleUserInputRowView missing', impact: 'user row actions cannot be generated faithfully' });
  if (!copyRow?.root) report.push({ source: rowPath, reason: 'CopyRowAction missing', impact: 'copy feedback geometry cannot be generated faithfully' });
  const actionsNode = findFirst(userRow?.root, (node) => node.type === 'element' && node.tag === 'MessageActions');
  const actionsProp = actionsNode?.props?.find((prop) => prop.name === 'className');
  const actionsClasses = allClassText(actionsProp);
  const messageParsed = parseTsxFile(messagePath);
  const messageActionsComponent = messageParsed.components.find((item) => item.name === 'MessageActions');
  const baseActionsClasses = classOf(messageActionsComponent?.root);
  const defaults = messageActionDefaults(messagePath);
  const buttonParsed = parseTsxFile(buttonPath);
  const cva = buttonParsed.cvaDefinitions.find((item) => item.name === 'buttonVariants');
  const sizeClass = cva?.variants?.find((group) => group.group === 'size')?.values?.[defaults.size ?? 'icon-sm'] ?? '';
  const sizeStyle = mapTailwindClasses(sizeClass).style;
  const baseButtonStyle = mapTailwindClasses(cva?.base ?? '').style;
  const copyIcon = findFirst(copyRow?.root, (node) => node.type === 'element' && node.tag === 'CopyIcon');
  const copiedIcon = findFirst(copyRow?.root, (node) => node.type === 'element' && node.tag === 'CheckIcon');
  const iconClasses = classOf(copyIcon ?? copiedIcon);
  const iconStyle = mapTailwindClasses(iconClasses).style;
  const spec = {
    actionsMarginTop: requiredNumber(numericTailwind(actionsClasses, (style) => style.margin?.top), 'actions margin top', report, rowPath),
    actionsGap: requiredNumber(numericTailwind(baseActionsClasses, (style) => style.gap), 'actions gap', report, messagePath),
    actionSize: requiredNumber(sizeStyle.height ?? sizeStyle.width, 'icon-sm action size', report, buttonPath),
    actionRadius: requiredNumber(baseButtonStyle.borderRadius, 'action radius', report, buttonPath),
    actionIconSize: requiredNumber(iconStyle.height ?? iconStyle.width, 'copy icon size', report, rowPath),
    copiedResetMs: requiredNumber(copyResetTimeout(rowPath), 'copied reset timeout', report, rowPath),
    opacityDurationMs: requiredNumber(actionsClasses.includes('transition-opacity') ? 150 : 0, 'opacity transition duration', report, rowPath),
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode user row action source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeUserRowActionsSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${Number(value).toFixed(1)}`).join('\n')}
}

pub fn zcode_user_row_actions_spec() -> ZCodeUserRowActionsSpec {
    ZCodeUserRowActionsSpec {}
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(rowPath) };
}

export function writeGeneratedUserRowActions(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodUserRowActions(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
