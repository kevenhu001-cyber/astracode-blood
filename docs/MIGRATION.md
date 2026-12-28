# Astracode 2.0 功能迁移与验收清单

状态标记：`done` 已有真实实现并通过当前自动测试；`partial` 已有实现但能力/验证不完整；`todo` 未实现；`blocked` 存在外部技术阻塞。

## 核心 Agent 与运行时

- [x] done 共享核心类型：供应商、模型、消息、工具、用量、会话、权限、Agent 事件
- [x] done 事件驱动 Agent 循环（多轮、工具调用、权限决策、错误消息、用量累计）
- [x] done 流式文本事件通道（核心）
- [x] partial 推理摘要事件（OpenAI-compatible `reasoning_content`、Anthropic `thinking_delta`、Gemini `thought=true` parts 均已解析为统一 `ReasoningDelta`；CLI/TUI/Desktop 实时显示推理摘要并用本地三协议 mock 验证；Anthropic 使用当前 adaptive thinking/output effort 或旧模型 budget fallback，Gemini 按 2.x/3+/4 模型选择 budget/level；推理摘要现在随 assistant ChatMessage 持久化、Desktop 恢复时重建 Thinking 块，CLI/TUI/Desktop export 也会包含 reasoning；尚未用商业供应商真实密钥验收）
- [ ] partial 任务取消（turn/tool 安全点协作取消与 Desktop/TUI 取消 UI 已实测；无法中断单个阻塞 HTTP/工具调用）
- [x] partial 追加指令 / steer（Desktop/TUI 运行中输入会经 steer channel 在安全点加入对话；CLI 单轮模式尚无交互 steer）
- [ ] partial 自动重试与错误恢复策略（retryable provider error 自动重试已测试；更完整分类/退避待实现）
- [x] partial 并行工具调用（`parallel_tools` 可并发执行最多 8 个只读文件/search/list 查询并保序合并；自动调度模型返回的多个 mutating tool calls 待实现）
- [x] partial 子 Agent 编排（`spawn_agent` 以有界深度真实运行子 Agent、独立消息/usage/turns 并返回最终文本；并行/后台子 Agent、嵌套递归编排和完整 agent schema 待实现；typed agent profile（general-purpose/explore/plan、project/user/plugin markdown）已接入 spawn_agent，plan/explore 默认只读工具过滤且 untrusted plugin agent 拒绝执行）
- [x] partial 长时间后台任务（detached OS 进程、输出/退出状态持久化、CLI `tasks list/start/status/output/cancel`、agent background_* 工具、POSIX 进程组取消已实测；Windows taskkill 路径已实现但尚未 Runner 实测；无富交互任务 UI）
- [x] partial 计划模式（CLI `--plan`、Desktop composer Plan 模式与 TUI `/plan` 已实测：强制只读权限并注入计划系统提示；完整计划审阅工作流待实现）
- [x] partial 上下文压缩、Token 统计、费用估算（近似 token 统计、阈值压缩、压缩事件与费率成本已实现并单测；Desktop/TUI `/compact` 已通过真实 worker + mock provider 验证并持久化压缩后的 session；Desktop composer 显示跨 run 累计 input/output/cost 并持久化 session total_usage；精确 tokenizer 与模型-specific 策略待实现）
- [x] done 会话 JSON 持久化保存/读取/列表
- [x] partial 会话恢复（Desktop 可点击恢复、按修改时间排序并支持持久化 pinned session 分组、重命名、导出 Markdown、fork、删除、带回退备份的 `/rewind`，并支持 `/resume` 最新/id-prefix 恢复；TUI `/resume` 已用真实 tmux 会话验证且 `/new` 不再覆盖旧 session；CLI `--resume` 可继续持久化会话；share 待实现）

## 模型生态与 BYOK

- [x] done 供应商与模型独立配置结构
- [x] done OpenAI-compatible chat/completions 请求生成与非流式响应解析
- [x] done OpenAI-compatible SSE 流式增量、工具调用增量、usage 解析
- [x] done API key 环境变量解析，不把密钥打印到输出
- [x] done models 配置管理与默认模型
- [x] done Anthropic Messages 适配器（请求、非流式、SSE 文本/工具调用/thinking 增量；adaptive thinking 与 legacy budget fallback 已按官方文档实现；本地协议集成通过）
- [x] done Gemini generateContent/streamGenerateContent 适配器（文本、functionCall、thought parts 与 thoughtsTokenCount；2.x budget 与 3+/4 level 配置已按官方文档实现；本地协议集成通过）
- [x] partial models.dev 目录同步与本地缓存（CLI `sync-models` 已真实下载 api.json、缓存并导入 OpenAI 工具模型；Anthropic/Google 路径已实现但尚未逐 provider 实测）
- [x] partial 自定义供应商/模型删除、切换 UI/命令（CLI providers/models add/remove/use 与 models.dev 元数据已实现；Desktop 选择器映射真实 model id，Settings 可新增/编辑/删除模型并即时生效，新增模型可选择既有 provider 或新建 provider；provider 也可独立新增、编辑、启用/禁用和删除（删除时级联清理其 model routes）；models.dev OpenAI/Anthropic/Gemini 目录同步已在桌面端实测；图形化缓存目录浏览、筛选、成本/上下文元数据、选择性导入并切换模型已在 Linux GUI 实测）
- [ ] partial 安全凭据存储（Desktop 供应商可编辑 API key 环境变量、从明文 key 迁移到 env 引用并显示 key source；OS keychain/加密存储仍未实现）

