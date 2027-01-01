import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractZCodeThemes, colorToCss } from '../src/cssTokens.mjs';
import { mapTailwindClasses } from '../src/tailwind.mjs';
import { parseTsxFile } from '../src/tsxAst.mjs';
import { generateBloodButton } from '../src/componentBloodgen.mjs';
import { generateBloodSwitch } from '../src/primitiveBloodgen.mjs';
import { generateBloodDraftEmptyState, parseSvgPath } from '../src/draftEmptyStateBloodgen.mjs';
import { generateBloodWorkspaceShell } from '../src/shellBloodgen.mjs';
import { generateBloodTokens } from '../src/bloodgen.mjs';
import { generateBloodProjectSidebar } from '../src/projectSidebarBloodgen.mjs';
import { writeGeneratedComposer } from '../src/composerBloodgen.mjs';
import { writeGeneratedProviderSettings } from '../src/providerSettingsBloodgen.mjs';
import { writeGeneratedSettingsFrame } from '../src/settingsFrameBloodgen.mjs';
import { generateBloodMemorySettings } from '../src/memorySettingsBloodgen.mjs';
import { generateBloodPersonalization } from '../src/personalizationBloodgen.mjs';
import { generateBloodWorkspaceFileSearch } from '../src/workspaceFileSearchBloodgen.mjs';
import { generateBloodProviderModels } from '../src/providerModelsBloodgen.mjs';
import { generateBloodProviderModelDialog } from '../src/providerModelDialogBloodgen.mjs';
import { generateBloodProviderDetail } from '../src/providerDetailBloodgen.mjs';
import { generateBloodUserMessage } from '../src/userMessageBloodgen.mjs';
import { generateBloodUserInputBody } from '../src/userInputBodyBloodgen.mjs';
import { generateBloodUserRowActions } from '../src/userRowActionsBloodgen.mjs';
import { generateBloodTooltip } from '../src/tooltipBloodgen.mjs';
import { generateBloodToast } from '../src/toastBloodgen.mjs';
import { generateBloodCommandCenter } from '../src/commandCenterBloodgen.mjs';
import { generateBloodControlHint } from '../src/controlHintBloodgen.mjs';
import { generateBloodToolExecute } from '../src/toolExecuteBloodgen.mjs';
import { generateBloodToolSummary } from '../src/toolSummaryBloodgen.mjs';
import { generateBloodReasoning } from '../src/reasoningBloodgen.mjs';
import { generateBloodReadTool } from '../src/readToolBloodgen.mjs';
import { generateBloodInlineDiff } from '../src/inlineDiffBloodgen.mjs';
import { generateBloodWebTools } from '../src/webToolsBloodgen.mjs';
import { generateBloodSkillTool } from '../src/skillToolBloodgen.mjs';
import { generateBloodFallbackTool } from '../src/fallbackToolBloodgen.mjs';
import { generateBloodMcpTool } from '../src/mcpToolBloodgen.mjs';
import { generateBloodAgentTool } from '../src/agentToolBloodgen.mjs';
import { generateBloodTaskOutputTool } from '../src/taskOutputBloodgen.mjs';
import { generateBloodTaskStopTool } from '../src/taskStopBloodgen.mjs';
import { generateBloodSwitchModeTool } from '../src/switchModeBloodgen.mjs';
import { generateBloodEditTool } from '../src/editToolBloodgen.mjs';
import { generateBloodPermission } from '../src/permissionBloodgen.mjs';
import { generateBloodCommands } from '../src/commandsBloodgen.mjs';
import { generateBloodSkills } from '../src/skillsBloodgen.mjs';
import { generateBloodHooks } from '../src/hooksBloodgen.mjs';
import { generateBloodTodoTool } from '../src/todoToolBloodgen.mjs';
import { generateBloodBehaviorSettings } from '../src/behaviorSettingsBloodgen.mjs';
import { generateBloodSubagents } from '../src/subagentsBloodgen.mjs';
import { generateBloodMcpSettings } from '../src/mcpSettingsBloodgen.mjs';
import { writeGeneratedSkillsImport } from '../src/skillsImportBloodgen.mjs';
import { adaptSkillCreatorMarkdown } from '../src/generateSkillCreator.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

