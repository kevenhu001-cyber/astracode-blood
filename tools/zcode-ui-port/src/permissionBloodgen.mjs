import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { mapTailwindClasses } from './tailwind.mjs';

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
function bloodString(value) { return JSON.stringify(value); }
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value)) report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function visitNodes(filePath, visit) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const walk = (node) => { visit(node, source); ts.forEachChild(node, walk); };
  walk(source);
}
function findStringLiteral(filePath, needle) {
  let found = '';
  visitNodes(filePath, (node) => {
    const stringLike = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node);
    if (stringLike && node.text.includes(needle) && !found) found = node.text;
  });
  return found;
}
function localeValue(localePath, id) {
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`["']${escaped}["']\\s*:\\s*["']([^"']+)["']`));
  return match ? match[1] : '';
}
function mappedFor(file, needle) {
  const classes = findStringLiteral(file, needle);
  return { classes, mapped: mapTailwindClasses(classes) };
}
function lineHeightPx(mapped, fontSize) {
  const raw = mapped.style.lineHeight;
  if (typeof raw === 'number') return raw;
  if (raw === 'tight') return fontSize * 1.25;
  if (raw === 'relaxed') return fontSize * 1.625;
  if (raw === 'none') return fontSize;
  return fontSize * 1.5;
}

function extractPermissionInteractions(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const interactions = {};
  const cases = [];
  const boolValue = (initializer) => {
    if (!initializer) return null;
    if (initializer.kind === ts.SyntaxKind.TrueKeyword) return 1;
    if (initializer.kind === ts.SyntaxKind.FalseKeyword) return 0;
    return null;
  };
  const objectBools = (expression) => {
    if (!expression || !ts.isObjectLiteralExpression(expression)) return null;
    const entry = {};
    for (const prop of expression.properties) {
      if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) continue;
      const value = boolValue(prop.initializer);
      if ((prop.name.text === 'canToggle' || prop.name.text === 'forceOpen') && value !== null) entry[prop.name.text] = value;
    }
    return 'canToggle' in entry || 'forceOpen' in entry ? entry : null;
  };
  const walk = (node) => {
    if (ts.isCaseClause(node) && ts.isStringLiteral(node.expression)) {
      let value = null;
      for (const statement of node.statements) {
        if (ts.isReturnStatement(statement)) value = objectBools(statement.expression) ?? value;
      }
      cases.push({ kind: node.expression.text, value });
    }
    ts.forEachChild(node, walk);
  };
  walk(source);
  const known = new Set(['edit', 'execute', 'mcp', 'web-fetch', 'search', 'skill', 'workflow', 'saveWorkflow', 'fallback']);
  const pending = [];
  for (const item of cases) {
    if (!known.has(item.kind)) continue;
    if (!item.value) {
      pending.push(item.kind);
      continue;
    }
    for (const kind of [...pending, item.kind]) interactions[kind] = item.value;
    pending.length = 0;
  }
  return interactions;
}

function adapterBoundaries(permissionPath) {
  return [
    {
      source: sourceLocation(permissionPath, '<PermissionBlock {...blockContext} />'),
      reason: 'ZCode renders the real tool-specific preview block inside the permission dialog',
      currentHandling: 'Astracode renders source-derived edit, execute, skill and fallback previews from the real pending PermissionRequest; MCP/web-fetch/search intentionally remain row-only because their upstream permission content is null',
      impact: 'core-supported standard permission kinds match the upstream preview structure; workflow, saveWorkflow and provider-native edge cases remain narrower',
      futureSolution: 'extend typed permission payloads and finish workflow/saveWorkflow preview conversion without inventing output or diffs',
    },
    {
      source: sourceLocation(permissionPath, 'modeSwitch !== undefined'),
      reason: 'ZCode has a full-access mode-switch row with an inline mode picker',
      currentHandling: 'Astracode core exposes Allow/AllowForSession/Deny decisions but no full-access permission update payload in this request path',
      impact: 'ordinary approvals match; no nonexistent full-access row is fabricated',
      futureSolution: 'extend the core permission protocol with typed permissionUpdates/modeSwitch before converting that row',
    },
    {
      source: sourceLocation(permissionPath, 'WORKFLOW_REFINE_PERMISSION_OPTION_ID'),
      reason: 'workflow permission requests include dynamic options and a numbered refinement feedback row',
      currentHandling: 'Astracode workflow confirmation is not part of the core permission broker yet; ExitPlanMode keeps its existing real plan-specific feedback UI',
      impact: 'standard shell/file permissions are converted; workflow and plan-specific dialogs remain separate adapter surfaces',
      futureSolution: 'model typed permission options/freeText in core, then convert workflow feedback rows without losing semantics',
    },
    {
      source: sourceLocation(permissionPath, 'focus-visible:bg-selected'),
      reason: 'ZCode uses browser focus-visible modality and full listbox keyboard roving focus semantics',
      currentHandling: 'Blood implements real initial focus, roving focus, pointer selection, numeric keys, arrow keys, Enter and Confirm; exact focus-visible ring modality remains the shared pkg/ui boundary',
      impact: 'keyboard operation is real, but focus ring pixels can differ from Chromium',
      futureSolution: 'complete the shared exact focus-visible primitive after the pkg/ui modality investigation',
    },
  ];
}