## 工具与工作区

- [x] done workspace 路径约束，拒绝越界路径
- [x] done read_file / write_file / replace_in_file / list_dir / search_files
- [x] done shell（超时、stdout、stderr、exit code）
- [x] done git 参数执行
- [x] partial 通用 patch/diff（write/replace/apply_patch 真实实现并有 unified diff；Desktop/TUI 彩色审查面板；Desktop 会话变更卡可经 `git apply -R` 预检后真实 Undo 会话内文件编辑并持久化 undo marker，已在 Linux GUI 验证新建文件撤销后移除；逐 hunk 审批与完整 checkpoint/快照式 undo 待实现）
- [x] partial LSP 集成（兼容 `.astra/lsp.json` 的 command/args/extensionToLanguage/startupTimeout 子集；真实 rust-analyzer hover 与 document_symbols 已验证；definition/references 已通过真实 rust-analyzer 验证；持久会话、诊断、socket transport、workspaceOpen、重启监管待实现）
- [x] done Web search（Tavily API 与 keyless DuckDuckGo Lite 真实结果解析；真实公开 endpoint 已返回 blood-lang.org/GitHub 结果）
- [x] partial Web fetch（http/https 正文提取与 JSON 输出已实现；HTML 清洗/robots/重定向策略待完善）
- [ ] partial 集成终端/PTY（桌面端已接入 Blood `ui.terminal` + `pkg/pty` 的真实终端仿真：直接键盘输入、ANSI 颜色、清屏/全屏程序、shell history 方向键、动态 PTY resize 与可拖拽终端面板已 Linux GUI 实测；终端剪贴板复制/粘贴已 Linux GUI 实测；http(s) 链接 Ctrl/Cmd 点击打开、文件链接原生预览、OSC title/cwd 状态、多 tab（含溢出导航）、按 workspace 隐藏 shell 保活已 Linux GUI 实测；bell/更丰富 OSC 待实现）
- [x] partial 文件监听（Desktop 使用 Blood `pkg/watch` 递归监听 workspace；外部删除/编辑会在无需交互的情况下实时刷新 Review；错误提示、overflow rescan 与项目切换重挂已接入，尚未覆盖 LSP/MCP 配置/记忆等所有次级 watcher 语义）
- [x] partial 工作区/多项目管理（Desktop 可发现历史/显式记住的工作区、点击切换项目、按项目隔离恢复会话并以 Codex 式 flat Projects/Chats 侧栏跨项目聚合/恢复会话，并可用真实路径添加新项目；Desktop 已有真实持久化 Automations（Manual/Daily/Weekly、只读后台运行、输出查看、到期自动执行）；项目列表现在持久化在 config.json，CLI `workspace list/add/remove/current` 已实测；原生目录选择器、worktree 管理与多项目并行后台运行待实现）
- [x] partial worktree 管理（CLI `worktree list/add/remove/prune` 已通过真实 Git 仓库创建/删除分支工作树验证；Desktop composer 的 Work locally strip 已能发现/切换真实 git worktree、正确读取 linked worktree 分支，并可一键从当前 HEAD 创建短命名分支 worktree 后自动切换；自定义 branch/path 表单与图形化删除/prune 待实现）
- [x] partial MCP 客户端/服务器管理（streamable HTTP 与 stdio MCP initialize/initialized/tools/list/tools/call 均已用真实本地服务联通；CLI 可 `mcp list/add/add-stdio/remove`；项目根到 cwd 的 `.mcp.json` 已在 folder trust 后挂载并按深层覆盖浅层、项目覆盖用户/插件合并；stdio `env` 与 HTTP `headers` map 已支持并用真实本地服务验证 `$VAR`/`${VAR}` 父环境展开，密钥不回显；持久会话、OAuth/自动工具命名空间/权限隔离待实现）
- [x] partial Skills、项目指令、插件第一阶段（项目/用户规则加载并注入 system prompt；`.astra`/`.agents`/Claude/Cursor skill 发现与 `list_skills`/`use_skill` 工具已实现；插件 manifest/目录发现、项目级 trust/untrust、CLI/Desktop/TUI `/plugins` 可见性、Desktop 图形 Plugins/Skills 面板（含项目插件 trust/untrust 与 skill 插入）、受信任 plugin skills/commands 激活及受信任插件 `hooks/hooks.json` 与 inline manifest hooks 真实发现/执行（含插件 root/data 环境变量）及受信任插件 `.mcp.json`/inline MCP server 挂载已实测（含真实 stdio MCP tools/list/tools/call）；插件 marketplace、agent 完整 schema/并行后台编排、LSP env/socket/persistent diagnostics、MCP OAuth 未实现；其他 hooks 另见权限节）

