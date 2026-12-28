# Astracode 2.0 持续开发进度



## 2026-12-28 — ZCode file-tree auto-refresh

- Files side pane now automatically re-scans the workspace every 2 seconds while visible and refreshes tree/git metadata only when the file or directory snapshot changes; polling stops when the pane closes or switches away.
- Real Linux GUI validated external create/delete without pressing Refresh: file count changed 17→18→17 and untracked status appeared automatically. Evidence: `evidence/zcode-file-tree-watch/`; desktop tests pass 86/86. Boundary: bounded polling, not OS-native instant watching.

## 2026-12-28 — ZCode Open-in-browser context action

- HTML/HTM file-tree context menus now include ZCode's `Open in browser` row with the exact Lucide globe icon; selecting it opens the file through the platform system opener.
- Real Linux GUI validated menu placement and invocation using a controlled fake `xdg-open`, which recorded `/tmp/planpanel-repo/browser-demo.html`. Evidence: `evidence/zcode-browser-open/`; desktop tests pass 85/85.

## 2026-12-28 — ZCode exact context-menu icons

- Vendored Lucide `panel-right`, `folder-open`, and `message-square-plus` SVG sources and rasterized them through the existing 48px RGBA asset pipeline; Windows packaging explicitly includes the new assets.
- File-tree context menu now uses the exact ZCode icon choices for Open, directory Open/Reveal, and Add to chat. Real Linux GUI evidence: `evidence/zcode-context-icons/`; desktop tests pass 85/85.

## 2026-12-28 — ZCode menu dismissal behavior

- File-tree More, Markdown preview-option, composer model/reasoning/permission, Open, and session menus now use ZCode-style modal menu behavior: transparent blocking backdrop, outside pointer-down dismissal, and no click-through to underlying controls.
- Split menu dismissal from global close-all semantics so closing a floating menu no longer closes the side file preview or commit dialog; regression covered by a desktop test.
- Real Linux GUI validated file-tree and composer menu outside-click dismissal. Evidence: `evidence/zcode-menu-dismissal/`; desktop tests pass 84/84.

## 2026-12-28 — ZCode image preview first stage

- Added real raster image preview to the ZCode-style file manager through Blood's official `image` package. PNG/JPEG/GIF/WebP/BMP/QOI/PPM decode to RGBA and upload to the native GPU; aspect ratio, natural-size display, `@Nx` logical pixel ratios, decode errors, and upload failures are handled.
- Fixed the hidden Linux GPU slot exhaustion blocker: uploading every icon in every variant consumed 308 of `pkg/ui`'s 256 image slots. Inverted icon assets are now uploaded only for the three icons actually used inverted, leaving room for dynamic image previews.
- Real Linux GUI validation rendered a PNG and then replaced it with a JPEG in the same pane. Evidence: `evidence/zcode-image-preview/`; desktop tests pass 83/83.
- Boundary: no SVG vector rendering, exact checkerboard transparency stage, image clipboard copy, save/download dialog, animation, or annotation editor yet.

## 2026-12-28 — Blood 0.0.24 toolchain migration

- Moved the pinned workspace, package lockfile, CI image setup, and build documentation from Blood 0.0.23 to 0.0.24 because the 0.0.23 Linux X11 host dropped right/middle mouse presses before they reached `pkg/ui`.
- Migrated the desktop motion references to the newly separate official `motion` package and verified the complete workspace: 183/183 tests passed.

## 2026-12-28 — Typed agent profiles

- `spawn_agent` now accepts `type` and resolves built-in `general-purpose`/`explore`/`plan`, project `.astra/agents`, user agents, and trusted plugin `plugin:agent` markdown profiles. Project profiles can shadow built-ins; user profiles cannot, preserving visible=callable behavior.
- `explore` and `plan` use a real read-only tool subset. Untrusted plugin agents are metadata-visible but cannot spawn.
- CLI/TUI/Desktop expose agent inspection (`astracode agents` and `/agents`); plugins now parse/default `agents` directories.
- Real provider validation proved the child plan request carried `Agent profile: plan` and did not offer `write_file`; no file was written.

## 2026-12-28 — Trusted project MCP config

- Project `.mcp.json` files are now discovered from repository root down to the current workspace only after explicit folder trust. Deeper files override shallower duplicate server ids; effective precedence is project > explicit user config > trusted plugins.
- Real validation used the mock stdio MCP server: untrusted list stayed empty, trusted list exposed `local`, and `tools/call` returned `stdio echo:project-mcp`.

## 2026-12-28 — Trusted plugin foundation

- Implemented real plugin discovery for user plugins plus project `.astra/plugins` / `.claude/plugins`, including forward-compatible `plugin.json` metadata, fallback convention directories, path containment for manifest component paths, and hook/MCP/LSP metadata detection.
- Added per-plugin-root trust storage with CLI `plugin list/trust/untrust`. Untrusted project plugins remain metadata-visible but their skills/commands are not activated, matching the original security model’s passive-first behavior.
- Trusted plugin `skills/` and `commands/` now participate in the existing skill discovery/`use_skill` path; Desktop `/plugins` and TUI `/plugins` show real trust/scope/component state.
- Real filesystem CLI integration covered untrusted→trusted→untrusted transitions. Evidence: `evidence/plugin-foundation/`; regression core 64/64, TUI 4/4, desktop 29/29.
- Boundary: plugin agents, marketplace/install/update, LSP env/socket/persistent diagnostics, MCP env/OAuth/headers/variable substitution/persistent sessions, Windows plugin-hook environment injection, project `.mcp.json` env/OAuth/headers/variable substitution/persistent sessions, and compatibility with the original plaintext trust-store filename remain unimplemented.

## 2026-12-28 — Persistent multi-project workspaces

- Added a real top-level `workspaces` list to the persisted config and merge helpers that union explicit projects with session-derived historical projects without duplicates.
- Desktop startup now remembers the opened project even before its first session; adding a project in the GUI also writes it to config. Previously added projects survived only if they already had session files.
- Implemented real CLI `workspace list/add/remove/current` management. Removal only removes the remembered project entry and explicitly retains session files on disk.
- Validated with fresh-home CLI integration and a real desktop startup; evidence: `evidence/workspace-persistence/`. Core tests pass 60/60 and desktop tests 28/28.

## 2026-12-28 — Linux AppImage packaging and desktop detail polish

- Added `packaging/linux/build-appimage.sh`: a real type-2 AppImage containing CLI, TUI, desktop, Inter fonts, Apps SDK UI icons, wgpu-native, and the non-glibc shared-library closure reported by `ldd`. Both appimagetool and the type-2 runtime are SHA256-verified before use.
- Added AppStream metadata and a simple native application icon; improved the DEB with a desktop icon plus explicit runtime `Depends`/`Recommends` for Wayland/XCB/font/Vulkan libraries.
- Locally extracted the AppImage, verified bundled assets/libraries and dynamic-link closure, then launched it on the real Linux graphical desktop with a fresh config home. Evidence: `evidence/packaging-appimage/`.
- Wired AppImage build/extraction/CLI verification into Linux CI artifacts. Boundary: glibc and system Vulkan/graphics drivers remain host dependencies, and CI verifies extraction/CLI rather than opening a GUI on the headless runner.
- Refined terminal tab typography to the smaller Codex-like 13pt tab label size so long workspace names truncate inside the intended tab width instead of being clipped by the close control.

## 2026-12-28 — Codex Review groups and git actions

- Split the live workspace snapshot into independent unstaged and staged diff groups. Review now auto-selects the nonempty group, can be toggled between `Unstaged` and `Staged`, and no longer combines unrelated staged/untracked output under the wrong label.
- Added real floating Codex-style Review actions: `Stage all` executes `git add -A`, `Unstage all` executes `git reset -q -- .`, and destructive `Revert all` requires a second `Confirm revert` click before reset/restore/clean. Actions refresh through the live watcher and keep the correct group visible.
- Linux GUI validation covered unstaged→staged→unstaged transitions, mixed `MM` staged/unstaged grouping, and confirmed destructive revert to a clean worktree. Evidence: `evidence/review-groups-actions/`.
- Boundary: `Revert all` intentionally reverts the whole workspace rather than only the selected group; the selector is click-to-toggle rather than a full dropdown, and per-file/hunk actions remain unimplemented.

## 2026-12-28 — Live filesystem watching for workspace Review

- Integrated Blood `pkg/watch` into the desktop shell with a dedicated watcher worker, bounded request channel, gitignore-aware recursive Linux inotify backend, overflow rescan, workspace reattach on project switching, and clean shutdown.
- Fixed asynchronous desktop repaint semantics: terminal/catalog/permission/watch channel updates are drained after each UI poll and invalidate the scene only when messages were consumed, so idle background changes repaint without waiting for user input or an active agent timer.
- Linux GUI validation externally deleted an untracked file and then edited a tracked file while the app was idle; Review first changed to the empty workspace state and then live-updated to the new `hello.txt` diff. Evidence: `evidence/file-watch-live/`; desktop tests pass 27/27.
- Boundary: watcher errors are non-modal Astracode messages, staged changes still have no separate Review group, newline-containing paths remain unsupported, untracked expansion is capped at 12 files, and per-file/hunk actions are not implemented.

## 2026-12-27

- 建立独立 Blood workspace：`core`、`cli`、`desktop`、`tuiapp`，固定 toolchain `0.0.23`。
- 完成核心类型、JSON helper、配置/会话持久化、OpenAI-compatible provider、Agent loop、权限策略、宿主文件/shell/git 工具。
- `blood test core`：12/12 通过。
- `blood check cli`：通过；`blood build cli.main` 成功。
- Linux smoke test 通过：`version --json`、`doctor`、管道输入 `configure`、`models`、`sessions`。
- 当前 CLI 会真实调用 OpenAI-compatible API；尚无 API key，因此真实模型 E2E 未执行。
- 当前限制：CLI 事件在任务完成后重放，不是实时流式输出；Anthropic/Gemini、TUI、桌面、MCP、LSP、PTY、并行工具、压缩、恢复、打包未完成。

下一步：实时 CLI 事件渲染、Anthropic/Gemini 适配器、交互式权限审批、TUI 原型与桌面 UI 原型。

### 本地协议集成验证（2026-12-27）

- 使用 `scripts/mock_openai.py` 作为 OpenAI-compatible SSE 测试服务器（仅测试设施，不是产品功能），CLI 真实执行两轮 Agent：第一轮流式 tool_call，第二轮流式文本。
- 结果：exit code 0；`write_file` 真实写入 `hello from integration`；输出含 `[tool] write_file` 与 `hello done`；token 汇总 `input=30 output=9`；会话 JSON 已持久化。
- 证据保存在 `evidence/cli-integration/`。
- 注意：这是协议级集成测试，不替代真实商业模型 API 验收。


### Anthropic 协议集成验证（2026-12-27）

- 新增 Anthropic Messages adapter：请求序列化、system/tools、tool_result/tool_use 历史转换、SSE text_delta/input_json_delta/thinking_delta、usage/stop_reason。
- `scripts/mock_anthropic.py` 本地协议测试：exit code 0，`write_file` 真实写入 `hello from anthropic`，实时输出 `anthropic done`，token 汇总 `input=32 output=10`。
- 证据在 `evidence/cli-integration-anthropic/`。仍未使用真实 Anthropic API key 验收。


### Gemini 协议集成验证（2026-12-27）

- 新增 Gemini adapter：contents/parts、systemInstruction、functionDeclarations、functionCall/functionResponse、SSE streamGenerateContent、usageMetadata。
- `scripts/mock_gemini.py` 本地协议测试：exit code 0，`write_file` 真实写入 `hello from gemini`，实时输出 `gemini done`，token 汇总 `input=34 output=9`。
- 证据在 `evidence/cli-integration-gemini/`。仍未使用真实 Gemini API key 验收。


### CLI 交互式权限审批验证（2026-12-27）

- 新增 `InteractivePermissions`：写/shell/git 默认询问，支持 once、session、deny；session 选择在当前进程内记忆工具名。
- 通过管道输入 `y` 驱动真实 CLI + OpenAI-compatible 协议服务器：审批提示出现，授权后文件真实写入，流程 exit code 0。
- 证据在 `evidence/cli-permission/`。


### Blood 原生桌面端到端验证（2026-12-27）

- 安装 Linux UI 依赖与 wgpu-native v29.0.1.1；`desktop.main` 原生编译成功（非 Electron/WebView）。
- 桌面 UI 已实现并实际渲染：侧边栏、项目/会话列表、对话工作区、输入框、模型选择、主题切换。
- 使用 OpenAI-compatible 本地协议服务器，在 Linux GUI 中真实输入 `write hello` 并点击 Send；共享核心 Agent 执行 `write_file`，工作区文件内容为 `hello from integration`，UI 显示 `Astracode: hello done` 与 token 汇总。
- 证据：`evidence/desktop-first-ui.png`、`evidence/desktop-composer.png`、`evidence/desktop-agent-run.png`。
- 当前桌面限制：Agent 同步执行会阻塞 UI；没有实时增量渲染；权限策略是桌面 auto（允许写/git、shell 仍需审批但尚无 GUI 审批面板）；视觉仍需多轮打磨。


### TUI 跨线程流式端到端验证（2026-12-27）

- 新 `tuiapp` 使用 Blood `pkg/tui` 实现全屏终端 UI：状态栏、项目侧栏、会话区、底部多行 composer、key hints。
- 采用请求 Channel + UI Channel + terminal wake 的 actor 架构；Agent 在后台任务运行，UI 不被阻塞，文本 delta、工具开始/结束、权限事件持续进入界面。
- 在 Konsole 中真实输入 `write hello`，本地 OpenAI-compatible 协议服务器驱动共享核心；`write_file` 成功写入工作区，界面展示工具事件、最终回答和 token 统计。
- 证据：`evidence/tui-initial.png`、`evidence/tui-agent-run.png`。
- 已按 OpenCode 参考加入首轮体验增强方向：多行 composer、运行 spinner、工具时间线；后续继续实现三阶段权限审批、diff 视图、命令面板和更丰富的 motion/状态反馈。


### 桌面异步流式与真实权限审批验证（2026-12-27）

- 桌面端改为请求 Channel + 后台 Agent worker + UI Channel + timer pump 的 actor 架构；发送后 UI 保持可交互，工具事件与最终答复异步进入界面。
- 桌面/TUI 共享多轮对话历史结构，Agent 完成后保存会话 JSON；桌面端已验证真实写入与持久化。
- 新增 `core.ChannelPermissions`：Agent worker 通过权限请求 Channel 阻塞等待 UI 决策；支持 Allow once / Always allow（session 记忆）/ Reject。
- Linux GUI 实测：输入 `write hello` 后出现原生权限审批卡，展示工具名与参数；点击 Allow once 后 `write_file` 真实写入 `/tmp/astra-perm-test/hello.txt`，UI 显示工具完成、最终答复和 token 统计。
- 证据：`evidence/desktop-permission-prompt.png`、`evidence/desktop-permission-approved.png`。
- 验证：`blood test core` 16/16、`blood test tuiapp` 1/1、`blood check desktop`、`blood check cli` 通过。
- 当前限制：TUI 权限审批尚未接入 ChannelPermissions；桌面权限卡还不是完全 Codex/OpenCode 式 modal，reject 反馈理由输入、diff 审查和终端面板仍未实现。


### TUI 权限审批与多轮会话验证（2026-12-27）

