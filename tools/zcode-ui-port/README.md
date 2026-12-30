# zcode-ui-port

Repeatable ZCode React/Tailwind → Blood native UI porting toolchain.

Pinned upstream is recorded in `upstream.json`. The tool never runs or embeds Electron/Chromium/WebView in the final client.

## Commands

```sh
npm install
npm test
npm run extract:tokens
npm run extract:component -- --file /home/ubuntu/repos/zcode/packages/ui/src/components/ui/button.tsx
node src/cli.mjs shell --zcode /home/ubuntu/repos/zcode
node src/cli.mjs sidebar --zcode /home/ubuntu/repos/zcode
node src/cli.mjs composer --zcode /home/ubuntu/repos/zcode
node src/cli.mjs provider-settings --zcode /home/ubuntu/repos/zcode
node src/cli.mjs memory-settings --zcode /home/ubuntu/repos/zcode
node src/cli.mjs personalization --zcode /home/ubuntu/repos/zcode
node src/cli.mjs workspace-file-search --zcode /home/ubuntu/repos/zcode
node src/cli.mjs commands --zcode /home/ubuntu/repos/zcode
node src/cli.mjs provider-models --zcode /home/ubuntu/repos/zcode
node src/cli.mjs provider-model-dialog --zcode /home/ubuntu/repos/zcode
node src/cli.mjs provider-detail --zcode /home/ubuntu/repos/zcode
node src/cli.mjs user-message --zcode /home/ubuntu/repos/zcode
node src/cli.mjs user-input-body --zcode /home/ubuntu/repos/zcode
node src/cli.mjs user-row-actions --zcode /home/ubuntu/repos/zcode
node src/cli.mjs tooltip --zcode /home/ubuntu/repos/zcode
node src/cli.mjs control-hint --zcode /home/ubuntu/repos/zcode
node src/cli.mjs tool-execute --zcode /home/ubuntu/repos/zcode
node src/cli.mjs tool-summary --zcode /home/ubuntu/repos/zcode
node src/cli.mjs reasoning --zcode /home/ubuntu/repos/zcode
node src/cli.mjs read-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs inline-diff --zcode /home/ubuntu/repos/zcode
node src/cli.mjs web-tools --zcode /home/ubuntu/repos/zcode
node src/cli.mjs skill-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs fallback-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs mcp-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs agent-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs task-output-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs task-stop-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs switch-mode-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs edit-tool --zcode /home/ubuntu/repos/zcode
node src/cli.mjs all --zcode /home/ubuntu/repos/zcode
```

Outputs:

