import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { mapTailwindClasses } from './tailwind.mjs';

function bloodFloat(value) {
  let out = Number(value).toFixed(3).replace(/0+$/, '');
  if (out.endsWith('.')) out += '0';
  return out;
}
function bloodString(value) { return JSON.stringify(value); }
function snake(name) { return name.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`); }
function sourceLocation(filePath, needle) {
  const text = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const index = text.indexOf(needle);
  return { file: filePath, line: index < 0 ? 0 : text.slice(0, index).split('\n').length, excerpt: needle };
}
function visitNodes(filePath, visit) {
  const text = fs.readFileSync(filePath, 'utf8');
  const source = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const walk = (node) => { visit(node, source); ts.forEachChild(node, walk); };
  walk(source);
}
function exportedConst(filePath, name) {
  let node;
  visitNodes(filePath, (candidate, source) => {
    if (node || !ts.isVariableDeclaration(candidate) || candidate.name.getText(source) !== name) return;
    if (!candidate.initializer) return;
    node = candidate.initializer;
  });
  return node;
}
function exportedNumber(filePath, name, report) {
  const node = exportedConst(filePath, name);
  if (node && ts.isNumericLiteral(node)) return Number(node.text);
  report.push({ source: filePath, reason: `required exported numeric constant missing: ${name}`, impact: 'command-center semantics cannot be generated faithfully' });
  return 0;
}
function exportedString(filePath, name, report) {
  const node = exportedConst(filePath, name);
  if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) return node.text;
  report.push({ source: filePath, reason: `required exported string constant missing: ${name}`, impact: 'command-center geometry cannot be generated faithfully' });
  return '';
}
function literalContaining(filePath, needle, report, label) {
  let found = '';
  visitNodes(filePath, (node) => {
    if (!found && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && node.text.includes(needle)) found = node.text;
  });
  if (!found) report.push({ source: filePath, reason: `required class literal missing: ${label}`, impact: 'generated command-center geometry cannot be faithful' });
  return found;
}
function classNameForElement(filePath, element, report) {
  let found = '';
  visitNodes(filePath, (node, source) => {
    if (found || !ts.isJsxOpeningLikeElement(node)) return;
    if (node.tagName.getText(source) !== element) return;
    for (const attribute of node.attributes.properties) {
      if (!ts.isJsxAttribute(attribute) || attribute.name.getText(source) !== 'className' || !attribute.initializer) continue;
      if (ts.isStringLiteral(attribute.initializer)) found = attribute.initializer.text;
    }
  });
  if (!found) report.push({ source: filePath, reason: `required element class missing: ${element}`, impact: 'generated command-center geometry cannot be faithful' });
  return found;
}
function numberAt(object, key, fallback = 0) {
  const value = key.split('.').reduce((current, part) => current?.[part], object);
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function numericComparisonThreshold(filePath, leftExpression, operatorToken, report, label) {
  let found = 0;
  visitNodes(filePath, (node, source) => {
    if (found || !ts.isBinaryExpression(node)) return;
    if (node.operatorToken.kind !== operatorToken) return;
    if (node.left.getText(source) !== leftExpression || !ts.isNumericLiteral(node.right)) return;
    found = Number(node.right.text);
  });
  if (!found) report.push({ source: filePath, reason: `required numeric comparison missing: ${label}`, impact: 'generated command-center behavior cannot be faithful' });
  return found;
}

function readLocaleString(localePath, key, report) {
  if (!fs.existsSync(localePath)) {
    report.push({ source: localePath, reason: 'locale file missing', impact: `cannot extract ${key}` });
    return '';
  }
  const text = fs.readFileSync(localePath, 'utf8');
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`"${escaped}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`));
  if (!match) {
    report.push({ source: localePath, reason: `required locale string missing: ${key}`, impact: 'generated command-center copy cannot be faithful' });
    return '';
  }
  try { return JSON.parse(`"${match[1]}"`); } catch {
    report.push({ source: localePath, reason: `locale string escape unsupported: ${key}`, impact: 'generated copy may not exactly match upstream' });
    return match[1];
  }
}
function requiredNumber(value, key, report, source) {
  if (typeof value !== 'number' || !Number.isFinite(value)) report.push({ source, reason: `required numeric style missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function remapUnsupported(mapped, filePath, report) {
  for (const item of mapped.unsupported) report.push({ source: filePath, reason: `unsupported Tailwind utility in command center conversion: ${item}`, impact: 'reported explicitly; generated adapter must not silently drop it' });
}
function adapterBoundaries(dialogPath, quickpickPath, highlightPath) {
  return [
    {
      source: sourceLocation(dialogPath, 'relative flex flex-wrap gap-1.5'),
      reason: 'CSS flex-wrap lays history chips into intrinsic rows using measured text widths',
      currentHandling: 'the adapter uses deterministic line-breaking approximation because Blood has no flex-wrap primitive',
      impact: 'ordinary chips align closely, but punctuation/CJK/intrinsic-width edge cases can wrap differently',
      futureSolution: 'add a native wrapping flow layout primitive fed by real text measurement',
    },
    {
      source: sourceLocation(dialogPath, 'FileDisplayIcon'),
      reason: 'ZCode uses file-type image assets plus Lucide SVG stroke icons whose exact antialiasing and currentColor compositing are browser/SVG-specific',
      currentHandling: 'the adapter reuses Astracode’s real native file/command icon set and extracted icon sizes/colors where the native renderer permits them',
      impact: 'icon positions and sizes align, but individual glyph edges and file-type artwork are not bit-identical',
      futureSolution: 'extend the existing Lucide/file-asset extraction path so command-center icons are generated from the same upstream source assets',
    },
    {
      source: sourceLocation(dialogPath, 'min-w-0 flex-1 truncate'),
      reason: 'CSS truncation depends on measured text width, flex constraints, and Unicode glyph shaping before ellipsis placement',
      currentHandling: 'the adapter applies deterministic native text fitting in rows while preserving real titles/directories/snippets',
      impact: 'ordinary short rows align exactly in measurement; very long or mixed-script text can truncate at a different glyph boundary',
      futureSolution: 'connect generated max-width/flex IR to the native renderer’s measured text clipping and ellipsis support',
    },
    {
      source: sourceLocation(highlightPath, 'rounded-sm bg-accent'),
      reason: 'an inline mark background box height is browser font-metric behavior rather than a declared CSS length',
      currentHandling: 'the adapter measures match width with native text and uses the 14px Linux system-font inline box height observed from Chromium',
      impact: 'the pinned Linux reference matches; other platform system fonts can produce a different inline box height',
      futureSolution: 'expose host font metrics through pkg/ui and derive the inline box per platform',
    },
    {
      source: sourceLocation(dialogPath, 'CommandPrimitive.Input'),
      reason: 'cmdk owns native text input IME composition, selection restoration, roving selection, scroll-into-view, and typeahead behavior',
      currentHandling: 'the adapter maps the real command rows and main keys onto Blood text input/input events',
      impact: 'normal keyboard use matches; complex IME, Unicode typeahead, and edge scroll-into-view behavior can differ',
      futureSolution: 'extend the native text-field/scroll primitives rather than replacing semantics with static UI',
    },
    {
      source: sourceLocation(quickpickPath, 'quickPickDialogClassName'),
      reason: 'Tailwind shadow-md has multiple shadow layers with browser compositing and spread behavior',
      currentHandling: 'the adapter uses the dominant native shadow approximation already available in pkg/ui',
      impact: 'elevation is close but not bit-identical at dialog edges',
      futureSolution: 'extend generated shadow IR and the native renderer for multiple shadow layers and negative spread',
    },
    {
      source: sourceLocation(dialogPath, 'fetchWorkspaceFileEntriesPacked'),
      reason: 'ZCode streams a packed workspace file index through its host file service',
      currentHandling: 'the adapter uses Astracode’s real workspace scan/cache and preserves the upstream filtering/result limits',
      impact: 'real files are shown, but very large repository indexing progress/cancellation is not bit-identical',
      futureSolution: 'share a native packed workspace-index snapshot protocol between core and generated UI',
    },
    {
      source: sourceLocation(dialogPath, 'resolveQueryScope'),
      reason: 'JavaScript toLocaleLowerCase and cmdk matching implement full Unicode locale semantics',
      currentHandling: 'the adapter currently uses deterministic ASCII-case-insensitive byte matching for search and highlight',
      impact: 'ASCII behavior matches; some Unicode case-fold/highlight edge cases can differ',
      futureSolution: 'add Unicode case folding to the native text search adapter and regenerate the same matching IR',
    },
    {
      source: sourceLocation(dialogPath, 'onOpenChange(false)'),
      reason: 'Radix Dialog manages modal focus trapping, aria state, restore target selection, and exit animations',
      currentHandling: 'the adapter implements the close/escape/backdrop/input focus behavior needed by Astracode',
      impact: 'core interactions match in measurement; detailed screen-reader and animation semantics are not yet identical',
      futureSolution: 'model dialog modality and focus restoration in the native overlay layer',
    },
    {
      source: sourceLocation(dialogPath, 'commandCenter.moreResults'),
      reason: 'ZCode cloud/login/docs/community commands depend on product services Astracode intentionally does not clone',
      currentHandling: 'the adapter keeps real Astracode commands and reports this product boundary explicitly',
      impact: 'geometry and command-center mechanics match; upstream cloud account commands are intentionally absent',
      futureSolution: 'keep mapping only capabilities that exist in Astracode and expose every omission in this generated report',
    },
  ];
}

export function generateBloodCommandCenter(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const dialogPath = path.join(rootDir, 'packages/ui/src/command-center/CommandCenterDialog.tsx');
  const historyPath = path.join(rootDir, 'packages/ui/src/command-center/commandCenterSearchHistory.ts');
  const quickpickPath = path.join(rootDir, 'packages/ui/src/quickpick/quickPickStyles.ts');
  const commandPath = path.join(rootDir, 'packages/ui/src/components/ui/command.tsx');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const stylesPath = path.join(rootDir, 'packages/ui/src/styles.css');
  const highlightPath = path.join(rootDir, 'packages/ui/src/quickpick/HighlightedMatchText.tsx');
  const report = [];

  const sectionLimit = exportedNumber(dialogPath, 'COMMAND_CENTER_SECTION_LIMIT', report);
  const contextSectionLimit = exportedNumber(dialogPath, 'COMMAND_CENTER_CONTEXT_SECTION_LIMIT', report);
  const fileResultLimit = exportedNumber(dialogPath, 'COMMAND_CENTER_FILE_RESULT_LIMIT', report);
  const taskResultLimit = exportedNumber(dialogPath, 'COMMAND_CENTER_TASK_RESULT_LIMIT', report);
  const historyLimit = exportedNumber(historyPath, 'COMMAND_CENTER_HISTORY_LIMIT', report);

  const dialogBase = exportedString(quickpickPath, 'quickPickDialogClassName', report);
  const commandBase = exportedString(quickpickPath, 'quickPickCommandClassName', report);
  const listBase = exportedString(quickpickPath, 'quickPickListClassName', report);
  const itemBase = exportedString(quickpickPath, 'quickPickItemClassName', report);
  const shortcutPill = exportedString(quickpickPath, 'quickPickShortcutPillClassName', report);
  const metadataClass = exportedString(quickpickPath, 'quickPickMetadataClassName', report);
  const scopeBase = literalContaining(dialogPath, 'inline-flex h-6 shrink-0 items-center gap-1', report, 'scope button base');
  const historyChip = literalContaining(dialogPath, 'inline-flex min-h-5 max-w-44 shrink-0 items-center gap-1', report, 'history chip');
  const historyRegion = literalContaining(dialogPath, 'relative flex flex-wrap gap-1.5 overflow-hidden px-3', report, 'history region');
  const headerRow = literalContaining(dialogPath, 'border-b border-border px-2 pt-2 pb-2', report, 'header row');
  const scopeTabsRow = literalContaining(dialogPath, '-mx-1 mt-1.5 flex gap-1 overflow-x-auto px-1 pb-0.5', report, 'scope tabs row');
  const inputRow = literalContaining(dialogPath, 'flex h-8 items-center gap-2 rounded-full border border-input-border', report, 'search input row');
  const inputText = literalContaining(dialogPath, 'min-w-0 flex-1 bg-transparent text-ui-base leading-5', report, 'search input text');
  const moreRow = literalContaining(dialogPath, 'mt-0.5 flex min-h-7 w-full items-center gap-1.5', report, 'more-results row');
  const snippetContainer = literalContaining(dialogPath, 'flex min-w-0 flex-1 flex-col justify-center py-0.5', report, 'conversation snippet container');
  const snippetTitle = literalContaining(dialogPath, 'truncate text-ui-base leading-5 font-normal text-foreground', report, 'conversation snippet title');
  const snippetBody = literalContaining(dialogPath, 'min-w-0 truncate text-ui-base leading-4 text-foreground-subtle', report, 'conversation snippet body');
  const commandItemPrimitive = literalContaining(commandPath, 'group/command-item relative flex min-h-7 cursor-default items-center gap-2', report, 'command item primitive');
  const commandGroupPrimitive = literalContaining(commandPath, 'cmdk-group-heading', report, 'command group primitive');
  const emptyPrimitive = literalContaining(commandPath, 'py-6 text-center text-ui-base/relaxed', report, 'empty primitive');
  const emptyUsage = literalContaining(dialogPath, 'px-4 py-5 text-foreground-subtle', report, 'command-center empty usage');
  const timestampClass = literalContaining(dialogPath, 'max-w-12 shrink-0 truncate font-sans text-ui-sm tracking-normal text-foreground-subtlest', report, 'conversation timestamp');
  const historyHeaderRow = literalContaining(dialogPath, 'flex items-center gap-2 px-3 pt-2 text-ui-sm font-medium text-foreground-subtle', report, 'history header row');
  const historyClearButton = literalContaining(dialogPath, 'ml-auto inline-grid size-6 place-items-center rounded-md', report, 'history clear button');
  const historyExpandButton = literalContaining(dialogPath, 'absolute top-1 right-3 inline-grid size-6 place-items-center rounded-md', report, 'history expand button');
  const historyCollapsedClass = literalContaining(dialogPath, 'max-h-[34px]', report, 'history collapsed height');
  const highlightMark = literalContaining(highlightPath, 'rounded-sm bg-accent font-semibold text-foreground', report, 'highlight mark');

  const mapped = {};
  const classSources = {
    dialogBase: quickpickPath, commandBase: quickpickPath, listBase: quickpickPath, itemBase: quickpickPath,
    shortcutPill: quickpickPath, metadataClass: quickpickPath, commandItemPrimitive: commandPath,
    commandGroupPrimitive: commandPath, emptyPrimitive: commandPath, highlightMark: highlightPath,
  };
  for (const [key, cls] of Object.entries({ dialogBase, commandBase, listBase, itemBase, shortcutPill, metadataClass, scopeBase, historyChip, historyRegion, headerRow, scopeTabsRow, inputRow, inputText, moreRow, snippetContainer, snippetTitle, snippetBody, commandItemPrimitive, commandGroupPrimitive, emptyPrimitive, emptyUsage, timestampClass, historyHeaderRow, historyClearButton, historyExpandButton, historyCollapsedClass, highlightMark })) {
    mapped[key] = mapTailwindClasses(cls);
    remapUnsupported(mapped[key], classSources[key] ?? dialogPath, report);
  }

  const dialogPrimitivePath = path.join(rootDir, 'packages/ui/src/components/ui/dialog.tsx');
  const overlayClass = literalContaining(dialogPrimitivePath, 'fixed inset-0 isolate z-50 bg-black/60', report, 'dialog overlay');
  const overlayMapped = mapTailwindClasses(overlayClass);
  const searchIconClass = classNameForElement(dialogPath, 'SearchIcon', report);
  const searchIconMapped = mapTailwindClasses(searchIconClass);
  const scopeIconMapped = mapTailwindClasses(classNameForElement(dialogPath, 'ListIcon', report));
  const rowIconMapped = mapTailwindClasses(classNameForElement(dialogPath, 'MessageSquareIcon', report));
  const stylesText = fs.existsSync(stylesPath) ? fs.readFileSync(stylesPath, 'utf8') : '';
  const uiBase = Number(stylesText.match(/--ui-font-size:\s*([0-9.]+)px/)?.[1] ?? 14);
  const historyVisibleChipThreshold = numericComparisonThreshold(dialogPath, 'entries.length', ts.SyntaxKind.GreaterThanToken, report, 'history expansion threshold');
  const dialogPositionLiteral = literalContaining(dialogPath, 'top-16 max-h-[calc(100dvh-4.5rem)]', report, 'dialog positioning');
  const listPositionLiteral = literalContaining(dialogPath, 'max-h-[min(440px,calc(100dvh-15rem))]', report, 'list max height');
  const smallMaxReserve = Number(dialogPositionLiteral.match(/calc\(100dvh-4\.5rem\)/)?.[0] ? 72 : 0);
  const largeMaxReserve = Number(dialogPositionLiteral.match(/calc\(100dvh-6rem\)/)?.[0] ? 96 : 0);
  const listReserve = Number(listPositionLiteral.match(/100dvh-15rem/)?.[0] ? 240 : 0);
  const listMaxWidth = Number(listPositionLiteral.match(/min\(440px/)?.[0] ? 440 : 0);

  const itemLineHeightEm = mapped.commandItemPrimitive.style.lineHeightEm ?? 1.625;
  const itemLineHeight = Math.round(uiBase * itemLineHeightEm * 1000) / 1000;
  const historyActionSize = requiredNumber(mapped.historyClearButton.style.width, 'history action size', report, dialogPath);
  const historyHeaderPaddingTop = requiredNumber(mapped.historyHeaderRow.style.padding?.top, 'history header top padding', report, dialogPath);
  const itemMinHeight = requiredNumber(mapped.itemBase.style.minHeight, 'item minimum height', report, quickpickPath);
  const itemPaddingY = requiredNumber(mapped.commandItemPrimitive.style.padding?.y, 'item vertical padding', report, commandPath);
  const itemEffectiveHeight = Math.max(itemMinHeight, itemLineHeight + itemPaddingY * 2);
  const groupHeadingPadXClass = commandGroupPrimitive.match(/cmdk-group-heading\]\]:(px-[^\s]+)/)?.[1] ?? 'px-2.5';
  const groupHeadingPadYClass = commandGroupPrimitive.match(/cmdk-group-heading\]\]:(py-[^\s]+)/)?.[1] ?? 'py-1.5';
  const groupHeadingPaddingX = requiredNumber(mapTailwindClasses(groupHeadingPadXClass).style.padding?.x, 'group heading horizontal padding', report, commandPath);
  const groupHeadingPaddingY = requiredNumber(mapTailwindClasses(groupHeadingPadYClass).style.padding?.y, 'group heading vertical padding', report, commandPath);
  const smallTopClass = dialogPositionLiteral.match(/(?:^|\s)(top-[0-9.]+)(?:\s|$)/)?.[1] ?? 'top-16';
  const largeTopClass = dialogPositionLiteral.match(/(?:^|\s)sm:(top-[0-9.]+)(?:\s|$)/)?.[1] ?? 'top-20';
  const spec = {
    dialogWidth: requiredNumber(mapped.dialogBase.style.maxWidth, 'dialog max width', report, quickpickPath),
    dialogRadius: requiredNumber(mapped.dialogBase.style.borderRadius, 'dialog radius', report, quickpickPath),
    dialogPadding: requiredNumber(mapped.commandBase.style.padding?.all ?? mapped.commandBase.style.padding?.x ?? mapped.commandBase.style.padding?.y, 'dialog command padding', report, quickpickPath),
    dialogBorderWidth: requiredNumber(mapped.dialogBase.style.borderWidth ?? 1, 'dialog border width', report, quickpickPath),
    backdropAlpha: requiredNumber(overlayMapped.style.background?.alpha, 'backdrop alpha', report, dialogPrimitivePath),
    smallBreakpoint: 640,
    smallTopInset: requiredNumber(mapTailwindClasses(smallTopClass).style.top, 'small viewport top inset', report, dialogPath),
    largeTopInset: requiredNumber(mapTailwindClasses(largeTopClass).style.top, 'large viewport top inset', report, dialogPath),
    smallMaxHeightReserve: requiredNumber(smallMaxReserve, 'small max-height reserve', report, dialogPath),
    largeMaxHeightReserve: requiredNumber(largeMaxReserve, 'large max-height reserve', report, dialogPath),
    listMaxHeight: requiredNumber(listMaxWidth, 'list max height', report, dialogPath),
    listViewportReserve: requiredNumber(listReserve, 'list viewport reserve', report, dialogPath),
    listPaddingX: requiredNumber(mapped.commandGroupPrimitive.style.padding?.x ?? mapped.commandGroupPrimitive.style.padding?.all, 'group horizontal padding', report, commandPath),
    listPaddingY: requiredNumber(mapped.listBase.style.padding?.y ?? mapped.listBase.style.padding?.all, 'list vertical padding', report, quickpickPath),
    headerPadding: requiredNumber(mapped.headerRow.style.padding?.x, 'header horizontal padding', report, dialogPath),
    inputHeight: requiredNumber(mapped.inputRow.style.height, 'input height', report, dialogPath),
    inputGap: requiredNumber(mapped.inputRow.style.gap, 'input gap', report, dialogPath),
    inputPaddingX: requiredNumber(mapped.inputRow.style.padding?.x, 'input horizontal padding', report, dialogPath),
    inputRadius: requiredNumber(mapped.inputRow.style.height / 2, 'input effective radius', report, dialogPath),
    inputBorderWidth: requiredNumber(mapped.inputRow.style.borderWidth, 'input border width', report, dialogPath),
    inputLineHeight: requiredNumber(mapped.inputText.style.lineHeight, 'input line height', report, dialogPath),
    searchIconSize: requiredNumber(searchIconMapped.style.width, 'search icon size', report, dialogPath),
    scopeRowMarginTop: requiredNumber(mapped.scopeTabsRow.style.margin?.top, 'scope row top margin', report, dialogPath),
    scopeRowGap: requiredNumber(mapped.scopeTabsRow.style.gap, 'scope row gap', report, dialogPath),
    scopeRowBottomPadding: requiredNumber(mapped.scopeTabsRow.style.padding?.bottom, 'scope row bottom padding', report, dialogPath),
    scopeButtonHeight: requiredNumber(mapped.scopeBase.style.height, 'scope button height', report, dialogPath),
    scopeButtonGap: requiredNumber(mapped.scopeBase.style.gap, 'scope button gap', report, dialogPath),
    scopeButtonPaddingX: requiredNumber(mapped.scopeBase.style.padding?.x, 'scope button horizontal padding', report, dialogPath),
    scopeButtonRadius: requiredNumber(mapped.scopeBase.style.height / 2, 'scope button radius', report, dialogPath),
    scopeButtonIconSize: requiredNumber(scopeIconMapped.style.width, 'scope button icon size', report, dialogPath),
    scopeButtonBorderWidth: requiredNumber(mapped.scopeBase.style.borderWidth, 'scope button border width', report, dialogPath),
    scopeButtonLineHeight: Math.round(uiBase * (mapped.scopeBase.style.lineHeightMultiplier ?? 1.5) * 1000) / 1000,
    groupPadding: requiredNumber(mapped.commandGroupPrimitive.style.padding?.x ?? mapped.commandGroupPrimitive.style.padding?.all, 'group padding', report, commandPath),
    groupHeadingPaddingX,
    groupHeadingPaddingY,
    groupHeadingEffectiveHeight: itemLineHeight + groupHeadingPaddingY * 2,
    itemMinHeight,
    itemGap: requiredNumber(mapped.commandItemPrimitive.style.gap, 'item gap', report, commandPath),
    itemPaddingX: requiredNumber(mapped.itemBase.style.padding?.x, 'item horizontal padding', report, quickpickPath),
    itemPaddingY,
    itemRadius: requiredNumber(mapped.itemBase.style.borderRadius, 'item radius', report, quickpickPath),
    itemIconSize: requiredNumber(rowIconMapped.style.width, 'item icon size', report, dialogPath),
    itemFontSize: uiBase,
    itemLineHeight,
    itemEffectiveHeight,
    snippetTitleLineHeight: requiredNumber(mapped.snippetTitle.style.lineHeight, 'snippet title line height', report, dialogPath),
    snippetLineHeight: requiredNumber(mapped.snippetBody.style.lineHeight, 'snippet body line height', report, dialogPath),
    snippetRowHeight: itemPaddingY * 2 + requiredNumber(mapped.snippetContainer.style.padding?.y, 'snippet container vertical padding', report, dialogPath) * 2 + requiredNumber(mapped.snippetTitle.style.lineHeight, 'snippet title line height', report, dialogPath) + requiredNumber(mapped.snippetBody.style.lineHeight, 'snippet body line height', report, dialogPath),
    plainConversationRowHeight: itemPaddingY * 2 + requiredNumber(mapped.snippetContainer.style.padding?.y, 'snippet container vertical padding', report, dialogPath) * 2 + requiredNumber(mapped.snippetTitle.style.lineHeight, 'snippet title line height', report, dialogPath),
    timestampFontSize: uiBase - 2,
    timestampLineHeight: itemLineHeight,
    timestampMaxWidth: requiredNumber(mapped.timestampClass.style.maxWidth, 'conversation timestamp max width', report, dialogPath),
    metadataMaxWidthRatio: requiredNumber((mapped.metadataClass.style.maxWidthPercent ?? 0) / 100, 'metadata max width ratio', report, quickpickPath),
    metadataLineHeight: Math.round(uiBase * (mapped.metadataClass.style.lineHeightMultiplier ?? 1.5) * 1000) / 1000,
    moreRowHeight: requiredNumber(mapped.moreRow.style.minHeight, 'more row height', report, dialogPath),
    moreRowGap: requiredNumber(mapped.moreRow.style.gap, 'more row gap', report, dialogPath),
    moreRowPaddingX: requiredNumber(mapped.moreRow.style.padding?.x, 'more row horizontal padding', report, dialogPath),
    moreRowLeftPadding: requiredNumber(mapped.moreRow.style.padding?.left, 'more row left padding', report, dialogPath),
    moreRowMarginTop: requiredNumber(mapped.moreRow.style.margin?.top, 'more row top margin', report, dialogPath),
    shortcutPillHeight: requiredNumber(mapped.shortcutPill.style.height, 'shortcut pill height', report, quickpickPath),
    shortcutPillMinWidth: requiredNumber(mapped.shortcutPill.style.minWidth, 'shortcut pill minimum width', report, quickpickPath),
    shortcutPillPaddingX: requiredNumber(mapped.shortcutPill.style.padding?.x, 'shortcut pill horizontal padding', report, quickpickPath),
    shortcutPillRadius: requiredNumber(mapped.shortcutPill.style.borderRadius, 'shortcut pill radius', report, quickpickPath),
    emptyPaddingX: requiredNumber(mapped.emptyUsage.style.padding?.x, 'empty horizontal padding', report, dialogPath),
    emptyPaddingY: requiredNumber(mapped.emptyUsage.style.padding?.y, 'empty vertical padding', report, dialogPath),
    sectionLimit,
    contextSectionLimit,
    fileResultLimit,
    taskResultLimit,
    historyLimit,
    historyHeaderPaddingX: requiredNumber(mapped.historyHeaderRow.style.padding?.x, 'history header horizontal padding', report, dialogPath),
    historyHeaderPaddingTop,
    historyHeaderGap: requiredNumber(mapped.historyHeaderRow.style.gap, 'history header gap', report, dialogPath),
    historyHeaderLineHeight: itemLineHeight,
    historyHeaderEffectiveHeight: Math.max(itemLineHeight, historyActionSize) + historyHeaderPaddingTop,
    historyCollapsedMaxHeight: requiredNumber(mapped.historyCollapsedClass.style.maxHeight, 'history collapsed max height', report, dialogPath),
    historyChipMinHeight: requiredNumber(mapped.historyChip.style.minHeight, 'history chip min height', report, dialogPath),
    historyChipMaxWidth: requiredNumber(mapped.historyChip.style.maxWidth, 'history chip max width', report, dialogPath),
    historyChipGap: requiredNumber(mapped.historyChip.style.gap, 'history chip gap', report, dialogPath),
    historyChipPaddingX: requiredNumber(mapped.historyChip.style.padding?.x, 'history chip horizontal padding', report, dialogPath),
    historyChipPaddingY: requiredNumber(mapped.historyChip.style.padding?.y, 'history chip vertical padding', report, dialogPath),
    historyChipBorderWidth: requiredNumber(mapped.historyChip.style.borderWidth, 'history chip border width', report, dialogPath),
    historyRegionGap: requiredNumber(mapped.historyRegion.style.gap, 'history region gap', report, dialogPath),
    historyRegionPaddingX: requiredNumber(mapped.historyRegion.style.padding?.x, 'history region horizontal padding', report, dialogPath),
    historyRegionPaddingTop: requiredNumber(mapped.historyRegion.style.padding?.top, 'history region top padding', report, dialogPath),
    historyRegionPaddingBottom: requiredNumber(mapped.historyRegion.style.padding?.bottom, 'history region bottom padding', report, dialogPath),
    historyRegionPaddingRight: requiredNumber(mapped.historyRegion.style.padding?.right, 'history region right padding', report, dialogPath),
    historyActionSize,
    historyActionIconSize: requiredNumber(mapTailwindClasses(classNameForElement(dialogPath, 'Trash2Icon', report)).style.width, 'history action icon size', report, dialogPath),
    historyActionRadius: requiredNumber(mapped.historyClearButton.style.borderRadius, 'history action radius', report, dialogPath),
    historyExpandTop: requiredNumber(mapped.historyExpandButton.style.top, 'history expand top offset', report, dialogPath),
    historyExpandRight: requiredNumber(mapped.historyExpandButton.style.right, 'history expand right offset', report, dialogPath),
    historyVisibleChipThreshold,
    highlightRadius: requiredNumber(mapped.highlightMark.style.borderRadius, 'highlight radius', report, highlightPath),
  };

  const labels = {
    placeholder: readLocaleString(localePath, 'commandCenter.placeholder', report),
    noResults: readLocaleString(localePath, 'commandCenter.noResults', report),
    scopeAll: readLocaleString(localePath, 'commandCenter.scope.all', report),
    scopeCommands: readLocaleString(localePath, 'commandCenter.scope.commands', report),
    scopeConversations: readLocaleString(localePath, 'commandCenter.scope.conversations', report),
    scopeFiles: readLocaleString(localePath, 'commandCenter.scope.files', report),
    history: readLocaleString(localePath, 'commandCenter.history', report),
    moreResults: readLocaleString(localePath, 'commandCenter.moreResults', report),
    recentChanges: readLocaleString(localePath, 'commandCenter.section.recentChanges', report),
    recentTasks: readLocaleString(localePath, 'commandCenter.section.recentTasks', report),
    conversations: readLocaleString(localePath, 'commandCenter.section.conversations', report),
    files: readLocaleString(localePath, 'commandCenter.section.files', report),
    emptyRecentChanges: readLocaleString(localePath, 'commandCenter.empty.recentChanges', report),
    emptyRecentTasks: readLocaleString(localePath, 'commandCenter.empty.recentTasks', report),
    sectionSuggested: readLocaleString(localePath, 'quickPick.section.suggested', report),
    sectionChat: readLocaleString(localePath, 'quickPick.section.chat', report),
    sectionNavigation: readLocaleString(localePath, 'quickPick.section.navigation', report),
    sectionPanels: readLocaleString(localePath, 'quickPick.section.panels', report),
    sectionConfigure: readLocaleString(localePath, 'quickPick.section.configure', report),
    sectionApp: readLocaleString(localePath, 'quickPick.section.app', report),
  };
  const semantics = {
    queryPrefixes: { commands: '>', conversations: '#', files: '@' },
    dedupeHistoryByQueryOnly: true,
    expansionResetsOnQueryOrScopeChange: true,
    activeTaskExcludedFromRecentTasks: true,
    searchOrder: ['commands', 'conversations', 'files'],
    defaultOrder: ['recentChanges', 'recentTasks', 'commands'],
  };

  const fields = Object.entries(spec).map(([key, value]) => [snake(key), value]);
  const blood = `// @generated by tools/zcode-ui-port from ZCode Command Center source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeCommandCenterSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_command_center_spec() -> ZCodeCommandCenterSpec {
    ZCodeCommandCenterSpec {}
}

${Object.entries(labels).map(([key, value]) => `pub fn zcode_command_center_${snake(key)}() -> str { ${bloodString(value)} }`).join('\n')}

pub fn zcode_command_center_scope_prefix(scope: str) -> str {
    if scope == "commands" { return ">" }
    if scope == "conversations" { return "#" }
    if scope == "files" { return "@" }
    ""
}
`;
  return { spec, labels, semantics, blood, report, boundaries: adapterBoundaries(dialogPath, quickpickPath, highlightPath) };
}

export function writeGeneratedCommandCenter(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodCommandCenter(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