export function generateBloodPermission(zcodeRoot, upstream = {}) {
  const permissionPath = path.join(zcodeRoot, 'packages/ui/src/PermissionDialog.tsx');
  const localePath = path.join(zcodeRoot, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const outer = mappedFor(permissionPath, 'w-full rounded-2xl border border-border bg-popover shadow-xs');
  const inner = mappedFor(permissionPath, 'flex flex-col gap-3 p-3');
  const content = mappedFor(permissionPath, 'space-y-4');
  const header = mappedFor(permissionPath, 'flex flex-wrap items-center gap-2');
  const title = mappedFor(permissionPath, 'text-ui-base font-medium leading-tight text-foreground-subtle');
  const reason = mappedFor(permissionPath, 'text-ui-base leading-5 text-foreground');
  const options = mappedFor(permissionPath, 'space-y-1');
  const row = mappedFor(permissionPath, 'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none transition-colors focus-visible:bg-selected');
  const index = mappedFor(permissionPath, 'w-5 shrink-0 text-ui-base font-medium self-center');
  const label = mappedFor(permissionPath, 'inline-flex items-center gap-1 text-ui-base font-medium text-foreground');
  const description = mappedFor(permissionPath, 'text-ui-base leading-4 text-foreground-subtle');
  const footer = mappedFor(permissionPath, 'flex shrink-0 items-center justify-between gap-2 px-1');
  const hint = mappedFor(permissionPath, 'flex gap-2 text-ui-base items-center text-foreground-subtle');
  const labelLine = mappedFor(permissionPath, 'flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1');
  const infoIcon = mappedFor(permissionPath, 'text-foreground size-4 shrink-0');
  const optionWrap = mappedFor(permissionPath, 'shrink-0 space-y-1');
  const interactions = extractPermissionInteractions(permissionPath);
  const font14 = 14;
  const spec = {
    outerRadius: requiredNumber(outer.mapped.style.borderRadius, 'permission outer radius', report, permissionPath),
    outerBorderWidth: requiredNumber(outer.mapped.style.borderWidth, 'permission outer border width', report, permissionPath),
    innerPadding: requiredNumber(inner.mapped.style.padding?.all, 'permission inner padding', report, permissionPath),
    innerGap: requiredNumber(inner.mapped.style.gap, 'permission inner gap', report, permissionPath),
    contentGap: requiredNumber(content.mapped.style.childGapY, 'permission content gap', report, permissionPath),
    headerGap: requiredNumber(header.mapped.style.gap, 'permission header gap', report, permissionPath),
    titleFontSize: font14,
    titleLineHeight: lineHeightPx(title.mapped, font14),
    titleWeight: requiredNumber(title.mapped.style.fontWeight, 'permission title weight', report, permissionPath),
    reasonFontSize: font14,
    reasonLineHeight: lineHeightPx(reason.mapped, font14),
    optionsGap: requiredNumber(options.mapped.style.childGapY, 'permission options gap', report, permissionPath),
    rowRadius: requiredNumber(row.mapped.style.borderRadius, 'permission option row radius', report, permissionPath),
    rowPaddingX: requiredNumber(row.mapped.style.padding?.x, 'permission option row padding x', report, permissionPath),
    rowPaddingY: requiredNumber(row.mapped.style.padding?.y, 'permission option row padding y', report, permissionPath),
    rowGap: requiredNumber(row.mapped.style.gap, 'permission option row gap', report, permissionPath),
    rowFocusSelected: row.classes.includes('focus-visible:bg-selected') ? 1 : 0,
    rowTransitionColors: row.classes.includes('transition-colors') ? 1 : 0,
    indexWidth: requiredNumber(index.mapped.style.width, 'permission option index width', report, permissionPath),
    indexFontSize: font14,
    indexLineHeight: font14 * 1.5,
    indexWeight: requiredNumber(index.mapped.style.fontWeight, 'permission option index weight', report, permissionPath),
    labelFontSize: font14,
    labelLineHeight: font14 * 1.5,
    labelWeight: requiredNumber(label.mapped.style.fontWeight, 'permission option label weight', report, permissionPath),
    descriptionFontSize: font14,
    descriptionLineHeight: lineHeightPx(description.mapped, font14),
    labelDescriptionGap: requiredNumber(labelLine.mapped.style.gapX, 'permission label-description gap', report, permissionPath),
    footerPaddingX: requiredNumber(footer.mapped.style.padding?.x, 'permission footer padding x', report, permissionPath),
    footerGap: requiredNumber(footer.mapped.style.gap, 'permission footer gap', report, permissionPath),
    hintGap: requiredNumber(hint.mapped.style.gap, 'permission hint gap', report, permissionPath),
    hintFontSize: font14,
    hintLineHeight: font14 * 1.5,
    infoIconSize: requiredNumber(infoIcon.mapped.style.width, 'permission info icon size', report, permissionPath),
    editCanToggle: interactions.edit?.canToggle ?? 0,
    editForceOpen: interactions.edit?.forceOpen ?? 0,
    executeCanToggle: interactions.execute?.canToggle ?? 0,
    executeForceOpen: interactions.execute?.forceOpen ?? 0,
    mcpCanToggle: interactions.mcp?.canToggle ?? 0,
    mcpForceOpen: interactions.mcp?.forceOpen ?? 0,
    webFetchCanToggle: interactions['web-fetch']?.canToggle ?? 0,
    webFetchForceOpen: interactions['web-fetch']?.forceOpen ?? 0,
    searchCanToggle: interactions.search?.canToggle ?? 0,
    searchForceOpen: interactions.search?.forceOpen ?? 0,
    skillCanToggle: interactions.skill?.canToggle ?? 0,
    skillForceOpen: interactions.skill?.forceOpen ?? 0,
    workflowCanToggle: interactions.workflow?.canToggle ?? 0,
    workflowForceOpen: interactions.workflow?.forceOpen ?? 0,
    saveWorkflowCanToggle: interactions.saveWorkflow?.canToggle ?? 0,
    saveWorkflowForceOpen: interactions.saveWorkflow?.forceOpen ?? 0,
    fallbackCanToggle: interactions.fallback?.canToggle ?? 0,
    fallbackForceOpen: interactions.fallback?.forceOpen ?? 0,
    optionCount: 3.0,
    clickSelectedToSubmit: permissionPath && fs.readFileSync(permissionPath, 'utf8').includes('if (isSelected || switchRow)') ? 1 : 0,
    numericShortcutSubmit: fs.readFileSync(permissionPath, 'utf8').includes('respondWithOption(shortcutOption)') ? 1 : 0,
    confirmUsesSelectedIndex: fs.readFileSync(permissionPath, 'utf8').includes('orderedOptions[selectedIndex]') ? 1 : 0,
    standardOptionModel: 1.0,
  };
  const labels = {
    title: localeValue(localePath, 'chat.permission.title'),
    allow: localeValue(localePath, 'chat.permission.approve'),
    allowAlways: localeValue(localePath, 'chat.permission.approveAlways'),
    deny: localeValue(localePath, 'chat.permission.deny'),
    allowDescription: localeValue(localePath, 'chat.permission.allowOnce.description'),
    allowAlwaysCommandDescription: localeValue(localePath, 'chat.permission.allowAlways.description.command'),
    allowAlwaysFileDescription: localeValue(localePath, 'chat.permission.allowAlways.description.file'),
    allowAlwaysGenericDescription: localeValue(localePath, 'chat.permission.allowAlways.description.generic'),
    denyDescription: localeValue(localePath, 'chat.permission.denyOnce.description'),
    keyboardHint: localeValue(localePath, 'chat.permission.keyboardHint'),
    awaitingApproval: localeValue(localePath, 'chat.permission.awaitingApproval'),
    confirm: localeValue(localePath, 'common.confirm'),
  };
  for (const [key, value] of Object.entries(labels)) {
    if (!value) report.push({ source: localePath, reason: `permission locale label missing: ${key}`, impact: 'generated UI would use a non-ZCode fallback label' });
  }
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode permission dialog source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

@derive(Copy)
pub struct ZCodePermissionSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_permission_spec() -> ZCodePermissionSpec {
    ZCodePermissionSpec {}
}

${Object.entries(labels).map(([key, value]) => {
  const snake = key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
  return `pub fn zcode_permission_${snake}_label() -> str { ${bloodString(value)} }`;
}).join('\n')}
`;
  return { spec, labels, blood: source, report, boundaries: adapterBoundaries(permissionPath) };
}

export function writeGeneratedPermission(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodPermission(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