## 权限、安全与审计

- [x] done 权限策略层：readonly/default/auto/always-approve、allow/deny 列表
- [x] done 默认只读工具自动允许，写操作默认需要审批
- [x] partial 交互式审批（CLI once/session/deny；Desktop/TUI Allow once/Always/Reject 已实测；rejection feedback 与细粒度规则待实现）
- [x] partial 审批会话记忆（Desktop/ChannelPermissions 按工具名记忆 Always；细粒度 compact rules 第一片已实现：CLI `--allow/--deny`（含 allowedTools/disallowedTools alias、重复与逗号规则）支持 `Bash(git *)`/`Read(src/**)`/`Write(**)` 并进行保守 shell 分段；CLI `permissions list/allow/deny/remove` 可持久化管理并已在真实 CLI 验证，Desktop/TUI 也读取同一 config；受信任项目的 `.claude/settings.json`、`.claude/settings.local.json`、`.astra/settings.json` 及全局 `~/.claude/settings.json` allow/deny compact rules 已读取并真实验证（未信任项目规则确认不生效）；`ask` rules、完整 Claude precedence/managed policy 与完整 shell AST 待实现）
- [ ] todo 沙箱隔离
- [x] partial Hooks（global/project command+HTTP hooks、真实 regex matcher 与 Claude/Astra 工具名 alias、project folder trust、PreToolUse deny/updatedInput、PostToolUse context/output replacement、PostToolUseFailure context、真实 toolResponse payload、自定义 env（reserved keys 保护）、hook-file-relative command 已实测；UserPromptSubmit 已在 CLI/TUI/Desktop 真实阻断 prompt，支持 Cursor `beforeSubmitPrompt`/snake-case alias、exit-2/JSON/HTTP decision、30s 默认超时且 blocked prompt 不持久化；SessionStart 已在 CLI/Desktop/TUI 真实执行并把 additionalContext 注入 system prompt（startup/resume/clear source，CLI 实测 payload 与 provider 请求）；SessionEnd 已在 CLI/Desktop/TUI 的退出或会话替换路径真实执行并验证，Stop/StopFailure/StopCancelled、Notification、compaction/subagent 生命周期、ask/defer、异步 hook 进度 UI、Windows hook env、严格 schema-shape validation、Claude/Cursor/settings/TOML 来源待实现）
- [x] partial 操作审计日志（宿主工具调用写入 `audit.jsonl`，记录时间、workspace、工具、结果、参数长度及 FNV 摘要，不复制可能含密钥的参数正文；权限审批细节与统一安全审计 UI 待实现）
- [ ] todo 密钥零化与系统凭据后端

## CLI / TUI / 桌面

- [x] done CLI 可执行程序骨架与真实核心连接
- [x] done CLI：version/doctor/configure/models/sessions
- [x] done CLI：positional/-p 自主编程入口
- [x] done CLI 实时流式事件渲染（本地协议集成通过）
- [ ] todo 原版完整 CLI 参数兼容层
- [ ] partial TUI 全屏交互界面（多行输入、异步流式、工具时间线、权限审批、多轮会话已实测；命令/会话/主题/终端面板待实现）
- [ ] partial ZCode/Codex/Apps SDK 风格 Blood 原生桌面 UI（原生窗口、264px 项目/会话侧栏、顶部工作区栏、结构化 composer、密集 Markdown 会话、右侧 Review 面板、真实图标、模型选择、主题切换、异步流式、权限审批卡、动画 diff/permission/settings 面板、浮动菜单、实时 provider/model 设置、多项目切换/添加、真实 @ 文件提及索引/补全/有界内容注入、应用组合式多行 composer（Shift+Enter、跨行粘贴、行导航/合并、五行活动视口；非 Blood SharedDocument 真编辑器）；仍需多轮视觉/交互打磨）
- [ ] partial 深色/浅色主题、动画、设置页、Diff 面板、终端面板（Auto/Light/Dark 主题偏好已持久化并在 Linux 用 GNOME 真实探测；macOS/Windows 探测分支未实机验证；Diff 面板、真实终端仿真面板已有；动画细节/完整设置/终端文件链接与更丰富 OSC 待实现）

## 原版命令迁移（首批清单）