- TUI 已接入与桌面端相同的 `ChannelPermissions`：权限请求桥接 worker 将请求转为 UI 消息并唤醒终端；底部出现 OpenCode 风格三段审批区 `[y] allow once / [a] always allow / [n] reject`。
- Linux Konsole 实测：输入 `write hello` 后审批区真实出现，按 `y` 后 `write_file` 成功，界面继续流式显示最终答复和 token 统计。
- 同一会话继续输入 `write again`：mock 协议服务器因收到首轮 tool 结果直接返回文本，证明多轮历史已随请求发送；保存的 session JSON 含 6 条消息和两个用户 prompt（`write hello`、`write again`）。
- 证据：`evidence/tui-permission-prompt.png`、`evidence/tui-multiturn.png`。
- 注意：TUI 审批区当前是键盘快捷键面板，尚缺 rejection feedback 输入框、细粒度规则展示和鼠标操作。


### 桌面会话恢复与模型切换修正（2026-12-27）

- 桌面启动时加载当前 workspace 的持久化会话索引与内容缓存；侧边栏会话可点击，点击后重建用户/助手/工具消息视图、恢复 `history`、会话 id 和模型，后续 prompt 会携带恢复后的上下文。
- Linux GUI 实测：点击 `/tmp/astra-perm-test` 下的既有会话后，桌面正确显示 `write hello`、工具结果和最终回答。证据：`evidence/desktop-session-restored.png`。
- 模型选择器现在会把选择项映射到配置中的真实后端 model id；跨供应商动态路由仍未完成，当前切换只在同一 provider 或兼容 endpoint 下视为有效。


### Diff 审查面板落地（2026-12-27）

- 引入 Blood 官方 `pkg/diff`；`write_file` 与 `replace_in_file` 现在生成真实 unified diff，并作为结构化 JSON 的 `diff` 字段随工具结果进入会话历史。
- CLI 协议集成实测：工具结果包含 `--- a/hello.txt` / `+++ b/hello.txt` / `@@` / `+hello from integration`，文件仍真实写入；`blood test core` 16/16 通过。
- 桌面端新增 Diff review 面板，工具完成后展示补丁；TUI 也展示 diff 区。两端已改为按行着色：新增绿色、删除红色、hunk range 蓝色、上下文弱化。
- Linux GUI 实测证据：`evidence/desktop-diff-panel.png`。
- 当前限制：diff 面板还不是并排/内联可折叠代码审查器，也没有逐 hunk approve/reject；工具结果中的 diff 是审查数据基础。


### Patch 工具、供应商重试与费用估算（2026-12-27）

- 新增 `apply_patch` 宿主工具：统一 diff patch 在 workspace 约束内应用到单个 UTF-8 文件；失败会返回“does not apply cleanly”，成功后仍输出真实 diff。核心测试用 `diff.format_unified` 生成补丁并完成往返验证。
- Agent loop 新增 retryable provider error 自动重试（默认最多 2 次重试），并发出 `Retrying` 事件；CLI 会实时显示 retry 行。`FlakyTestProvider` 测试证明 500/retryable 首次失败后第二次恢复成功。
- `AgentRunOptions` 增加 input/output cost per million；CLI/Desktop/TUI 从启用的 model 配置传递费率，token 汇总在非零费率下包含 `cost_usd`。核心测试覆盖费用估算。
- 验证：`blood test core` 17/17、`blood test tuiapp` 1/1、`blood check cli/desktop` 通过。


### 动态 BYOK Provider Router、协作取消与 UI Motion（2026-12-27）

- 新增 `RouterProvider`：每次 completion 按 model registry 动态选择 OpenAI / Anthropic / Gemini / OpenAI-compatible provider，不再受启动时 provider 绑定；`ensure_model_route` 支持环境变量 fallback provider 的内存注册，`resolve_config_api_keys` 在 UI/进程主线程预解析 env key，避免 worker 持有非 shareable `std.sys.Env`。
- CLI/Desktop/TUI 均已切换到共享 RouterProvider。`astracode --model anthropic-test` 与 `--model gemini-test` 在本地协议 mock 上真实完成跨 provider 路由、工具调用和文件写入；OpenAI-compatible 回归也通过。证据在 `evidence/router-openai/`、`evidence/router-anthropic/`、`evidence/router-gemini/`。
- 核心新增协作式取消：`run_agent_with_cancel` 在 turn/tool 安全点消费取消 key；取消发生在权限等待中时，Desktop/TUI 会自动拒绝挂起权限以解除 worker 阻塞。这是真实协作取消，但尚不能中断已经处于内核/网络读写中的单个 HTTP 或工具调用。
- Desktop 增加运行活动胶囊（Braille spinner + accent pulse）、Cancel 按钮、动画 diff 面板高度、动画 permission 面板高度、动画 Settings 侧边面板；Settings 面板现在展示 model、permission mode、session/workspace 的真实状态。视觉证据：`evidence/desktop-settings-panel.png`、`evidence/desktop-running-cancel-ui.png`、`evidence/desktop-cancelled-run.png`。
- 实测 Desktop：输入 slow prompt → activity/cancel UI 出现 → Cancel → 挂起权限被自动拒绝 → agent 以 cancelled 结束，未写入文件。
- 验证：`blood test core` 19/19、`blood test tuiapp` 1/1、`blood check cli/tuiapp/desktop` 通过。


### 项目指令、Skills、Steering 与上下文压缩（2026-12-27）

- 新增项目指令加载器：按用户 rules → 文件系统 root 到 workspace 的顺序读取 `Agents.md`/`Claude.md`/`CLAUDE.md`/`CLAUDE.local.md`/`AGENT.md`/`AGENTS.md` 与 `.astra`/`.agents`/`.claude`/`.cursor` rules，越深层越靠后，随后注入共享 system prompt。
- 新增 Skills 系统首版：扫描 project/user `.astra/skills`、`.agents/skills`、commands 与 Claude/Cursor 兼容目录，解析 SKILL.md/frontmatter，项目作用域优先；Agent 工具新增 `list_skills` 与 `use_skill`，模型可真实读取技能全文。CLI/Desktop/TUI 改用 `ConfiguredHostTools` 并传入配置根。
- Desktop/TUI 运行中输入不再静默排队，而是通过 steer channel 在安全点作为新的 user message 加入；核心事件 `UserSteered` 已在 CLI/UI 时间线显示。
- 新增近似 token 统计与自动上下文压缩：超过模型 context window 的 80% 时先调用当前 provider 生成压缩状态，保留原始目标和压缩摘要，并发出 `ContextCompacted` 事件；压缩失败不会丢失会话。CLI/Desktop/TUI 已按模型 `context_window` 接线。
- 验证：`blood test core` 26/26、`blood test tuiapp` 1/1、`blood check cli/tuiapp/desktop` 全部通过。
- 当前限制：skills 尚不支持插件命名空间/精细 allowed-tools 执行约束；压缩 token 是近似估算；steering 尚未做 GUI 实测。


### models.dev、模型/供应商管理、会话命令与桌面视觉增强（2026-12-27）

- 新增 models.dev catalog 同步：`astracode sync-models openai` 通过 Blood HTTP/TLS 客户端真实下载 `https://models.dev/api.json`，缓存 7.2MB 原文并导入 tool-capable、非 deprecated 模型；首次 OpenAI 实测 imported=26、unsupported=15。模型 id、display name、context window、input/output cost、reasoning 均进入配置。证据：`evidence/modelsdev-sync/`。
- CLI 新增 `providers` 列表/add/remove、`models use/remove/add`、增强版 models 元数据列表、`inspect [--json]`、`usage`、`export` 与 `--resume`；`remove_provider` 会同时移除关联模型并清空失效默认模型。证据：`evidence/cli-management/`。
- CLI `--resume` 会加载持久化消息继续同一会话，并累计历史 usage；这是真实会话恢复而非重新开场。
- Desktop 视觉/交互增强：用户消息改为右侧实心气泡，assistant/tool/error/system 消息有类型 badge、状态色与卡片层级；session 列表显示标题并高亮当前项；welcome 增加 Inspect repo / Run tests / Implement feature 快捷 chips；Settings 文案修正为动态 router；Enter 可直接发送。
- GUI 实测：点击 Inspect repo chip 会填入完整 prompt，按 Enter 后真实启动 Agent，运行胶囊、用户气泡、Tool running 卡片、权限卡和 Steer/Cancel 控件同屏出现。证据：`evidence/desktop-rich-welcome.png`、`evidence/desktop-quick-action.png`、`evidence/desktop-enter-running.png`。
- Steering GUI 实测：slow run 中输入 `steered note` 并点击 Steer，第二次 provider 请求的用户文本为 `slow write hello steered note`，权限批准后文件真实写入。证据：`evidence/desktop-steering/`。
- 验证：`blood test core` 27/27、`blood test tuiapp` 1/1、`blood check cli/tuiapp/desktop` 全部通过。
- 当前限制：models.dev Anthropic/Google sync 尚未实测；usage/export 仅 CLI 基础形态；桌面模型/供应商管理页、交互式 PTY 终端仍未完成。


### 子 Agent 与并行只读工具调用（2026-12-27）

- 新增 `spawn_agent` 工具：父 Agent 可启动有界子 Agent；子 Agent 使用当前动态 provider router、权限 broker、项目指令和宿主工具，独立执行消息/turns/token usage，并把最终文本、轮数、消息数作为结构化 JSON 返回。深度受限，嵌套递归编排明确拒绝。
- 新增 `parallel_tools` 工具：最多 8 个 `read_file`/`list_dir`/`search_files`/`list_skills` 只读调用经 `std.tasks.for_n_bounded` 真实并发执行，按原顺序合并结果；mutating/shell/git/subagent 仍走串行权限路径。
- 单元验证：MemFs 下 subagent 完整运行并返回 `subagent done`；parallel read_file 保序包含两个文件内容。核心 29/29 通过。
- CLI+OpenAI-compatible 协议集成：mock 真实发起 `parallel_tools` 后，session 工具结果包含 `seed` 文件内容和目录列表；`spawn_agent` 后返回 `final_text=hello done`、`turns=2`、`messages=4`。证据：`evidence/parallel-subagent/`。
- 当前限制：这只是显式工具形式的并行/委派，尚不会在模型一次返回多个工具调用时自动并行；子 Agent 不能并行 fan-out，也不能继续递归 spawn。

- 安全审计第一阶段：ConfiguredHostTools 对宿主工具成功/失败调用写入 `$ASTRACODE_HOME/audit.jsonl`；`parallel_tools` 内部只读子调用也逐条记录。审计只保留参数长度与 FNV-1a 摘要，避免把写入内容、shell 命令或密钥复制进日志。核心仍为 29/29 通过，CLI/Desktop/TUI 均 check 通过。


### Streamable HTTP MCP 第一阶段（2026-12-27）

- 新增 `McpServerConfig`、CLI `mcp list/add/remove`、Agent 工具 `mcp_list_servers`/`mcp_list_tools`/`mcp_call_tool`。
- MCP 传输为真实 Streamable HTTP JSON-RPC：initialize → notifications/initialized → tools/list 或 tools/call；支持 `mcp-session-id` 传播、JSON 或一次性 SSE `data:` 响应、响应大小上限、可选 bearer token 环境变量。
- 真实本地 MCP mock 集成验证：`tools/list` 返回 echo 工具 schema；`tools/call` 请求体包含 `name=echo` 与嵌套 arguments，响应为 `echo:hello mcp`。证据：`evidence/mcp-http/`。
- 限制明确：stdio MCP 尚不支持；每次工具调用是短生命周期 HTTP MCP 交换而非持久连接；MCP 工具尚未自动展开为 `server__tool` 命名空间，也没有独立权限策略。
- 回归：core 30/30，CLI/Desktop/TUI check 全部通过。

- 会话管理补强：CLI `sessions fork SESSION [NEW_ID]` 真实复制完整消息与 usage；`sessions rewind SESSION KEEP` 截断消息前自动创建 `*-backup-*` 会话。已用 `/tmp/astra-mcp-test` 真实 session 验证，证据 `evidence/session-management/`。限制：rewind 后 total_usage 仍保留历史累计，尚不能按消息精确重算。


### 全局命令 Hooks 第一阶段（2026-12-27）

- 实现 `$ASTRACODE_HOME/hooks/*.json` 中的 command hooks 发现与执行，兼容核心 `{hooks:{PreToolUse/PostToolUse:[{matcher,hooks:[...] }]}}` 结构。
- PreToolUse 支持 exit 2 或 stdout JSON `{"decision":"block","reason":"..."}` 阻断工具；阻断写入隐私保护审计日志 `hook-denied`。
- PostToolUse 支持 `additionalContext` 追加给模型可见结果。
- 真实 CLI 集成验证：write_file hook 返回 `writes disabled by test hook`，目标文件未创建，audit 记录只有参数长度/hash。证据 `evidence/hooks/`。
- 明确限制：项目 hooks 尚未自动信任执行；HTTP hooks、全生命周期事件、regex、updatedInput、hook UI 与插件系统未完成。
- 回归：core 32/32，CLI/Desktop/TUI check 通过。

- Web 能力第一阶段：新增权限/审计边界内的 `web_fetch` 工具，支持 http/https、响应大小与字符截断、status/content-type 元数据。真实 localhost HTTP 集成返回 `hello web fetch integration`，证据 `evidence/web-fetch/`。通用 web_search 仍未实现。

- Linux 发行包第一阶段：新增 `packaging/linux/build-deb.sh`，真实生成 `astracode_0.1.0_amd64.deb`，内含 CLI/TUI/desktop、`wgpu_native`、桌面入口和 launcher。已用 `dpkg-deb -x` 解包验证 `astracode version` 与 desktop 对 bundled wgpu 的动态链接；证据和 SHA256 在 `evidence/packaging/`。AppImage、MSI/EXE、DMG 未完成。

### 恢复点（2026-12-27 21:02 CST）

- 最近本地提交（尚未 push，因系统要求暂停 PR CI 重试直到用户回复）：`75549d9c` hooks、`6e083936` web_fetch、`af793712` performance doc、`c8f32301` Linux DEB packaging。分支领先 origin 4 个提交。
- 最新回归：core 32/32，CLI/Desktop/TUI `blood check` 全通过。
- PR #19 已开但只推到 `875ff755`；本地还有上述 4 个提交未进入 PR。恢复后应先根据用户/系统状态决定是否 push。
- CI 状态：macOS Blood job 曾通过；Windows path 单测和 Linux wgpu 头文件路径问题已修复但尚未看到修复后全绿；最新 Linux 失败是 raw.githubusercontent 503 外部故障。原 Rust cargo audit heapless failure 与 Blood rewrite 无关。
- Blueprint 已被用户接受并保存到 Devin settings（Blood/wgpu/Linux native build environment）。

- CLI 兼容性小步补齐：`astracode completions bash|zsh|fish` 现在输出真实静态补全脚本，覆盖原版主要命令名；尚未做动态子命令/flag 级补全。

- MCP stdio 第一阶段完成：改用 `std.sys.spawn_io` 真实管道实现短生命周期 newline-delimited JSON-RPC initialize/initialized/tools/list/tools/call，支持 `mcp add-stdio ID COMMAND [ARGS...]`。已用 Python stdio mock 验证 list 返回 echo schema、call 返回 `stdio echo:hello mcp`，证据在 `evidence/mcp-stdio/`；core 33/33。持久 stdio 会话复用、自动命名空间和独立权限仍未完成。

- LSP 第一阶段完成：实现 Content-Length framed stdio LSP 客户端、`.astra/lsp.json` 项目/用户配置子集、server-to-client request 应答、异步索引重试、hover/definition/references/document_symbols。真实 rust-analyzer 验证：hover 返回 `fn add` 文档，document_symbols 返回 `add`/`main`；definition 协议联通但返回空数组，已如实记录待查。证据在 `evidence/lsp/`，core 35/35。
- 跨平台安装包 CI 首次全绿：Windows MSI、Linux DEB、macOS DMG 均完成构建并在对应 runner 上执行安装/解包验证；校验文件路径和 LF 格式已修复。

