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
import { writeGeneratedComposer } from './composerBloodgen.mjs';
import { writeGeneratedProviderSettings } from './providerSettingsBloodgen.mjs';
import { writeGeneratedSettingsFrame } from './settingsFrameBloodgen.mjs';
import { writeGeneratedMemorySettings } from './memorySettingsBloodgen.mjs';
import { writeGeneratedPersonalization } from './personalizationBloodgen.mjs';
import { writeGeneratedWorkspaceFileSearch } from './workspaceFileSearchBloodgen.mjs';
import { writeGeneratedProviderModels } from './providerModelsBloodgen.mjs';
import { writeGeneratedProviderModelDialog } from './providerModelDialogBloodgen.mjs';
import { writeGeneratedProviderDetail } from './providerDetailBloodgen.mjs';
import { writeGeneratedUserMessage } from './userMessageBloodgen.mjs';
import { writeGeneratedUserInputBody } from './userInputBodyBloodgen.mjs';
import { writeGeneratedUserRowActions } from './userRowActionsBloodgen.mjs';
import { writeGeneratedTooltip } from './tooltipBloodgen.mjs';
import { writeGeneratedToast } from './toastBloodgen.mjs';
import { writeGeneratedCommandCenter } from './commandCenterBloodgen.mjs';
import { writeGeneratedControlHint } from './controlHintBloodgen.mjs';
import { writeGeneratedToolExecute } from './toolExecuteBloodgen.mjs';
import { writeGeneratedToolSummary } from './toolSummaryBloodgen.mjs';
import { writeGeneratedReasoning } from './reasoningBloodgen.mjs';
import { writeGeneratedReadTool } from './readToolBloodgen.mjs';
import { writeGeneratedInlineDiff } from './inlineDiffBloodgen.mjs';
import { writeGeneratedWebTools } from './webToolsBloodgen.mjs';
import { writeGeneratedSkillTool } from './skillToolBloodgen.mjs';
import { writeGeneratedFallbackTool } from './fallbackToolBloodgen.mjs';
import { writeGeneratedMcpTool } from './mcpToolBloodgen.mjs';
import { writeGeneratedAgentTool } from './agentToolBloodgen.mjs';
import { writeGeneratedTaskOutputTool } from './taskOutputBloodgen.mjs';
import { writeGeneratedTodoTool } from './todoToolBloodgen.mjs';
import { writeGeneratedTaskStopTool } from './taskStopBloodgen.mjs';
import { writeGeneratedSwitchModeTool } from './switchModeBloodgen.mjs';
import { writeGeneratedEditTool } from './editToolBloodgen.mjs';
import { writeGeneratedPermission } from './permissionBloodgen.mjs';
import { writeGeneratedCommands } from './commandsBloodgen.mjs';
import { writeGeneratedSkills } from './skillsBloodgen.mjs';
import { writeGeneratedHooks } from './hooksBloodgen.mjs';
import { writeGeneratedBehaviorSettings } from './behaviorSettingsBloodgen.mjs';
import { writeGeneratedAppearanceSettings } from './appearanceSettingsBloodgen.mjs';
import { writeGeneratedTerminalSettings } from './terminalSettingsBloodgen.mjs';
import { writeGeneratedShortcutSettings } from './shortcutSettingsBloodgen.mjs';
import { writeGeneratedSidePaneFullView } from './sidePaneFullViewBloodgen.mjs';
import { writeGeneratedSubagents } from './subagentsBloodgen.mjs';
import { writeGeneratedMcpSettings } from './mcpSettingsBloodgen.mjs';
import { writeGeneratedSkillsImport } from './skillsImportBloodgen.mjs';
import { writeGeneratedSkillCreator } from './generateSkillCreator.mjs';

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