来源：`xai-grok-pager/src/app/cli.rs` 与用户指南。目标是逐项映射或明确替代。

- [ ] partial `agent`, `inspect`, `doctor`, `leader`, `configure`, `mcp`, `plugin`, `memory`, `models`, `sessions`, `usage`, `setup`, `share`, `wrap`, `export`, `trace`, `update`, `version`, `completions`, `worktree`, `disk-usage`, `workspace`, `dashboard`（已迁移 inspect/doctor/configure/models/sessions/usage/export/version/disk-usage(du) 的核心形态；其余待实现；`mcp` 已有 list/add/add-stdio/remove；`workspace` 已有持久化 list/add/remove/current；`plugin` 已有 list/trust/untrust；`agents` 已有 list/--json；`mcp`/`lsp` 另有真实调试命令；`memory` 已有 list/add/search/remove 与 agent 工具；`--plan` 已实现为强制只读+计划系统提示）
- [x] partial memory 系统（持久 JSONL 用户记忆、CLI list/add/search/remove、agent memory_write/search/list/delete 已验证；向量检索、`/remember`/`/dream`/`/flush` 与内存整理工作流待实现；持久 memory 现在有界注入 system prompt（最新 12 条、每条最多 500 字节、跨行扁平化），并明确低于当前用户消息/项目指令）
- [ ] partial slash commands：`/new` `/resume` `/dashboard` `/compact` `/session-info` `/edit-prompt` `/copy` `/export` `/quit` `/home` `/delete` `/rename` `/always-approve` `/auto` `/multiline` `/history` `/compact-mode` `/vim-mode` `/minimal` `/fullscreen` `/plan` `/view-plan` `/flush` `/dream` `/hooks` `/plugins` `/marketplace` `/skills` `/imagine` `/imagine-video` `/loop` `/goal` `/deep-research` `/workflow` `/workflows` `/theme` `/feedback` `/btw` `/release-notes` `/docs` `/tutorial` `/import-claude`（TUI 已实装 `/new` `/resume` `/model` `/memory` `/remember` `/mcps` `/doctor` `/context` `/export` `/fork` `/rewind` `/compact` `/plan` `/auto` `/always-approve` `/ask` `/session-info` `/usage` `/history` `/rename` `/delete` `/quit` `/loop`；Desktop 已实装 memory/tasks/skills/MCP/hooks/session/context/rewind/compact/effort 检查与会话命令及 `/loop`；`/loop` 当前是持久化 read-only interval automation，已验证立即运行与 TUI 周期调度，但不是原版模型中介 `scheduler_create`/detached subagent 架构，也没有独立后台 daemon；`/dashboard` `/edit-prompt` `/feedback` `/docs` 等其余命令待实现；Desktop `/copy`、`/theme` 与 `/effort` 已实装，TUI `/effort` 已实装，CLI 支持 `--effort`）

## 测试、发行与证据

- [x] done Blood workspace 单元测试（core 93、desktop 48 等当前通过；具体数量随实现增长）
- [x] done Linux CLI 编译与 smoke test（version/doctor/configure/models/sessions）
- [ ] partial 真实模型 API 端到端测试（三种协议本地集成与桌面端到端已通过；真实商业 API key 尚未配置/验证）
- [ ] todo TUI/Desktop headless + GUI 测试
- [ ] todo 性能/稳定性/长会话测试
- [x] partial Linux AppImage/DEB（DEB 与 AppImage 均有真实构建脚本；AppImage 已在 Linux 图形桌面真实启动并完成解包/资产/动态库闭包验证；DEB 含桌面入口、图标与原生依赖声明；最新版本仍待本轮 CI 复核）
- [ ] partial Windows MSI/EXE（MSI 曾构建并 smoke test；最新 UI 资产版 WiX GUID 回归已修复、待 CI 验证；EXE bootstrapper 未完成）
- [ ] partial macOS DMG（DMG 曾构建并挂载 smoke test；最新 UI 资产版安装包待 CI 验证）
- [ ] partial GitHub Actions 跨平台构建（Linux/Windows/macOS workflow 已建立并曾通过；最新 UI 资产版待本轮 CI 验证）
- [ ] todo MP4 端到端视频、截图、日志、性能报告

## 已知技术风险

1. Blood v0.0.23 是 pre-alpha，官方明确在 1.0 前不保证兼容；`pkg/tls`/crypto 未经审计。最终发布说明必须如实披露，必要时用平台成熟 TLS 后端隔离。
2. Blood Windows x64 支持仍为 experimental；Windows/macOS 安装包必须用真实 Runner 验证，不能仅按交叉编译成功声称通过。
3. Linux 原生 UI 需要 Vulkan/wgpu-native v29 与 Wayland/XCB/xkbcommon/FreeType/HarfBuzz/Fontconfig 开发包。