- Memory 第一阶段完成：持久 `memory.jsonl`、CLI `memory list/add/search/remove`、agent `memory_write/search/list/delete`，CLI 与真实 agent 工具流均已验证；证据在 `evidence/memory/`；core 36/36。向量检索、自动注入和 dream/remember 工作流未完成。

- TUI slash commands 第一批完成并单测验证：`/new` `/model` `/memory` `/remember` `/mcps` `/doctor` `/context` `/export` `/fork` `/rewind` 操作真实配置、记忆和会话状态，不是静态占位。CLI 修复 `agent` 子命令被误拼进 prompt 的问题，新增 `--plan`：强制只读权限并注入计划模式系统提示；实测 write_file 被拒且 workspace 未创建文件，证据在 `evidence/plan/`。

## 2026-12-27 — Real web search integration

- Added `web_search` with normalized JSON output, Tavily support (`TAVILY_API_KEY`, `TAVILY_BASE_URL`) and keyless DuckDuckGo Lite fallback.
- Validated Tavily through a local protocol mock and DuckDuckGo through the real public Lite endpoint; real query returned blood-lang.org and repository results. Evidence: `evidence/websearch/`.
- Regression: `blood test core` passed 39/39.

## 2026-12-27 — rust-analyzer definition fix

- Fixed LSP indexing race: definition/reference requests now retry both null and initially empty location arrays for a bounded period after `didOpen`.
- Real rust-analyzer definition now returns `file:///tmp/rust-lsp-workspace/src/main.rs` range line 0 character 3-6 for the `add` call. Evidence: `evidence/lsp/rust-definition-session.json`.

## 2026-12-27 — Detached background tasks

- Added `background_start/status/output/list/cancel` agent tools backed by detached OS processes and persistent per-task files.
- Added CLI `tasks list/start/status/output/cancel`; `/tasks` in TUI lists real background tasks.
- Linux validation: a command completed with exit 0 and persisted stdout; `tasks cancel` signalled the whole process group, produced exit code 143, and left no surviving `sleep` child. Evidence: `evidence/background/`.
- Windows uses `taskkill /PID /T /F`; compile-level implementation exists but runtime remains unverified until Windows Runner validation.

## 2026-12-27 — Hook trust, HTTP hooks, rewrites

- Upgraded hooks: real regex matchers through Blood `pkg/regex`, command and HTTP handlers, trusted project `.astra/hooks`, CLI `trust/untrust` and agent `--trust`, TUI `/hooks` and `/hooks-trust`.
- Added PreToolUse `updatedInput` and PostToolUse `additionalContext`/`updatedToolOutput` handling. Validation: untrusted project hook did not run; after trust a command hook blocked writes; an HTTP hook received the real JSON payload and blocked writes; a rewrite hook redirected `hello.txt` to `hooked.txt` and replaced the model-visible output. Evidence: `evidence/hooks/`.
- Honest remaining gap: hooks still execute inside the tool executor after the agent permission decision, so ordering is not yet the original pre-permission semantics; full lifecycle events and ask/defer are pending.

## 2026-12-27 — Hook input/output rewrite validation

- PreToolUse `updatedInput` now rewrites the effective tool call before dispatch; invalid/non-object rewrites are rejected instead of silently accepted.
- PostToolUse `updatedToolOutput` replaces only the model-visible output while audit/hook execution continues to use the effective call metadata.
- Real validation: a trusted project hook redirected `hello.txt` to `hooked.txt` with rewritten content, and the model-visible result became `replacement visible to model` plus hook context. Evidence: `evidence/hooks/rewrite-session.json`.
- Remaining honest gap: hooks still run inside the executor after the agent permission decision rather than in the original pre-permission position; full hook lifecycle semantics remain pending.

## 2026-12-27 — Skill invocation metadata and prompt injection

- Skill frontmatter now parses `when-to-use`, `argument-hint`, `allowed-tools`, `user-invocable`, `disable-model-invocation`, `model`, and `effort`.
- Model-invocable skills are advertised in the real system prompt and `disable-model-invocation` rejects `use_skill`; integration evidence shows the mock provider received the project skill metadata. Evidence: `evidence/skills/system-prompt.txt`.
- TUI `/skills` lists discovered skills and `/skill args` loads the real `SKILL.md` into the model prompt; unit tests cover both paths.
- Remaining gaps: plugin-qualified names, `allowed-tools` permission semantics, actual model/effort switching, multiline YAML list forms, and compatibility config toggles.

## 2026-12-27 — OpenCode structure + HeroUI visual pass

- Reworked the Blood-native desktop shell using measured OpenCode structure (conversation + Review split, 696/720 content metrics, collapsed steps) and HeroUI v3 semantic design tokens (layered background/surface/surface-secondary, stronger accent, 8/10/12/16px radius scale, borderless composer field, overlay surfaces).
- Added real motion affordances through Blood UI: spring sidebar/Review widths, fade/slide entry for cards, menus, permission prompts and dialogs, and animated control transitions. Added a HeroUI-style dark-mode switch in Settings.
- Real Linux GUI validation covered empty state, model menu, prompt submission, permission approval, expanded steps, Review diff panel, dark settings, and light theme. Evidence screenshots: `evidence/ui/`.
- Fixed real interaction defects found during GUI testing: composer controls were hard to hit because the input area overlapped them; Escape previously quit the whole app instead of closing transient UI; working-status chip incorrectly expanded across the top bar.
- Regression before commit: core 46/46, TUI 3/3, CLI check, desktop check/build all pass.
- Honest remaining UI gaps: integrated terminal, provider editing, richer diff actions, command palette, frame-by-frame motion comparison, and final cross-platform visual validation are still incomplete.

## 2026-12-27 — Windows CI background-test fix

- Fixed a real cross-platform test defect: the POSIX background-runner assertions now run only off Windows, while the Windows runner-shape assertion remains Windows-only. Windows CI failure was reproduced from job log and is not being dismissed as flaky.
- Regression after fix: core 46/46 on Linux.

## 2026-12-27 — ChatGPT/Linear/Apple visual redesign pass

- Replaced the prior HeroUI-like visual pass with a ChatGPT/Linear/Apple-inspired native desktop system: dark `#212121` canvas, layered rounded surfaces, squircle cards, large composer radius, right-aligned user bubble, document-like assistant transcript, accent brand mark, 20px radius Review panel, floating settings dialog, responsive content width, and bundled Inter Regular/Medium/SemiBold/Bold fonts with license.
- Added real UI behavior validated in the running Linux app: clickable empty-state prompt cards, model menu above the composer, circular send/stop control, animated sidebar and Review widths, markdown block rendering (headings, bullets, numbered items, quote bars and fenced code), restored persisted diffs in Review, merged completed tool cards without duplicate running entries, dark/light theme switching, and a dimmed modal backdrop.
- Real GUI evidence: `evidence/ui/apple-empty-dark.png`, `apple-markdown-review-dark.png`, `apple-settings-light.png`, `apple-model-menu-light.png` are screenshots of the actual Blood-native application, not mockups.
- Packaging scripts now bundle the Inter fonts into Linux DEB, macOS DMG resources, and the Windows MSI layout so installed desktop builds can use the intended typography.
- Regression before commit: `blood check desktop` and the release desktop build pass. Honest remaining gaps: settings still does not edit providers/models; permission controls are not yet editable in desktop settings; inline bold/code markup is simplified rather than full rich inline Markdown; the integrated terminal, multiline composer, native client-side window titlebar, AppImage, real commercial-provider E2E, and Windows/macOS runtime visual validation remain incomplete.

## 2026-12-27 — OpenAI Apps SDK UI alignment pass

- Reworked the desktop shell against the user-supplied ChatGPT desktop screenshot and the open-source OpenAI Apps SDK UI tokens: 200px sidebar, `#171717`/`#191919` shell surfaces, `#303030` elevated surfaces, exact muted text ramps, 12px menu radius/6px menu gutter/32px menu rows, hairline composer border, and compact 440px empty-state composer positioning.
- Replaced unicode control glyphs with rasterized OpenAI Apps SDK UI SVG icons (MIT-licensed source vendored under `assets/icons/source`) for sidebar, search, compose, folder, chevrons, settings, send/stop, close, terminal, check, and file-code affordances. Icons are uploaded as real RGBA images through Blood `Window.upload_image`; light/dark/inverted variants are bundled.
- Added dynamic desktop permission mode controls (Ask/Auto edit/Read only/Always) wired into the live core permission broker rather than only editing persisted config.
- Fixed real GUI defects found by screenshot interaction testing: prompt/model menus previously displaced the composer; they now render as floating overlays below the centered empty-state composer and above the bottom active composer. Model menus align to the composer trigger edge, menu text no longer truncates, sidebar separator alpha no longer renders as a bright white line, light-theme composer is visible, settings close uses the real X icon, and Review/file rows use real file-code icons.
- Real Linux GUI evidence: `evidence/ui/appsdk-empty-dark.png`, `appsdk-empty-light.png`, `appsdk-prompt-menu-light.png`, `appsdk-active-review-dark.png`, and `appsdk-active-model-menu-dark.png` are running-application captures, not mockups.
- Regression before commit: core 46/46 passing (26 executed + 20 cached), CLI/TUI/desktop `blood check` pass, Linux desktop release build passes.
- Honest remaining gaps: native Linux server-side window titlebar cannot yet be hidden by upstream Blood standard windows; settings still cannot edit providers/models/API keys; inline Markdown is still simplified; integrated terminal and multiline composer remain missing; Windows/macOS visual runtime behavior and installer asset inclusion for this exact revision remain CI-pending.

## 2026-12-27 — Live provider settings and dynamic model router

- Reworked `RouterProvider` around a shared mutable provider/model registry guarded by `std.sync.Mutex`: completion requests read a snapshot of the current route under the lock, while UI code can replace the registry without restarting the app. Added `router_config_replace/snapshot` helpers and core coverage.
- Desktop Settings now edits the selected model's backend model id, provider API base URL, and API key. Blank API key preserves the existing configured/environment key. Saving writes `config.json`, resolves environment-backed keys only in memory, and immediately replaces the live router registry.
- Real Linux GUI validation: edited `mock-model` to `mock-model-2` in Settings, verified `config.json` preserved the custom mock base URL, sent a new prompt without restarting, approved `write_file`, and the mock OpenAI server received both agent round trips. Evidence: `evidence/ui/appsdk-settings-provider-dark.png` and `appsdk-dynamic-router-complete.png`.
- Fixed the Windows MSI regression from the prior Apps SDK asset commit: multi-file font/icon WiX components now use stable explicit component GUIDs instead of invalid auto-generated GUIDs.
- Regression: core 47/47 passing (27 executed + 20 cached), TUI 3/3, CLI/TUI/desktop `blood check` pass, Linux desktop release build passes.
- Honest remaining gaps: pasted API keys are still stored in the local JSON config rather than an OS credential backend; provider add/delete and model add/delete UI remain missing; API-key input is not masked because upstream single-line fields do not yet expose a password mode; Windows/macOS runtime visual behavior remains unverified.

## 2026-12-27 — Desktop model add/remove management

- Added real desktop model management: Settings can create a provider+model route (display name, backend model, provider kind, base URL, optional key), edit it, and remove a model after a two-click confirmation. Removing a model also removes an orphaned custom provider and reassigns the default model to the first remaining enabled model.
- Desktop model state now tracks stable config ids beside backend model ids, so editing duplicate backend names does not mutate the wrong route. All add/edit/remove paths update both `config.json` and the live dynamic router registry without restart.
- Real Linux GUI validation: created `Added Mock` / `added-mock` through the running settings dialog with the mock OpenAI-compatible base URL and key, verified the new provider/model/default route in `config.json`, then used Remove → Confirm and verified both the custom provider and model were removed. Evidence: `evidence/ui/appsdk-settings-add-model.png`, `appsdk-settings-model-added.png`, and `appsdk-settings-model-removed.png`.
- Regression before commit: core 47/47, TUI 3/3, CLI/TUI/desktop `blood check`, and Linux desktop release build pass. Honest gaps: provider parameters cannot yet be edited independently of a model route, API keys still use local JSON rather than OS credential storage, and the settings form is not yet a full models.dev browser.

## 2026-12-27 — Pixel-measured ChatGPT empty-state alignment

- Measured the user-supplied ChatGPT desktop reference image directly instead of estimating visually. Corrected the empty state to the reference geometry: 184px sidebar, 560px empty composer, 40px composer height, 20px composer radius, 28px circular send control, title at roughly 38–39% viewport height, and a compact title-to-composer gap. Active conversations now use a 720px maximum composer width.
- Revalidated real Linux prompt and model menus after the geometry correction; both float below the empty-state composer without displacing it and remain aligned to their triggers. Evidence: `evidence/ui/appsdk-empty-measured-dark.png`, `appsdk-prompt-menu-measured-dark.png`, and `appsdk-model-menu-measured-dark.png`.
- `blood check desktop` and the Linux desktop release build pass after this visual correction.

## 2026-12-27 — Menu dismissal and session-search focus

- Added real outside-click dismissal for composer prompt/model menus using a transparent overlay backdrop; menu buttons still receive their own clicks first. Verified in the running Linux window.
- Fixed session search activation: clicking the search icon now focuses the actual search field in the same UI update, so typing immediately filters the real session list. Evidence: `evidence/ui/appsdk-session-search-filtered.png` (typing `dynamic` leaves only `dynamic router test`).
- Reworked desktop ASCII lowercasing to copy bytes through `std.bytes.Bytes` and validate the result as UTF-8, removing the `unsafe_text_push_byte` lint warning while preserving non-ASCII session titles.

## 2026-12-27 — Portable bundled-asset executable lookup

- Replaced the Linux-only `/proc/self/exe` desktop asset lookup with a narrow native adapter shared by the packaged app: procfs on Linux, `_NSGetExecutablePath` + `realpath` on macOS, and `GetModuleFileNameW` + UTF-8 conversion on Windows. This keeps fonts and Apps SDK icons resolvable when end users launch installed app bundles rather than running from the source tree.
- Linux validation: `blood check desktop` and the release desktop build pass, and a real window launched outside the repository still renders the bundled Apps SDK icons/Inter typography correctly. Windows/macOS compilation is delegated to cross-platform CI for this commit; runtime behavior there remains honestly unverified until a platform runner smoke test exercises the desktop binary.

## 2026-12-27 — Resilient default-model recovery and truthful settings placeholders

- Fixed a real migration defect exposed by the visual fixture: if `default_model` is empty or points at a deleted/disabled route, provider selection now falls back to the first enabled configured model before considering the OpenAI environment fallback. Added core unit tests for missing-default recovery and valid-default precedence; core is 49/49.
- Settings placeholders now render in the muted foreground while real values render in the primary foreground, within the limits of the upstream single-color text-field API. Verified in a real Linux window that a previously broken empty-default config now opens with `mock-model` populated and the correct provider base URL. Evidence: `evidence/ui/appsdk-settings-fallback-fixed.png`.

## 2026-12-27 — Desktop keyboard shortcuts