function extractComposer() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_composer_generated.blood')));
  const generated = writeGeneratedComposer(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/composer-report.json')));
  writeJson(reportPath, { upstream, generatedBlood: bloodOut, extractedSpec: generated.spec, unsupported: generated.report, adapterBoundaries: generated.boundaries });
  console.log(`composer: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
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
  if (!node) return node;
  if (node.type === 'conditional') {
    return { ...node, whenTrue: enrichNode(node.whenTrue, unsupported), whenFalse: enrichNode(node.whenFalse, unsupported) };
  }
  if (node.type === 'list') {
    return { ...node, item: enrichNode(node.item, unsupported) };
  }
  if (node.type === 'expression' && node.child) {
    return { ...node, child: enrichNode(node.child, unsupported) };
  }
  if (node.type !== 'element') return node;
  const copy = { ...node };
  const classProp = copy.props?.find((p) => p.name === 'className');
  const cls = classProp?.kind === 'static-string' ? classProp.value : classProp?.staticClasses?.join(' ');
  if (cls) {
    const mapped = mapTailwindClasses(cls);
    copy.tailwind = mapped;
    for (const item of mapped.unsupported) unsupported.push({ node: copy.tag, className: item, reason: 'unsupported Tailwind utility or variant' });
  }
  if (classProp?.conditionalClasses?.length) {
    copy.conditionalTailwind = classProp.conditionalClasses.map((conditional) => {
      const trueClasses = conditional.whenTrue.join(' ');
      const falseClasses = conditional.whenFalse.join(' ');
      const whenTrue = trueClasses ? mapTailwindClasses(trueClasses) : { style: {}, unsupported: [] };
      const whenFalse = falseClasses ? mapTailwindClasses(falseClasses) : { style: {}, unsupported: [] };
      for (const item of whenTrue.unsupported.concat(whenFalse.unsupported)) unsupported.push({ node: copy.tag, className: item, condition: conditional.condition, reason: 'unsupported conditional Tailwind utility or variant' });
      return { ...conditional, whenTrueMapped: whenTrue, whenFalseMapped: whenFalse };
    });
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
    generatedBlood = writeGeneratedDraftEmptyState(out, bloodOut, { ...upstream, localCheckout: zcodeRoot });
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
  writeJson(reportPath, { upstream, generatedBlood: bloodOut, extractedSpec: generated.spec, unsupported: generated.report, adapterBoundaries: generated.boundaries });
  console.log(`sidebar: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractToast() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_toast_generated.blood')));
  const generated = writeGeneratedToast(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/toast-report.json')));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: generated.boundaries,
  });
  console.log(`toast: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractCommandCenter() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_command_center_generated.blood')));
  const generated = writeGeneratedCommandCenter(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/command-center-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    semantics: generated.semantics,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`command-center: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractProviderSettings() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_provider_settings_generated.blood')));
  const generated = writeGeneratedProviderSettings(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/provider-settings-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`provider-settings: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractMemorySettings() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_memory_settings_generated.blood')));
  const generated = writeGeneratedMemorySettings(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/memory-settings-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`memory-settings: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractPersonalization() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_personalization_generated.blood')));
  const generated = writeGeneratedPersonalization(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/personalization-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`personalization: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractWorkspaceFileSearch() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_workspace_file_search_generated.blood')));
  const generated = writeGeneratedWorkspaceFileSearch(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/workspace-file-search-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`workspace-file-search: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractProviderModels() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_provider_models_generated.blood')));
  const generated = writeGeneratedProviderModels(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/provider-models-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`provider-models: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractProviderModelDialog() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_provider_model_dialog_generated.blood')));
  const generated = writeGeneratedProviderModelDialog(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/provider-model-dialog-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`provider-model-dialog: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractProviderDetail() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_provider_detail_generated.blood')));
  const generated = writeGeneratedProviderDetail(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/provider-detail-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`provider-detail: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractUserMessage() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_user_message_generated.blood')));
  const generated = writeGeneratedUserMessage(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/user-message-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`user-message: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractUserInputBody() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_user_input_body_generated.blood')));
  const generated = writeGeneratedUserInputBody(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/user-input-body-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`user-input-body: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractUserRowActions() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_user_row_actions_generated.blood')));
  const generated = writeGeneratedUserRowActions(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/user-row-actions-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`user-row-actions: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractTooltip() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_tooltip_generated.blood')));
  const generated = writeGeneratedTooltip(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/tooltip-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`tooltip: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractControlHint() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_control_hint_generated.blood')));
  const generated = writeGeneratedControlHint(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/control-hint-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`control-hint: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractToolExecute() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_tool_execute_generated.blood')));
  const generated = writeGeneratedToolExecute(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/tool-execute-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`tool-execute: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractToolSummary() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_tool_summary_generated.blood')));
  const generated = writeGeneratedToolSummary(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/tool-summary-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`tool-summary: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractReasoning() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_reasoning_generated.blood')));
  const generated = writeGeneratedReasoning(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/reasoning-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`reasoning: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractReadTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_read_tool_generated.blood')));
  const generated = writeGeneratedReadTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/read-tool-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`read-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractInlineDiff() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_inline_diff_generated.blood')));
  const generated = writeGeneratedInlineDiff(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/inline-diff-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`inline-diff: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractWebTools() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_web_tools_generated.blood')));
  const generated = writeGeneratedWebTools(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/web-tools-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`web-tools: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractSkillTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_skill_tool_generated.blood')));
  const generated = writeGeneratedSkillTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/skill-tool-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`skill-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractFallbackTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_fallback_tool_generated.blood')));
  const generated = writeGeneratedFallbackTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/fallback-tool-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`fallback-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractMcpTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_mcp_tool_generated.blood')));
  const generated = writeGeneratedMcpTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/mcp-tool-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`mcp-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractAgentTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_agent_tool_generated.blood')));
  const generated = writeGeneratedAgentTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/agent-tool-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`agent-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractTaskOutputTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_task_output_generated.blood')));
  const generated = writeGeneratedTaskOutputTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/task-output-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`task-output-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractTodoTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_todo_generated.blood')));
  const generated = writeGeneratedTodoTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/todo-tool-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`todo-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractTaskStopTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_task_stop_generated.blood')));
  const generated = writeGeneratedTaskStopTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/task-stop-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`task-stop-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractSwitchModeTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_switch_mode_generated.blood')));
  const generated = writeGeneratedSwitchModeTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/switch-mode-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`switch-mode-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractEditTool() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_edit_tool_generated.blood')));
  const generated = writeGeneratedEditTool(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/edit-tool-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`edit-tool: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractPermissionDialog() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_permission_generated.blood')));
  const generated = writeGeneratedPermission(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/permission-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`permission-dialog: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractCommands() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_commands_generated.blood')));
  const generated = writeGeneratedCommands(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/commands-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    pluginGrouping: generated.pluginGrouping,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`commands: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractHooks() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_hooks_generated.blood')));
  const generated = writeGeneratedHooks(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/hooks-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    hookEvents: generated.hookEvents,
    semantics: generated.semantics,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`hooks: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractSkills() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_skills_generated.blood')));
  const generated = writeGeneratedSkills(zcodeRoot, bloodOut, upstream);
  const skillCreatorOut = path.resolve(argValue('--skill-creator-out', path.join(repoRoot, 'desktop/skill_creator_generated.blood')));
  const skillCreator = writeGeneratedSkillCreator(zcodeRoot, skillCreatorOut);
  const importOut = path.resolve(argValue('--skills-import-out', path.join(repoRoot, 'desktop/zcode_skills_import_generated.blood')));
  const skillImport = writeGeneratedSkillsImport(zcodeRoot, importOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/skills-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    skillCreator: {
      source: path.relative(zcodeRoot, skillCreator.sourcePath),
      generatedBlood: path.relative(repoRoot, skillCreator.outputPath),
      sourceLines: skillCreator.sourceLines,
      sourceBytes: skillCreator.sourceBytes,
    },
    grouping: generated.grouping,
    skillImport: {
      generatedBlood: path.relative(repoRoot, importOut),
      extractedSpec: skillImport.spec,
      labels: skillImport.labels,
      agents: skillImport.agents,
      agentSources: skillImport.agentSources,
      adapterBoundaries: skillImport.boundaries,
      unsupported: skillImport.report,
    },
    unsupported: generated.report.concat(skillImport.report),
    adapterBoundaries: portableBoundaries.concat(skillImport.boundaries),
  });
  console.log(`skills: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractBehaviorSettings() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_behavior_settings_generated.blood')));
  const generated = writeGeneratedBehaviorSettings(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/behavior-settings-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    rowOrder: generated.groupRows,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`behavior-settings: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractAppearanceSettings() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_appearance_settings_generated.blood')));
  const generated = writeGeneratedAppearanceSettings(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/appearance-settings-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    themeOptions: generated.themeOptions,
    darkThemes: generated.darkThemes,
    exactPreviewTokens: generated.exactTokens ? Object.fromEntries(Object.entries(generated.exactTokens).map(([theme, lines]) => [theme, lines.length])) : null,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`appearance-settings: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractTerminalSettings() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_terminal_settings_generated.blood')));
  const generated = writeGeneratedTerminalSettings(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/terminal-settings-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    semantics: generated.semantics,
    rowOrder: generated.rowIds,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`terminal-settings: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractShortcutSettings() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const desktopOut = path.resolve(argValue('--desktop-out', path.join(repoRoot, 'desktop/zcode_shortcuts_settings_generated.blood')));
  const coreOut = path.resolve(argValue('--core-out', path.join(repoRoot, 'core/zcode_shortcut_commands_generated.blood')));
  const generated = writeGeneratedShortcutSettings(zcodeRoot, desktopOut, coreOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/shortcut-settings-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, desktopOut),
    generatedCoreBlood: path.relative(repoRoot, coreOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    commands: generated.commands,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`shortcut-settings: wrote ${path.relative(repoRoot, desktopOut)} and ${path.relative(repoRoot, coreOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractSubagents() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_subagents_generated.blood')));
  const generated = writeGeneratedSubagents(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/subagents-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    semantics: generated.semantics,
    colors: generated.colors,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`subagents: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractMcpSettings() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_mcp_settings_generated.blood')));
  const generated = writeGeneratedMcpSettings(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/mcp-settings-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    semantics: generated.semantics,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`mcp-settings: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}


function extractSidePaneFullView() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_side_pane_full_view_generated.blood')));
  const generated = writeGeneratedSidePaneFullView(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/side-pane-full-view-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    labels: generated.labels,
    semantics: generated.semantics,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`side-pane-full-view: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

function extractSettingsFrame() {
  const zcodeRoot = path.resolve(argValue('--zcode', upstream.localCheckout));
  const bloodOut = path.resolve(argValue('--blood-out', path.join(repoRoot, 'desktop/zcode_settings_frame_generated.blood')));
  const generated = writeGeneratedSettingsFrame(zcodeRoot, bloodOut, upstream);
  const reportPath = path.resolve(argValue('--report', path.join(toolRoot, 'reports/settings-frame-report.json')));
  const portableBoundaries = generated.boundaries.map((boundary) => ({
    ...boundary,
    source: boundary.source ? { ...boundary.source, file: path.relative(zcodeRoot, boundary.source.file) } : boundary.source,
  }));
  writeJson(reportPath, {
    upstream: { ...upstream, localCheckout: '<zcode-checkout>' },
    generatedBlood: path.relative(repoRoot, bloodOut),
    extractedSpec: generated.spec,
    unsupported: generated.report,
    adapterBoundaries: portableBoundaries,
  });
  console.log(`settings-frame: wrote ${path.relative(repoRoot, bloodOut)}; report ${path.relative(repoRoot, reportPath)}`);
}

const command = process.argv[2] ?? 'all';
if (command === 'all') {
  extractTokens();
  extractComponent(path.join(path.resolve(argValue('--zcode', upstream.localCheckout)), 'packages/ui/src/components/ui/button.tsx'));
  extractComponent(path.join(path.resolve(argValue('--zcode', upstream.localCheckout)), 'packages/ui/src/components/ui/switch.tsx'));
  extractComponent(path.join(path.resolve(argValue('--zcode', upstream.localCheckout)), 'packages/ui/src/v4/ConversationDraftEmptyState.tsx'));
  extractShell();
  extractProjectSidebar();
  extractComposer();
  extractProviderSettings();
  extractMemorySettings();
  extractPersonalization();
  extractWorkspaceFileSearch();
  extractProviderModels();
  extractProviderModelDialog();
  extractProviderDetail();
  extractUserMessage();
  extractUserInputBody();
  extractUserRowActions();
  extractTooltip();
  extractToast();
  extractCommandCenter();
  extractControlHint();
  extractToolExecute();
  extractToolSummary();
  extractReasoning();
  extractReadTool();
  extractInlineDiff();
  extractWebTools();
  extractSkillTool();
  extractFallbackTool();
  extractMcpTool();
  extractAgentTool();
  extractTaskOutputTool();
  extractTodoTool();
  extractTaskStopTool();
  extractSwitchModeTool();
  extractEditTool();
  extractPermissionDialog();
  extractCommands();
  extractSkills();
  extractHooks();
  extractBehaviorSettings();
  extractAppearanceSettings();
  extractTerminalSettings();
  extractShortcutSettings();
  extractSidePaneFullView();
  extractSubagents();
  extractMcpSettings();
  extractSettingsFrame();
} else {
  if (command === 'tokens') extractTokens();
  if (command === 'component') extractComponent();
  if (command === 'shell') extractShell();
  if (command === 'sidebar') extractProjectSidebar();
  if (command === 'composer') extractComposer();
  if (command === 'provider-settings') extractProviderSettings();
  if (command === 'memory-settings') extractMemorySettings();
  if (command === 'personalization') extractPersonalization();
  if (command === 'workspace-file-search') extractWorkspaceFileSearch();
  if (command === 'provider-models') extractProviderModels();
  if (command === 'provider-model-dialog') extractProviderModelDialog();
  if (command === 'provider-detail') extractProviderDetail();
  if (command === 'user-message') extractUserMessage();
  if (command === 'user-input-body') extractUserInputBody();
  if (command === 'user-row-actions') extractUserRowActions();
  if (command === 'tooltip') extractTooltip();
  if (command === 'toast') extractToast();
  if (command === 'command-center') extractCommandCenter();
  if (command === 'control-hint') extractControlHint();
  if (command === 'tool-execute') extractToolExecute();
  if (command === 'tool-summary') extractToolSummary();
  if (command === 'reasoning') extractReasoning();
  if (command === 'read-tool') extractReadTool();
  if (command === 'inline-diff') extractInlineDiff();
  if (command === 'web-tools') extractWebTools();
  if (command === 'skill-tool') extractSkillTool();
  if (command === 'fallback-tool') extractFallbackTool();
  if (command === 'mcp-tool') extractMcpTool();
  if (command === 'agent-tool') extractAgentTool();
  if (command === 'task-output-tool') extractTaskOutputTool();
  if (command === 'todo-tool') extractTodoTool();
  if (command === 'task-stop-tool') extractTaskStopTool();
  if (command === 'switch-mode-tool') extractSwitchModeTool();
  if (command === 'edit-tool') extractEditTool();
  if (command === 'permission-dialog') extractPermissionDialog();
  if (command === 'commands') extractCommands();
  if (command === 'skills') extractSkills();
  if (command === 'hooks') extractHooks();
  if (command === 'behavior-settings') extractBehaviorSettings();
  if (command === 'appearance-settings') extractAppearanceSettings();
  if (command === 'terminal-settings') extractTerminalSettings();
  if (command === 'shortcut-settings') extractShortcutSettings();
  if (command === 'side-pane-full-view') extractSidePaneFullView();
  if (command === 'subagents') extractSubagents();
  if (command === 'mcp-settings') extractMcpSettings();
  if (command === 'settings-frame') extractSettingsFrame();
}
if (!['tokens', 'component', 'shell', 'sidebar', 'composer', 'provider-settings', 'memory-settings', 'personalization', 'workspace-file-search', 'provider-models', 'provider-model-dialog', 'provider-detail', 'user-message', 'user-input-body', 'user-row-actions', 'tooltip', 'toast', 'command-center', 'control-hint', 'tool-execute', 'tool-summary', 'reasoning', 'read-tool', 'inline-diff', 'web-tools', 'skill-tool', 'fallback-tool', 'mcp-tool', 'agent-tool', 'task-output-tool', 'todo-tool', 'task-stop-tool', 'switch-mode-tool', 'edit-tool', 'permission-dialog', 'commands', 'skills', 'hooks', 'behavior-settings', 'appearance-settings', 'terminal-settings', 'shortcut-settings', 'side-pane-full-view', 'subagents', 'mcp-settings', 'settings-frame', 'all'].includes(command)) {
  console.error(`unknown command ${command}`);
  process.exit(2);
}
