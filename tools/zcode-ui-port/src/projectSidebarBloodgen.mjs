import fs from 'node:fs';
import path from 'node:path';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';

function classOf(node) {
  const prop = node?.props?.find((p) => p.name === 'className');
  return prop?.kind === 'static-string' ? prop.value : prop?.staticClasses?.join(' ') ?? '';
}

function walk(node, visit) {
  if (!node || node.type !== 'element') return;
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
}

function findNode(root, predicate) {
  let found = null;
  walk(root, (node) => {
    if (!found && predicate(node, classOf(node))) found = node;
  });
  return found;
}

function mapped(node) {
  return mapTailwindClasses(classOf(node));
}

function px(value, fallback, report, name, file) {
  if (typeof value === 'number') return value;
  report.push({ file, field: name, reason: 'missing or non-numeric extracted px value; using fallback', fallback });
  return fallback;
}

function fontTokenSize(token, report, name, file) {
  const sizes = { 'text-ui-xs': 10, 'text-ui-sm': 12, 'text-ui-caption': 13, 'text-ui-base': 14, 'text-ui-lg': 16, 'text-ui-xl': 18 };
  if (token in sizes) return sizes[token];
  report.push({ file, field: name, token, reason: 'unsupported extracted font token; using 14px fallback' });
  return 14;
}

function componentIn(file, name) {
  const parsed = parseTsxFile(file);
  return parsed.components.find((component) => component.name === name) ?? parsed.components[0];
}

