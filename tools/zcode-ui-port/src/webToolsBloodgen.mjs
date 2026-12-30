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
function jsxIconSize(filePath, tagName, key, report) {
  let className = '';
  visitNodes(filePath, (node, source) => {
    if (className || !ts.isJsxSelfClosingElement(node) || node.tagName.getText(source) !== tagName) return;
    for (const prop of node.attributes.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== 'className') continue;
      if (prop.initializer && ts.isStringLiteral(prop.initializer)) className = prop.initializer.text;
    }
  });
  if (!className) {
    report.push({ source: filePath, reason: `${key} icon class attribute missing`, impact: 'icon geometry cannot be generated faithfully' });
    return 0;
  }
  const mapped = mapTailwindClasses(className);
  for (const item of mapped.unsupported) report.push({ source: filePath, reason: `unsupported icon Tailwind utility: ${item}`, impact: 'icon geometry cannot be generated faithfully' });
  return typeof mapped.style.width === 'number' && mapped.style.width === mapped.style.height ? mapped.style.width : 0;
}

function jsxAttributeText(filePath, elementName, attributeName) {
  let found = '';
  visitNodes(filePath, (node, source) => {
    if (found || !(ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) return;
    if (node.tagName.getText(source) !== elementName) return;
    for (const prop of node.attributes.properties) {
      if (!ts.isJsxAttribute(prop) || prop.name.getText(source) !== attributeName) continue;
      if (!prop.initializer) {
        found = 'true';
      } else if (ts.isStringLiteral(prop.initializer)) {
        found = prop.initializer.text;
      } else if (ts.isJsxExpression(prop.initializer)) {
        const expression = prop.initializer.expression;
        found = expression ? expression.getText(source) : 'true';
      }
      return;
    }
  });
  return found;
}
function localeValue(localePath, id) {
  const text = fs.existsSync(localePath) ? fs.readFileSync(localePath, 'utf8') : '';
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.match(new RegExp(`["']${escaped}["']\\s*:\\s*["']([^"']+)["']`))?.[1] ?? '';
}
function requiredString(value, key, report, source) {
  if (!value) report.push({ source, reason: `required semantic string missing: ${key}`, impact: 'falling back would hide a conversion failure' });
  return value || '';
}
function adapterBoundaries(webFetchPath, searchPath) {
  return [
    {
      source: sourceLocation(searchPath, 'parsed_cmd'),
      reason: 'ZCode search summaries understand legacy parsed_cmd, cwd, glob/grep and several alternate query fields',
      currentHandling: 'Astracode web_search/search_files use their real query argument and list_dir uses its real path argument; alternate legacy payload shapes are not synthesized',
      impact: 'native Astracode tool rows match the same visible summary pattern, while imported legacy transcripts can be less specific',
      futureSolution: 'extend the adapter input projector after the session protocol preserves those legacy payload shapes',
    },
    {
      source: sourceLocation(webFetchPath, 'statusTooltip'),
      reason: 'ZCode failure text uses the shared rich status tooltip/copy treatment',
      currentHandling: 'Astracode uses its existing failure status and tooltip primitive',
      impact: 'successful rows align, while failure tooltip content/copy behavior is not yet fully 1:1',
      futureSolution: 'finish the shared failure-status tooltip migration once for all tool rows',
    },
  ];
}

export function generateBloodWebTools(zcodeRoot, upstream = {}) {
  const rootDir = fs.existsSync(zcodeRoot) && fs.statSync(zcodeRoot).isDirectory() ? zcodeRoot : path.resolve(path.dirname(zcodeRoot), '../../../..');
  const webFetchPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/renderers/web-fetch.tsx');
  const searchPath = path.join(rootDir, 'packages/ui/src/ToolCallBlocks/renderers/search.tsx');
  const groupingPath = path.join(rootDir, 'packages/ui/src/v4/conversationAssistantWorkItems.ts');
  const localePath = path.join(rootDir, 'packages/ui/src/i18n/locales/en-US.ts');
  const report = [];
  const webText = fs.existsSync(webFetchPath) ? fs.readFileSync(webFetchPath, 'utf8') : '';
  const searchText = fs.existsSync(searchPath) ? fs.readFileSync(searchPath, 'utf8') : '';
  const groupingText = fs.existsSync(groupingPath) ? fs.readFileSync(groupingPath, 'utf8') : '';
  const webIconSize = requiredNumber(jsxIconSize(webFetchPath, 'GlobeIcon', 'web fetch', report), 'web fetch icon size', report, webFetchPath);
  const searchIconSize = requiredNumber(jsxIconSize(searchPath, 'SearchIcon', 'search', report), 'search icon size', report, searchPath);
  const webCanToggle = jsxAttributeText(webFetchPath, 'ToolLayout', 'canToggle');
  const webContent = jsxAttributeText(webFetchPath, 'ToolLayout', 'content');
  const searchCanToggle = jsxAttributeText(searchPath, 'ToolLayout', 'canToggle');
  const searchContent = jsxAttributeText(searchPath, 'ToolLayout', 'content');
  const fetchingLabel = requiredString(localeValue(localePath, 'chat.toolCall.webFetch.fetching'), 'web fetch running label', report, localePath);
  const fetchLabel = requiredString(localeValue(localePath, 'chat.toolCall.kind.webFetch'), 'web fetch completed label', report, localePath);
  const searchingLabel = requiredString(localeValue(localePath, 'chat.toolCall.search.searching'), 'search running label', report, localePath);
  const searchedLabel = requiredString(localeValue(localePath, 'chat.toolCall.search.searched'), 'search completed label', report, localePath);
  if (!webText.includes('.url')) report.push({ source: webFetchPath, reason: 'web fetch URL input projection missing', impact: 'primary URL semantics cannot be verified' });
  if (!searchText.includes('"query"')) report.push({ source: searchPath, reason: 'search query input projection missing', impact: 'primary query semantics cannot be verified' });
  if (webCanToggle !== 'false') report.push({ source: webFetchPath, reason: 'web fetch canToggle={false} missing', impact: 'non-expandable behavior cannot be verified' });
  if (searchCanToggle !== 'false') report.push({ source: searchPath, reason: 'search canToggle={false} missing', impact: 'non-expandable behavior cannot be verified' });
  if (webContent !== 'null') report.push({ source: webFetchPath, reason: 'web fetch content={null} missing', impact: 'empty detail behavior cannot be verified' });
  if (searchContent !== 'null') report.push({ source: searchPath, reason: 'search content={null} missing', impact: 'empty detail behavior cannot be verified' });
  const spec = {
    webFetchIconSize: webIconSize,
    webFetchCanToggle: webCanToggle === 'true' ? 1 : 0,
    webFetchDetailEnabled: webContent === 'null' ? 0 : 1,
    webFetchExploreGroup: groupingText.includes('"web-fetch"') ? 1 : 0,
    webFetchPrimaryUsesUrl: webText.includes('.url') ? 1 : 0,
    searchIconSize,
    searchCanToggle: searchCanToggle === 'true' ? 1 : 0,
    searchDetailEnabled: searchContent === 'null' ? 0 : 1,
    searchExploreGroup: groupingText.includes('"search"') ? 1 : 0,
    searchPrimaryUsesQuery: searchText.includes('"query"') ? 1 : 0,
  };
  const fields = Object.entries(spec).map(([key, value]) => [key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`), value]);
  const source = `// @generated by tools/zcode-ui-port from ZCode web/search tool source. Do not edit by hand.
// Source: ${upstream.repository ?? 'https://github.com/zai-org/zcode'} @ ${upstream.commit ?? 'unpinned'}
// License: ZCode first-party source is Apache-2.0; see upstream notices.
namespace desktop

@derive(Copy)
pub struct ZCodeWebToolsSpec {
${fields.map(([name, value]) => `    pub ${name}: f32 = ${bloodFloat(value)}`).join('\n')}
}

pub fn zcode_web_tools_spec() -> ZCodeWebToolsSpec {
    ZCodeWebToolsSpec {}
}

pub fn zcode_web_fetch_kind_label(running: bool) -> str {
    if running { "${fetchingLabel}" } else { "${fetchLabel}" }
}

pub fn zcode_search_kind_label(running: bool) -> str {
    if running { "${searchingLabel}" } else { "${searchedLabel}" }
}
`;
  return { spec, blood: source, report, boundaries: adapterBoundaries(webFetchPath, searchPath) };
}

export function writeGeneratedWebTools(zcodeRoot, outPath, upstream = {}) {
  const generated = generateBloodWebTools(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, generated.blood);
  return generated;
}