- Added real global desktop shortcuts using the platform-primary modifier (`Ctrl` on Linux/Windows, `Cmd` on macOS through Blood's modifier mapping): primary+K opens and focuses session search, primary+N starts a new chat, primary+M opens the model menu, and primary+, opens Settings. Enter sends and Escape closes overlays as before.
- Real Linux validation: Ctrl+K focused the sidebar search field and typing `write` filtered the session list to `write hello`. Evidence: `evidence/ui/appsdk-shortcut-search.png`.

## 2026-12-27 — Seamless composer focus and Apps SDK permission icons

- Fixed a real composer interaction defect exposed by GUI testing: the input and a competing spacer split the free width, so clicks in the empty middle of the capsule did not reliably focus the field and keyboard focus drew a bright inner rectangle. The input now owns the free width, clicking anywhere in the empty input region works, inner pressed/focus chrome is transparent, and the focus target is the outer capsule rather than an inner box.
- Added the Apps SDK UI `Error` SVG to the vendored MIT icon set and regenerated all raster assets. Permission cards now use real Apps SDK icons for the warning and target file instead of unicode placeholders, with a real Linux permission prompt captured as evidence: `evidence/ui/appsdk-permission-card-icons.png`. Focused composer evidence: `evidence/ui/appsdk-composer-focused.png`.

## 2026-12-27 — Multi-project workspace switching and project creation

- Implemented real multi-project support in the desktop shell. The app now scans the persistent session store for prior workspaces, lists them in the Projects sidebar, switches workspaces without restarting, reloads that workspace's sessions, preserves partial history before switching, and runs subsequent agent tools in the selected project directory.
- Added a real inline project creation flow: the `+` control beside Projects accepts an absolute or `~/` project path, validates that it is an existing directory through `std.sys.Fs.stat`, adds it to the project list, focuses the input, reports invalid paths, and switches to the project. This is not a native file picker yet, but it is functional and does not use mock data.
- Added `core.list_workspaces_at` plus memory-fs coverage. Primary solid buttons now use the exact Apps SDK neutral solid color scale instead of the incorrect blue accent (dark `#f3f3f3`/`#ededed`/`#dcdcdc`, light `#131313`/`#181818`/`#1c1c1c`).
- Real Linux validation: two preexisting projects were listed and switched; opening `Other project setup` showed `/tmp/astra-other-project` in the top bar; a mock-agent write in that project created `/tmp/astra-other-project/hello.txt`; adding `/tmp/astra-added-project` through the GUI switched to the new empty project. Evidence: `evidence/ui/appsdk-workspace-add.png`, `evidence/ui/appsdk-workspace-added.png`, `evidence/ui/appsdk-multiproject-review.png`.
- Regression: core 49/49; CLI/TUI/Desktop `blood check` all pass.

## 2026-12-27 — Provider-aware model creation and settings scrolling

- Desktop Add model no longer always creates a coupled provider. It now lists configured enabled providers, lets the user attach a new backend model to an existing provider, or explicitly choose `New provider`; duplicate backend routes on the selected provider are rejected. Adding `mock-existing-route` to the existing `mock · openai` provider was validated in the real GUI and the next prompt reached the mock OpenAI server through that existing route.
- Fixed startup model selection synchronization: the desktop now marks the configured default model as selected instead of showing the first menu row while secretly using another backend model. Settings repopulates after save, so the existing provider's real base URL is shown immediately.
- Settings is now scrollable when the tall new-provider form would overflow the window, instead of clipping the modal off-screen. The dark-mode switch now uses the Apps SDK dimensions (32×19 track, 13 px thumb) and correct dark/light checked track colors.
- Evidence: `evidence/ui/appsdk-provider-choice.png`, `evidence/ui/appsdk-settings-selected-model.png`, `evidence/ui/appsdk-settings-scroll.png`. Regression: core 49/49; CLI/TUI/Desktop checks pass.

## 2026-12-27 — Permissioned desktop terminal panel

- Added a real desktop terminal panel, available from the sidebar in both empty and active states. It executes shell commands in the selected workspace on a background worker, keeps the UI responsive, renders stdout/stderr in the panel, supports a Run button and Ctrl+Enter, and caps displayed output.
- Terminal commands flow through the existing permission broker rather than bypassing it: a shell request produced the real permission card in the empty state, and after `Allow once` the command `printf 'terminal-ok\n'` executed and rendered `terminal-ok`. Permission decisions no longer inject fake transcript messages or switch an empty workspace into conversation mode.
- Terminal executions now write privacy-preserving audit records to the configured Astracode home. This is an integrated shell-command terminal, not yet a full interactive PTY/terminal emulator; that remains honestly pending in the migration matrix.
- Evidence: `evidence/ui/appsdk-terminal-permission.png`, `evidence/ui/appsdk-terminal-output.png`. Regression: core 49/49, TUI 3/3, CLI/TUI/Desktop checks pass.

## 2026-12-27 — Desktop models.dev catalog sync

- Added a background desktop catalog worker and a shareable core `CatalogSyncer` seam. Settings now syncs tool-capable OpenAI, Anthropic, or Gemini models from the live models.dev catalog without blocking the UI or overwriting existing routes; successful syncs refresh the dynamic provider router immediately.
- Real GUI validation imported 26 OpenAI catalog routes into the visual-test config; a second sync truthfully reported `imported 0, existing 26, unsupported 15` rather than duplicating rows.
- Large model menus are now capped and scrollable instead of growing beyond the window after catalog import. Event draining now continues while terminal/catalog/permission work is active, fixing asynchronous completion updates.
- Evidence: `evidence/ui/appsdk-catalog-synced.png`, `evidence/ui/appsdk-catalog-model-menu.png`. Regression: core 49/49; desktop check passes.

## 2026-12-27 — ZCode workbench detail pass

- Rebased the desktop visual system on ZCode's actual `packages/ui` tokens and geometry instead of the prior ChatGPT-like capsule direction: black/neutral sidebar hierarchy (`#0a0a0a` dark sidebar, `#171717` work surface), `#262626` input/card surfaces, 14px dense UI type, 12px workspace frame radius, 16px structured composer shell, 8px dropdowns with 6px items, exact 32×18 switch geometry, and quiet operational buttons.
- Reworked the main window into a ZCode-style workbench: 264px project/session sidebar, top workspace bar, dense markdown conversation, asymmetric user bubble, collapsible step line, structured right Review panel with an inner session-change card, compact permission card, and composer input row separated from a real toolbar row.
- Fixed detail defects found only in real window captures: the top workspace chip no longer expands into a full-width bar, project rows no longer draw a heavy persistent selection block, dropdown rows no longer clip the eighth visible model, settings inputs use card surfaces rather than black holes, and menu/control dimensions now follow the ZCode dropdown contract.
- Real Linux validation: typed and submitted `test ui` through the running GUI, approved `write_file`, verified `/tmp/astra-visual-test2/hello.txt` changed and the privacy-preserving audit record was written; no Review panel appeared when the rewritten content was identical, which is correct because the tool returned an empty diff. Captures: `evidence/ui/zcode-pass/empty.png`, `conversation.png`, `review.png`, and `settings.png`.
- Regression: `blood test` reports 51/51 passing (30 executed, 21 cached); `blood check desktop` and the Linux desktop release build pass. Honest gaps: the Linux server-side window titlebar remains upstream-controlled, the composer is still single-line because Blood's multiline editor document API is not publicly readable, the terminal panel is a real shell-command panel but not a full PTY, and providers still cannot be edited/deleted independently of model routes.

## 2026-12-27 — Independent desktop provider management

- Settings now has a real Providers section separate from model routes: providers can be added without creating a model, edited (kind/base URL/API key), enabled/disabled, and deleted after a two-click confirmation. Deleting a provider cascades its model routes and repairs the default model to the first remaining enabled route.
- Model choices now exclude models whose provider is disabled or missing, matching the router's enabled-provider semantics instead of presenting unusable routes. Adding a standalone provider immediately makes it available to the existing-provider Add model flow.
- Real Linux GUI validation: saved a provider edit, disabled and re-enabled `mock` with `config.json` changing `enabled` false→true, added `custom-provider-5` through the independent provider form, and removed a temporary provider through Remove → Confirm (`temp-present false`). Evidence: `evidence/ui/provider-manager/add-form.png`, `provider-added.png`, `provider-removed.png`.
- Settings layout was corrected after the new section made it taller: the dialog is now height-capped with a fixed header and a scrollable body rather than clipping the title/content off-screen. Evidence: `evidence/ui/provider-manager/settings-scrolled.png`.
- Regression: `blood test` 51/51 passing; `blood check desktop` and Linux desktop release build pass. Honest gaps: API keys still use local JSON rather than OS credential storage and are not password-masked because upstream fields lack a password mode; models.dev remains a sync/import flow rather than a graphical searchable catalog browser.

## 2026-12-27 — Desktop Plan mode and tool-error labeling

- Added a real composer Plan mode. Toggling it switches the live permission broker to `plan` (and persists that mode), while agent requests receive a concrete plan-mode system instruction requiring read-only inspection and an ordered file-level implementation plan. Toggling back restores `default` through the same permission pipeline.
- Real Linux validation: clicked Plan in the running composer, verified `config.json` became `"permission_mode":"plan"`, sent `plan test`, and confirmed the mock OpenAI request contained `PLAN MODE`; the resulting `write_file` call was denied by the read-only permission policy instead of showing an approval prompt. Evidence: `evidence/ui/plan-mode/plan-active.png` and `denied-write.png`.
- Fixed transcript detail quality: failed tools no longer use success-style names such as `Updated`; they now render explicit labels such as `Update failed`, `Shell failed`, or `Tool failed`. Increased active control contrast so Plan/selected rows are visible on ZCode card surfaces.
- Regression: `blood test` 51/51 passing; `blood check desktop` and Linux desktop release build pass. Persisted `ChatMessage` values now carry structured `error` metadata, new failed tool results are saved as failures, and Desktop session restore renders `✗` again; legacy sessions missing the field decode as non-errors for backward compatibility. A store roundtrip/legacy decode test covers both paths.

## 2026-12-27 — Graphical models.dev catalog browser and selective import

- Added a cached catalog parser that lists tool-capable, non-deprecated models with backend id, display name, context window, pricing, reasoning capability, and whether the exact route is already configured. Parsing is pure/cache-only; network access remains confined to explicit catalog sync.
- Desktop Settings now has a real catalog browser for OpenAI, Anthropic, and Gemini: load cached entries asynchronously, filter by name/backend id, scroll dense rows, select a model, and import only that selected route. Import creates the canonical provider when needed, writes config, refreshes the live router/model picker, selects the imported model, and repopulates the settings form consistently.
- Real Linux GUI validation: browsed Anthropic entries from the cached 7.2 MB models.dev document, selected `anthropic/claude-opus-4-7`, clicked Import selected, and verified `config.json` gained both the `anthropic` provider and the exact `claude-opus-4-7` route. Evidence: `evidence/ui/catalog-browser/`.
- Regression: core catalog unit coverage includes list parsing and duplicate detection; `blood check desktop` passes. Full workspace tests/build are recorded with the commit.

## 2026-12-27 — CLI worktree management and cross-interface permission modes

- Implemented real CLI Git worktree management: `astracode worktree list/add/remove/prune` forwards structured Git arguments without shell interpolation. Linux validation created `/tmp/wt-feature` with branch `feature-test`, verified the checked-out file existed, then removed the worktree successfully.
- Added per-run permission-mode overrides to the shared core agent options. This is not just a UI label: plan/readonly deny mutating tools before touching the interactive broker, while auto/always-approve use the same central policy semantics. Default mode remains empty so interactive broker approvals still work.
- TUI now implements `/plan`, `/auto`, `/always-approve`, `/ask` (`/default` alias), shows the active mode in the status bar, and sends the matching per-run override. Desktop Plan mode now also sends the per-run override as defense in depth. Core regression covers plan overriding an otherwise approving host broker.

## 2026-12-27 — Real persistent PTY terminal panel

- Replaced the desktop terminal's one-shot command execution path with a real `pkg/pty` interactive shell worker. The linear `Pty` remains confined to the worker thread; the UI sends line input through a channel and receives drained output asynchronously. The shell starts in the active workspace with `TERM=dumb`, echo disabled, and an empty shell prompt so output is not corrupted by prompt/readline control fragments.
- Terminal output is bounded in memory and buffered across arbitrary PTY read chunks before rendering, with ANSI CSI/OSC stripping, carriage-control cleanup, complete-line extraction, long-line truncation, and partial-output flushing for commands such as `printf` that do not end with a newline. Terminal input now sends on Enter from the focused field; the composer also sends on Enter from its focused field instead of relying on a root shortcut that the field consumed.
- Real Linux GUI validation: opened the terminal, ran `cd /tmp`, `export ASTRA_PTY_TEST=ok`, and `pwd; printf "%s" "$ASTRA_PTY_TEST"`; the running panel showed `/tmp` and unterminated `ok`, proving persistent cwd/environment and partial-output rendering. Hiding and reopening the panel preserved the same child shell process instead of spawning duplicates. Switching projects stops the old shell, restarts the terminal in the new workspace, preserves correct active-shell generation state, and was GUI-verified with `pwd` returning `/tmp/astra-other-project`. Evidence: `evidence/ui/pty-terminal/persistent-shell.png` and `workspace-switch.png`.
- Regression: workspace `blood test` passes 53/53 (30 executed, 23 cached); full `blood check` and the Linux desktop release build pass. `desktop` now depends on upstream `pkg/pty` pinned in `package.lock`.
- Honest gaps: this is a real persistent PTY shell but not yet a full terminal emulator. It does not forward arrows/control keys, does not maintain a curses screen grid, and full-screen programs remain unsupported; upstream `ui.terminal.PaneState` integration is still required for that level. The Linux window-close/wgpu behavior also needs separate investigation and must not be claimed fixed.

## 2026-12-27 — ZCode/Zai detail pass and persistent theme selection

- Reworked the desktop theme from generic neutral fallback colors toward the active ZCode Zai token hierarchy: `#161616` dark background/sidebar, `#202020` structural panel, `#2b2b2b` input/card surfaces, 5/10% white surface hierarchy, and matching Zai light surfaces. This reduces the harsh black-sidebar contrast while preserving a clear light/dark workbench hierarchy.
- Normalized key detail dimensions from the ZCode design contract: project and task rows are 32 px `rounded-lg` rows, task indentation now reads as a child hierarchy, interface text no longer uses the non-standard 11 px UI size, terminal panel spacing uses the 4 px rhythm, and the terminal output area is direct terminal surface rather than a nested card.
- Fixed a real settings defect: theme selection was previously runtime-only. Dark/light preference now persists to `config.json` and is restored at startup; the Linux light-theme capture proves the restored config path rather than only a live toggle.
- Evidence: `evidence/ui/zai-detail/dark-terminal.png` and `light-empty.png`. Regression: workspace `blood test` passes 53/53; desktop release build passes. CI for the preceding persistent-PTY commit `adee6e5` completed successfully before this UI pass.

## 2026-12-27 — Real embedded terminal emulator

- Replaced the line-oriented terminal output renderer with Blood's upstream `ui.terminal.PaneState`/`view_pane` terminal emulator while keeping the persistent `pkg/pty` shell worker. PTY output is now forwarded as raw bytes into the emulator rather than stripped into text lines.
- Implemented direct terminal keyboard/pointer input through `View.on_input`: printable text, Enter/Backspace/arrows/function-style named keys, focus, pointer input, shell history recall, and emulator-generated `SendBytes` responses are wired back into the PTY. The temporary line-input row was removed, so the panel now behaves like a terminal rather than a command form.
- Implemented dynamic terminal resize propagation: `PaneInput.Resize` is translated into `ResizePty` actions and the worker calls `Pty.resize`. Linux GUI validation showed `stty size` reporting `8 110` after layout-driven resize rather than the initial fixed size.
- Real GUI evidence covers direct typing, Up-arrow shell history, ANSI color rendering, `clear` screen control, dynamic size, and `less hello.txt` full-screen/alternate-screen interaction. Evidence: `evidence/ui/terminal-emulator/`.
- Honest remaining terminal gaps: clipboard copy/paste integration, multiple terminal tabs, and ZCode-style per-workspace hidden-session retention are not implemented; switching workspace still restarts the visible shell. Mouse selection may be interpreted by the emulator, but `CopyText` actions are not yet connected to the host clipboard.

## 2026-12-27 — Resizable ZCode-style terminal frame

- Added a real 4px drag separator above the embedded terminal frame. Dragging vertically resizes the frame between 140px and 460px with the existing motion system; empty-state layout now compensates by reducing the welcome top spacing instead of pushing the terminal and composer off-screen.
- Resize drags now feed `PaneInput.Resize` into `ui.terminal` and forward the resulting `ResizePty` action to the persistent PTY worker, so shell applications receive real terminal dimensions while the frame is being resized.
- Linux GUI validation: `stty size` changed from `8 110` to `13 110` after dragging the separator upward, and the resized empty-state layout stayed inside the window. Evidence: `evidence/ui/terminal-emulator/resizable-panel-pty.png`; workspace tests 54/54 passed.

## 2026-12-27 — Sectioned settings surface detail pass

- Reworked the settings dialog from one long scrolling form into a ZCode-style sectioned preference surface: left navigation for Model, Providers, Permissions and Appearance; only the selected section is shown; panel height animates to fit the section instead of leaving a large empty modal.
- Standardized settings actions into real visual button hierarchy: primary save, secondary neutral actions, and destructive red remove actions. Catalog actions now have explicit Sync/Browse labels and consistent bordered controls.
- Linux GUI evidence: `evidence/ui/settings-sections/` (model, providers, permissions). Workspace tests remained 54/54 before the final button-style-only refinement.

## 2026-12-27 — TUI session management commands

- Added real TUI slash commands for session inspection and lifecycle: `/session-info`, `/usage`, `/history`, `/rename`, `/delete`, and `/quit`. `/rename` updates durable session titles through the normal session store and subsequent agent runs preserve the renamed title rather than overwriting it with the first prompt.
- Added per-session cumulative token/cost accounting in TUI state so `/usage` reports accumulated usage across multiple runs instead of only the latest completion line.
- Coverage: `blood test tuiapp` 3/3 passed with MemFs assertions for rename persistence and delete behavior; `blood build tuiapp -o target/bin/astracode-tui` passed.

## 2026-12-27 — ZCode workbench detail pass

- Refined active workbench details rather than changing the design direction: session rows now use a real 16px leading status slot with running/current/idle dot states, ellipsize long titles, keep an 8px right sidebar inset, and animate hover/press states; the top task title now ellipsizes instead of clipping mid-word.
- Review panel details now use separated green/red diff counters, a real bordered secondary Collapse all control, and consistent row-level count styling. Catalog rows expose models.dev input/output cost metadata when present.
- Linux GUI evidence: `evidence/ui/zai-detail2/active-review.png`; workspace tests 54/54 passed and desktop rebuilt successfully.

## 2026-12-27 — Clean empty state and provider key-source visibility

- Removed the oversized empty-state watermark that visually collided with the greeting, reduced the greeting to a quieter 24pt scale, and revalidated the empty composer layout in the real Linux window.
- Desktop provider creation now infers standard API-key environment variables when no plaintext key is pasted (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_COMPATIBLE_API_KEY`); saving a direct key clears the env reference, while existing keyless providers gain the standard env fallback rather than silently becoming unusable.
- Provider rows now expose only the key source (`env VAR`, `stored key`, or `no key`) and disabled state, never the secret value. Desktop unit coverage added for provider-kind env inference.
- Linux GUI evidence: `evidence/ui/zai-detail2/empty-clean.png`, `evidence/ui/zai-detail2/provider-env.png`.

## 2026-12-27 — Provider environment-variable migration path

- Provider settings now expose a real API-key environment-variable field. Entering an env var and leaving the direct-key field blank clears the stored plaintext key and moves that provider to env-based resolution; pasting a direct key remains an explicit alternative and clears the env reference for that save.
- Linux GUI validation selected `anthropic-mock`, entered `ANTHROPIC_API_KEY`, saved, and confirmed the durable config changed from `api_key='mock-key', api_key_env=''` to `api_key='', api_key_env='ANTHROPIC_API_KEY'` (`evidence/security/provider-env-migration.txt`). The visual fixture was restored after validation.
- Provider settings panel height was adjusted for the added control and re-screenshotted (`evidence/ui/zai-detail2/provider-envfield.png`).

## 2026-12-27 — CLI disk usage command

- Implemented the original `disk-usage`/`du` command against the real Astracode home directory: recursive file/directory counts, exact byte total, and binary human-readable size; symlink entries are not followed, avoiding cycles.
- Built `target/bin/astracode` and validated with a fixture home containing two files: output reported `8 B`, `files: 2`, `directories: 3` (`evidence/cli/disk-usage.txt`).

## 2026-12-27 — Desktop session operations menu

- Added an Apps SDK-aligned horizontal-dots icon (real raster assets in all four theme variants, including Windows MSI packaging entries) and a ZCode-style topbar session menu.
- Desktop sessions can now be exported as real Markdown transcripts, forked into the persistent session store, and deleted after an inline confirmation; destructive feedback stays out of the transcript.
- Workspace session lists now sort by file modification time (newest first) instead of filesystem enumeration order; covered by a MemFs regression test.
- Linux GUI validation created a real export file, created and displayed a fork, then deleted it from disk; evidence is in `evidence/ui/session-menu/`.

## 2026-12-27 — Sidebar search detail pass

- The session search field now uses the ZCode input surface with a visible subtle border instead of a borderless floating strip.
- Empty search results render a real `No matching chats` state instead of silently collapsing the task list; validated in the Linux GUI with an unmatched query (`evidence/ui/search/no-matching-chats.png`).

## 2026-12-27 — Desktop session rename

- The session menu now has an inline rename editor with a focused bordered input, Save/Cancel actions, immediate sidebar/topbar update, and persistent JSON storage.
- Fixed a deeper desktop title bug: completing another run no longer overwrites an explicit custom session title with the first prompt; the save path now preserves stored titles and is covered by a unit regression test.
- Linux GUI validation renamed the real `write hello` session to `renamed write flow` and verified the exact persisted JSON title (`evidence/ui/session-menu/`).

## 2026-12-27 — Desktop cumulative usage surface

- Desktop sessions now accumulate input/output tokens and cost across multiple agent runs, persist cumulative `total_usage`, restore it when reopening sessions, preserve it when forking, and reset it for new/deleted/workspace-switched sessions.
- The composer shows a restrained ZCode-style usage summary (`30 in · 9 out · $0.05` format) instead of appending noisy token system messages to the transcript; compact token/cost formatting is unit-tested.
- Linux GUI validation with the local OpenAI-compatible mock produced the expected `30 in · 9 out` summary and persisted exact cumulative totals in the session JSON (`evidence/ui/usage/`).

## 2026-12-27 — System workspace picker

- Open workspace now has a real Browse action in addition to manual path entry. macOS/Windows route through Blood `ui.desktop` native directory dialogs; Linux uses an installed `kdialog` or `zenity` when available and honestly falls back to manual path entry otherwise.
- Linux GUI validation opened a real KDialog directory picker, selected `/tmp/astra-other-project`, populated the workspace path, and Add switched the active project/session context (`evidence/ui/workspace-picker/`).

## 2026-12-27 — Desktop slash commands and autocomplete

- Desktop composer now supports a real slash-command surface: `/help`, `/new`, `/model`, `/plan`, `/ask`, `/auto`, `/always-approve`, `/usage`, `/rename`, `/export`, `/fork`, `/delete`, and `/quit`. Unknown absolute paths beginning with `/` still pass through to the agent.
- Typing `/` opens a ZCode-style filtered command menu with mono command names, descriptions, Enter affordances, scrolling, animation, and correct positioning below the empty-state composer or above the active composer. Selecting no-argument commands executes them; selecting `/rename` inserts the command prefix and restores composer focus.
- Linux GUI validation covered menu opening, filtering, `/usage`, focus restoration, and `/rename autocomplete rename` persistence in the sidebar/top bar (`evidence/ui/slash-commands/`).
- The workspace picker implementation was revised after Windows CI exposed an upstream `ui.desktop` MSVC inline-assembly refusal: Astracode now uses system dialog launchers directly (osascript on macOS, PowerShell FolderBrowserDialog on Windows, kdialog/zenity on Linux) and no longer links the upstream `ui.desktop` FFI package.

## 2026-12-27 — Terminal clipboard integration

- Replaced the desktop window loop with a custom public Blood UI loop (`poll_inputs_with` → clipboard servicing → `step_host_with` → `present`) so terminal pane actions can reach the real host clipboard while preserving host text measurement, routed input, timers, animation and agent progress events.
- Wired terminal clipboard shortcuts through the semantic UI input layer: Linux/Windows use Ctrl+Shift+C/V/F and prompt navigation; macOS uses Cmd+C/V/F plus supported Ctrl+Shift fallbacks. Plain Ctrl+C/V remain PTY input rather than being intercepted.
- `PaneAction.CopyText` now writes to the host clipboard and `PaneAction.RequestPaste` reads it back into `ui.terminal`'s paste path, including upstream safe-paste behavior for pasted content.
- Linux GUI validation proved both directions: composer text pasted into the terminal executed successfully, and drag-selected terminal output copied with Ctrl+Shift+C pasted back into the composer. Evidence: `evidence/ui/terminal-clipboard/`; desktop targeted tests pass 10/10.
- Honest remaining terminal gaps: multiple tabs and ZCode-style per-workspace hidden-session retention are still missing; link opening, bell/title/cwd side effects and richer OSC actions are still ignored.

## 2026-12-27 — ZCode-style draft prompt details

- Reworked the empty draft composition area closer to ZCode's measured structure: the greeting is now a compact 30px role instead of a large fixed brand block, and the composer group sits in a tighter operational arrangement.
- Added real suggested-prompt chips below the empty composer using ZCode's h-32 / rounded-lg / 16px-gap visual contract. They are functional rather than decorative: clicking one inserts the corresponding repository prompt and restores composer focus/caret.
- Linux GUI validation covered the empty state and real prompt insertion (`evidence/ui/draft-suggestions/`).

## 2026-12-27 — Terminal URL opening

- Wired `ui.terminal.PaneAction.OpenLink` into the desktop host service. Ctrl/Cmd-clicking a detected terminal URL now opens it through the platform opener (`xdg-open`, macOS `open`, or Windows `rundll32 url.dll,FileProtocolHandler`) as a detached process without shell-string interpolation.
- Added defense-in-depth URL validation: only clean `http://` and `https://` URLs without whitespace/control bytes are opened; terminal file links remain intentionally unhandled rather than guessing an editor or cwd.
- Linux GUI validation used a test `xdg-open` double and recorded exactly `https://example.com/docs` after Ctrl+clicking the terminal output (`evidence/ui/terminal-links/`); desktop targeted tests pass 11/11.
- Honest remaining terminal gaps: multiple tabs, per-workspace hidden-session retention, terminal file-link handling, bell/title/cwd side effects, and richer OSC actions are still missing.

## 2026-12-27 — Terminal title and cwd state

- Drained `PaneAction.TitleChanged` and `PaneAction.CwdChanged` into desktop state. OSC title sequences now replace the terminal header title, and OSC 7 file URIs are rendered as concise local paths instead of the workspace fallback.
- Linux GUI validation emitted real OSC 0/7 sequences from the embedded shell and confirmed the header changed to `Build shell` + `/tmp/astra-visual-test2` (`evidence/ui/terminal-state/`).
- Shell startup integration for automatic OSC 7 emission remains platform/shell-specific and is not yet imposed on user shells; programs or shell configurations that already emit these sequences are now surfaced correctly.

## 2026-12-27 — Automatic bash cwd integration

- The controlled Linux bash terminal now exports a minimal `PROMPT_COMMAND` that emits OSC 7 (`file://$PWD`) before each prompt. This is safe because Astracode already starts bash with `--noprofile --norc` and a controlled prompt rather than replacing the user's shell.
- Linux GUI validation confirmed the terminal header shows the workspace path immediately on startup and updates to `/tmp/astra-visual-test2/subdir` after `cd subdir` (`evidence/ui/terminal-state/automatic-cwd-*.png`).
- Windows PowerShell automatic cwd integration is not yet implemented; external programs/shell configurations that emit OSC sequences are still surfaced cross-platform when present.

## 2026-12-27 — Multi-terminal tabs and workspace shell retention

- Reworked the desktop terminal backend from one shell into a scoped terminal manager: terminal requests carry stable session ids, a manager routes input/resize/stop operations to independent PTY workers, and each terminal tab owns its own `ui.terminal.PaneState` scrollback/title/cwd state.
- Added ZCode-style terminal tabs: tabs are scoped to the active workspace, use project-derived labels (`project`, `project 2`, …), show running-state dots, support activation, plus creation, and real close/dispose behavior. Closing the panel still only hides the terminal and does not kill shells.
- Implemented cross-workspace retention: switching projects hides the old workspace's tabs but keeps their shell processes and pane buffers alive; switching back restores the existing tabs instead of resetting scrollback or concatenating prompts.
- Linux GUI validation proved independent tab input, buffer retention across tab switches, cross-workspace shell retention, and real process disposal on tab close (child bash count dropped from 2 to 1). Evidence: `evidence/ui/terminal-tabs/`; workspace tests pass 64/64.
- Honest boundary: the current manager uses eight fixed scoped worker slots for the lifetime of one app run and does not reuse slots after close. This is a Blood structured-concurrency implementation boundary, not intentional product semantics; dynamic worker ownership needs a safer channel/startup design. Terminal bell side effects and richer OSC actions remain unimplemented.

## 2026-12-27 — ZCode-style bottom terminal frame

- Reworked terminal layout into an independent bottom workspace frame: it now spans the center workspace width in active sessions and spans the main frame below the centered content in empty draft sessions, instead of being trapped inside the transcript/centered composer column.
- Changed the terminal surface to top-only workspace rounding, closer to ZCode's bottom-dock frame language.
- Fixed a real workspace-switch rendering bug: because Astracode does not yet retain hidden per-workspace shells, switching projects now resets the terminal pane/title/cwd along with the restarted shell. This prevents stale scrollback and concatenated prompts; it also makes the current limitation visually honest rather than implying retention.
- Linux GUI evidence: `evidence/ui/terminal-layout/`.

## 2026-12-27 — Terminal file-link preview

- Wired `ui.terminal.LinkTarget.File` into the desktop host instead of ignoring it. Ctrl/Cmd-clicking compiler-style or shell-printed file links now opens a native file preview dialog with real disk contents, line numbers, target-line highlight, exact path, and line/column position metadata.
- Added cautious path handling for OSC 7 file URIs, percent-encoded paths, absolute POSIX/Windows paths, and cwd-relative links; binary files and unreadable paths produce explicit error states rather than empty panels.
- Linux GUI validation used real terminal keyboard input (`echo preview-long.blood:32:5`), Ctrl-clicked the detected output link, verified exact line/column metadata, centered target-line rendering, aligned multi-digit line numbers, and closed it with Escape without disrupting the shell. Evidence: `evidence/ui/file-preview/`; workspace tests pass 65/65.
- Honest boundary: preview content is capped at 256 KiB/600 rendered rows around the target line, but Blood's current filesystem API reads the file before truncation rather than streaming a range. Column metadata is displayed in the header while highlighting remains line-level.

## 2026-12-27 — Dynamic terminal workers

- Removed the fixed eight-slot terminal worker table. Each terminal now starts a dynamically scoped PTY worker that owns its own request channel and registers its sink under a copyable worker key in a mutex-protected registry, avoiding both non-copy fork captures and growable-vector borrows.
- Closing a terminal tab now sends `stop`, removes/releases the worker sink, joins the finished worker task, and removes routing metadata, so terminal capacity is no longer permanently consumed by closed tabs.
- Linux GUI validation opened ten concurrent terminal tabs (past the previous cap), executed real keyboard input in the active shell, verified close/recreate process counts, and repeated five close/recreate cycles with stable application thread count (50) and bash count (10). Evidence: `evidence/ui/dynamic-terminals/`; desktop targeted tests pass 13/13.
- Follow-up cleanup: worker completion now feeds a `finished` request back through the terminal manager, which removes registry/routing metadata and joins the completed task even when the shell exits naturally. Linux GUI validation typed `exit`, confirmed the bash child count dropped to zero while the app stayed alive, then created a fresh tab and executed `echo post-exit-ok` (`evidence/ui/dynamic-terminals/linux-natural-exit-recreate.png`). Bell and richer OSC side effects remain unimplemented.

## 2026-12-27 — Manual TUI context compaction

- Exposed real provider-backed conversation compaction as `core.compact_conversation` and reused it for automatic threshold compaction instead of keeping a private one-path implementation.
- Added TUI `/compact`: the command is queued to the existing agent worker as a compaction operation, keeping the terminal UI responsive while the provider generates the summary. The compacted transcript is written back to the persisted session and the UI displays before/after approximate token counts.
- Fixed session usage accounting in the TUI worker: saving a run now accumulates usage with the already persisted session instead of overwriting prior totals; compaction usage is accumulated the same way.
- Real tmux E2E validation used the OpenAI-compatible mock provider: `say hi` performed a real `write_file`, `/compact` displayed `context compacted: 96 → 43 tokens`, and the persisted session contained the original objective plus mock summary with accumulated `150` input / `27` output tokens. Evidence: `evidence/tui-compact/`; TUI targeted tests pass 4/4.

## 2026-12-27 — Desktop context compaction

- Added desktop `/compact` to the slash command palette/help and wired it to the same real provider-backed worker compaction path as TUI. While a run is active, `/compact` is rejected instead of being accidentally steered into the model transcript.
- Desktop session persistence now uses the preserved/custom session title and accumulates usage with the existing stored session for both normal runs and compaction, fixing the prior overwrite-of-total-usage behavior in newly written desktop sessions.
- Linux GUI validation used the real composer and OpenAI-compatible mock provider: `say hi` wrote `hello.txt`, `/compact` displayed `context compacted: 97 → 43 tokens`, the footer accumulated `150 in · 27 out`, and the persisted session contained the original objective plus compaction summary. Evidence: `evidence/desktop-compact/`; desktop targeted tests pass 13/13.
- Boundary: manual compaction is asynchronous at the worker level but cancellation still cannot interrupt the single in-flight provider HTTP request.

## 2026-12-27 — Desktop inspection slash commands

- Added real desktop handlers and slash-palette entries for `/memory`, `/remember`, `/tasks`, `/skills`, `/mcps`, `/hooks`, `/session-info`, `/history`, `/doctor`, and `/context`; these read/write the same persistent memory, background-task registry, config, discovered skills/hooks, and session state as the core/TUI rather than displaying static text.
- Linux GUI validation typed `/remember UI detail quality matters` and `/memory` through the native composer: `memory.jsonl` gained a real `desktop`-tagged entry and the transcript displayed it after rereading disk. Evidence: `evidence/desktop-commands/`; desktop targeted tests pass 14/14.
- Boundary: these remain concise transcript inspection commands, not full graphical memory/task/MCP management panels; `/hooks` is read-only and does not implicitly trust a workspace.

## 2026-12-27 — Desktop rewind with recovery backup

- Added desktop `/rewind <count>` using the CLI's safety semantics but stricter failure handling: a complete backup session must be saved before the active session is truncated. The backup is immediately inserted into the sidebar session cache, so it can be opened without restarting.
- The visible transcript is rebuilt from the rewound model history rather than retaining removed assistant/tool messages. Workspace diffs intentionally remain visible because rewind does not revert file changes.
- Linux GUI validation ran `say hi` (real `hello.txt` write), executed `/rewind 1`, verified persisted active/backup sessions (`1` vs `4` messages), and clicked the new backup row to reopen the original conversation. Evidence: `evidence/desktop-rewind/`; desktop targeted tests pass 15/15.
- Boundary: rewind is conversation-history rewind only; it does not revert file edits or recalculate historical total token usage.

## 2026-12-27 — Desktop copy and theme commands

- Added desktop `/copy [n] [path]`: copies raw assistant-response markdown for the latest or nth-latest response, always writes a backup (`ASTRA_COPY_FILE` or `<config>/last-copy.txt`), supports writing to workspace-relative/absolute/`~` paths, and reports clipboard failure instead of silently dropping it.
- Added desktop `/theme [dark|light]`; bare `/theme` cycles the two implemented design-token themes. Theme changes update terminal panes immediately and persist through `config.json`. The settings toggle now uses the same implementation.
- Linux GUI validation: `/copy` wrote `last-copy.txt` and Ctrl+V pasted exactly `hello done` into the composer; `/theme light` switched the full native UI to light tokens and persisted config; bare `/theme` cycled back to dark. Evidence: `evidence/desktop-copy-theme/`; desktop targeted tests pass 17/17.
- Boundary: multi-theme picker, `auto` OS theme following, and the original external-editor `/edit-prompt` flow remain unimplemented.

## 2026-12-27 — Automatic compaction usage accounting

- Fixed core automatic compaction accounting: provider tokens consumed by threshold-triggered compaction are now included in `AgentRunResult.usage` and `UsageUpdated` events before the next model turn, with cost calculated through the same per-model rates as normal turns. Previously automatic compaction silently made the conversation cheaper-looking while still consuming provider tokens.
- Regression coverage compacts an oversized conversation and now asserts combined automatic-compaction + final-turn usage (`103` input / `11` output) and exact cost accounting under test rates. Core/workspace tests remain green.
- Boundary: compaction cost uses the current model's configured rates; provider-specific separate compaction models or rate overrides are not yet configurable.

## 2026-12-27 — ZCode terminal tab overflow details

- Reworked the bottom terminal tab strip toward ZCode's actual implementation: 28pt rounded tabs, maximum-width inactive/active treatments, close control only on the active tab, fixed right-side new-tab/panel-close controls, and a compact platform shell label instead of allowing a long cwd to consume the strip.
- Long project names now use Unicode-safe middle truncation while preserving tab ordinals (`deskto…repo 7`), so multiple shells remain distinguishable instead of collapsing into identical truncated labels.
- Added real overflow navigation: hidden-dependent left/right controls, click stepping, horizontal wheel/trackpad stepping, automatic active-tab visibility on activation/creation, clamping after close, and measured strip width after pointer geometry is observed.
- Linux GUI validation used seven live PTY tabs and confirmed both overflow directions visually. Evidence: `evidence/terminal-tab-overflow/`; desktop targeted tests pass 19/19.
- Boundary: Blood `ui.Scroll` is vertical-only, so overflow is application-level stepped scrolling rather than pixel-smooth native horizontal scrolling; no horizontal scrollbar is shown.

## 2026-12-27 — Reasoning effort control

- Added a backward-compatible persisted `reasoning_effort` preference and wired it through the shared agent request path into OpenAI-compatible provider JSON as real `reasoning_effort` rather than a UI-only setting.
- Desktop `/effort low|medium|high|xhigh|default`, TUI `/effort ...`, and CLI `--effort` now share the same validation and persisted default behavior; CLI flags are one-run overrides, while desktop/TUI update the stored preference.
- Real CLI/provider E2E used the instrumented OpenAI-compatible mock: an override run emitted `"reasoning_effort":"high"` on both agent turns, and a persisted-config run emitted `"reasoning_effort":"medium"`; both runs really wrote `hello.txt` and completed. Evidence: `evidence/reasoning-effort/`; targeted core/CLI/TUI/Desktop checks pass.
- Boundary: this is currently a global preference rather than per-model memory; Anthropic/Gemini ignore the OpenAI-style field because their protocols use different thinking controls, and provider support for `xhigh` varies.

## 2026-12-27 — Saturated low-border desktop design pass

- Reworked the desktop visual system away from hairline-heavy neutral gray: structural cards, composer, menus, settings panels, buttons, terminal/review surfaces, and dialogs now use zero-width borders with blue-tonal surface separation and shadows instead of explicit outlines.
- Raised saturation with a coherent blue accent system: vivid primary actions, selected navigation/session rows, workspace chips, suggested-prompt chips, catalog/settings secondary actions, user bubbles, and active Review/permission states. Selected controls now retain their selected color beneath hover instead of reverting to the generic hover fill.
- Normalized the implementation toward systematic scales instead of ad-hoc values: typography is now concentrated in an 11/12/13/14/16/28pt scale, app icons in 12/14/16/20px slots, and common layout gaps in the 4/8/12/16pt rhythm (with only dense internal 1/2pt exceptions).
- Improved accessibility while increasing saturation: primary action text uses a darker blue with 5.17:1 white contrast, light-theme subtle text was darkened, workspace-chip text uses primary foreground weight/color, and measured contrast ratios are recorded in `evidence/ui-saturation/validation.txt`.
- Linux GUI validation captured real empty, active-session/Review, and Settings states in both dark and light themes. Evidence: `evidence/ui-saturation/`; desktop targeted tests pass 20/20 and the full workspace suite passed 74/74 immediately before the final style-only alpha/color adjustments, with `blood check desktop` green afterward.
- Boundary: this is a first systematic saturated commercial-style pass, not final product acceptance; terminal/menus/permission cards still need further interactive visual iteration, and the Linux server-side native titlebar remains outside Blood's client scene.

## 2026-12-27 — Composer menu anchoring detail

- Fixed empty-state composer menu anchoring: model/prompt/slash menus now compute the same terminal-aware composer position as the layout instead of using a stale viewport-only approximation. Previously the model menu detached from the composer and appeared near the bottom workspace whenever the terminal was open.
- Preserved directionality: empty-state menus open downward into available workspace, while active-session menus open upward from the bottom composer.
- Hidden suggested-prompt chips whenever a composer menu/autocomplete is open, reducing overlapping visual noise and matching the low-clutter design direction.
- Linux GUI validation covered model and slash menus with the real bottom terminal open. Evidence: `evidence/ui-menu-anchor/`; desktop targeted tests pass 21/21.

## 2026-12-27 — Permission and running-state visual polish

- Replaced the legacy ASCII spinner with Blood's GPU-drawn `ui.kit.spinner`, consolidated duplicate running indicators into one compact green Working pill, and removed an unused status-chip helper.
- Aligned permission primary/send hover and pressed states with the same vivid blue action tokens instead of residual black/white Apps SDK styling; permission buttons now use the shared 8px control radius.
- Linux GUI validation approved a real `write_file` permission prompt, wrote `hello.txt`, completed the mock-provider run, and opened the real Review diff. Evidence: `evidence/ui-permission-saturated/`; desktop targeted tests pass 21/21.

## 2026-12-28 — Codex-neutral desktop redesign pivot

- Abandoned the prior saturated blue workbench direction after user feedback and rebuilt the desktop token system around Codex's measured neutral grayscale: `#f6f6f6` sidebar, white light workspace, neutral dark counterparts, gray selected rows, restrained hairlines, and gray/neutral primary actions instead of blue brand fills.
- Reworked the empty and active composer toward Codex: 720px maximum width, upper rounded input shell, separate Work locally strip with real workspace/branch state, no decorative prompt chips, no token usage clutter, responsive compact active height, and responsive permission-label truncation avoidance.
- Added a real composer permission selector using the actual Astracode permission broker/config: Default permissions, Auto-edit, Read only, Plan mode, and Full access open in a Codex-style anchored menu and persist through `config.json`; added Apps SDK UI HandFront/ShieldLock source assets and regenerated runtime icons.
- Simplified navigation and sessions toward Codex: text Search row, bottom Settings row, inactive bullet removal, reduced topbar duplication, flush main/review surfaces, and quieter neutral user bubbles.
- Linux GUI validation captured empty light/dark, permission menu interaction, real permission approval, completion, and Review diff states. Evidence: `evidence/ui-codex-neutral/`; desktop tests pass 22/22.
- Boundary: Settings still uses the older centered modal layout and is the next major Codex-alignment target; the Linux native server-side titlebar remains outside Blood's client scene.

## 2026-12-28 — Codex full-page settings and action-state details

- Replaced the centered dimmed settings modal with a Codex-style full-page settings workspace: persistent left rail, Back to app row using the official Apps SDK UI BackToApp icon, 264px neutral section sidebar, large content titles, full-height white/dark content surface, subtle bordered cards, and centered measure-preserving horizontal padding.
- Updated settings controls to match the neutral system: quiet gray input wells, title-case section pages, larger nav rows, neutralized file-preview/code surfaces, and black/white strong primary actions instead of the temporary mid-gray action color.
- Made the composer send button state-dependent in the measured Codex style: gray while the draft is empty, strong black/white once text is present or a run is active. Permission primary actions use the same strong-action treatment.
- Fixed active-composer bottom clipping by reserving real bottom inset space; validated active session + Review + bottom terminal in the dark theme and full-page settings in both themes. Evidence: `evidence/ui-codex-settings/`; desktop tests pass 22/22.
- Boundary: settings content remains Astracode-specific because provider/model management requires forms absent from Codex's simpler account settings; this is structural/style alignment, not a control-for-control clone.

## 2026-12-28 — Codex menu, markdown, and settings detail pass

- Added aligned official Apps SDK UI icons to composer prompt and session menus, normalized menu rows to the shared 32px/8px control pattern, and added Pencil/Download/Branch/Trash assets for real session actions rather than text-only menu items.
- Normalized small action buttons to the same 8px control radius and restored consistent uppercase menu group labels; semantic tool rows now choose file/search/git/terminal/error icons based on the actual tool instead of always using a terminal glyph.
- Fixed Providers settings density: the provider list height now follows the actual row count up to its scroll cap instead of leaving a large blank fixed-height area for a single provider.
- Linux GUI validation confirmed real sidebar search filtering, expanded tool-step rendering, block markdown rendering, prompt/session menus, and the fixed Providers form. Evidence: `evidence/ui-codex-detail/`; desktop tests pass 23/23.
- Boundary: inline markdown emphasis/code remains flattened because Blood's public rich-text kernel still lacks a host render adapter; block markdown structure is real and validated.

## 2026-12-28 — Codex split workspace, Review pane, and full-width terminal

- Restructured the desktop shell toward Codex's real three-region layout: sidebar, a constrained conversation column, and a separate right workspace/Review pane. Empty workspace state now shows a real “Nothing here yet” pane instead of leaving the conversation stretched across the entire window.
- Moved the integrated terminal out of the conversation column so it spans the full workspace width beneath both chat and Review, matching Codex's bottom-terminal structure; terminal visibility, sizing, tabs, and PTY behavior remain shared with the prior implementation.
- Added a real session-changes summary card inside the transcript with per-file add/delete counts and a working Review action. Clicking a changed file opens the existing native file preview with real disk contents and line numbers.
- Reworked Review toward Codex's flat diff presentation: responsive pane width, simplified Session changes header, clickable file collapse row, line-number gutters, full-width addition/deletion highlights, and removal of noisy unified-diff file metadata lines.
- Replaced the filled work-location pill with Codex's quieter Work locally/branch row, made empty-state vertical rhythm closer to the reference, and switched the active composer placeholder to “Ask for follow-up changes”.
- Linux GUI validation passed in light and dark themes, including empty split layout, full-width terminal, Review, and file preview. Evidence: `evidence/ui-codex-workspace-layout/`; desktop tests pass 25/25.
- Boundary: Review still uses the recorded unified diff rather than a live whole-worktree git diff grouped per file; hunk separators and inline-rich-markdown limitations remain documented.

## 2026-12-28 — Codex settings controls and composer reasoning effort

- Fixed the newly introduced Brain/ApiKey/Sun/Moon asset pipeline end to end: official Apps SDK UI source icons are now mapped in `icon_stem`, regenerated in all theme variants, and render as real raster icons in settings instead of fallback plus signs.
- Reworked Permissions settings into vertical radio rows with explanatory descriptions and persistent mode selection; Appearance now uses a segmented Light/Dark control with real icons and direct theme persistence.
- Added a real reasoning-effort section to the composer model menu. The selected effort persists through config, and the closed model trigger now follows Codex's model-plus-effort pattern (for example `mock-model High`).
- Corrected active-session composer menu anchoring for the restructured full-width bottom terminal and relaxed terminal tab width/truncation so long project names use available horizontal space more effectively.
- Linux GUI validation captured the final settings controls, model effort menu, and effort-bearing model trigger. Evidence: `evidence/ui-codex-settings-controls/`; desktop tests pass 25/25.
- Boundary: mid-transition settings captures can briefly show the outgoing section because of the toolkit crossfade; settled captures are clean. Per-model effort memory and Anthropic/Gemini-specific thinking controls remain unimplemented.

## 2026-12-28 — Live multi-file workspace Review

- Replaced the Review pane's dependency on recorded tool diffs with a real git worktree snapshot loaded at startup, after agent completion/failure, and across workspace/session transitions. The snapshot covers tracked unstaged modifications and synthesizes unified diffs for untracked files.
- Reworked Review rendering into independent multi-file sections with per-file add/delete counts, middle-truncated paths, collapse/expand interaction, hidden git metadata, and preserved line-number gutters/highlighting.
- Linux GUI validation used one tracked modification plus one untracked file and confirmed correct startup rendering and per-file collapse. Evidence: `evidence/review-live-worktree/`; desktop tests pass 26/26.
- Boundary: Review now live-updates through filesystem watching; staged diffs are not yet shown as a separate Review group, untracked expansion is capped at 12 files; Stage/Unstage/Revert-all actions exist, but per-file and hunk actions are not implemented yet.


## 2026-12-28 — Real desktop @ file mentions

- Added a bounded workspace file index for the desktop composer. Typing `@` now opens a real file picker filtered by the trailing query; clicking a file inserts a canonical `@path` token and restores composer focus.
- The plus menu now contains a real “Mention a file” action in addition to prompt presets. File scanning intentionally skips hidden entries, dependency/build directories, and secret-looking names; it is capped for large repositories rather than pretending to be a full workspace search index.
- Sending a prompt expands exact `@path` tokens with bounded UTF-8 file contents (up to three files, 12KiB each) for the provider while keeping the visible user bubble concise. Exact token matching prevents partial-path false positives, and session titles strip attachment bodies.
- Linux GUI validation covered menu opening, file insertion, keyboard Down/Enter selection, and sending a real mention with a clean session title. Evidence: `evidence/file-mentions/`; desktop tests pass 33/33.
- Boundary: mentions are textual tokens rather than richly styled composer chips because Blood text fields do not yet expose inline object/attachment spans; paths with whitespace are not yet supported, binary files are not represented, and the index refreshes on startup/project switch rather than continuously.


## 2026-12-28 — Keyboard-complete slash and mention menus

- Added keyboard navigation to the desktop `@` file mention menu: Up/Down wraps through filtered files, Enter inserts the selection, Escape dismisses the menu, and the active row is visibly highlighted.
- Added the same interaction contract to slash commands. Enter now inserts the highlighted command instead of requiring a mouse click; exact commands followed by whitespace close the autocomplete menu rather than leaving a stale one-item popup.
- Linux GUI validation covered mention keyboard insertion and slash keyboard selection/insertion. Evidence: `evidence/file-mentions/` and `evidence/ui-slash-keyboard/`; desktop tests pass 33/33.


## 2026-12-28 — Real desktop worktree switching

- Replaced the previously passive composer “Work locally” strip with a real worktree control. Opening it runs `git worktree list --porcelain`, parses branch/detached state, and shows each worktree path in a native menu.
- Selecting a worktree switches the active workspace through the normal project/session/watch/terminal transition path and remembers it in the persistent project list. Switching is blocked while an agent run is active rather than corrupting the run context.
- Fixed linked-worktree branch detection: `.git` files containing `gitdir:` are now resolved to the linked HEAD, so the composer correctly shows `feature` inside a linked worktree.
- Linux GUI validation used a real repository with `main` and `feature` worktrees. Evidence: `evidence/ui-worktrees/`; desktop tests pass 35/35.
- Boundary: graphical creation/removal/pruning of worktrees is still CLI-only; the menu is a switcher, not yet a full worktree manager.


## 2026-12-28 — MCP environment and HTTP header configuration

- Extended the MCP config schema with parallel environment/header vectors and parser support for Claude-compatible `.mcp.json`/plugin `env` and `headers` objects. HTTP requests now include configured headers, and stdio children receive a merged parent+custom environment instead of silently dropping server env maps.
- Implemented bounded `$VAR`/`${VAR}` expansion from the parent process environment. Unknown variables expand empty; secret values are used in process/request construction but not printed in CLI output.
- Real Linux validation: a trusted project stdio MCP server received `MCP_TEST_ENV=outer-child` and `STATIC=yes`; a local streamable HTTP MCP server received `X-Test=outer-header` on initialize/initialized/tools/list. Evidence: `evidence/mcp-env-headers/`; workspace tests pass 105/105.
- Boundary: OAuth discovery/refresh, persistent MCP process/session reuse, per-server cwd/timeout lifecycle controls, and CLI/Desktop editing of env/header maps remain unimplemented.


## 2026-12-28 — One-click desktop worktree creation

- Extended the composer worktree menu with a real “New worktree” action. It creates a sibling worktree from the primary repository root at current HEAD using a compact unique `astracode/wt-*` branch, remembers the new workspace, and switches through the normal project/session/watch/terminal transition path.
- Name allocation checks both sibling path existence and local branch existence, avoiding collisions without exposing long clock identifiers in the UI. Creation is blocked during an active agent run and reports real git errors if the repository cannot create a worktree.
- Linux GUI validation used a real repository with `main`/`feature` worktrees: clicking New worktree created `/tmp/desktop-worktree-repo-wt-26962` on branch `astracode/wt-26962`, switched the composer branch label, and showed the new row selected on reopening the menu. Evidence: `evidence/ui-worktree-create/`; desktop tests pass 36/36.
- Boundary: creation is automatic from current HEAD and does not copy uncommitted changes; custom branch/path input, deletion, and pruning are still unimplemented graphically.


## 2026-12-28 — Cross-provider reasoning summaries

- Implemented real reasoning-summary streaming across the shared agent contract: OpenAI-compatible `reasoning_content`, Anthropic `thinking_delta`, and Gemini `thought=true` parts now surface as unified `ReasoningDelta` events instead of being dropped or mixed into final answers.
- CLI prints labeled `[thinking]` sections, TUI renders `✦ thinking` rows, and Desktop renders separate muted Thinking blocks with a brain icon. A real Linux GUI iteration exposed duplicated cross-turn reasoning; accumulators now reset on every `TurnStarted`, fixing the defect before commit.
- Researched current official Anthropic/Gemini thinking documentation before implementation. Anthropic now uses `output_config.effort` plus adaptive summarized thinking for Claude 4.6+/4.7+ style models, with bounded legacy `budget_tokens` fallback for Claude 4.5 and older. Gemini uses `thinkingBudget` for 2.x models and `thinkingLevel` for 3+/4-style models with conservative xhigh fallback.
- Real local protocol validation: production CLI completed write_file flows against OpenAI-compatible, Anthropic, and Gemini mocks while displaying reasoning in all three. Evidence: `evidence/reasoning/`; automated tests pass core 82/82, CLI 1/1, TUI 4/4, desktop 37/37.
- Boundary: no commercial Anthropic/Gemini/OpenAI credential is available, so exact production-provider acceptance remains unverified; reasoning summaries are live-only and not yet persisted into restored sessions.


## 2026-12-28 — Codex composer and work-strip alignment

- Reworked the composer into a taller Codex-style input card: text starts at the top, toolbar controls sit at the bottom, the empty placeholder advertises `@` file mentions, and the send button keeps Codex's gray-empty/black-ready state behavior.
- Separated the work-location strip visually from the composer card. In real git workspaces it now shows aligned `Work locally` and current-branch controls with chevrons, closer to Codex's composer footer.
- Removed the always-visible blank right placeholder panel when no Review content exists. The right pane now appears only for a real active Review diff, reducing noise while preserving the Codex three-region layout when it matters.
- Real Linux GUI validation covered typing, Enter submit, permission approval, write_file completion, session change summary, model/effort menu anchoring, light Review, and dark Review. Evidence: `evidence/ui-codex-composer/`; desktop tests pass 37/37.
- Boundary: the composer still uses Blood's single-line TextField despite its multiline-like height; true Shift+Enter multiline input and Linux client-side window decorations remain unimplemented. Dark Review contrast still needs polish.


## 2026-12-28 — Persistent reasoning summaries

- Added a backward-compatible `reasoning` field to `ChatMessage`; older session/config JSON without the field still decodes with an empty value.
- OpenAI-compatible streaming/final responses, Anthropic thinking blocks/stream deltas, and Gemini thought parts now populate the persisted assistant reasoning field instead of existing only as transient UI deltas.
- Desktop session restore reconstructs Thinking blocks in transcript order; CLI/TUI/Desktop Markdown exports include reasoning sections.
- Real validation: OpenAI-compatible mock CLI run persisted identical reasoning on both assistant turns, CLI export included reasoning, and the same session opened in the Linux desktop app showed both restored Thinking blocks plus transcript/Review. Evidence: `evidence/reasoning-persistence/`.
- Regression: core 83/83, desktop 38/38, CLI 1/1, TUI 4/4. Boundary remains local-mock-only for commercial provider behavior.


## 2026-12-28 — Shared session resume and safe TUI new sessions

- Moved newest-first workspace session discovery into core so Desktop/TUI share one real file-mtime ordering rule instead of ad hoc directory order.
- Implemented `/resume` in TUI and Desktop: no argument resumes the newest session; an exact id or unique prefix resumes a specific saved session. Resume restores model, transcript, reasoning blocks, tool rows, latest diff, and cumulative usage.
- Fixed a real TUI session-loss bug: `/new` previously cleared memory but reused the same session id, so the next run could overwrite the prior session file. It now allocates a fresh unique id and resets title/history/usage.
- Real validation: `/resume 0000` in tmux restored prompt/Thinking/tool/diff/final answer; the same command in the Linux desktop GUI restored transcript, change card, and Review. Evidence: `evidence/session-resume/`.
- Regression: core 84/84, desktop 39/39, TUI 4/4. Boundary: TUI still lacks a graphical session picker; validation used the existing local-mock session.


## 2026-12-28 — System-following theme preference

- Replaced the hidden light/dark-only fallback with a real three-state preference: Auto, Light, Dark. Auto is persisted and resolved through OS-specific probes (GNOME gsettings on Linux, AppleInterfaceStyle on macOS, AppsUseLightTheme on Windows).
- Fresh Linux config now resolves to light when GNOME reports `default`, matching the Codex/ChatGPT-style light reference instead of incorrectly forcing dark. Manual Dark and Auto switching were validated live in the Linux GUI.
- `/theme` accepts auto/dark/light; bare `/theme` still toggles explicit light/dark. Evidence: `evidence/system-theme/`.
- Regression: desktop 40/40 and `blood check desktop`. Boundary: no live OS theme-change listener yet; Windows/macOS probe branches are implemented but not runtime-validated.


## 2026-12-28 — Tool failure hooks and truthful post-tool payloads

- Added real `PostToolUseFailure` execution for tool dispatch/execution failures. Hook `additionalContext` is appended to the model-visible tool error and was verified in the persisted session after a real missing-file `read_file` turn.
- Post-tool hook payloads now carry split Pascal/snake event names, wall-clock `timestamp_ns`, `toolUseId`, `toolInputTruncated`, parsed `toolInput`, and structured-or-text `toolResponse`; successful `write_file` validation showed the real path/diff object reaching the trusted project hook.
- Command hooks now receive snake-case `ASTRA_HOOK_EVENT` and generated source/event-specific `ASTRA_HOOK_NAME`; matchers understand original Claude/Astra tool aliases and omitted PostToolUse timeouts default to 600 seconds. Unsupported non-tool lifecycle events remain ignored at discovery instead of pretending to fire.
- Evidence: `evidence/tool-hooks/`. Regression: hook-focused core tests 8/8. Honest boundaries: hook execution still occurs after the permission decision; full lifecycle events, ask/defer, and ISO timestamp strings remain pending.


## 2026-12-28 — Hook custom env and hook-file-relative commands

- Added custom hook `env` parsing for command hooks. Keys are validated as shell identifiers, reserved runner/plugin identity keys are stripped, custom env is exported first, and runner identity is exported last so spoofed `ASTRA_HOOK_EVENT`/`ASTRA_WORKSPACE_ROOT` values cannot override authentic values.
- Simple relative hook commands now resolve relative to the hook file directory (or plugin root) before falling back to the historical workspace-shell interpretation. This matches the common `bin/check.sh` hook layout without breaking inline shell commands.
- Real validation used `capture.sh` inside `.astra/hooks` with no same-named file in the workspace root; the hook still ran, saw custom `CAPTURE_TOKEN`, and saw authentic reserved identity values. Evidence updated in `evidence/tool-hooks/`.
- Regression: hook-focused core tests 10/10. Boundary: Windows hook env injection, TOML/config-tier hook sources, lifecycle events, ask/defer, and pre-permission ordering remain pending.

## 2026-12-28 — UserPromptSubmit lifecycle gate

- Refactored hook transport so tool and non-tool lifecycle events share the same command/HTTP payload runner. Added canonical event aliases (`beforeSubmitPrompt`, snake-case names) and the original 30-second default timeout for `UserPromptSubmit`.
- CLI, TUI, and Desktop now evaluate trusted global/project/plugin `UserPromptSubmit` hooks before a user prompt enters history or reaches the provider. Exit 2, JSON `decision:block`, and HTTP `decision:block` all reject the prompt; blocked prompts remain editable in the composer/input and are not persisted.
- Real validation covered command exit-2, command JSON decision, HTTP JSON decision, hook-file-relative `capture.sh`, exact prompt/session/permission payload fields, an allowed mock-provider `write hello` run, and absence of blocked prompts from the session store. Evidence: `evidence/prompt-hooks/`.
- Honest boundaries: GUI/TUI hook execution is synchronous in the input handler in this slice; no progress row, hard-modal block UI, prompt queue semantics, typed-vs-auto origin enforcement, subagent observe-only behavior, or hook telemetry yet. Other lifecycle events share payload/matcher groundwork but are not wired.

## 2026-12-28 — Codex workspace column refinement

- Restored Codex's persistent right workspace column in sufficiently wide windows, including the empty "Nothing here yet" state.
- Added a dedicated Review title row, simplified diff gutters to one effective line number, removed duplicate central Review controls while the pane is open, and changed pending-permission status from "Working" to amber "Waiting".
- Linux GUI evidence: `evidence/codex-workspace-layout/` (empty, active, and collapsed Review states).
- Validation: `blood check desktop` passed; `blood test desktop` 40/40 passed.
- Honest boundary: composer remains single-line and this is not full Codex parity.

## 2026-12-28 — Codex grouped composer refinement

- Reworked the composer into Codex's grouped visual unit: rounded input card plus full-width gray Work locally/branch strip, with toolbar alignment and corrected active-menu anchoring.
- Compacted the permission menu, added distinct mode icons, removed redundant file icons in changed-file/Review rows, and made the Review header itself the collapse control.
- Linux GUI evidence: `evidence/codex-composer-group/`.
- Validation: `blood check desktop` passed; `blood test desktop` 40/40 passed.
- Honest boundary: true multiline input remains blocked upstream; no nonfunctional microphone placeholder was added.

## 2026-12-28 — Codex terminal chrome cleanup

- Simplified the bottom terminal header to a Codex-style workspace tab pill plus add/close controls, moving the terminal icon into the tab and removing redundant title/shell/running labels.
- Kept the drag-resize handle but made its hairline separator visible for structure.
- Linux GUI evidence: `evidence/codex-terminal-clean/`.
- Validation: `blood check desktop` passed; `blood test desktop` 40/40 passed.

## 2026-12-28 — Codex transcript chrome cleanup

- Removed the redundant conversation top-bar title and replaced the filled changed-files Review pill with Codex-style quiet text action.
- Linux GUI evidence: `evidence/codex-transcript-clean/`.
- Validation: `blood check desktop` passed; `blood test desktop` 40/40 passed.

## 2026-12-28 — Codex settings cleanup

- Replaced inconsistent settings-nav icons with Codex-style quiet text rows and split the dense model form from the models.dev catalog into separate cards.
- Linux GUI evidence in light and dark themes: `evidence/codex-settings-clean/`.
- Validation: `blood check desktop` passed; `blood test desktop` 40/40 passed.

## 2026-12-28 — Codex sidebar cleanup

- Renamed the primary action to New chat and removed the duplicate Open workspace navigation row; workspace creation remains through the Projects plus control.
- Linux GUI evidence: `evidence/codex-sidebar-clean/`.
- Validation: `blood check desktop` passed; `blood test desktop` 40/40 passed.

## 2026-12-28 — CLI session inspection and timestamp repair

Implemented real CLI session inspection (`sessions` list details, `sessions search QUERY`, `sessions show ID`) and fixed a cross-surface persistence bug where TUI/Desktop-created sessions could retain blank timestamps and CLI timestamps used monotonic time. `core.save_session_at` now centrally stamps wall-clock nanosecond `created_at`/`updated_at`, preserving original creation time across resumed rewrites. Real CLI validation is in `evidence/cli-sessions/validation.txt`. Regression: core/reaching 88/88, TUI 4/4, desktop 40/40; `blood check` passed for core, CLI, TUI, and desktop.


## 2026-12-28 — Codex workbench reference layout

Aligned the desktop workbench with the user-supplied Codex handbook and three reference screenshots: active session top-bar context/stats, segmented Review groups, wide split Review with a real filtered project file browser, lightweight diff syntax highlighting, compact visible file-edit operation rows, and correct workspace diff refresh when opening saved sessions. Real Linux GUI light/dark evidence is in `evidence/codex-workbench-layout/`. `blood check desktop` passed; desktop regression remained 40/40 before the final visual validation build.


## 2026-12-28 — Codex commit workflow

Added a real Codex-style commit workflow to the active-session top bar: a focused dialog with staged/unstaged counts, user-authored messages, commit-staged and explicit stage-all-and-commit actions. Linux GUI validation created a real commit in a temporary repository and refreshed Review to the clean state. Evidence is in `evidence/codex-commit/`; desktop regression remained 40/40.


## 2026-12-28 — Codex Open workspace menu

Added a real `Open` menu to the active-session top bar with workspace reveal, workspace-path clipboard copy, and integrated-terminal visibility actions. Linux GUI validation confirmed the terminal opens and the copied workspace path pastes exactly into the PTY. Evidence is in `evidence/codex-open-menu/`; desktop regression remained 40/40.


## 2026-12-28 — Codex sidebar/composer alignment

Corrected sidebar project-row icon alignment, separated the composer input card from the quiet Local/branch strip, compacted permission controls, restored a subtle Codex-style composer edge, and made the empty right workspace panel display the real indexed/filterable Files surface. Light/dark Linux GUI evidence is in `evidence/codex-sidebar-composer/`; desktop regression remained 40/40.


## 2026-12-28 — Codex Plugins/Skills sidebar surfaces

Added real sidebar Plugins and Skills rows backed by core discovery rather than placeholders. The Plugins panel shows scope/components/trust state and can trust/untrust project plugins while correctly treating user plugins as always trusted; the Skills panel lists project/user/trusted-plugin skills and inserts user-invocable slash commands into the focused composer. Linux GUI evidence is in `evidence/codex-extensions/`; desktop regression remained 40/40. A follow-up in the same increment switched both rows/dialog headers to the real OpenAI Apps SDK UI PluginPuzzle/ToolsSkills icons instead of generic glyphs.



## 2026-12-28 — Persistent pinned sessions in the Codex sidebar

Added a backward-compatible `pinned` field to stored sessions and a real Pin/Unpin action in the desktop session menu. The sidebar now keeps pinned sessions first, shows a quiet `Pinned` subsection and a small Apps SDK pin glyph, while unpinned sessions retain newest-first ordering. Older session JSON without the field was loaded successfully in the real Linux GUI. Desktop regression remained 40/40; evidence is in `evidence/codex-pinned-sessions/`.

## 2026-12-28 — Correct empty-state geometry against the Codex reference

Removed the always-on Files rail from clean empty workspaces. The right rail now opens only for a real visible diff/review, so the empty hero and composer are centered in the actual workspace area like the supplied Codex reference instead of being shifted by an unnecessary panel. Linux GUI evidence is in `evidence/codex-sidebar-composer/empty-clean-light-linux.png`; desktop regression remained 40/40.

## 2026-12-28 — Codex flat sidebar structure

Reworked the sidebar from project-nested chats into the flat Codex structure shown in the supplied references: Pinned first, then a flat Projects list, then a separate Chats section. Session rows no longer use artificial project indentation, and empty unpinned state matches the reference's quiet `No chats` shape. Linux GUI evidence is in `evidence/codex-sidebar-structure/`; desktop regression remained 40/40. Chats still aggregate only the active project's sessions.

## 2026-12-28 — Cross-project thread aggregation

The flat Codex sidebar now aggregates persisted sessions across all remembered projects with parallel workspace metadata, pinned-first/recency ordering, and safe cross-project opening: clicking a chat from another project switches the active project and restores that session by stable ID rather than positional state. Linux GUI evidence is in `evidence/codex-cross-project-chats/`; desktop regression remained 40/40.

## 2026-12-28 — Codex-style desktop Automations first slice

Added persistent desktop Automations with a real sidebar entry, creation dialog, Manual/Daily/Weekly frequency, enable/disable/delete, Run now, detached CLI execution, output inspection, and automatic due scheduling on app startup/periodic service. Scheduled runs use the sibling CLI with `--readonly`; Linux GUI validation proved that a mock model write attempt was denied while the automation still completed, and an overdue daily automation started without manual intervention. Evidence: `evidence/automations/`. Honest boundaries: no exact time-of-day/cron UI, write-capable unattended mode, dedicated worktree picker, rich run history, or CLI automation management yet.

## 2026-12-28 — Codex sidebar metadata and composer alignment detail

Added real per-session sidebar metadata (aggregated persisted diff counts and relative age), aligned pin/status affordances into the fixed leading icon slot, and validated active/empty composer centerlines in the Linux GUI. Also removed transcript exit fading that briefly overlapped old messages with the New chat empty state. Evidence: `evidence/codex-sidebar-composer-metadata/`.

## 2026-12-28 — Codex transcript window and composer strip

Added real long-transcript collapsing (`N previous messages ›` reveals the full persisted history), corrected the composer strip to `Work locally` with the branch control grouped on the left as in the Codex reference, and separated model/send controls. Linux GUI evidence: `evidence/codex-history-composer-strip/`.

## 2026-12-28 — Codex review affordances and markdown code blocks

Added Apps SDK Open/Commit topbar icons, expandable per-file session diff rows with disclosure chevrons, language-labeled Markdown code blocks, and real host-clipboard copying for code blocks. Linux GUI validated the copy action by pasting the copied CSS back into the composer. Evidence: `evidence/codex-review-markdown/`. Inline rich Markdown styling remains an honest gap.

## 2026-12-28 — Codex layout proportions and inline Markdown

Adjusted the desktop workbench toward the supplied Codex references: wider sidebar, narrower Codex-proportioned composer, compact topbar truncation when Review is open, fresh session loading on open, and real inline bold/code/link rendering for short Markdown lines. Linux GUI evidence: `evidence/codex-layout-inline-markdown/`. Rich wrapping for long inline-markup lines remains an honest gap.

## 2026-12-28 — Thread-local session change cards

Fixed the Codex-style session change card to derive files, +/- counts, and expandable chunks from the thread's own persisted tool diffs rather than the live workspace diff. Linux GUI validation shows the write-hello thread containing only `hello.txt` while the separate Review panel still shows current workspace changes. Evidence: `evidence/codex-session-change-accuracy/`.

## 2026-12-28 — Codex sidebar/composer proportions and effort control

Realigned the sidebar to the Codex reference ratio, separated the dark sidebar into its blue-grey surface, narrowed and centered the active composer to the measured conversation-column ratio, and split reasoning effort into its own functional Codex-style control/menu. Linux GUI evidence: `evidence/codex-sidebar-composer-alignment/`.

## 2026-12-28 — Real thread-level Undo

Implemented Codex-style Undo on session change cards. Undo gathers the thread's own persisted write/replace/patch diffs, preflights every reverse patch with `git apply -R --check`, applies them in reverse order, removes newly created empty files, persists a provider-safe assistant undo marker, and recomputes thread/sidebar change state. Linux GUI validation in a fresh git repository confirmed `hello.txt` was removed, Review closed, and the hidden card state survived reopening. Evidence: `evidence/codex-undo/`. Boundary: this is reverse-patch undo, not yet a full checkpoint/snapshot system.

## 2026-12-28 — Codex sidebar/input lane alignment

Corrected the conversation geometry using real Linux screenshots: the transcript column, change card, permission card, and composer now share the same width and edges instead of using separate nested widths; the conversation lane uses Codex-like narrow gutters beside Review. Removed the extra sidebar scroll gutter so selected rows have symmetrical insets. Evidence: `evidence/codex-sidebar-input-alignment/`; desktop tests 45/45.

## 2026-12-28 — Codex dark surface parity

Measured the user-supplied dark Codex reference and corrected Astracode's dark workspace/review base to exact `#111111`; added a real hairline separator so structure remains legible without using a lighter non-Codex panel color. Linux GUI screenshot evidence: `evidence/codex-dark-surface-alignment/`; desktop tests 45/45.

## 2026-12-28 — Codex global workspace topbar

Restructured the desktop chrome so the session topbar spans the full workspace above both conversation and Review, matching the supplied Codex references. Review now starts below the global bar; Open/Commit/diff stats overflow are compact right-aligned controls; Open/session menus were re-anchored after the move. Linux GUI evidence: `evidence/codex-global-topbar/`; desktop tests 45/45.

## 2026-12-28 — Quiet Codex review grouping

Simplified Review Unstaged/Staged grouping into quiet Codex-style text controls instead of an extra pill surface, reducing visual nesting while preserving real staged/unstaged switching. Validated in the Linux GUI and desktop tests 45/45.

## 2026-12-28 — Codex composer control order

Moved model and reasoning controls into the left control cluster shown in the supplied Codex references, leaving only send isolated at the right. Reduced the composer shell radius from a pill-like 20pt to a closer Codex-like 14pt. Linux GUI evidence updated; desktop tests 45/45.

## 2026-12-28 — Codex workspace proportions and menu anchors

Remeasured the supplied Codex reference window and corrected the desktop geometry: sidebar about 24%, conversation lane about 39%, Review about 37%, with a narrower composer and symmetric gutters. Composer controls now cluster left like Codex; model/reasoning menus anchor near their triggers, and empty-state menus no longer overlap the Work locally strip. Linux GUI evidence updated; desktop tests 45/45.

## 2026-12-28 — Codex light surface color parity

Pixel-measured the supplied light Codex reference and corrected the light theme: sidebar exactly `(217,217,217)`, main `(255,255,255)`, Review `(252,252,252)`. Sidebar hover/selected states now step darker from that base rather than brightening. Linux GUI evidence updated; desktop tests 45/45.

## 2026-12-28 — Real Codex-style run action

Added the Codex-style topbar play action as a real workspace runner. It detects npm `dev`/`start`, Cargo binary projects, or Makefile `dev` targets; clicking opens the persistent workspace PTY and executes the command. Linux GUI validation showed `npm run dev` printing `codex-run-ok`. The action remains hidden when no runnable command is detected. Evidence: `evidence/codex-run-action/`; desktop tests 46/46.

## 2026-12-28 — Real composer attachment control

Added the Codex-style paperclip control using the Apps SDK icon. It opens the real workspace file-mention picker and inserts a bounded `@file` attachment reference; Linux GUI validation selected `base.txt` successfully. External file picker/image upload and voice input remain honestly unimplemented rather than fake UI. Evidence: `evidence/codex-composer-attachments/`; desktop tests 46/46.

## 2026-12-28 — Rich inline Markdown wrapping

Implemented token-aware wrapping for long assistant paragraphs containing bold, inline code, and links. Rich markup no longer falls back to flattened plain text merely because the line is long, and the rendered right edge stays aligned with the measured conversation lane. Linux GUI validation used a real persisted session fixture. Extremely long unbroken words inside rich markup remain a documented boundary. Evidence: `evidence/codex-rich-markdown-wrap/`; desktop tests 46/46.

## 2026-12-28 — First real Linux desktop E2E MP4

Recorded and inspected a real 29.7-second Linux graphical desktop end-to-end MP4 covering clean first launch, prompt execution through the local mock provider, permission approval, agent file creation, Review diff, persistent PTY output, model switching, Settings/appearance dark-light switching, application restart, and persisted session restoration. The deterministic recorder is `tools/record-linux-e2e.sh`; artifact and boundaries are documented in `evidence/e2e/`. This is meaningful evidence but not yet the full final acceptance matrix: installer execution, CLI/TUI, plugins/MCP/LSP, and commercial-provider flows still require separate coverage.

## 2026-12-28 — Real Linux CLI/TUI E2E MP4

Recorded and inspected a 45.7-second Linux graphical-terminal MP4 covering CLI version/model inventory, a real autonomous coding run, file-output verification, persisted session listing, interactive TUI launch, prompt execution, keyboard permission approval, token usage, and clean quit. The deterministic recorder is `tools/record-linux-cli-tui-e2e.sh`; artifact and boundaries are documented in `evidence/e2e/cli-tui-validation.txt`. This extends but does not complete the final acceptance matrix.

## 2026-12-28 — Real Linux AppImage E2E MP4

Rebuilt the Linux AppImage from the current release binaries and recorded a 31.15-second graphical MP4 showing the artifact checksum, direct execution without a Blood development environment, clean first launch, real prompt execution, permission approval, file creation, and Review diff. The deterministic recorder is `tools/record-linux-appimage-e2e.sh`; artifact and boundaries are documented in `evidence/e2e/appimage-validation.txt`. AppImage is portable execution evidence, not DEB/desktop-menu installation evidence.

## 2026-12-28 — AppImage runtime warning fix

The Linux AppImage launcher now supplies a user-owned fallback `XDG_RUNTIME_DIR` when the desktop environment does not provide one. A rebuilt AppImage smoke test launched successfully with an empty stderr log, removing the visible wgpu runtime-directory warnings seen in the first package recording.