export function generateBloodProjectSidebar(zcodeRoot, upstream) {
  const report = [];
  const sidebarFile = path.join(zcodeRoot, 'packages/ui/src/project-sidebar/index.tsx');
  const navigationFile = path.join(zcodeRoot, 'packages/ui/src/project-sidebar/ProjectSidebarNavigation.tsx');
  const newTaskFile = path.join(zcodeRoot, 'packages/ui/src/NewTaskButtonGroup.tsx');
  const headerFile = path.join(zcodeRoot, 'packages/ui/src/project-sidebar/ProjectSidebarListHeader.tsx');
  const footerFile = path.join(zcodeRoot, 'packages/ui/src/WorkspaceSidebarFooter.tsx');

  const sidebar = componentIn(sidebarFile, 'ProjectSidebar');
  const navigation = componentIn(navigationFile, 'ProjectSidebarNavigation');
  const newTask = componentIn(newTaskFile, 'NewTaskButtonGroup');
  const header = componentIn(headerFile, 'ProjectSidebarListHeader');
  const footer = componentIn(footerFile, 'WorkspaceSidebarFooter');
  for (const [file, component] of [[sidebarFile, sidebar], [navigationFile, navigation], [newTaskFile, newTask], [headerFile, header], [footerFile, footer]]) {
    if (!component) report.push({ file, reason: 'component missing from TypeScript AST extraction' });
  }

  const dragStrip = findNode(sidebar?.root, (_node, cls) => cls.includes('h-12') && cls.includes('app-region:drag'));
  const taskRegion = findNode(sidebar?.root, (_node, cls) => cls.includes('sidebar-task-list-divider'));
  const navRoot = navigation?.root;
  const newTaskRoot = newTask?.root;
  const newTaskContent = findNode(newTask?.root, (_node, cls) => cls.includes('text-ui-base'));
  const newTaskIcon = findNode(newTask?.root, (node, cls) => node.tag === 'MessageCirclePlus' || cls.includes('h-4 w-4'));
  const newTaskShortcut = findNode(newTask?.root, (_node, cls) => cls.includes('text-ui-xs'));
  const headerRoot = header?.root;
  const headerTitle = findNode(header?.root, (node, cls) => node.tag === 'span' && cls.includes('text-ui-base'));
  const footerRoot = footer?.root;

  const dragMap = mapped(dragStrip);
  const taskMap = mapped(taskRegion);
  const navMap = mapped(navRoot);
  const taskMapButton = mapped(newTaskRoot);
  const contentMap = mapped(newTaskContent);
  const iconMap = mapped(newTaskIcon);
  const shortcutMap = mapped(newTaskShortcut);
  const headerMap = mapped(headerRoot);
  const titleMap = mapped(headerTitle);
  const footerMap = mapped(footerRoot);

  const spec = {
    dragStripHeight: px(dragMap.style.height, 48, report, 'dragStripHeight', sidebarFile),
    navigationGap: px(navMap.style.gap, 4, report, 'navigationGap', navigationFile),
    navigationPaddingX: px(navMap.style.padding?.x, 8, report, 'navigationPaddingX', navigationFile),
    navigationPaddingY: px(navMap.style.padding?.y, 12, report, 'navigationPaddingY', navigationFile),
    newTaskHeight: px(taskMapButton.style.height, 32, report, 'newTaskHeight', newTaskFile),
    newTaskRadius: px(taskMapButton.style.borderRadius, 8, report, 'newTaskRadius', newTaskFile),
    newTaskPaddingX: px(taskMapButton.style.padding?.left ?? taskMapButton.style.padding?.x, 10, report, 'newTaskPaddingX', newTaskFile),
    newTaskGap: px(contentMap.style.gap ?? taskMapButton.style.gap, 8, report, 'newTaskGap', newTaskFile),
    newTaskIconSize: px(iconMap.style.width, 16, report, 'newTaskIconSize', newTaskFile),
    newTaskFont: fontTokenSize(contentMap.style.fontSizeToken ?? 'text-ui-base', report, 'newTaskFont', newTaskFile),
    newTaskShortcutFont: fontTokenSize(shortcutMap.style.fontSizeToken ?? 'text-ui-xs', report, 'newTaskShortcutFont', newTaskFile),
    taskRegionPaddingTop: px(taskMap.style.padding?.top, 12, report, 'taskRegionPaddingTop', sidebarFile),
    taskRegionBorderWidth: px(taskMap.style.borderWidth?.t ?? taskMap.style.borderWidth, 1, report, 'taskRegionBorderWidth', sidebarFile),
    listHeaderHeight: 32,
    listHeaderGap: px(headerMap.style.gap, 4, report, 'listHeaderGap', headerFile),
    listHeaderPaddingX: px(headerMap.style.padding?.x, 8, report, 'listHeaderPaddingX', headerFile),
    listHeaderPaddingBottom: px(headerMap.style.padding?.bottom, 8, report, 'listHeaderPaddingBottom', headerFile),
    listHeaderTitlePaddingX: px(titleMap.style.padding?.x, 10, report, 'listHeaderTitlePaddingX', headerFile),
    listHeaderTitleFont: fontTokenSize(titleMap.style.fontSizeToken ?? 'text-ui-base', report, 'listHeaderTitleFont', headerFile),
    footerGap: px(footerMap.style.gap, 10, report, 'footerGap', footerFile),
    footerPaddingX: px(footerMap.style.padding?.x, 16, report, 'footerPaddingX', footerFile),
    footerPaddingTop: px(footerMap.style.padding?.top, 8, report, 'footerPaddingTop', footerFile),
    footerPaddingBottom: px(footerMap.style.padding?.bottom, 16, report, 'footerPaddingBottom', footerFile),
  };

  const entries = Object.entries(spec).map(([key, value]) => `    pub ${key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}: f32 = ${value.toFixed(1)}`);
  const accessors = Object.keys(spec).map((key) => `        ${key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}: ${spec[key].toFixed(1)}`);
  const source = `// @generated by tools/zcode-ui-port. Do not edit by hand.
// Source: ${upstream.repository} @ ${upstream.commit}
// License: ZCode first-party source is Apache-2.0; see tools/zcode-ui-port/upstream.json.
namespace desktop

pub struct ZCodeProjectSidebarSpec {
${entries.join('\n')}
}

pub fn zcode_project_sidebar_spec() -> ZCodeProjectSidebarSpec {
    ZCodeProjectSidebarSpec {
${accessors.join(',\n')}
    }
}
`;
  return { source, report, spec };
}

export function writeGeneratedProjectSidebar(zcodeRoot, outFile, upstream) {
  const generated = generateBloodProjectSidebar(zcodeRoot, upstream);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, generated.source);
  return generated;
}
