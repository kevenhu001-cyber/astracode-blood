#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadZCodeThemes, colorToCss } from './cssTokens.mjs';
import { generateBloodTokens } from './bloodgen.mjs';
import { parseTsxFile } from './tsxAst.mjs';
import { mapTailwindClasses } from './tailwind.mjs';
import { writeGeneratedButton } from './componentBloodgen.mjs';
import { writeGeneratedSwitch } from './primitiveBloodgen.mjs';
import { writeGeneratedDraftEmptyState } from './draftEmptyStateBloodgen.mjs';
import { writeGeneratedWorkspaceShell } from './shellBloodgen.mjs';
import { writeGeneratedProjectSidebar } from './projectSidebarBloodgen.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const toolRoot = path.resolve(here, '..');
const repoRoot = path.resolve(toolRoot, '..', '..');
const upstream = JSON.parse(fs.readFileSync(path.join(toolRoot, 'upstream.json'), 'utf8'));

function argValue(name, fallback) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback;
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

function extractTokens() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const stylesPath = path.join(zcodeRoot, 'packages/ui/src/styles.css');
  const { themes, unsupported } = loadZCodeThemes(stylesPath);
  const generated = generateBloodTokens(themes, upstream);
  const out = path.resolve(argValue('--out', path.join(repoRoot, 'desktop/zcode_tokens_generated.blood')));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, generated.source);
  const report = {
    upstream,
    source: stylesPath,
    generated: out,
    themes: Object.fromEntries(Object.entries(themes).map(([name, theme]) => [name, {
      tokens: Object.keys(theme.resolved).length,
      sample: Object.fromEntries(['color-background', 'color-sidebar', 'color-panel', 'color-card', 'color-input', 'color-border', 'color-foreground', 'color-primary'].filter((x) => x in theme.resolved).map((x) => [x, Array.isArray(theme.resolved[x]) ? colorToCss(theme.resolved[x]) : theme.resolved[x]])),
    }])),
    unsupported: unsupported.concat(generated.report),
  };
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/tokens-report.json')));
  writeJson(reportPath, report);
  console.log(`tokens: wrote ${path.relative(repoRoot, out)}; report ${path.relative(repoRoot, reportPath)}`);
}

function enrichNode(node, unsupported) {
  if (!node || node.type !== 'element') return node;
  const copy = { ...node };
  const classProp = copy.props?.find((p) => p.name === 'className');
  const cls = classProp?.kind === 'static-string' ? classProp.value : classProp?.staticClasses?.join(' ');
  if (cls) {
    const mapped = mapTailwindClasses(cls);
    copy.tailwind = mapped;
    for (const item of mapped.unsupported) unsupported.push({ node: copy.tag, className: item, reason: 'unsupported Tailwind utility or variant' });
  }
  copy.children = copy.children?.map((child) => enrichNode(child, unsupported)) ?? [];
  return copy;
}

function extractComponent(explicitFile = null) {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const file = path.resolve(explicitFile ?? argValue('--file', path.join(zcodeRoot, 'packages/ui/src/components/ui/button.tsx')));
  const parsed = parseTsxFile(file);
  const unsupported = [...parsed.unsupported];
  const components = parsed.components.map((component) => ({ ...component, root: enrichNode(component.root, unsupported) }));
  const cvaDefinitions = parsed.cvaDefinitions.map((def) => ({
    ...def,
    baseMapped: mapTailwindClasses(def.base),
    variants: def.variants.map((group) => ({
      ...group,
      values: Object.fromEntries(Object.entries(group.values).map(([key, value]) => [key, { raw: value, mapped: mapTailwindClasses(value) }])),
    })),
  }));
  const ir = { upstream, source: file, components, cvaDefinitions, constDeclarations: parsed.constDeclarations ?? {} };
  const out = path.resolve(argValue('--out', path.join(toolRoot, 'intermediate', `${path.basename(file).replace(/\.tsx$/, '')}.ir.json`)));
  writeJson(out, ir);
  let generatedBlood = null;
  let generationReport = [];
  let bloodOut = null;
  if (cvaDefinitions.some((x) => x.name === 'buttonVariants')) {
    bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_button_generated.blood')));
    generatedBlood = writeGeneratedButton(out, bloodOut, upstream);
    generationReport = generatedBlood.report;
  } else if (components.some((x) => x.name === 'Switch')) {
    bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_switch_generated.blood')));
    generatedBlood = writeGeneratedSwitch(out, bloodOut, upstream);
    generationReport = generatedBlood.report;
  } else if (components.some((x) => x.name === 'ConversationDraftEmptyState')) {
    bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_draft_empty_generated.blood')));
    generatedBlood = writeGeneratedDraftEmptyState(out, bloodOut, upstream);
    generationReport = generatedBlood.report;
  }
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports', `${path.basename(file).replace(/\.tsx$/, '')}-component-report.json`)));
  writeJson(reportPath, { upstream, source: file, intermediate: out, components: components.length, cvaDefinitions: cvaDefinitions.length, generatedBlood: bloodOut, unsupported: unsupported.concat(generationReport) });
  console.log(`component: wrote ${path.relative(repoRoot, out)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractShell() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const file = path.resolve(argValue('--file', path.join(zcodeRoot, 'packages/ui/src/app-shell/WorkspaceShellLayout.tsx')));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_workspace_shell_generated.blood')));
  const generated = writeGeneratedWorkspaceShell(file, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/WorkspaceShellLayout-shell-report.json')));
  writeJson(reportPath, { upstream, source: file, generatedBlood: bloodOut, extractedConstants: generated.constants, unsupported: generated.report });
  console.log(`shell: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractProjectSidebar() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_project_sidebar_generated.blood')));
  const generated = writeGeneratedProjectSidebar(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/project-sidebar-report.json')));
  writeJson(reportPath, { upstream, generatedBlood: bloodOut, extractedSpec: generated.spec, unsupported: generated.report });
  console.log(`sidebar: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

const command = process.argv[2] ?? 'all';
if (command === 'all') {
  extractTokens();
  extractComponent(path.join(path.resolve(argValue('--zcode', upstream.localCheckout)), 'packages/ui/src/components/ui/button.tsx'));
  extractComponent(path.join(path.resolve(argValue('--zcode', upstream.localCheckout)), 'packages/ui/src/components/ui/switch.tsx'));
  extractComponent(path.join(path.resolve(argValue('--zcode', upstream.localCheckout)), 'packages/ui/src/v4/ConversationDraftEmptyState.tsx'));
  extractShell();
  extractProjectSidebar();
} else {
  if (command === 'tokens') extractTokens();
  if (command === 'component') extractComponent();
  if (command === 'shell') extractShell();
  if (command === 'sidebar') extractProjectSidebar();
}
if (!['tokens', 'component', 'shell', 'sidebar', 'all'].includes(command)) {
  console.error(`unknown command ${command}`);
  process.exit(2);
}