- `desktop/zcode_tokens_generated.blood` — generated semantic themes.
- `desktop/zcode_button_generated.blood` — generated ZCode button variant/size spec.
- `desktop/zcode_switch_generated.blood` — generated switch geometry/motion spec.
- `desktop/zcode_workspace_shell_generated.blood` — generated workspace shell constants.
- `desktop/zcode_project_sidebar_generated.blood` — generated project-sidebar geometry spec.
- `desktop/zcode_composer_generated.blood` — generated composer geometry/typography spec.
- `desktop/zcode_provider_settings_generated.blood` — generated provider-settings split-panel and navigation spec.
- `desktop/zcode_memory_settings_generated.blood` — generated memory-settings list, row, search and empty-state spec.
- `desktop/zcode_personalization_generated.blood` — generated personalization editor, actions, byte-limit and locale-copy spec.
- `desktop/zcode_workspace_file_search_generated.blood` — generated Workspace File Search section/card/editor/action geometry, typography, icon-size and adapted locale-copy spec.
- `desktop/zcode_commands_generated.blood` — generated Commands list, row, search, scope-trigger/menu, empty-state, form, input, textarea, action, validation, destructive-delete-link, confirmation-dialog and locale-copy spec.
- `desktop/zcode_provider_models_generated.blood` — generated provider-model table row, badge, list and empty-state spec.
- `desktop/zcode_provider_model_dialog_generated.blood` — generated provider-model metadata dialog shell, body, feedback and footer spec.
- `desktop/zcode_provider_detail_generated.blood` — generated provider detail header, connection input and API-key geometry spec.
- `desktop/zcode_user_message_generated.blood` — generated user-message bubble radius, padding, typography and responsive-width spec.
- `desktop/zcode_user_input_body_generated.blood` — generated user-message collapse threshold, fade, motion timing and expand-toggle geometry spec.
- `desktop/zcode_reasoning_generated.blood` — generated reasoning content indentation, typography, scroll and collapse-motion spec.
- `desktop/zcode_read_tool_generated.blood` — generated read-tool file-chip typography, icon, hover, tooltip-trigger and non-expandable layout contract.
- `desktop/zcode_inline_diff_generated.blood` — generated inline-diff panel, row, gutter, code inset, border-box and color-mix geometry contract.
- `desktop/zcode_web_tools_generated.blood` — generated web/search tool summary label, non-expandable, primary-text and explore-grouping contract.
- `desktop/zcode_skill_tool_generated.blood` — generated skill summary/detail panel, chip, output scroll, typography and border-box geometry contract.
- `desktop/zcode_fallback_tool_generated.blood` — generated fallback summary/detail panel, parameter grid/result section, copy controls, scroll caps, typography and translucent-surface contract.
- `desktop/zcode_mcp_tool_generated.blood` — generated MCP summary/detail panel, compact/long result, call-details, parameter surface, typography and scroll-cap contract.
- `desktop/zcode_agent_tool_generated.blood` — generated Agent single-row summary, identity palette, workflow-face, typography, status-icon and side-pane boundary contract.
- `desktop/zcode_task_output_generated.blood` — generated TaskOutput summary/detail panel, mono output cap/scroll, typography, status-label and retrieval-schema boundary contract.
- `desktop/zcode_task_stop_generated.blood` — generated TaskStop summary/detail panel, task type/command/result field geometry, typography, status-label and legacy-schema boundary contract.
- `desktop/zcode_edit_tool_generated.blood` — generated edit/write file-chip, operation-label, diff-count, inline-preview and multi-file boundary contract.
- `tools/zcode-ui-port/intermediate/*.ir.json` — serializable UI intermediate representation.
- `tools/zcode-ui-port/reports/*.json` — conversion and unsupported-feature reports.

Generated files carry `@generated` headers and must not be edited by hand. Hand-written integration belongs in `desktop/main.blood` or a clearly named adapter module.

## Measured rendering invariants

- CSS `border-box` adds border thickness outside padding. Blood draws `Style.border_w` inside the layout box, so hug-sized ported surfaces must add the border width to each generated padding inset and use padding plus border when calculating text/content measure width.
- CSS shrink-to-fit text surfaces use their unwrapped max-content width before applying `max-width`. Blood hug layout measures after wrapping, so adapters must measure the longest unwrapped line and clamp that intrinsic outer width explicitly when reproducing ZCode bubbles.
- Tailwind preflight sets `html { line-height: 1.5 }`. ZCode `text-ui-base` therefore has a 21px line box at the default 14px UI font size even when the utility itself does not name a line-height token.
- Browser translucent colors are composited in encoded sRGB, while Blood GPU blending is linear. Generated opaque composite tokens or `Color.over_srgb` are required for pixel-accurate borders and surfaces.

## Boundary

The TypeScript AST parser is used for TSX/cva extraction. The Tailwind mapper is intentionally explicit about unsupported utilities instead of silently dropping them. The current implementation covers tokens, several primitives, shell/sidebar/composer geometry, provider-settings shell geometry, provider-model table/dialog geometry, provider detail geometry, user-message bubble/collapse geometry, user-row copy actions, tooltip/control-hint primitives, execute-tool geometry, tool-summary row/group/collapsible-motion geometry, reasoning content/collapsible-motion geometry, read-tool file-chip geometry, inline-diff panel/row/gutter geometry, web/search summary semantics/grouping, skill-tool, fallback-tool, MCP-tool, Agent-tool, TaskOutput-tool, TaskStop-tool, switch-mode plan-card and edit/write-tool summary/detail geometry, memory-settings viewer geometry, personalization editor geometry, Workspace File Search editor/action geometry, and Commands list/form/scope-menu geometry. It is a working repeatable stage of the porting pipeline, not a claim of complete React conversion. Adapter-boundary reports must stay explicit whenever behavior or assets cannot yet be ported.