function test(name, fn) {
  try {
    fn();
    console.log(`ok ${name}`);
  } catch (error) {
    console.error(`not ok ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

test('css token extraction resolves vars hex rgba and color-mix', () => {
  const css = `
    @theme {
      --color-background: #f8f8f8;
      --color-border: rgba(13, 13, 13, 0.1);
      --color-mixed: color-mix(in srgb, #ff0000 50%, transparent);
      --color-green-500: oklch(72.3% 0.219 149.579);
    }
    .theme-zai-dark {
      --color-background: #161616;
    }
  `;
  const { themes, unsupported } = extractZCodeThemes(css);
  assert.equal(colorToCss(themes.defaultLight.resolved['color-background']), '#f8f8f8');
  assert.equal(colorToCss(themes.zaiDark.resolved['color-background']), '#161616');
  assert.equal(colorToCss(themes.defaultLight.resolved['color-border']), 'rgba(13, 13, 13, 0.1)');
  assert.equal(themes.defaultLight.resolved['color-mixed'][3], 0.5);
  assert.equal(themes.defaultLight.resolved['color-mixed'][0], 255);
  assert.equal(themes.defaultLight.resolved['color-mixed'][1], 0);
  assert.deepEqual(themes.defaultLight.resolved['color-green-500'], [0, 201, 80, 1]);
  assert.equal(unsupported.length, 0);
});

test('tailwind mapper converts layout dimensions states and custom font tokens', () => {
  const mapped = mapTailwindClasses('flex h-7 items-center gap-1 rounded-lg bg-card px-2.5 text-ui-base leading-5 hover:bg-primary/80');
  assert.equal(mapped.style.height, 28);
  assert.equal(mapped.style.gap, 4);
  assert.equal(mapped.style.borderRadius, 8);
  assert.equal(mapped.style.padding.x, 10);
  assert.equal(mapped.style.fontSizeToken, 'text-ui-base');
  assert.equal(mapped.style.lineHeight, 20);
  assert.equal(mapped.style.background.token, 'card');
  assert.equal(mapped.style.states.hover.background.alpha, 0.8);
  assert.deepEqual(mapped.unsupported, []);
});

test('TSX parser extracts component tree and cva variants through TypeScript AST', () => {
  const parsed = parseTsxFile(path.join(here, 'fixtures/simple.tsx'));
  assert.equal(parsed.components.length, 1);
  assert.equal(parsed.components[0].name, 'Example');
  assert.equal(parsed.components[0].root.tag, 'div');
  assert.equal(parsed.cvaDefinitions.length, 1);
  assert.equal(parsed.cvaDefinitions[0].variants.length, 2);
  assert.equal(parsed.cvaDefinitions[0].variants[0].values.ghost, 'text-foreground hover:bg-hover');
  assert.equal(parsed.constDeclarations.EXAMPLE_MIN_SIZE, 20);
  assert.deepEqual(parsed.constDeclarations.EXAMPLE_BOUNDARIES, [5, 9, 12]);
});


test('TSX parser unwraps memo components and static template class prefixes', () => {
  const parsed = parseTsxFile(path.join(here, 'fixtures/memo.tsx'));
  assert.equal(parsed.components.length, 1);
  assert.equal(parsed.components[0].name, 'MemoExample');
  const className = parsed.components[0].root.props.find((prop) => prop.name === 'className');
  assert.deepEqual(className.staticClasses, ['flex flex-col gap-1 px-2 py-3']);
  assert.equal(className.conditionalClasses.length, 2);
  assert.deepEqual(className.conditionalClasses[0].whenTrue, ['rounded-2xl bg-surface']);
  assert.deepEqual(className.conditionalClasses[1].whenTrue, ['h-8']);
  assert.deepEqual(className.conditionalClasses[1].whenFalse, ['h-12']);
});

test('Blood token generation includes opaque desktop window surfaces', () => {
  const themes = {
    zaiLight: { resolved: { 'color-background-win-alt': [236, 236, 238, 1], 'color-background-alt': [248, 248, 248, 0.7] } },
    zaiDark: { resolved: { 'color-background': [22, 22, 22, 1], 'color-background-win-alt': [43, 43, 43, 1], 'color-background-alt': [43, 43, 43, 0.6], 'color-surface': [255, 255, 255, 0.05] } },
    defaultLight: { resolved: {} },
    defaultDark: { resolved: {} },
  };
  const generated = generateBloodTokens(themes, { repository: 'test', commit: 'fixture' });
  assert.match(generated.source, /background_win_alt: ui\.Color\.srgb\(43u8, 43u8, 43u8, 1\.0\)/);
  assert.match(generated.source, /background_alt: ui\.Color\.srgb\(43u8, 43u8, 43u8, 0\.6\)/);
  assert.match(generated.source, /pub input_border_focused: ui\.Color/);
  assert.match(generated.source, /pub input_focused: ui\.Color/);
  assert.match(generated.source, /pub card_selected: ui\.Color/);
  assert.match(generated.source, /pub brand: ui\.Color/);
  assert.match(generated.source, /pub surface_on_background: ui\.Color/);
  assert.match(generated.source, /surface_on_background: ui\.Color\.srgb\(33u8, 33u8, 33u8, 1\.0\)/);
});

test('button Blood generation preserves cva dimensions and hover tokens', () => {
  const ir = {
    cvaDefinitions: [{
      name: 'buttonVariants',
      base: 'inline-flex rounded-md border text-ui-base',
      baseMapped: mapTailwindClasses('inline-flex rounded-md border text-ui-base'),
      variants: [
        { group: 'variant', values: {
          default: { raw: 'bg-primary text-primary-foreground hover:bg-primary/80', mapped: mapTailwindClasses('bg-primary text-primary-foreground hover:bg-primary/80') },
          secondary: { raw: 'bg-secondary text-foreground hover:bg-secondary/80', mapped: mapTailwindClasses('bg-secondary text-foreground hover:bg-secondary/80') },
        } },
        { group: 'size', values: {
          default: { raw: "h-7 gap-1 px-2 text-ui-base has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5", mapped: mapTailwindClasses("h-7 gap-1 px-2 text-ui-base has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5") },
          lg: { raw: "h-8 gap-1 rounded-lg px-2.5 text-ui-base has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-4", mapped: mapTailwindClasses("h-8 gap-1 rounded-lg px-2.5 text-ui-base has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-4") },
        } },
      ],
    }],
  };
  const generated = generateBloodButton(ir, { repository: 'test', commit: 'fixture' });
  assert.match(generated.source, /height: 28\.0/);
  assert.match(generated.source, /pad_x: 8\.0/);
  assert.match(generated.source, /icon_size: 14\.0/);
  assert.match(generated.source, /icon_start_pad_x: 6\.0/);
  assert.match(generated.source, /if size == "lg"[\s\S]*spec\.icon_start_pad_x = 8\.0/);
  assert.match(generated.source, /z\.primary\.with_alpha\(0\.8\)/);
  assert.match(generated.source, /if size == "lg"/);
  assert.equal(generated.report.length, 0);
});


test('permission dialog generation extracts zcode frame options and labels', () => {
  const generated = generateBloodPermission(path.join(here, 'fixtures/tool-permission'), { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.outerRadius, 16);
  assert.equal(generated.spec.innerPadding, 12);
  assert.equal(generated.spec.contentGap, 16);
  assert.equal(generated.spec.optionsGap, 4);
  assert.equal(generated.spec.rowRadius, 12);
  assert.equal(generated.spec.rowPaddingX, 12);
  assert.equal(generated.spec.rowPaddingY, 8);
  assert.equal(generated.spec.indexWidth, 20);
  assert.equal(generated.spec.titleLineHeight, 17.5);
  assert.equal(generated.spec.labelDescriptionGap, 12);
  assert.equal(generated.spec.infoIconSize, 16);
  assert.equal(generated.spec.reasonLineHeight, 20);
  assert.equal(generated.spec.clickSelectedToSubmit, 1);
  assert.equal(generated.spec.numericShortcutSubmit, 1);
  assert.equal(generated.spec.editForceOpen, 0);
  assert.equal(generated.spec.executeForceOpen, 1);
  assert.equal(generated.spec.mcpForceOpen, 1);
  assert.equal(generated.spec.webFetchForceOpen, 1);
  assert.equal(generated.spec.searchForceOpen, 1);
  assert.equal(generated.spec.skillForceOpen, 1);
  assert.equal(generated.spec.workflowForceOpen, 1);
  assert.equal(generated.spec.saveWorkflowForceOpen, 1);
  assert.equal(generated.spec.fallbackForceOpen, 1);
  assert.equal(generated.labels.title, 'Permission required');
  assert.equal(generated.labels.allowAlways, 'Always allow');
  assert.equal(generated.labels.keyboardHint, 'Use Tab / arrow keys to choose, then press Enter to confirm');
  assert.equal(generated.report.length, 0);
  assert.ok(generated.boundaries.length >= 3);
});

test('commands settings generation extracts list form search scope and locale copy', () => {
  const generated = generateBloodCommands(path.join(here, 'fixtures/commands-settings'), { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.rootGap, 24);
  assert.equal(generated.spec.sectionGap, 16);
  assert.equal(generated.spec.rowPadX, 16);
  assert.equal(generated.spec.rowPadY, 12);
  assert.equal(generated.spec.rowIconBox, 36);
  assert.equal(generated.spec.searchWidth, 256);
  assert.equal(generated.spec.searchHeight, 36);
  assert.equal(generated.spec.formRadius, 12);
  assert.equal(generated.spec.formPad, 16);
  assert.equal(generated.spec.inputHeight, 32);
  assert.equal(generated.spec.promptMinHeight, 112);
  assert.equal(generated.spec.scopeMenuWidth, 256);
  assert.equal(generated.spec.scopeMenuPad, 4);
  assert.equal(generated.spec.scopeMenuGap, 2);
  assert.equal(generated.spec.scopeMenuRadius, 8);
  assert.equal(generated.spec.scopeMenuItemPadY, 6);
  assert.equal(generated.spec.scopeMenuSubTriggerPadY, 4);
  assert.equal(generated.spec.scopeSubmenuWidth, 256);
  assert.equal(generated.spec.scopeProjectListMaxHeight, 288);
  assert.equal(generated.spec.scopeProjectSearchThreshold, 8);
  assert.equal(generated.spec.confirmWidth, 448);
  assert.equal(generated.spec.confirmPad, 20);
  assert.equal(generated.spec.confirmGap, 20);
  assert.equal(generated.spec.confirmButtonHeight, 36);
  assert.equal(generated.spec.confirmCancelMinWidth, 112);
  assert.equal(generated.spec.confirmActionMinWidth, 128);
  assert.equal(generated.spec.deleteLinkIconSize, 14);
  assert.equal(generated.labels.addNew, 'New command');
  assert.equal(generated.labels.deleteTitle, 'Delete command');
  assert.equal(generated.labels.deleteDescriptionTemplate, 'Are you sure you want to delete the command "{name}"? This action cannot be undone.');
  assert.equal(generated.labels.localDevice, 'This computer');
  assert.equal(generated.labels.projects, 'Projects');
  assert.equal(generated.labels.searchProjects, 'Search projects');
  assert.equal(generated.labels.noMatchingProjects, 'No matching projects');
  assert.equal(generated.pluginGrouping.separatesLocalAndPlugin, true);
  assert.equal(generated.pluginGrouping.pluginQueryIncludesPluginName, true);
  assert.deepEqual(generated.pluginGrouping.pluginQueryFields, [
    'command.name',
    'command.description',
    'command.prompt',
    'command.pluginName',
  ]);
  assert.equal(generated.pluginGrouping.groupsByPluginAndMarketplace, true);
  assert.equal(generated.pluginGrouping.sortsGroupsById, true);
  assert.equal(generated.pluginGrouping.rendersGroupedSections, true);
  assert.deepEqual(generated.pluginGrouping.canonicalNameAcronyms, { aws: 'AWS', mcp: 'MCP', zcode: 'ZCode' });
  assert.equal(generated.pluginGrouping.canonicalNameSplitsSlug, true);
  assert.equal(generated.pluginGrouping.canonicalNameCapitalizesParts, true);
  assert.equal(generated.pluginGrouping.canonicalNameJoinsWithSpace, true);
  assert.equal(generated.pluginGrouping.displayNamePrefersListing, true);
  assert.match(generated.blood, /pub struct ZCodeCommandsSpec/);
  assert.match(generated.blood, /pub fn zcode_commands_plugin_acronym/);
  assert.match(generated.blood, /if word == "zcode" \{ return "ZCode" \}/);
  assert.match(generated.blood, /prompt_min_height: f32 = 112\.0/);
  assert.match(generated.blood, /scope_menu_width: f32 = 256\.0/);
  assert.match(generated.blood, /scope_project_search_threshold: f32 = 8\.0/);
  assert.match(generated.blood, /confirm_width: f32 = 448\.0/);
  assert.match(generated.blood, /confirm_cancel_min_width: f32 = 112\.0/);
  assert.match(generated.blood, /delete_link_icon_size: f32 = 14\.0/);
  assert.match(generated.blood, /Delete command/);
  assert.equal(generated.report.filter((item) => item.reason.includes('required node/class missing')).length, 0);
  assert.ok(generated.boundaries.length >= 5);
});


test('hooks settings generation extracts rows form events search semantics and locale copy', () => {
  const generated = generateBloodHooks(path.join(here, 'fixtures/hooks-settings'), { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.rootGap, 24);
  assert.equal(generated.spec.listGap, 24);
  assert.equal(generated.spec.sectionGap, 16);
  assert.equal(generated.spec.headerHeight, 28);
  assert.equal(generated.spec.headerGap, 6);
  assert.equal(generated.spec.listRadius, 12);
  assert.equal(generated.spec.separatorAlpha, 0.5);
  assert.equal(generated.spec.rowGap, 12);
  assert.equal(generated.spec.rowPadX, 16);
  assert.equal(generated.spec.rowPadY, 12);
  assert.equal(generated.spec.rowIconBox, 36);
  assert.equal(generated.spec.rowIconRadius, 8);
  assert.equal(generated.spec.rowIconSize, 16);
  assert.equal(generated.spec.rowTitleFont, 14);
  assert.equal(generated.spec.rowCommandGap, 4);
  assert.equal(generated.spec.rowCommandFont, 12);
  assert.equal(generated.spec.emptyPadY, 40);
  assert.equal(generated.spec.formPanelPadding, 16);
  assert.equal(generated.spec.formPanelGap, 12);
  assert.equal(generated.spec.formFieldGap, 6);
  assert.equal(generated.spec.formLabelLineHeight, 14);
  assert.equal(generated.spec.formInputHeight, 32);
  assert.equal(generated.spec.formInputRadius, 8);
  assert.equal(generated.spec.formSelectWidth, 192);
  assert.equal(generated.spec.formSelectTriggerHeight, 32);
  assert.equal(generated.spec.formSelectTriggerPadLeft, 12);
  assert.equal(generated.spec.formSelectTriggerPadRight, 8);
  assert.equal(generated.spec.formSelectTriggerGap, 6);
  assert.equal(generated.spec.formSelectChevronSize, 14);
  assert.equal(generated.spec.formSelectMenuRadius, 8);
  assert.equal(generated.spec.formSelectMenuPadding, 4);
  assert.equal(generated.spec.formSelectViewportGap, 2);
  assert.equal(generated.spec.formSelectItemHeight, 30.75);
  assert.equal(generated.spec.formSelectItemPadX, 8);
  assert.equal(generated.spec.formSelectItemPadY, 4);
  assert.equal(generated.spec.formSelectItemIndicatorRight, 8);
  assert.equal(generated.spec.formSelectItemIndicatorSize, 16);
  assert.equal(generated.spec.formCommandOptionsGridGap, 20);
  assert.equal(generated.spec.formAsyncGap, 16);
  assert.equal(generated.spec.formAsyncPadBottom, 4);
  assert.equal(generated.spec.formTimeoutInputWidth, 112);
  assert.equal(generated.spec.formTextareaMinHeight, 64);
  assert.deepEqual(generated.hookEvents, ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'Stop']);
  assert.equal(generated.spec.processUsesArgs, 1);
  assert.equal(generated.spec.commandUsesShellAndAsync, 1);
  assert.equal(generated.spec.hasAdvancedCustomJson, 1);
  assert.equal(generated.spec.searchUsesFullHookFields, 1);
  assert.equal(generated.spec.pluginGroupsSorted, 1);
  assert.equal(generated.spec.rowsUseAnchorFallback, 1);
  assert.equal(generated.labels.title, 'Hooks');
  assert.equal(generated.labels.add, 'New hook');
  assert.equal(generated.labels.typeProcess, 'Process');
  assert.equal(generated.labels.typeCommand, 'Shell command');
  assert.equal(generated.labels.emptyInstalledTitle, 'No hooks installed');
  assert.match(generated.blood, /pub struct ZCodeHooksSpec/);
  assert.match(generated.blood, /pub row_icon_radius: f32 = 8\.0/);
  assert.match(generated.blood, /pub fn zcode_hooks_search_placeholder_label/);
  assert.ok(generated.report.some((item) => item.reason.includes('dashed borders')));
  assert.ok(generated.boundaries.some((item) => item.reason.includes('workspace hook trust')));
  assert.ok(generated.boundaries.some((item) => item.reason.includes('legacy external hook formats')));
});

test('skills settings generation extracts rows dialog grouping and locale copy', () => {
  const generated = generateBloodSkills(path.join(here, 'fixtures/skills-settings'), { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.rootGap, 16);
  assert.equal(generated.spec.groupsGap, 24);
  assert.equal(generated.spec.sectionGap, 16);
  assert.equal(generated.spec.headerHeight, 28);
  assert.equal(generated.spec.headerGap, 6);
  assert.equal(generated.spec.rowPadX, 16);
  assert.equal(generated.spec.rowPadY, 12);
  assert.equal(generated.spec.rowIconBox, 36);
  assert.equal(generated.spec.rowIconRadius, 12);
  assert.equal(generated.spec.rowIconSize, 16);
  assert.equal(generated.spec.rowPluginUsesStoreAvatar, 1);
  assert.equal(generated.spec.rowPluginFallbackBlocks, 1);
  assert.equal(generated.spec.emptyActionCount, 2);
  assert.equal(generated.spec.emptyNewActionFirst, 1);
  assert.equal(generated.spec.emptyImportActionSecond, 1);
  assert.equal(generated.spec.emptyNewVariantDefault, 1);
  assert.equal(generated.spec.emptyImportVariantOutline, 1);
  assert.equal(generated.spec.emptyActionsSizeLg, 1);
  assert.equal(generated.spec.emptyNewUsesPlusIcon, 1);
  assert.equal(generated.spec.emptyImportUsesImportIcon, 1);
  assert.equal(generated.spec.emptyActionIconsInlineStart, 1);
  assert.equal(generated.spec.emptyImportDisabledWithoutUserScope, 1);
  assert.equal(generated.spec.rowDescriptionGap, 2);
  assert.equal(generated.spec.rowActionGap, 8);
  assert.equal(generated.spec.emptyPadY, 40);
  assert.equal(generated.spec.detailMaxWidth, 576);
  assert.equal(generated.spec.detailMaxHeight, 640);
  assert.equal(generated.spec.detailHeaderPadX, 16);
  assert.equal(generated.spec.detailBodyPadY, 20);
  assert.equal(generated.spec.detailGridGapX, 24);
  assert.equal(generated.spec.detailGridGapY, 12);
  assert.equal(generated.spec.detailRadius, 16);
  assert.equal(generated.spec.detailBorderWidth, 1);
  assert.equal(generated.spec.detailHeaderBorderWidth, 1);
  assert.equal(generated.spec.detailTextLineHeightEm, 1.625);
  assert.equal(generated.spec.detailTitleLineHeight, 26);
  assert.equal(generated.spec.detailFieldLineHeight, 22.75);
  assert.equal(generated.spec.detailPathIconSize, 12);
  assert.equal(generated.spec.detailPathIconOffsetY, 1);
  assert.equal(generated.spec.detailPathButtonHeight, 24.75);
  assert.equal(generated.labels.skillsTab, 'Skills');
  assert.equal(generated.labels.createAction, 'New');
  assert.equal(generated.labels.searchPlaceholder, 'Search skills...');
  assert.equal(generated.labels.deleteTitle, 'Delete skill');
  assert.equal(generated.labels.deleteDescriptionTemplate, 'Delete "{name}"? This removes the skill folder from disk and cannot be undone.');
  assert.equal(generated.labels.detailOpenPath, 'Open');
  assert.equal(generated.labels.scopeWorkspaceFallback, 'Project');
  assert.equal(generated.grouping.dedupesNormalizedLowercasePath, true);
  assert.equal(generated.grouping.separatesLocalAndPlugin, true);
  assert.equal(generated.grouping.pluginQueryIncludesPluginName, true);
  assert.deepEqual(generated.grouping.pluginQueryFields, [
    'skill.name',
    'skill.description',
    'skill.pluginName',
  ]);
  assert.equal(generated.grouping.filtersByEnabledPlugins, true);
  assert.equal(generated.grouping.matchesPluginId, true);
  assert.equal(generated.grouping.legacyUniqueNameFallback, true);
  assert.match(generated.blood, /pub struct ZCodeSkillsSpec/);
  assert.match(generated.blood, /detail_description_line_height_em: f32 = 1\.625/);
  assert.match(generated.blood, /Delete skill/);
  assert.equal(generated.report.filter((item) => item.reason.includes('required node/class missing')).length, 0);
  assert.equal(generated.report.filter((item) => item.reason.includes('CSS viewport min()')).length, 1);
  assert.equal(generated.report.filter((item) => item.reason.includes('dashed borders')).length, 1);
  assert.ok(generated.boundaries.length >= 5);
});


test('skill creator source adaptation keeps upstream workflow and Astracode invocation roots', () => {
  const adapted = adaptSkillCreatorMarkdown('ZCode discovers skills\n`<project>/.zcode/skills/<name>/SKILL.md`\nuse `/skill <name> <prompt>` to force-load it\n');
  assert.ok(adapted.includes('Astracode discovers skills'));
  assert.ok(adapted.includes('`<project>/.astra/skills/<name>/SKILL.md`'));
  assert.ok(adapted.includes('mention `$<name>` to force-load it'));
  assert.ok(!adapted.includes('.zcode/skills'));
});
test('tailwind mapper preserves data-state dimensions arbitrary sizes and transforms', () => {
  const mapped = mapTailwindClasses('data-[size=default]:h-[18px] data-[size=default]:w-[32px] data-checked:bg-primary group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)]');
  assert.equal(mapped.style.states['data-[size=default]'].height, 18);
  assert.equal(mapped.style.states['data-[size=default]'].width, 32);
  assert.equal(mapped.style.states['data-checked'].background.token, 'primary');
  assert.equal(mapped.style.states['group-data-[size=default]/switch:data-checked'].translateX.calc, '100%-2px');
});

test('switch Blood generation uses extracted root thumb sizes colors and calc translation', () => {
  const rootMap = mapTailwindClasses('p-px rounded-full data-[size=default]:h-[18px] data-[size=default]:w-[32px] data-[size=sm]:h-[16px] data-[size=sm]:w-[28px] data-checked:bg-primary data-unchecked:bg-primary/30');
  const thumbMap = mapTailwindClasses('bg-primary-foreground group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3.5 group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)]');
  const ir = { components: [{ name: 'Switch', root: { tailwind: rootMap, children: [{ tag: 'SwitchPrimitive.Thumb', tailwind: thumbMap }] } }] };
  const generated = generateBloodSwitch(ir, { repository: 'test', commit: 'fixture' });
  assert.match(generated.source, /root_width: f32 = 32\.0/);
  assert.match(generated.source, /thumb_size: f32 = 16\.0/);
  assert.match(generated.source, /checked_translate_x: f32 = 14\.0/);
  assert.match(generated.source, /spec\.root_width = 28\.0/);
  assert.match(generated.source, /spec\.checked_translate_x = 12\.0/);
  assert.match(generated.source, /unchecked_bg: z\.primary\.with_alpha\(0\.3\)/);
  assert.equal(generated.report.length, 0);
});


test('SVG path parser lowers absolute M L H V C Z commands to native segments', () => {
  const segments = parseSvgPath('M0 0 L10 0 H20 V20 C20 25 15 30 10 30 Z');
  assert.equal(segments.length, 5);
  assert.deepEqual(segments[0], { type: 'line', x0: 0, y0: 0, x1: 10, y1: 0 });
  assert.equal(segments[3].type, 'cubic');
  assert.equal(segments[4].type, 'line');
  assert.equal(segments[4].x1, 0);
  assert.equal(segments[4].y1, 0);
});

test('draft empty-state Blood generation preserves measured layout constants and dark gradient strokes', () => {
  const rootMap = mapTailwindClasses('relative mb-10 flex w-full max-w-2xl flex-col items-center justify-center gap-6 text-foreground sm:mb-8');
  const logoMap = mapTailwindClasses('pointer-events-none absolute left-1/2 top-1/2 aspect-[5/4] w-[min(72vw,25rem)] -mt-10 -translate-x-1/2 -translate-y-1/2 text-foreground-subtlest');
  const greetingMap = mapTailwindClasses('relative z-10 w-full px-4 text-center font-medium text-foreground');
  const ir = {
    constDeclarations: { GREETING_MIN_FONT_SIZE_PX: 20, GREETING_MAX_FONT_SIZE_PX: 30 },
    components: [
      { name: 'ConversationDraftEmptyState', root: { tag: 'div', tailwind: rootMap, children: [
        { tag: 'div', tailwind: logoMap, children: [] },
        { tag: 'p', tailwind: greetingMap, children: [] },
      ] } },
      { name: 'ZCodeEmptyStateLogo', root: { type: 'element', tag: 'svg', props: [{ name: 'width', value: '400' }, { name: 'height', value: '320' }], tailwind: { style: {}, unsupported: [] }, children: [
        { type: 'element', tag: 'path', props: [{ name: 'd', value: 'M1 1 L100 1 V100 H1 Z C1 80 20 70 40 70' }], children: [] },
      ] } },
    ],
  };
  const generated = generateBloodDraftEmptyState(ir, { repository: 'test', commit: 'fixture', localCheckout: '/definitely/missing' });
  assert.match(generated.source, /max_width: f32 = 672\.0/);
  assert.match(generated.source, /logo_viewport_fraction: f32 = 0\.72/);
  assert.match(generated.source, /greeting_min_font: f32 = 20\.0/);
  assert.match(generated.source, /zcode_empty_logo_stroke_dark/);
  assert.match(generated.source, /dark_st\d+ = ui\.canvas\.StrokeStyle/);
});


test('workspace shell Blood generation uses AST-extracted sidebar constants', () => {
  const generated = generateBloodWorkspaceShell(path.join(here, 'fixtures/shell.tsx'), { repository: 'test', commit: 'fixture' });
  assert.match(generated.source, /sidebar_default_width: f32 = 264\.0/);
  assert.match(generated.source, /sidebar_max_width_ratio: f32 = 0\.5/);
  assert.match(generated.source, /sidebar_resize_step: f32 = 16\.0/);
  assert.match(generated.source, /auto_collapse_side_pane_width: f32 = 480\.0/);
  assert.equal(generated.report.length, 0);
});


test('project sidebar generation extracts exact navigation geometry from real TSX structure', () => {
  const generated = generateBloodProjectSidebar(path.join(here, 'fixtures/project-sidebar'), { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.dragStripHeight, 48);
  assert.equal(generated.spec.navigationPaddingX, 8);
  assert.equal(generated.spec.newTaskPaddingX, 10);
  assert.equal(generated.spec.newTaskIconSize, 16);
  assert.equal(generated.spec.taskRegionPaddingTop, 12);
  assert.equal(generated.spec.footerPaddingBottom, 16);
  assert.equal(generated.report.length, 0);
});

test('composer generation extracts conditional layout and squircle geometry', () => {
  const root = path.join(here, 'fixtures/composer');
  const out = path.join(os.tmpdir(), 'zcode-composer-test-generated.blood');
  const generated = writeGeneratedComposer(root, out, { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.equal(generated.boundaries[0].reason.includes('alpha compositing'), true);
  assert.equal(generated.boundaries[0].source.line > 0, true);
  assert.equal(generated.spec.centeredMaxWidth, 672);
  assert.equal(generated.spec.outerRadius, 16);
  assert.equal(generated.spec.outerPadding, 6);
  assert.equal(generated.spec.shellSquircleRadius, 32);
  assert.equal(generated.spec.shellGap, 12);
  assert.equal(generated.spec.shellPadding, 12);
  assert.equal(generated.spec.shellBorderWidth, 0.5);
  assert.equal(generated.spec.editorMinHeight, 40);
  assert.equal(generated.spec.editorMaxHeight, 160);
  assert.equal(generated.spec.editorFontSize, 14);
  assert.equal(generated.spec.editorLineHeight, 20);
  assert.equal(generated.spec.errorBannerMarginBottom, 24);
  assert.equal(generated.spec.errorBannerRadius, 12);
  assert.equal(generated.spec.errorBannerBorderWidth, 0.5);
  assert.equal(generated.spec.errorBannerPaddingLeft, 12);
  assert.equal(generated.spec.errorBannerPaddingRight, 8);
  assert.equal(generated.spec.errorBannerIconSize, 16);
  assert.equal(generated.spec.toolbarGap, 12);
  assert.equal(generated.spec.modeMenuWidth, 256);
  assert.equal(generated.spec.modeItemMinHeight, 52);
  assert.ok(fs.readFileSync(out, 'utf8').includes('shell_squircle_radius: f32 = 32.0'));
});

test('provider settings generation extracts split panel and navigation geometry', () => {
  const root = path.join(here, 'fixtures/provider-settings');
  const out = path.join(os.tmpdir(), 'zcode-provider-settings-test-generated.blood');
  const generated = writeGeneratedProviderSettings(root, out, { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.equal(generated.spec.sectionGap, 16);
  assert.equal(generated.spec.cardRadius, 12);
  assert.equal(generated.spec.splitMinHeight, 576);
  assert.equal(generated.spec.navWidth, 224);
  assert.equal(generated.spec.detailPadding, 24);
  assert.equal(generated.spec.detailBottomPadding, 96);
  assert.equal(generated.spec.navPaddingX, 8);
  assert.equal(generated.spec.navGroupTitleHeight, 28);
  assert.equal(generated.spec.navGroupTitleFont, 12);
  assert.equal(generated.spec.navItemHeight, 32);
  assert.equal(generated.spec.navItemGap, 8);
  assert.equal(generated.spec.navItemRadius, 8);
  assert.equal(generated.spec.navItemFont, 14);
  assert.match(generated.blood, /nav_width: f32 = 224\.0/);
});

test('settings frame generation extracts exact desktop shell navigation and content geometry', () => {
  const root = path.join(here, 'fixtures/settings-frame');
  const out = path.join(os.tmpdir(), 'zcode-settings-frame-test-generated.blood');
  const generated = writeGeneratedSettingsFrame(root, out, { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.equal(generated.spec.sidebarWidth, 268);
  assert.equal(generated.spec.panelInsetTop, 4);
  assert.equal(generated.spec.panelInsetRight, 4);
  assert.equal(generated.spec.panelInsetBottom, 4);
  assert.equal(generated.spec.panelRadius, 12);
  assert.equal(generated.spec.headerHeight, 48);
  assert.equal(generated.spec.contentMaxWidth, 896);
  assert.equal(generated.spec.contentPaddingXLarge, 32);
  assert.equal(generated.spec.contentPaddingBottomLarge, 40);
  assert.equal(generated.spec.contentGap, 32);
  assert.equal(generated.spec.contentScrollbarGutterWidth, 10);
  assert.equal(generated.spec.titleFontWeight, 600);
  assert.equal(generated.spec.titleLetterSpacingEm, -0.025);
  assert.equal(generated.spec.navGroupGap, 16);
  assert.equal(generated.spec.navItemGapY, 4);
  assert.equal(generated.spec.navItemHeight, 32);
  assert.equal(generated.spec.navItemRadius, 12);
  assert.equal(generated.spec.navItemPaddingX, 10);
  assert.equal(generated.spec.navItemGap, 8);
  assert.match(generated.blood, /content_max_width: f32 = 896\.0/);
});


test('memory settings generation extracts list row empty-state and search geometry', () => {
  const generated = generateBloodMemorySettings(path.join(here, 'fixtures/memory-settings'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.spec.sectionGap, 16);
  assert.equal(generated.spec.headerGap, 12);
  assert.equal(generated.spec.searchWidth, 256);
  assert.equal(generated.spec.filesHeaderMinHeight, 28);
  assert.equal(generated.spec.listRadius, 12);
  assert.equal(generated.spec.separatorAlpha, 0.5);
  assert.equal(generated.spec.rowPaddingX, 16);
  assert.equal(generated.spec.rowPaddingY, 12);
  assert.equal(generated.spec.iconBoxSize, 36);
  assert.equal(generated.spec.emptyPaddingY, 32);
  assert.equal(generated.boundaries.length, 3);
});

test('personalization generation extracts textarea byte-limit actions and exact locale copy', () => {
  const generated = generateBloodPersonalization(path.join(here, 'fixtures/personalization-settings'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.sectionGap, 16);
  assert.equal(generated.spec.editorMinHeight, 256);
  assert.equal(generated.spec.editorRadius, 8);
  assert.equal(generated.spec.editorBorderWidth, 1);
  assert.equal(generated.spec.editorPaddingX, 8);
  assert.equal(generated.spec.editorPaddingY, 8);
  assert.equal(generated.spec.editorFont, 14);
  assert.equal(generated.spec.countRowGap, 12);
  assert.equal(generated.spec.sizeCountFont, 12);
  assert.equal(generated.spec.actionsGap, 8);
  assert.equal(generated.spec.actionsPaddingTop, 4);
  assert.equal(generated.spec.actionButtonsGap, 8);
  assert.equal(generated.spec.maxBytes, 102400);
  assert.equal(generated.spec.desktopRowActions, 1);
  assert.equal(generated.labels.title, 'Personalization');
  assert.equal(generated.labels.placeholder, 'Add custom instructions...');
  assert.equal(generated.labels.unsaved, 'Unsaved changes');
  assert.equal(generated.labels.sizeOverLimit, 'Content exceeds the 100 KB limit the Agent reads; anything beyond it is ignored. Trim before saving.');
  assert.equal(generated.report.length, 1);
  assert.ok(generated.report.some((item) => item.reason.includes('sm:ml-auto')));
  assert.equal(generated.boundaries.length, 8);
  assert.match(generated.blood, /editor_min_height: f32 = 256\.0/);
  assert.match(generated.blood, /max_bytes: f32 = 102400\.0/);
});

test('workspace file search generation extracts textarea actions icons and exact adapted locale copy', () => {
  const generated = generateBloodWorkspaceFileSearch(path.join(here, 'fixtures/workspace-file-search'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.sectionGap, 12);
  assert.equal(generated.spec.descriptionFontWeight, 500);
  assert.equal(generated.spec.cardRadius, 12);
  assert.equal(generated.spec.innerPadX, 16);
  assert.equal(generated.spec.innerPadY, 12);
  assert.equal(generated.spec.templateHintLineHeight, 24);
  assert.equal(generated.spec.editorMinHeight, 256);
  assert.equal(generated.spec.editorRadius, 6);
  assert.equal(generated.spec.editorPaddingX, 8);
  assert.equal(generated.spec.editorPaddingY, 8);
  assert.equal(generated.spec.editorLineHeight, 22.75);
  assert.equal(generated.spec.editorMono, 1);
  assert.equal(generated.spec.editorInputAlpha, 0.2);
  assert.equal(generated.spec.actionsGap, 8);
  assert.equal(generated.spec.actionIconSize, 16);
  assert.equal(generated.spec.textareaFocusRingWidth, 2);
  assert.equal(generated.labels.title, 'Workspace Search Scope');
  assert.ok(generated.labels.templateHint.includes('.astracodeignore'));
  assert.ok(!generated.labels.templateHint.includes('.zcodeignore'));
  assert.ok(generated.report.some((item) => item.reason.includes('field-sizing-content')));
  assert.equal(generated.boundaries.length, 6);
  assert.match(generated.blood, /editor_min_height: f32 = 256\.0/);
  assert.match(generated.blood, /editor_line_height: f32 = 22\.75/);
});

test('provider models generation extracts row badge empty-state and list geometry', () => {
  const generated = generateBloodProviderModels(path.join(here, 'fixtures/provider-models'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.spec.headerMarginBottom, 4);
  assert.equal(generated.spec.headerGap, 12);
  assert.equal(generated.spec.titleFont, 14);
  assert.equal(generated.spec.listRadius, 8);
  assert.equal(generated.spec.listBorderWidth, 1);
  assert.equal(generated.spec.rowPaddingX, 12);
  assert.equal(generated.spec.rowPaddingY, 8);
  assert.equal(generated.spec.rowGap, 8);
  assert.equal(generated.spec.contextBadgeHeight, 20);
  assert.equal(generated.spec.contextBadgeMaxWidth, 80);
  assert.equal(generated.spec.contextBadgeRadius, 6);
  assert.equal(generated.spec.contextBadgePaddingX, 6);
  assert.equal(generated.spec.contextBadgeFont, 12);
  assert.equal(generated.spec.emptyMarginTop, 4);
  assert.equal(generated.spec.emptyHeight, 48);
  assert.equal(generated.spec.emptyPaddingX, 16);
  assert.equal(generated.spec.emptyFont, 14);
  assert.equal(generated.boundaries.length, 4);
  assert.match(generated.blood, /context_badge_max_width: f32 = 80\.0/);
});
test('provider model dialog generation extracts shell body feedback and footer geometry', () => {
  const generated = generateBloodProviderModelDialog(path.join(here, 'fixtures/provider-model-dialog'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.spec.panelGap, 16);
  assert.equal(generated.spec.panelRadius, 16);
  assert.equal(generated.spec.panelBorderWidth, 1);
  assert.equal(generated.spec.panelPadding, 16);
  assert.equal(generated.spec.dialogMaxWidth, 672);
  assert.equal(generated.spec.dialogMaxHeight, 768);
  assert.equal(generated.spec.dialogViewportMargin, 64);
  assert.equal(generated.spec.headerPaddingRight, 32);
  assert.equal(generated.spec.bodyGap, 16);
  assert.equal(generated.spec.bodyPaddingRight, 16);
  assert.equal(generated.spec.bodyNegativeMarginRight, -12);
  assert.equal(generated.spec.groupGap, 16);
  assert.equal(generated.spec.identityGap, 16);
  assert.equal(generated.spec.subsectionGap, 12);
  assert.equal(generated.spec.labelMarginBottom, 4);
  assert.equal(generated.spec.labelFont, 14);
  assert.equal(generated.spec.feedbackMinHeight, 40);
  assert.equal(generated.spec.feedbackRadius, 8);
  assert.equal(generated.spec.feedbackPaddingX, 12);
  assert.equal(generated.spec.footerPaddingTop, 4);
  assert.equal(generated.spec.footerActionsGap, 8);
  assert.equal(generated.boundaries.length, 4);
  assert.match(generated.blood, /dialog_max_width: f32 = 672\.0/);
});
test('provider detail generation extracts connection header input and api key geometry', () => {
  const generated = generateBloodProviderDetail(path.join(here, 'fixtures/provider-detail'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.spec.sectionGap, 12);
  assert.equal(generated.spec.headerGap, 12);
  assert.equal(generated.spec.titleRowGap, 8);
  assert.equal(generated.spec.titleFont, 16);
  assert.equal(generated.spec.actionRowGap, 8);
  assert.equal(generated.spec.labelMarginBottom, 4);
  assert.equal(generated.spec.labelFont, 14);
  assert.equal(generated.spec.labelLineHeight, 21);
  assert.equal(generated.spec.inputHeight, 32);
  assert.equal(generated.spec.inputRadius, 8);
  assert.equal(generated.spec.inputPaddingX, 12);
  assert.equal(generated.spec.inputPaddingY, 6);
  assert.equal(generated.spec.apiKeyMinHeight, 36);
  assert.equal(generated.spec.apiKeyPaddingRight, 40);
  assert.equal(generated.spec.apiKeyButtonRight, 6);
  assert.equal(generated.spec.apiKeyIconSize, 14);
  assert.equal(generated.boundaries.length, 4);
  assert.match(generated.blood, /api_key_min_height: f32 = 36\.0/);
});
test('user message generation extracts exact bubble radii padding and responsive width', () => {
  const generated = generateBloodUserMessage(path.join(here, 'fixtures/user-message'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.spec.gap, 8);
  assert.equal(generated.spec.radius, 12);
  assert.equal(generated.spec.topRightRadius, 2);
  assert.equal(generated.spec.borderWidth, 1);
  assert.equal(generated.spec.paddingX, 16);
  assert.equal(generated.spec.paddingY, 12);
  assert.equal(generated.spec.fontSize, 14);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.containerMinWidth, 624);
  assert.equal(generated.spec.maxWidth, 576);
  assert.equal(generated.boundaries.length, 4);
  assert.match(generated.blood, /top_right_radius: f32 = 2\.0/);
});

test('user input body generation extracts collapse fade timing and toggle geometry', () => {
  const generated = generateBloodUserInputBody(path.join(here, 'fixtures/user-input-body'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.spec.collapsedMaxHeight, 120);
  assert.equal(generated.spec.overflowTolerance, 1);
  assert.equal(generated.spec.transitionDurationMs, 300);
  assert.equal(generated.spec.maskFadeStartPercent, 70);
  assert.equal(generated.spec.maskFadeEndPercent, 100);
  assert.equal(generated.spec.expandedToggleTopPadding, 8);
  assert.equal(generated.spec.toggleHeight, 24);
  assert.equal(generated.spec.togglePaddingX, 8);
  assert.equal(generated.spec.toggleIconSize, 16);
  assert.equal(generated.spec.toggleBorderWidth, 1);
  assert.equal(generated.spec.toggleWidth, 34);
  assert.equal(generated.spec.toggleRadius, 9999);
  assert.equal(generated.boundaries.length, 3);
  assert.match(generated.blood, /collapsed_max_height: f32 = 120\.0/);
});

test('user row actions generation extracts copy geometry feedback timing and hover opacity contract', () => {
  const generated = generateBloodUserRowActions(path.join(here, 'fixtures/user-row-actions'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.actionsMarginTop, 4);
  assert.equal(generated.spec.actionsGap, 4);
  assert.equal(generated.spec.actionSize, 24);
  assert.equal(generated.spec.actionRadius, 6);
  assert.equal(generated.spec.actionIconSize, 14);
  assert.equal(generated.spec.copiedResetMs, 1200);
  assert.equal(generated.spec.opacityDurationMs, 150);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.match(generated.blood, /copied_reset_ms: f32 = 1200\.0/);
});


test('tooltip generation extracts border-box typography and zoom contract', () => {
  const generated = generateBloodTooltip(path.join(here, 'fixtures/tooltip'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.paddingX, 12);
  assert.equal(generated.spec.paddingY, 6);
  assert.equal(generated.spec.radius, 8);
  assert.equal(generated.spec.borderWidth, 1);
  assert.equal(generated.spec.gap, 6);
  assert.equal(generated.spec.maxWidth, 320);
  assert.equal(generated.spec.fontSize, 12);
  assert.equal(generated.spec.lineHeight, 18);
  assert.equal(generated.spec.sideOffset, 0);
  assert.equal(generated.spec.enterScale, 0.95);
  assert.equal(generated.spec.exitScale, 0.95);
  assert.equal(generated.spec.slideDistance, 8);
  assert.equal(generated.spec.motionDurationMs, 150);
  assert.equal(generated.spec.borderBoxHeight, 32);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.match(generated.blood, /enter_scale: f32 = 0\.95/);
});


test('control hint generation extracts compact shortcut tooltip and badge contract', () => {
  const generated = generateBloodControlHint(path.join(here, 'fixtures/control-hint'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.paddingX, 10);
  assert.equal(generated.spec.paddingY, 4);
  assert.equal(generated.spec.kbdRightPadding, 4);
  assert.equal(generated.spec.gap, 8);
  assert.equal(generated.spec.maxWidth, 448);
  assert.equal(generated.spec.viewportMargin, 16);
  assert.equal(generated.spec.sideOffset, 2);
  assert.equal(generated.spec.fontSize, 12);
  assert.equal(generated.spec.lineHeight, 18);
  assert.equal(generated.spec.titleFontWeight, 500);
  assert.equal(generated.spec.badgeHeight, 16);
  assert.equal(generated.spec.badgeRadius, 6);
  assert.equal(generated.spec.badgePaddingX, 6);
  assert.equal(generated.spec.badgeFontSize, 10);
  assert.equal(generated.spec.badgeLineHeight, 15);
  assert.equal(generated.spec.badgeFontWeight, 500);
  assert.equal(generated.spec.badgeUsesMono, 1);
  assert.equal(generated.spec.borderBoxHeight, 28);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.match(generated.blood, /badge_uses_mono: f32 = 1\.0/);
  assert.match(generated.blood, /ui\.Color\.srgb\(54u8, 54u8, 54u8, 1\.0\)/);
});



test('tool summary generation extracts row chevron and nested group geometry', () => {
  const generated = generateBloodToolSummary(path.join(here, 'fixtures/tool-summary'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.summaryGap, 8);
  assert.equal(generated.spec.summaryFontSize, 14);
  assert.equal(generated.spec.summaryLineHeight, 21);
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.chevronSize, 16);
  assert.equal(generated.spec.chevronDurationMs, 200);
  assert.equal(generated.spec.chevronExpandedRotation, 90);
  assert.equal(generated.spec.groupContentMarginTop, 8);
  assert.equal(generated.spec.groupMarginLeft, 8);
  assert.equal(generated.spec.groupGap, 8);
  assert.equal(generated.spec.groupPaddingLeft, 16);
  assert.equal(generated.spec.groupScrollMaxHeight, 456);
  assert.equal(generated.spec.collapseDurationMs, 300);
  assert.equal(generated.spec.collapseUnmountDelayMs, 300);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.match(generated.blood, /summary_line_height: f32 = 21\.0/);
  assert.match(generated.blood, /group_scroll_max_height: f32 = 456\.0/);
});

test('reasoning generation extracts content indent typography and collapse geometry', () => {
  const generated = generateBloodReasoning(path.join(here, 'fixtures/tool-summary'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.contentTopPadding, 12);
  assert.equal(generated.spec.contentMaxHeight, 240);
  assert.equal(generated.spec.contentChildGap, 8);
  assert.equal(generated.spec.contentMarginLeft, 8);
  assert.equal(generated.spec.contentBorderWidth, 1);
  assert.equal(generated.spec.contentPaddingLeft, 14);
  assert.equal(generated.spec.contentTextInset, 23);
  assert.equal(generated.spec.contentFontSize, 14);
  assert.equal(generated.spec.contentLineHeight, 21);
  assert.equal(generated.spec.collapseDurationMs, 300);
  assert.equal(generated.spec.collapseUnmountDelayMs, 300);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 4);
  assert.match(generated.blood, /content_line_height: f32 = 21\.0/);
  assert.match(generated.blood, /content_text_inset: f32 = 23\.0/);
});

test('read tool generation extracts file chip geometry and non-expandable contract', () => {
  const generated = generateBloodReadTool(path.join(here, 'fixtures/tool-summary'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.chipGap, 6);
  assert.equal(generated.spec.chipIconSize, 16);
  assert.equal(generated.spec.chipFontSize, 14);
  assert.equal(generated.spec.chipLineHeight, 21);
  assert.equal(generated.spec.chipHoverUnderline, 1);
  assert.equal(generated.spec.canToggle, 0);
  assert.equal(generated.spec.prioritizePrimaryText, 1);
  assert.equal(generated.spec.detailEnabled, 0);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 4);
  assert.match(generated.blood, /chip_line_height: f32 = 21\.0/);
  assert.match(generated.blood, /detail_enabled: f32 = 0\.0/);
});

test('inline diff generation extracts panel row gutter and alpha geometry', () => {
  const generated = generateBloodInlineDiff(path.join(here, 'fixtures/tool-summary'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.contentTopPadding, 8);
  assert.equal(generated.spec.contentChildGap, 12);
  assert.equal(generated.spec.panelMarginBottom, 8);
  assert.equal(generated.spec.panelMaxHeight, 240);
  assert.equal(generated.spec.panelRadius, 12);
  assert.equal(generated.spec.panelBorderWidth, 1);
  assert.equal(generated.spec.fontSize, 12);
  assert.equal(generated.spec.lineHeight, 19.5);
  assert.equal(generated.spec.gutterWidth, 48);
  assert.equal(generated.spec.gutterPaddingX, 8);
  assert.equal(generated.spec.gutterBorderWidth, 1);
  assert.equal(generated.spec.codePaddingX, 12);
  assert.equal(generated.spec.changeBarWidth, 3);
  assert.equal(generated.spec.addedRowAlpha, 0.14);
  assert.equal(generated.spec.addedGutterAlpha, 0.18);
  assert.equal(generated.spec.removedRowAlpha, 0.14);
  assert.equal(generated.spec.removedGutterAlpha, 0.18);
  assert.equal(generated.spec.showLineNumbers, 1);
  assert.equal(generated.spec.wrapLongLines, 0);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 4);
  assert.match(generated.blood, /line_height: f32 = 19\.5/);
  assert.match(generated.blood, /gutter_width: f32 = 48\.0/);
});


test('web tools generation extracts non-toggle summary and explore grouping contract', () => {
  const generated = generateBloodWebTools(path.join(here, 'fixtures/tool-summary'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.webFetchIconSize, 16);
  assert.equal(generated.spec.webFetchCanToggle, 0);
  assert.equal(generated.spec.webFetchDetailEnabled, 0);
  assert.equal(generated.spec.webFetchExploreGroup, 1);
  assert.equal(generated.spec.webFetchPrimaryUsesUrl, 1);
  assert.equal(generated.spec.searchIconSize, 16);
  assert.equal(generated.spec.searchCanToggle, 0);
  assert.equal(generated.spec.searchDetailEnabled, 0);
  assert.equal(generated.spec.searchExploreGroup, 1);
  assert.equal(generated.spec.searchPrimaryUsesQuery, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 2);
  assert.match(generated.blood, /web_fetch_explore_group: f32 = 1\.0/);
  assert.match(generated.blood, /if running \{ "Fetching" \} else \{ "Fetch" \}/);
});


test('skill tool generation extracts summary and detail geometry', () => {
  const generated = generateBloodSkillTool(path.join(here, 'fixtures/tool-summary'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.canToggle, 1);
  assert.equal(generated.spec.hideSecondaryWhenOpen, 1);
  assert.equal(generated.spec.contentTopPadding, 8);
  assert.equal(generated.spec.panelGapY, 12);
  assert.equal(generated.spec.panelMarginBottom, 8);
  assert.equal(generated.spec.panelRadius, 12);
  assert.equal(generated.spec.panelBorderWidth, 1);
  assert.equal(generated.spec.panelPaddingX, 16);
  assert.equal(generated.spec.panelPaddingY, 12);
  assert.equal(generated.spec.headerGapY, 4);
  assert.equal(generated.spec.skillRowGap, 8);
  assert.equal(generated.spec.chipRadius, 6);
  assert.equal(generated.spec.chipPaddingX, 8);
  assert.equal(generated.spec.chipPaddingY, 4);
  assert.equal(generated.spec.argsGap, 8);
  assert.equal(generated.spec.fontSize, 14);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.outputMaxHeight, 100);
  assert.equal(generated.spec.outputPreWrap, 1);
  assert.equal(generated.spec.outputBreakWords, 1);
  assert.equal(generated.spec.outputScrollable, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 3);
  assert.match(generated.blood, /output_max_height: f32 = 100\.0/);
  assert.match(generated.blood, /if running \{ "Running skill" \} else \{ "Skill" \}/);
});

test('fallback tool generation extracts section and parameter geometry', () => {
  const generated = generateBloodFallbackTool(path.join(here, 'fixtures/tool-fallback'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.copyIconSize, 14);
  assert.equal(generated.spec.canToggle, 1);
  assert.equal(generated.spec.contentTopPadding, 8);
  assert.equal(generated.spec.panelGapY, 12);
  assert.equal(generated.spec.panelRadius, 12);
  assert.equal(generated.spec.panelBorderWidth, 1);
  assert.equal(generated.spec.panelPadding, 12);
  assert.equal(generated.spec.sectionGapY, 8);
  assert.equal(generated.spec.sectionSeparatorBorderWidth, 1);
  assert.equal(generated.spec.sectionSeparatorPaddingTop, 12);
  assert.equal(generated.spec.headerMinHeight, 24);
  assert.equal(generated.spec.headerFontSize, 12);
  assert.equal(generated.spec.headerLineHeight, 18);
  assert.equal(generated.spec.copyButtonSize, 28);
  assert.equal(generated.spec.copyButtonRadius, 8);
  assert.equal(generated.spec.contentMaxHeight, 240);
  assert.equal(generated.spec.fontSize, 14);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.parameterGridGapX, 12);
  assert.equal(generated.spec.parameterGridGapY, 6);
  assert.ok(Math.abs(generated.spec.parameterKeyFraction - 1 / 3) < 0.000001);
  assert.ok(Math.abs(generated.spec.parameterValueFraction - 2 / 3) < 0.000001);
  assert.ok(Math.abs(generated.spec.surfaceAlphaDark - 0.02) < 0.000001);
  assert.equal(generated.spec.surfaceRgbDark, 255);
  assert.ok(Math.abs(generated.spec.surfaceAlphaLight - 0.012) < 0.000001);
  assert.equal(generated.spec.surfaceRgbLight, 13);
  assert.equal(generated.spec.summaryKindCapitalizesFirst, 1);
  assert.equal(generated.spec.summaryUsesToolTitle, 1);
  assert.equal(generated.spec.summaryUsesStatusSecondary, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.match(generated.blood, /copy_button_size: f32 = 28\.0/);
  assert.match(generated.blood, /pub fn zcode_fallback_tool_call_label\(\) -> str \{ "Tool call" \}/);
  assert.match(generated.blood, /pub fn zcode_fallback_status_completed_label\(\) -> str \{ "Completed" \}/);
  assert.match(generated.blood, /pub fn zcode_fallback_no_parameters_label\(\) -> str \{ "No parameters" \}/);
});

test('MCP tool generation extracts summary and detail geometry', () => {
  const generated = generateBloodMcpTool(path.join(here, 'fixtures/tool-mcp'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.compactResultMaxLength, 160);
  assert.equal(generated.spec.outerMarginBottom, 8);
  assert.equal(generated.spec.outerGapY, 12);
  assert.equal(generated.spec.outerPaddingY, 4);
  assert.equal(generated.spec.resultRadius, 12);
  assert.equal(generated.spec.resultBorderWidth, 1);
  assert.equal(generated.spec.resultPaddingX, 12);
  assert.equal(generated.spec.resultPaddingY, 8);
  assert.equal(generated.spec.resultMaxHeight, 288);
  assert.equal(generated.spec.detailsPaddingTop, 8);
  assert.equal(generated.spec.callDetailsChevronSize, 14);
  assert.equal(generated.spec.callDetailsMarginLeft, -8);
  assert.equal(generated.spec.detailLabelFontSize, 12);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.lifecycleSummaryOnly, 1);
  assert.equal(generated.spec.repeatedPrefixRemoval, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 6);
  assert.match(generated.blood, /compact_result_max_length: f32 = 160\.0/);
  assert.match(generated.blood, /pub fn zcode_mcp_call_details_label\(\) -> str \{ "View call details" \}/);
});

test('Agent tool generation extracts row and face semantics', () => {
  const generated = generateBloodAgentTool(path.join(here, 'fixtures/tool-agent'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.faceViewbox, 20);
  assert.equal(generated.spec.faceRadius, 7);
  assert.equal(generated.spec.detailGap, 8);
  assert.equal(generated.spec.nameMaxWidth, 144);
  assert.equal(generated.spec.statusIconSize, 14);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.faceColorCount, 9);
  assert.equal(generated.spec.singleRowNoToggle, 1);
  assert.equal(generated.spec.parentRowBoundary, 1);
  assert.equal(generated.spec.primarySubtlest, 1);
  assert.equal(generated.spec.contentHappy, 1);
  assert.equal(generated.spec.failedSad, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 6);
  assert.match(generated.blood, /name_max_width: f32 = 144\.0/);
  assert.match(generated.blood, /0x54b9a6u32/);
  assert.match(generated.blood, /pub fn zcode_agent_open_side_pane_label\(\) -> str \{ "Open in side pane" \}/);
});

test('TaskOutput generation extracts summary detail geometry and semantics', () => {
  const generated = generateBloodTaskOutputTool(path.join(here, 'fixtures/tool-task-output'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.panelRadius, 8);
  assert.equal(generated.spec.panelBorderWidth, 1);
  assert.equal(generated.spec.panelPaddingX, 16);
  assert.equal(generated.spec.panelPaddingY, 12);
  assert.equal(generated.spec.outputMaxHeight, 100);
  assert.equal(generated.spec.truncatedMarginTop, 12);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.hasOutputToggle, 1);
  assert.equal(generated.spec.taskStatusLogic, 1);
  assert.equal(generated.spec.monoOutput, 1);
  assert.equal(generated.spec.monoPrimary, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 5);
  assert.match(generated.blood, /output_max_height: f32 = 100\.0/);
  assert.match(generated.blood, /pub fn zcode_task_output_kind_label\(\) -> str \{ "Task output" \}/);
});

test('TaskStop generation extracts summary detail geometry and semantics', () => {
  const generated = generateBloodTaskStopTool(path.join(here, 'fixtures/tool-task-stop'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.panelRadius, 8);
  assert.equal(generated.spec.panelBorderWidth, 1);
  assert.equal(generated.spec.panelPaddingX, 16);
  assert.equal(generated.spec.panelPaddingY, 12);
  assert.equal(generated.spec.fieldGap, 4);
  assert.equal(generated.spec.groupGap, 12);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.resultLineHeight, 20);
  assert.equal(generated.spec.hasDetailsToggle, 1);
  assert.equal(generated.spec.legacyInputFallback, 1);
  assert.equal(generated.spec.compactLegacyMessage, 1);
  assert.equal(generated.spec.monoPrimary, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 6);
  assert.match(generated.blood, /result_line_height: f32 = 20\.0/);
  assert.match(generated.blood, /pub fn zcode_task_stop_kind_label\(\) -> str \{ "Stop task" \}/);
});

test('switch-mode generation extracts ZCode plan card geometry and semantics', () => {
  const generated = generateBloodSwitchModeTool(path.join(here, 'fixtures/tool-switch-mode'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.cardRadius, 12);
  assert.equal(generated.spec.cardBorderWidth, 1);
  assert.equal(generated.spec.headerHeight, 40);
  assert.equal(generated.spec.headerPaddingX, 16);
  assert.equal(generated.spec.headerPaddingTop, 16);
  assert.equal(generated.spec.headerGap, 8);
  assert.equal(generated.spec.copyButtonSize, 24);
  assert.equal(generated.spec.copyIconSize, 14);
  assert.equal(generated.spec.bodyFontSize, 14);
  assert.equal(generated.spec.inheritedLineHeight, 21);
  assert.equal(generated.spec.contentMaxHeight, 256);
  assert.equal(generated.spec.contentPaddingX, 16);
  assert.equal(generated.spec.contentPaddingTop, 8);
  assert.equal(generated.spec.contentPaddingBottom, 48);
  assert.equal(generated.spec.maskFadeStartPercent, 30);
  assert.equal(generated.spec.maskFadeEndPercent, 100);
  assert.equal(generated.spec.viewButtonHeight, 40);
  assert.equal(generated.spec.viewButtonBottom, 24);
  assert.equal(generated.spec.viewButtonPaddingLeft, 24);
  assert.equal(generated.spec.viewButtonPaddingRight, 18);
  assert.equal(generated.spec.viewButtonGap, 4);
  assert.equal(generated.spec.viewButtonIconSize, 16);
  assert.equal(generated.spec.inputFirstExtraction, 1);
  assert.equal(generated.spec.copyIconSwap, 1);
  assert.equal(generated.spec.markdownLineHeight, 24.5);
  assert.ok(Math.abs(generated.spec.markdownLetterSpacing - 0.35) < 0.0001);
  assert.equal(generated.spec.markdownHeadingMarginTop, 24);
  assert.equal(generated.spec.markdownHeadingMarginBottom, 16);
  assert.equal(generated.spec.markdownHeading2FontSize, 16);
  assert.equal(generated.spec.markdownListMarginY, 12);
  assert.equal(generated.spec.markdownListItemGap, 6);
  assert.equal(generated.spec.markdownListItemPaddingLeft, 4);
  assert.equal(generated.spec.markdownFirstLastMarginReset, 1);
  assert.equal(generated.spec.markdownListInside, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 6);
  assert.match(generated.blood, /content_max_height: f32 = 256\.0/);
  assert.match(generated.blood, /pub fn zcode_switch_mode_view_full_label\(\) -> str \{ "View full plan" \}/);
  assert.match(generated.blood, /markdown_line_height: f32 = 24\.5/);
  assert.match(generated.blood, /markdown_list_item_gap: f32 = 6\.0/);
});

test('edit tool generation extracts file chip diff count and operation semantics', () => {
  const generated = generateBloodEditTool(path.join(here, 'fixtures/tool-edit'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.fileIconSize, 16);
  assert.equal(generated.spec.fileChipGap, 6);
  assert.equal(generated.spec.fileChipHoverUnderline, 1);
  assert.equal(generated.spec.diffCountGap, 4);
  assert.equal(generated.spec.diffCountLeadingNone, 1);
  assert.equal(generated.spec.diffCountTabular, 1);
  assert.equal(generated.spec.multiMarginLeft, 8);
  assert.equal(generated.spec.multiGap, 8);
  assert.equal(generated.spec.multiPaddingLeft, 14);
  assert.equal(generated.spec.multiBorderWidth, 1);
  assert.equal(generated.spec.singleContentGap, 12);
  assert.equal(generated.spec.canToggle, 1);
  assert.equal(generated.spec.forceOpen, 0);
  assert.equal(generated.spec.clickableFileChip, 1);
  assert.equal(generated.spec.joinedFileChips, 1);
  assert.equal(generated.spec.patchInlinePreview, 1);
  assert.equal(generated.spec.realFileSummaries, 1);
  assert.equal(generated.spec.leafFileChipText, 1);
  assert.equal(generated.labels.wrote, 'Wrote');
  assert.equal(generated.labels.edited, 'Edited');
  assert.equal(generated.labels.multipleFiles, '{count} files');
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 6);
  assert.match(generated.blood, /file_chip_gap: f32 = 6\.0/);
  assert.match(generated.blood, /pub fn zcode_edit_wrote_label\(\) -> str \{ "Wrote" \}/);
});

test('tool execute generation extracts ZCode command output geometry', () => {
  const generated = generateBloodToolExecute(path.join(here, 'fixtures/tool-execute'), { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.contentTopPadding, 8);
  assert.equal(generated.spec.panelMarginBottom, 8);
  assert.equal(generated.spec.panelGap, 12);
  assert.equal(generated.spec.panelRadius, 12);
  assert.equal(generated.spec.panelBorderWidth, 1);
  assert.equal(generated.spec.panelPaddingX, 16);
  assert.equal(generated.spec.panelPaddingY, 12);
  assert.equal(generated.spec.commandGapX, 8);
  assert.equal(generated.spec.commandGapY, 4);
  assert.equal(generated.spec.commandRowGap, 8);
  assert.equal(generated.spec.commandFontSize, 14);
  assert.equal(generated.spec.commandLineHeight, 20);
  assert.equal(generated.spec.commandCollapsedMaxHeight, 60);
  assert.equal(generated.spec.commandExpandedMaxHeight, 200);
  assert.equal(generated.spec.outputFontSize, 14);
  assert.equal(generated.spec.outputLineHeight, 20);
  assert.equal(generated.spec.outputMaxHeight, 100);
  assert.equal(generated.spec.toggleHeight, 28);
  assert.equal(generated.spec.toggleGap, 4);
  assert.equal(generated.spec.toggleFontSize, 12);
  assert.equal(generated.spec.toggleIconSize, 12);
  assert.equal(generated.spec.toggleExpandedRotation, 180);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 6);
  assert.match(generated.blood, /command_line_height: f32 = 20\.0/);
  assert.match(generated.blood, /output_max_height: f32 = 100\.0/);
});


test('todo tool generation extracts upstream plan panel geometry schema and locale copy', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zcode-todo-fixture-'));
  const write = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  write('packages/ui/src/ToolCallBlocks/renderers/todo.tsx', `
import { ArrowRightIcon, CircleCheckIcon, CircleIcon, ListTodoIcon } from "lucide-react";
const todoTextClasses = { pending: "text-foreground-subtle", in_progress: "text-foreground", completed: "text-foreground-subtlest line-through" };
export function TodoRenderer() {
  const plan = extractPlanStepsFromToolOutput(output) ?? extractPlanStepsFromToolInput(input);
  const activeStep = plan?.find((step) => step.status === "in_progress") ?? plan?.find((step) => step.status !== "completed") ?? plan?.at(-1);
  const secondaryText = plan ? \`${'${completedCount}'}/${'${plan.length}'}\` : context.statusLabel;
  const renderContent = () => !plan ? <ToolCallBody /> : <div className="space-y-1 rounded-xl bg-surface px-3 py-2">{plan.map((step) => <div className="flex min-w-0 items-center gap-2 py-1"><span className="size-3.5 shrink-0"><CircleCheckIcon /></span><span className="min-w-0 break-words text-ui-base text-foreground-subtle">{step.title}</span></div>)}</div>;
  return <ToolLayout canToggle={context.canToggle ?? true} icon={<ListTodoIcon className="size-4 shrink-0 text-foreground-subtle" />} primaryText={<span className="min-w-0 truncate text-foreground-subtlest" />} secondaryText={<span className="shrink-0 font-mono text-ui-base text-foreground-subtlest" />} renderContent={renderContent} statusLabel={toolCall.status === "failed" ? context.statusLabel : undefined} showFailureStatus={toolCall.status === "failed"} />;
}
`);
  write('packages/shared/src/tool-plan-adapter.ts', `
const PLAN_COLLECTION_KEYS = ["todos", "plan", "steps", "items"];
const OUTPUT_CANDIDATES = ["content", "output", "result"];
const status = index === 0 ? "in_progress" : "pending";
`);
  write('packages/ui/src/ToolCallBlocks/ToolLayout.tsx', `const TOOL_CONTENT_SPACING_CLASSNAME = "pt-2";`);
  write('apps/zcode-cli/packages/contracts/src/tools/todo.ts', `export function formatTodoStateForModel(todos) { return "Current session todo state (authoritative):"; }`);
  write('packages/ui/src/styles.css', `:root { --ui-font-size: 14px; }`);
  write('packages/ui/src/i18n/locales/en-US.ts', `export default { "todo.panel.title": "Todo", "todo.panel.currentTask": "Current task" };`);
  const generated = generateBloodTodoTool(root, { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.iconSize, 16);
  assert.equal(generated.spec.panelRadius, 12);
  assert.equal(generated.spec.panelPaddingX, 12);
  assert.equal(generated.spec.panelPaddingY, 8);
  assert.equal(generated.spec.panelChildGap, 4);
  assert.equal(generated.spec.rowGap, 8);
  assert.equal(generated.spec.rowPaddingY, 4);
  assert.equal(generated.spec.contentMarginTop, 8);
  assert.equal(generated.spec.statusIconSize, 14);
  assert.equal(generated.spec.bodyFontSize, 14);
  assert.equal(generated.spec.lineHeight, 21);
  assert.equal(generated.spec.outputFirst, 1);
  assert.equal(generated.spec.activeThenFirst, 1);
  assert.equal(generated.spec.completedFraction, 1);
  assert.equal(generated.spec.alwaysCanToggle, 1);
  assert.equal(generated.spec.fallbackBody, 1);
  assert.equal(generated.spec.completedLineThrough, 1);
  assert.equal(generated.spec.failureStatusOnly, 1);
  assert.equal(generated.spec.breakWords, 1);
  assert.equal(generated.spec.summaryTruncate, 1);
  assert.equal(generated.spec.pendingSubtle, 1);
  assert.equal(generated.spec.activeForeground, 1);
  assert.equal(generated.spec.completedSubtlest, 1);
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 6);
  assert.ok(generated.boundaries.some((boundary) => boundary.reason.includes('PascalCase TodoWrite/TodoRead')));
  assert.match(generated.blood, /content_margin_top: f32 = 8\.0/);
  assert.match(generated.blood, /pub fn zcode_todo_kind_label\(\) -> str \{ "Todo" \}/);
});

test('subagents settings generation extracts upstream list form tools colors and locale copy', () => {
  const candidates = [
    process.env.ZCODE_ROOT,
    path.resolve(here, '../../../zcode-upstream'),
    '/home/ubuntu/repos/zcode',
  ].filter(Boolean);
  const zcodeRoot = candidates.find((candidate) => fs.existsSync(path.join(candidate, 'packages/ui/src/settings/SubagentsSection.tsx')));
  assert.ok(zcodeRoot, 'pinned ZCode checkout is required for subagents conversion test');
  const generated = generateBloodSubagents(zcodeRoot, { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.sectionGap, 24);
  assert.equal(generated.spec.controlsGap, 12);
  assert.equal(generated.spec.titleHeight, 28);
  assert.equal(generated.spec.searchWidth, 256);
  assert.equal(generated.spec.rowPaddingX, 16);
  assert.equal(generated.spec.rowPaddingY, 12);
  assert.equal(generated.spec.avatarBoxSize, 36);
  assert.equal(generated.spec.faceSize, 20);
  assert.equal(generated.spec.formNameColumnMax, 224);
  assert.equal(generated.spec.colorOptionSize, 24);
  assert.equal(generated.spec.promptMinHeight, 64);
  assert.equal(generated.spec.promptMaxHeight, 224);
  assert.equal(generated.spec.promptLineHeight, 22.75);
  assert.equal(generated.spec.promptPadX, 8);
  assert.equal(generated.spec.promptPadY, 8);
  assert.equal(generated.spec.colorColumns, 8);
  assert.equal(generated.spec.toolsSectionGap, 6);
  assert.equal(generated.spec.nameMinLength, 3);
  assert.equal(generated.spec.nameMaxLength, 50);
  assert.deepEqual(generated.semantics.toolOptions, ['Read', 'Grep', 'Glob', 'Bash', 'Edit', 'Write', 'WebFetch', 'WebSearch', 'TodoWrite']);
  assert.deepEqual(generated.colors.order, ['yellow', 'red', 'orange', 'green', 'cyan', 'blue', 'purple', 'pink']);
  assert.equal(generated.labels.title, 'Subagents');
  assert.equal(generated.labels.searchPlaceholder, 'Search subagents...');
  assert.equal(generated.labels.groupBuiltIn, 'Built-in subagents');
  assert.equal(generated.labels.modelInherit, 'Inherit');
  assert.equal(generated.report.length, 0);
  assert.ok(generated.boundaries.length >= 5);
  assert.match(generated.blood, /zcode_subagents_model_inherit_label/);
  assert.match(generated.blood, /pub row_padding_x: f32 = 16\.0/);
  assert.match(generated.blood, /zcode_subagents_system_ui_ascii_advances/);
  assert.match(generated.blood, /2048\.0/);
});


test('mcp settings generation extracts upstream list form geometry semantics and locale copy', () => {
  const candidates = [
    process.env.ZCODE_ROOT,
    path.resolve(here, '../../../zcode-upstream'),
    '/home/ubuntu/repos/zcode',
  ].filter(Boolean);
  const zcodeRoot = candidates.find((candidate) => fs.existsSync(path.join(candidate, 'packages/ui/src/settings/McpServerForm.tsx')));
  assert.ok(zcodeRoot, 'pinned ZCode checkout is required for MCP conversion test');
  const generated = generateBloodMcpSettings(zcodeRoot, { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.sectionGap, 24);
  assert.equal(generated.spec.controlsGap, 12);
  assert.equal(generated.spec.searchWidth, 256);
  assert.equal(generated.spec.rowPaddingX, 16);
  assert.equal(generated.spec.rowPaddingY, 12);
  assert.equal(generated.spec.iconBoxSize, 36);
  assert.equal(generated.spec.cableIconSize, 16);
  assert.equal(generated.spec.statusWrapSize, 16);
  assert.equal(generated.spec.statusDotBoxSize, 10);
  assert.equal(generated.spec.statusDotSize, 8.33);
  assert.deepEqual(generated.statusColors.connected, [0, 201, 80, 1]);
  assert.deepEqual(generated.statusColors.connecting, [240, 177, 0, 1]);
  assert.deepEqual(generated.statusColors.error, [251, 44, 54, 1]);
  assert.equal(generated.spec.formNameColumn, 192);
  assert.equal(generated.spec.selectWidth, 192);
  assert.equal(generated.spec.selectPadLeft, 12);
  assert.equal(generated.spec.selectPadRight, 8);
  assert.equal(generated.spec.selectGap, 6);
  assert.equal(generated.spec.selectRadius, 8);
  assert.equal(generated.spec.selectIconSize, 14);
  assert.equal(generated.spec.inputHeight, 32);
  assert.equal(generated.spec.textareaLineHeight, 22.75);
  assert.equal(generated.labels.tab, 'MCP');
  assert.equal(generated.labels.installed, 'Installed');
  assert.equal(generated.labels.newServer, 'New MCP server');
  assert.equal(generated.labels.searchPlaceholder, 'Search MCP servers…');
  assert.equal(generated.labels.typeStdio, 'stdio (local command)');
  assert.equal(generated.labels.namePlaceholder, 'my-mcp-server');
  assert.equal(generated.labels.argsPlaceholder, '-y @modelcontextprotocol/server-memory');
  assert.equal(generated.labels.urlPlaceholder, 'https://mcp.example.com/mcp');
  assert.equal(generated.labels.protocolVersion, 'Protocol version');
  assert.equal(generated.labels.protocolAuto, 'Auto (recommended)');
  assert.equal(generated.labels.protocolLegacy, 'Legacy compatibility');
  assert.equal(generated.labels.protocolModern, 'v2');
  assert.equal(generated.labels.shareProcess, 'Share process across sessions in this project');
  assert.deepEqual(generated.semantics.implementedTypes, ['stdio', 'http']);
  assert.equal(generated.semantics.enabledDefaultsTrue, true);
  assert.equal(generated.semantics.zcodeCanonicalKey, true);
  assert.equal(generated.report.length, 0);
  assert.ok(generated.boundaries.length >= 5);
  assert.match(generated.blood, /pub row_padding_x: f32 = 16\.0/);
  assert.match(generated.blood, /zcode_mcp_system_ui_ascii_advances/);
});

test('behavior settings generation extracts row geometry input metrics copy and omissions', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zcode-behavior-fixture-'));
  const write = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  write('packages/ui/src/settingsPageHelpers.tsx', `
export function AgentBehaviorSectionContent() {
  return <div className="space-y-4">
    <SettingsGroupCard>
      <SettingsRow searchId="settings.toolSearch" />
      <SettingsRow searchId="settings.nativeSearchEnhancements" />
      <SettingsRow searchId="settings.totalTokensReminder" />
      <SettingsRow searchId="settings.agentAlwaysBackground" />
    </SettingsGroupCard>
    <SettingsGroupCard>
      <ReplyLanguageSetting />
      <SettingsRow searchId="settings.zcodeInteractionBehavior" />
      <SettingsRow searchId="settings.askUserQuestionAutoResolution" />
      <PluginAutoRecommendationSetting />
      <DynamicWorkflowModeSetting />
      <SettingsRow searchId="settings.modelIoFullRetention" />
      <SettingsRow searchId="settings.messageStreamShowReasoning" />
      <SettingsRow searchId="settings.messageStreamShowTodos" />
    </SettingsGroupCard>
  </div>;
}
`);
  write('packages/ui/src/settings/SettingsPageParts.tsx', `
export function SettingsRow({ controlLayout = "default" }) {
  return <div className="border-t border-border px-4 py-3 first:border-t-0">
    <div className={cn("grid items-center gap-4", controlLayout === "wide" ? "grid-cols-1 sm:grid-cols-[minmax(0,1fr)_280px]" : "grid-cols-[minmax(0,1fr)_192px] compact-web:flex compact-web:flex-wrap compact-web:gap-x-4 compact-web:gap-y-3")}>
      <div className="min-w-0 compact-web:flex-[999_1_10rem]">
        <div className="text-ui-base font-medium text-foreground">label</div>
        <div className="mt-1 text-ui-base leading-6 text-foreground-subtle">description</div>
      </div>
      <div className="flex w-full flex-nowrap items-center justify-end gap-2">control</div>
    </div>
    {detail && controlLayout !== "wide" ? <div className="mt-3">detail</div> : null}
  </div>;
}
export function SettingsGroupCard({ children }) {
  return <Card className="overflow-hidden rounded-xl border border-border bg-card py-0 shadow-none"><CardContent className="space-y-0 px-0">{children}</CardContent></Card>;
}
`);
  write('packages/ui/src/components/ui/input.tsx', `
const inputVariants = cva("w-full min-w-0 border", {
  variants: {
    size: {
      lg: "h-8 rounded-lg px-3 py-1.5 text-ui-base file:h-6 file:text-ui-base",
    },
  },
});
`);
  write('packages/ui/src/i18n/locales/en-US.ts', `export default {
  "settings.totalTokensReminder": "Token budget reminder",
  "settings.totalTokensReminderDescription": "Token description",
  "settings.replyLanguage": "Reply language",
  "settings.replyLanguageDescription": "Reply description",
  "settings.replyLanguagePlaceholder": "For example: English, 简体中文, 日本語",
  "settings.messageStreamShowReasoning": "Show reasoning",
  "settings.messageStreamShowReasoningDescription": "Reasoning description",
  "settings.messageStreamShowTodos": "Show todos",
  "settings.messageStreamShowTodosDescription": "Todo description",
};
`);
  const generated = generateBloodBehaviorSettings(root, { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.spec.sectionGap, 16);
  assert.equal(generated.spec.cardRadius, 12);
  assert.equal(generated.spec.rowPaddingX, 16);
  assert.equal(generated.spec.rowPaddingY, 12);
  assert.equal(generated.spec.rowGridGap, 16);
  assert.equal(generated.spec.controlWidth, 192);
  assert.equal(generated.spec.wideControlWidth, 280);
  assert.equal(generated.spec.labelFont, 14);
  assert.equal(generated.spec.labelLineHeight, 22.75);
  assert.equal(generated.spec.descriptionLineHeight, 24);
  assert.equal(generated.spec.inputHeight, 32);
  assert.equal(generated.spec.inputRadius, 8);
  assert.equal(generated.spec.inputPadX, 12);
  assert.equal(generated.spec.inputPadY, 6);
  assert.equal(generated.spec.inputLineHeight, 22.75);
  assert.equal(generated.spec.firstGroupRows, 4);
  assert.equal(generated.spec.secondGroupRows, 8);
  assert.equal(generated.spec.implementedTokenIndex, 2);
  assert.equal(generated.spec.implementedReplyIndex, 4);
  assert.equal(generated.spec.implementedReasoningIndex, 10);
  assert.equal(generated.spec.implementedTodosIndex, 11);
  assert.equal(generated.labels.totalTokens, 'Token budget reminder');
  assert.equal(generated.labels.replyLanguagePlaceholder, 'For example: English, 简体中文, 日本語');
  assert.equal(generated.report.length, 0);
  assert.equal(generated.boundaries.length, 8);
  assert.ok(generated.boundaries.every((boundary) => boundary.currentHandling.includes('omit the row')));
  assert.match(generated.blood, /label_line_height: f32 = 22\.75/);
  assert.match(generated.blood, /input_line_height: f32 = 22\.75/);
});

test('skills import generation extracts upstream agent roots dialog geometry and locale copy', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zcode-skills-import-fixture-'));
  const dialogDir = path.join(root, 'packages/ui/src/settings');
  const serviceDir = path.join(root, 'packages/services/src/settings-sync');
  const localeDir = path.join(root, 'packages/ui/src/i18n/locales');
  const primitiveDir = path.join(root, 'packages/ui/src/components/ui');
  fs.mkdirSync(dialogDir, { recursive: true });
  fs.mkdirSync(serviceDir, { recursive: true });
  fs.mkdirSync(localeDir, { recursive: true });
  fs.mkdirSync(primitiveDir, { recursive: true });
  fs.writeFileSync(path.join(dialogDir, 'ExternalAgentImportDialog.tsx'), `
export function ExternalAgentImportDialog() {
  return <Dialog><DialogContent className="h-[min(84vh,640px)] max-h-[calc(100vh-2rem)] max-w-2xl overflow-hidden rounded-2xl p-0"><div className="flex h-full min-h-0 min-w-0 flex-col"><div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden p-4 sm:p-5"><div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card" /></div></div></DialogContent></Dialog>;
}
export function ImportSelectionList() {
  return <div><div className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors"><span className="flex size-4 items-center justify-center rounded-sm border border-border" /></div><div className="ml-9 border-l border-border pl-3" /></div>;
}
export function ResourceSelectionRow() {
  return <button className="flex w-full min-w-0 items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface-hover/50"><span className="flex min-w-0 items-center gap-2"><span className="flex size-4 shrink-0 items-center justify-center rounded-sm border border-border" /><Badge className="h-5 border-border bg-surface px-1.5 font-mono text-ui-xs font-normal text-foreground-subtle">v1</Badge></span></button>;
}
export function ImportTargetDropdownButton() {
  return <DropdownMenuContent className="w-44" />;
}
`);
  fs.writeFileSync(path.join(primitiveDir, 'select.tsx'), `
const selectTriggerVariants = cva("flex w-fit items-center justify-between gap-1.5 border whitespace-nowrap transition-colors outline-none", {
  variants: {
    variant: { ghost: "border-transparent bg-transparent text-foreground hover:bg-hover" },
    size: { sm: "h-6 rounded-md pl-2 pr-1 text-ui-base/relaxed" },
  },
});
export function SelectContent() {
  return <div className="relative min-w-32 rounded-lg border bg-menu p-1" />;
}
export function SelectItem() {
  return <div className="relative flex min-h-7 w-full items-center gap-2 rounded-md px-2 py-1" />;
}
`);
  fs.writeFileSync(path.join(primitiveDir, 'badge.tsx'), `
const badgeVariants = cva("group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-ui-xs font-medium whitespace-nowrap", {
  variants: {
    variant: { outline: "border-border bg-input/20 text-foreground dark:bg-input/30" },
  },
});
`);
  const sourceEntries = [
    ['claudeCode', ['.claude', 'skills'], ['.claude', 'skills']],
    ['codexCli', ['.codex', 'skills'], ['.codex', 'skills']],
    ['openCode', ['.opencode', 'skills'], ['.config', 'opencode', 'skills']],
    ['openClaw', ['skills'], ['.openclaw', 'skills']],
    ['augment', ['.augment', 'skills'], ['.augment', 'skills']],
    ['continue', ['.continue', 'skills'], ['.continue', 'skills']],
    ['goose', ['.goose', 'skills'], ['.config', 'goose', 'skills']],
    ['qwenCode', ['.qwen', 'skills'], ['.qwen', 'skills']],
    ['qode', ['.qoder', 'skills'], ['.qoder', 'skills']],
    ['qodeCn', ['.qoder', 'skills'], ['.qoder-cn', 'skills']],
    ['windsurf', ['.windsurf', 'skills'], ['.codeium', 'windsurf', 'skills']],
    ['trae', ['.trae', 'skills'], ['.trae', 'skills']],
    ['traeCn', ['.trae', 'skills'], ['.trae-cn', 'skills']],
    ['kiroCli', ['.kiro', 'skills'], ['.kiro', 'skills']],
    ['roo', ['.roo', 'skills'], ['.roo', 'skills']],
    ['codeBuddy', ['.codebuddy', 'skills'], ['.codebuddy', 'skills']],
  ];
  fs.writeFileSync(path.join(serviceDir, 'settingsSyncService.ts'), `const SUPPORTED_SKILL_AGENT_SOURCES = [
${sourceEntries.map(([agent, projectPath, globalPath]) => `  { agent: "${agent}", projectPath: [${projectPath.map((x) => `"${x}"`).join(', ')}], globalPath: [${globalPath.map((x) => `"${x}"`).join(', ')}] },`).join('\n')}
];
`);
  const keys = {
    'settings.skills.import.open': 'Import skills from external agents',
    'settings.skills.import.action': 'Import',
    'settings.skills.import.title': 'Import external agent skills',
    'settings.skills.import.scanning': 'Scanning importable skills...',
    'settings.skills.import.summary': 'Found {count} importable skills',
    'settings.skills.import.empty': 'No importable skills found.',
    'settings.skills.import.scopeEmpty': 'No skills found in this scope.',
    'settings.skills.import.selectAll': 'Select all',
    'settings.skills.import.clearAll': 'Clear all',
    'settings.skills.import.selectionCount': '{selected}/{total} selected',
    'settings.skills.import.itemCount': '{count} skills',
    'settings.skills.import.scope.global': 'Global',
    'settings.skills.import.scope.project': 'Project',
    'settings.skills.import.target.global': 'Import to Global',
    'settings.skills.import.target.project': 'Import to Project',
    'settings.skills.import.mode.copy': 'Copy',
    'settings.skills.import.mode.symlink': 'Symlink',
    'settings.skills.import.importing': 'Importing skills into ZCode',
    'settings.skills.import.imported': 'Imported',
    'settings.skills.import.skipped': 'Skipped',
    'settings.skills.import.failed': 'Failed',
    'settings.skills.import.resultList': 'Skill results',
    'settings.skills.import.resultEmpty': 'No skill results were returned.',
    'settings.skills.import.finish': 'Done',
    'settingsSync.action.rescan': 'Scan again',
    ...Object.fromEntries(sourceEntries.map(([agent]) => [`settingsSync.agent.${agent}`, agent])),
  };
  fs.writeFileSync(path.join(localeDir, 'en-US.ts'), `export default {\n${Object.entries(keys).map(([k, v]) => `  "${k}": "${v}",`).join('\n')}\n};\n`);
  const out = path.join(root, 'zcode_skills_import_generated.blood');
  const generated = writeGeneratedSkillsImport(root, out, { repository: 'fixture', commit: 'fixture' });
  assert.equal(generated.agentSources.length, 16);
  assert.deepEqual(generated.agentSources.find((x) => x.agent === 'openClaw').projectPath, ['skills']);
  assert.deepEqual(generated.agentSources.find((x) => x.agent === 'windsurf').globalPath, ['.codeium', 'windsurf', 'skills']);
  assert.equal(generated.spec.dialogMaxWidth, 672);
  assert.equal(generated.spec.dialogRadius, 16);
  assert.equal(generated.spec.dialogPaddingDesktop, 20);
  assert.equal(generated.spec.selectTrigger.height, 24);
  assert.equal(generated.spec.selectTrigger.padding.left, 8);
  assert.equal(generated.spec.menuMinWidth, 128);
  assert.equal(generated.spec.menuItemMinHeight, 28);
  assert.equal(generated.spec.targetMenuWidth, 176);
  assert.equal(generated.spec.itemGap, 8);
  assert.equal(generated.spec.itemBadge.height, 20);
  assert.equal(generated.spec.itemBadge.borderRadius, 9999);
  assert.equal(generated.spec.itemBadge.padding.left, 6);
  assert.equal(generated.labels.title, 'Import external agent skills');
  assert.ok(fs.readFileSync(out, 'utf8').includes('dialog_max_width: f32 = 672.0'));
  assert.ok(generated.report.some((x) => x.className === 'h-[min(84vh,640px)]'));
  const bloodCore = fs.readFileSync(path.resolve(here, '../../../core/skill_import.blood'), 'utf8');
  for (const source of generated.agentSources) {
    if (source.globalPath.length) assert.ok(bloodCore.includes(source.globalPath.join('/')), `missing global root for ${source.agent}`);
    if (source.projectPath.length) assert.ok(bloodCore.includes(source.projectPath.join('/')), `missing project root for ${source.agent}`);
  }
});

test('appearance generated artifact preserves source-extracted bounds themes and exact shiki colors', () => {
  const artifact = fs.readFileSync(path.join(here, '../../../desktop/zcode_appearance_settings_generated.blood'), 'utf8');
  const report = JSON.parse(fs.readFileSync(path.join(here, '../reports/appearance-settings-report.json'), 'utf8'));
  assert.match(artifact, /pub min_ui_font_size: f32 = 12\.0/);
  assert.match(artifact, /pub max_ui_font_size: f32 = 20\.0/);
  assert.match(artifact, /pub default_code_font_size: f32 = 12\.0/);
  assert.match(artifact, /pub fn zcode_appearance_theme_index_for_key[\s\S]*zcode_appearance_theme_option_count\(\)\n}/);
  assert.match(artifact, /github-light-high-contrast/);
  assert.match(artifact, /catppuccin-mocha/);
  assert.match(artifact, /if theme == "github-light"[\s\S]*out\.push\(\("const", 0xd73a49u32\)\)/);
  assert.match(artifact, /if theme == "github-dark"[\s\S]*out\.push\(\("const", 0xf97583u32\)\)/);
  assert.equal(report.extractedSpec.minUiFontSize, 12);
  assert.equal(report.extractedSpec.maxUiFontSize, 20);
  assert.equal(report.extractedSpec.defaultUiFontSize, 14);
  assert.equal(report.extractedSpec.minCodeFontSize, 12);
  assert.equal(report.extractedSpec.maxCodeFontSize, 20);
  assert.equal(report.extractedSpec.defaultCodeFontSize, 12);
  assert.equal(report.themeOptions.length, 10);
  assert.ok(!report.unsupported.some((item) => item.reason.includes('required')));
});

test('terminal generated artifact preserves General settings row extraction', () => {
  const artifact = fs.readFileSync(path.join(here, '../../../desktop/zcode_terminal_settings_generated.blood'), 'utf8');
  const report = JSON.parse(fs.readFileSync(path.join(here, '../reports/terminal-settings-report.json'), 'utf8'));
  assert.match(artifact, /pub row_padding_x: f32 = 16\.0/);
  assert.match(artifact, /pub control_width: f32 = 192\.0/);
  assert.match(artifact, /pub input_max_width: f32 = 520\.0/);
  assert.match(artifact, /pub input_height: f32 = 32\.0/);
  assert.match(artifact, /pub input_radius: f32 = 8\.0/);
  assert.match(artifact, /pub terminal_row_count: f32 = 2\.0/);
  assert.equal(report.rowOrder.length, 2);
  assert.deepEqual(report.rowOrder, ['settings.terminalProfile', 'settings.terminalFontFamily']);
  assert.equal(report.semantics.inputFontFamily, 'mono');
  assert.equal(report.semantics.buttonDisabled, '!isTerminalFontFamilyDirty');
  assert.ok(report.semantics.inputEnterHandler.includes('event.key === "Enter"'));
  assert.ok(report.semantics.inputEnterHandler.includes('isTerminalFontFamilyDirty'));
  assert.ok(report.adapterBoundaries.some((item) => item.reason.includes('General')));
});


test('shortcut settings generation extracts command table geometry search metrics and locale copy', () => {
  const artifact = fs.readFileSync(path.join(here, '../../../desktop/zcode_shortcuts_settings_generated.blood'), 'utf8');
  const coreArtifact = fs.readFileSync(path.join(here, '../../../core/zcode_shortcut_commands_generated.blood'), 'utf8');
  const report = JSON.parse(fs.readFileSync(path.join(here, '../reports/shortcut-settings-report.json'), 'utf8'));
  assert.match(artifact, /pub search_width: f32 = 256\.0/);
  assert.match(artifact, /pub search_text_pad_left: f32 = 36\.0/);
  assert.match(artifact, /pub search_trailing_with_clear_pad: f32 = 64\.0/);
  assert.match(artifact, /pub binding_part_gap: f32 = 4\.0/);
  assert.match(artifact, /pub scope_width: f32 = 80\.0/);
  assert.match(artifact, /pub actions_width: f32 = 40\.0/);
  assert.match(artifact, /pub kbd_min_width: f32 = 16\.0/);
  assert.match(coreArtifact, /id: "openCommandCenter"[\s\S]*binding1: "CmdOrCtrl\+k"[\s\S]*binding2: "CmdOrCtrl\+Shift\+p"/);
  assert.match(coreArtifact, /id: "composerSend"[\s\S]*binding1: "Enter"/);
  assert.equal(report.extractedSpec.commandCount, 26);
  assert.equal(report.commands.length, 26);
  assert.deepEqual(report.commands.find((command) => command.id === 'composerInsertNewline')?.defaultBindings, ['Shift+Enter']);
  assert.equal(report.labels.conflictOccupied, 'Already used by "{command}"');
  assert.equal(report.labels.keySearchEmpty, 'No command is bound to {keys}');
  assert.ok(report.adapterBoundaries.some((item) => item.reason.includes('DOM KeyboardEvent.code')));
  assert.ok(report.adapterBoundaries.some((item) => item.reason.includes('native application menu accelerators')));
});


test('command center generation extracts upstream geometry labels limits and semantics', () => {
  const candidates = [
    process.env.ZCODE_ROOT,
    path.resolve(here, '../../../zcode-upstream'),
    '/home/ubuntu/repos/zcode',
  ].filter(Boolean);
  const zcodeRoot = candidates.find((candidate) => fs.existsSync(path.join(candidate, 'packages/ui/src/command-center/CommandCenterDialog.tsx')));
  assert.ok(zcodeRoot, 'pinned ZCode checkout is required for command-center conversion test');
  const generated = generateBloodCommandCenter(zcodeRoot, { repository: 'test', commit: 'fixture' });
  assert.equal(generated.spec.dialogWidth, 512);
  assert.equal(generated.spec.dialogRadius, 16);
  assert.equal(generated.spec.backdropAlpha, 0.6);
  assert.equal(generated.spec.dialogPadding, 2);
  assert.equal(generated.spec.smallTopInset, 64);
  assert.equal(generated.spec.largeTopInset, 80);
  assert.equal(generated.spec.smallMaxHeightReserve, 72);
  assert.equal(generated.spec.largeMaxHeightReserve, 96);
  assert.equal(generated.spec.listMaxHeight, 440);
  assert.equal(generated.spec.listViewportReserve, 240);
  assert.equal(generated.spec.inputHeight, 32);
  assert.equal(generated.spec.inputPaddingX, 10);
  assert.equal(generated.spec.inputLineHeight, 20);
  assert.equal(generated.spec.searchIconSize, 16);
  assert.equal(generated.spec.itemIconSize, 14);
  assert.equal(generated.spec.emptyPaddingX, 16);
  assert.equal(generated.spec.emptyPaddingY, 20);
  assert.equal(generated.spec.scopeButtonHeight, 24);
  assert.equal(generated.spec.scopeButtonPaddingX, 8);
  assert.equal(generated.spec.scopeButtonLineHeight, 14);
  assert.equal(generated.spec.groupPadding, 4);
  assert.equal(generated.spec.groupHeadingEffectiveHeight, 34.75);
  assert.equal(generated.spec.snippetTitleLineHeight, 20);
  assert.equal(generated.spec.snippetLineHeight, 16);
  assert.equal(generated.spec.snippetRowHeight, 52);
  assert.equal(generated.spec.plainConversationRowHeight, 36);
  assert.equal(generated.spec.historyHeaderEffectiveHeight, 32);
  assert.equal(generated.spec.historyHeaderPaddingTop, 8);
  assert.equal(generated.spec.metadataLineHeight, 14);
  assert.equal(generated.spec.timestampFontSize, 12);
  assert.equal(generated.spec.timestampLineHeight, 22.75);
  assert.equal(generated.spec.timestampMaxWidth, 48);
  assert.equal(generated.spec.itemMinHeight, 32);
  assert.equal(generated.spec.itemPaddingX, 10);
  assert.equal(generated.spec.itemLineHeight, 22.75);
  assert.equal(generated.spec.itemEffectiveHeight, 34.75);
  assert.equal(generated.spec.sectionLimit, 3);
  assert.equal(generated.spec.fileResultLimit, 80);
  assert.equal(generated.spec.historyLimit, 20);
  assert.equal(generated.spec.historyChipMaxWidth, 176);
  assert.equal(generated.spec.historyCollapsedMaxHeight, 34);
  assert.equal(generated.labels.placeholder, 'Search actions, tasks, or files');
  assert.equal(generated.labels.scopeCommands, 'Actions');
  assert.equal(generated.labels.moreResults, 'Show more results');
  assert.deepEqual(generated.semantics.queryPrefixes, { commands: '>', conversations: '#', files: '@' });
  assert.equal(generated.semantics.expansionResetsOnQueryOrScopeChange, true);
  assert.ok(generated.report.some((item) => item.reason.includes('shadow-md')));
  assert.ok(generated.boundaries.some((boundary) => boundary.reason.includes('flex-wrap')));
  assert.match(generated.blood, /pub dialog_width: f32 = 512\.0/);
  assert.match(generated.blood, /zcode_command_center_more_results/);
});

test('side pane full view generation extracts upstream state geometry icons copy and inline composer metrics', () => {
  const artifact = fs.readFileSync(path.join(here, '../../../desktop/zcode_side_pane_full_view_generated.blood'), 'utf8');
  const report = JSON.parse(fs.readFileSync(path.join(here, '../reports/side-pane-full-view-report.json'), 'utf8'));
  assert.match(artifact, /pub tab_bar_height: f32 = 48\.0/);
  assert.match(artifact, /pub tab_height: f32 = 28\.0/);
  assert.match(artifact, /pub tab_max_width: f32 = 240\.0/);
  assert.match(artifact, /pub tab_gap: f32 = 6\.0/);
  assert.match(artifact, /pub tab_pad_left: f32 = 6\.0/);
  assert.match(artifact, /pub tab_pad_right: f32 = 8\.0/);
  assert.match(artifact, /pub tab_title_mask_width: f32 = 24\.0/);
  assert.match(artifact, /pub floating_margin: f32 = 16\.0/);
  assert.match(artifact, /pub floating_width: f32 = 560\.0/);
  assert.match(artifact, /pub floating_expanded_max_height: f32 = 640\.0/);
  assert.match(artifact, /pub floating_minimized_size: f32 = 48\.0/);
  assert.match(artifact, /pub floating_drag_threshold: f32 = 4\.0/);
  assert.match(artifact, /pub floating_motion_ms: f32 = 150\.0/);
  assert.match(artifact, /pub floating_geometry_ease_x1: f32 = 0\.0/);
  assert.match(artifact, /pub floating_geometry_ease_y1: f32 = 0\.0/);
  assert.match(artifact, /pub floating_geometry_ease_x2: f32 = 0\.2/);
  assert.match(artifact, /pub floating_geometry_ease_y2: f32 = 1\.0/);
  assert.match(artifact, /pub floating_cross_scale_start: f32 = 0\.92/);
  assert.match(artifact, /pub floating_cross_scale_end: f32 = 1\.0/);
  assert.match(artifact, /pub floating_cross_opacity_start: f32 = 0\.0/);
  assert.match(artifact, /pub floating_cross_opacity_end: f32 = 1\.0/);
  assert.match(artifact, /pub floating_cross_ease_x1: f32 = 0\.0/);
  assert.match(artifact, /pub floating_cross_ease_y1: f32 = 0\.0/);
  assert.match(artifact, /pub floating_cross_ease_x2: f32 = 0\.2/);
  assert.match(artifact, /pub floating_cross_ease_y2: f32 = 1\.0/);
  assert.match(artifact, /pub floating_loader_viewbox_size: f32 = 24\.0/);
  assert.match(artifact, /pub floating_loader_radius: f32 = 9\.0/);
  assert.match(artifact, /pub floating_loader_stroke_width: f32 = 2\.0/);
  assert.match(artifact, /pub floating_loader_spin_ms: f32 = 1000\.0/);
  assert.match(artifact, /pub floating_loader_center_x: f32 = 12\.0/);
  assert.match(artifact, /pub floating_loader_center_y: f32 = 11\.9996/);
  assert.match(artifact, /pub floating_loader_start_rad: f32 = 0\.0/);
  assert.match(artifact, /pub floating_loader_span_rad: f32 = 5\.0265/);
  assert.match(artifact, /pub memory_max_entries: f32 = 50\.0/);
  assert.match(artifact, /pub floating_header_height: f32 = 40\.0/);
  assert.match(artifact, /pub floating_drawer_tuck_height: f32 = 16\.0/);
  assert.match(artifact, /pub floating_shell_padding: f32 = 8\.0/);
  assert.match(artifact, /pub floating_shell_gap: f32 = 8\.0/);
  assert.match(artifact, /pub floating_shell_radius: f32 = 16\.0/);
  assert.match(artifact, /pub floating_shell_border_width: f32 = 0\.5/);
  assert.match(artifact, /pub floating_editor_padding_y: f32 = 4\.0/);
  assert.match(artifact, /pub floating_editor_min_height: f32 = 20\.0/);
  assert.match(artifact, /pub answer_bubble_pad_x: f32 = 16\.0/);
  assert.match(artifact, /pub answer_bubble_pad_y: f32 = 12\.0/);
  assert.match(artifact, /pub answer_bubble_radius: f32 = 16\.0/);
  assert.match(artifact, /pub answer_bubble_border_width: f32 = 1\.0/);
  assert.match(artifact, /pub answer_bubble_gap: f32 = 8\.0/);
  assert.match(artifact, /pub answer_max_lines: f32 = 2\.0/);
  assert.match(artifact, /pub answer_close_offset: f32 = 8\.0/);
  assert.match(artifact, /pub answer_close_size: f32 = 24\.0/);
  assert.match(artifact, /pub answer_close_icon_size: f32 = 12\.0/);
  assert.match(artifact, /pub answer_line_height_multiplier: f32 = 1\.5/);
  assert.match(artifact, /pub floating_focus_within_related_target: f32 = 1\.0/);
  assert.match(artifact, /pub floating_menu_trigger_size: f32 = 24\.0/);
  assert.match(artifact, /pub floating_menu_trigger_right_inset: f32 = 8\.0/);
  assert.match(artifact, /pub floating_menu_avoid_collisions: f32 = 1\.0/);
  assert.match(artifact, /pub floating_menu_collision_padding: f32 = 0\.0/);
  assert.match(artifact, /pub floating_menu_shift_before_flip: f32 = 1\.0/);
  assert.match(artifact, /pub floating_menu_exit_zoom_end: f32 = 0\.95/);
  assert.match(artifact, /pub floating_menu_exit_opacity_end: f32 = 0\.0/);
  assert.match(artifact, /pub floating_menu_exit_ease_x1: f32 = 0\.25/);
  assert.match(artifact, /pub floating_menu_exit_ease_y2: f32 = 1\.0/);
  assert.match(artifact, /pub floating_menu_exit_overflow_hidden: f32 = 1\.0/);
  assert.equal(report.semantics.enterSurface, 'side-pane');
  assert.equal(report.semantics.enterFloating, 'collapsed');
  assert.equal(report.semantics.defaultAnchor, 'bottom-right');
  assert.equal(report.semantics.floatingTransformOriginContract.xLeftRightCenterContract, true);
  assert.equal(report.semantics.floatingTransformOriginContract.templateReturn, true);
  assert.deepEqual(report.semantics.enterIcon, ['M13 5H19V11', 'M11 19H5V13']);
  assert.deepEqual(report.semantics.exitIcon, ['M20 10H14V4', 'M4 14H10V20']);
  assert.equal(report.labels.exit, 'Exit full view');
  assert.equal(report.labels.minimize, 'Minimize editor');
  assert.equal(report.labels.restore, 'Restore editor');
  assert.equal(report.labels.expandMessages, 'Expand messages');
  assert.ok(report.adapterBoundaries.some((item) => item.reason.includes('multi-state surface')));
  assert.ok(report.adapterBoundaries.some((item) => item.reason.includes('one SessionPane instance')));
  assert.equal(report.semantics.lucideIcons.lucide_minus.nodes.length, 1);
  assert.equal(report.semantics.lucideIcons.lucide_minus.nodes[0].attrs.d, 'M5 12h14');
  assert.equal(report.semantics.lucideIcons.lucide_maximize_2.nodes.length, 4);
  assert.equal(report.semantics.lucideIcons.lucide_grip_vertical.nodes.filter((node) => node.tag === 'circle').length, 6);
  assert.match(report.semantics.lucideIcons.lucide_message_circle.nodes[0].attrs.d, /^M2\.992 16\.342/);
  assert.match(report.semantics.lucideIcons.lucide_loader_circle.nodes[0].attrs.d, /a9 9 0 1 1/);
  for (const file of ['chevron-up.svg', 'grip-vertical.svg', 'loader-circle.svg', 'maximize-2.svg', 'message-circle.svg', 'minus.svg']) {
    const svgPath = path.join(here, '../../../assets/icons/lucide-source', file);
    assert.ok(fs.existsSync(svgPath), file);
    const svg = fs.readFileSync(svgPath, 'utf8');
    assert.match(svg, /^<!-- @license lucide-react - ISC; extracted from pinned ZCode node_modules -->\n<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">/);
  }
  assert.equal(report.unsupported.length, 0);
});


test('toast extraction captures upstream geometry motion and lifecycle constants', () => {
  const candidates = [
    process.env.ZCODE_ROOT,
    path.resolve(here, '../../../zcode-upstream'),
    '/home/ubuntu/repos/zcode',
  ].filter(Boolean);
  const zcodeRoot = candidates.find((candidate) => fs.existsSync(path.join(candidate, 'packages/ui/src/components/ui/toast.tsx')));
  assert.ok(zcodeRoot, 'pinned ZCode checkout is required for toast conversion test');
  const generated = generateBloodToast(zcodeRoot, { commit: 'test' });
  assert.equal(generated.report.length, 0);
  assert.equal(generated.spec.defaultDurationMs, 3000);
  assert.equal(generated.spec.transitionDurationMs, 200);
  assert.equal(generated.spec.radius, 16);
  assert.equal(generated.spec.borderWidth, 1);
  assert.equal(generated.spec.noticeWidth, 536);
  assert.equal(generated.spec.updateWidth, 300);
  assert.equal(generated.spec.sourceWidth, 480);
  assert.equal(generated.spec.motionEaseX1, 0.77);
  assert.equal(generated.spec.motionEaseY1, 0);
  assert.equal(generated.spec.motionEaseX2, 0.175);
  assert.equal(generated.spec.motionEaseY2, 1);
  assert.equal(generated.spec.updateTitleLineHeight, 21);
  assert.equal(generated.spec.defaultTextLineHeight, 21);
  assert.equal(generated.spec.noticeActionLineHeight, 19.25);
  assert.equal(generated.spec.progressLabelLineHeight, 17.142857142857142);
  assert.match(generated.blood, /pub fn zcode_toast_spec/);
  assert.ok(generated.boundaries.some((boundary) => boundary.reason.includes('backdrop-filter')));
});
