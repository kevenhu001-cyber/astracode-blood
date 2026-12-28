# ZCode 功能与 UI 对标分析

核对日期：2026-12-28。来源：`/home/ubuntu/repos/zcode` 当前源码、`README.md`、`DESIGN.md`、`apps/zcode-cli/docs/usage/*`、插件/桌面/CLI 设计文档。本文是 Astracode 2.0 的对标基线，不把 ZCode 的厂商云服务当作必须复制的商业模式；Astracode 仍坚持 BYOK、无强制登录、无 Web 版本这一既有产品边界。

## 1. ZCode 产品形态

ZCode 是“AI 编程工作台”，不是单一聊天窗口：

- Desktop、Web、TUI、CLI、Server、远程连接共用 Agent runtime 与协议。
- 支持本地项目、SSH/WSL 远程工作区、手机远程控制、会话恢复与跨端 continuity。
- 主工作台由会话、底部终端和右侧 Side Pane 三个独立 frame 组成；frame 可调整大小，4px 间隔，拖拽时显示 2px 指示线。
- Side Pane 是标签式工作台：文件、Diff、计划、后台输出、workflow、artifact、browser、插件页面等都可以成为 tab。
- 插件系统不仅是 prompt skill，还包括 marketplace、安装/更新/卸载/启停、权限、UI plugin、extension host、side-pane surface、composer mention、file viewer、extension logs。
- CLI/TUI 有独立的自动化能力：`--output-format text|json|stream-json`、`--continue`、`--target`、workflow mode、后台 subagent 完成通知、批量评测、browser-use、attachments、memory extraction。

Astracode 的既有约束仍然优先：**不开发 Web 版本**、无强制登录、无厂商锁定。因此下表把 Web/mobile/cloud 支付类能力拆成“本地等价能力”或“明确排除”，而不是推翻既定产品边界。

## 2. ZCode UI 设计规则提取

### 2.1 气质

ZCode 的目标是 calm、dense、operational：长时间使用、高信息密度、键盘驱动、工具输出可读。避免营销式大留白、装饰渐变和大面积品牌色。这个方向与 Astracode 当前 Codex 式工作台兼容：保留 Codex 的侧栏/会话/Review 结构，同时采用 ZCode 的密度、标尺和组件秩序。

### 2.2 颜色

Zai Dark 核心值：

- background/sidebar：`#161616`
- structural panel：`#202020`
- card/input：`#2b2b2b`
- text primary：neutral-100
- secondary/subtle 使用透明度层级，不增加新色相
- border/hover 只用于结构，不靠大量边框分区

Zai Light 核心值：background `#f8f8f8`，sidebar `#f0f0f0`，panel/card/input 白色系。Astracode 桌面端已完成第一阶段 token 迁移：深色/浅色背景、侧栏、结构面板、输入/弹出层、hover/selected/pressed、文本透明层级和边界色已按 Zai 精确值或近似透明值统一，后续只应在这个 token 体系内微调。

### 2.3 字体标尺

ZCode 强制 UI 使用固定标尺，默认基数 14px：

| 角色 | px | Astracode 用途 |
| --- | ---: | --- |
| ui-xl | 18 | 一级阅读标题/空态标题 |
| ui-lg | 16 | 二级标题/重要区块标题 |
| ui-base | 14 | 正文、普通按钮、工作区标题 |
| ui-caption | 13 | 紧凑辅助文案 |
| ui-sm | 12 | 次级信息、tooltip、inline code |
| ui-xs | 10 | badge、计数、极弱 metadata |

规则：普通 UI 不随意使用 11/15/17 等零散字号；code/diff/terminal 内容可有独立字号，但周围控件仍遵守标尺。

### 2.4 间距、圆角、图标与控件

- 间距基数 4px；常用节奏 4/8/12/16/20/24。
- 图标基线 16px，允许 12/14/16/20/24 的固定阶梯。
- 普通控件高度 24/28/32/36；默认按钮约 28px，普通输入约 36px。
- 圆角层级按嵌套递减：第一层 12px，其后 8/6/4；主输入壳是明确例外，可用 16px；菜单 shell 8px，菜单项 6px；dialog 16px。
- 不为“重要”单独加大圆角；圆角来自容器层级，不来自视觉喜好。
- 深度以背景层级和细分隔为主，菜单/浮层才用 controlled shadow。

### 2.5 工作台布局

ZCode 的关键不是某个颜色，而是独立 frame：

- 会话 frame、底部终端 frame、右侧 Side Pane frame 独立滚动和 resize。
- frame 间 4px gap；拖拽 hit area 4px，hover/focus/drag 显示 2px 指示线。
- 每个 frame 有自己的背景、边框/分隔和 radius；内容层再按圆角层级递减。
- Side Pane 是 tab 系统，不是“只有 Review 或没有右栏”。

Astracode 当前底部终端和右侧 Side Pane 都已可拖拽 resize，右侧也已形成统一的 Review / Files / Plan / Tasks tabbed Side Pane 第一阶段；Tasks tab 能列出后台任务、读取 stdout/stderr、在任务运行时自动刷新并取消 running 任务。Side Pane 宽度会持久化。2026-12-28 的 UI 迁移批次进一步把会话、底部终端、右侧 Side Pane 改成独立的 12px rounded/clipped frame 和 4px gap，session topbar 移入会话 frame 并做窄宽度 compact 响应，Side Pane tab 增加图标，Open/Session 菜单锚定在会话 frame 内；仍缺 Artifacts、browser、插件页面、workflow tab 和 ZCode 的多 pane split/full-view 系统。

## 3. 功能对照矩阵

状态含义：✅ 已有真实实现；◐ 部分实现/架构或覆盖不足；— 缺失；⊘ 与 Astracode 既定边界冲突，需用户明确推翻才做。

| 领域 | ZCode 能力 | Astracode 2.0 当前状态 | 缺口/决策 |
| --- | --- | --- | --- |
| 核心 runtime | CLI/TUI/Desktop/Web/Server 共享 runtime | ✅ CLI/TUI/Desktop 共享 core | Web/Server 因既有“不开发 Web 版本”排除；先继续加强三端共享 |
| 远程工作区 | SSH/WSL remote workspace、远程 continuity、手机远控 | — | 大型后续方向；手机/Web 远控与“不开发 Web 版本”冲突 |
| 会话 | SQLite/FTS、恢复、目标、快照、归档、搜索、跨端同步 | ◐ JSON 会话、恢复/fork/export/pin/rename/delete/search 已有；CLI/Desktop/TUI 已持久化并恢复 per-session permission/Plan mode（含 Plan return mode） | 无 SQLite/FTS、目标模式、归档、快照；跨端同步排除 |
| Composer | 多行输入、输入历史、附件、图片/语音、编辑模式、slash/@ 建议 | ◐ slash/@、菜单、模型/effort、权限控件、多行编辑和持久化输入历史已有 | 无外部附件、图片/语音；多行仍是应用组合式第一阶段而非 upstream 完整编辑器 |
| Command Center / quickpick | 顶部快速命令/会话/文件搜索、scope tabs、`>`/`#`/`@` 前缀、分组结果、键盘选择、搜索历史和高亮匹配 | ◐ 第一阶段已完成：按 ZCode 源码复制顶部 64/80px 位置、512px 上限、black/60 overlay、rounded-2xl dialog、32px pill input、24px scope pill、32px row、分组标题和列表密度；真实命令/Recent changes/Recent tasks/文件结果，`>`/`#`/`@` scope 前缀与手动 scope 切换，Lucide List/Rocket/MessagesSquare/MessageSquare/File 图标，green/red diff stats，Ctrl+K 自动聚焦，Up/Down/Enter/Escape 键盘操作，文件预览与会话切换，all-scope search 的 ZCode 式 More results/section expansion（80-result cap、点击或键盘展开、query/scope/close 重置），以及 per-workspace 搜索历史 chips（20 条、去重、scope 前缀、点击恢复、清空、可展开）、ZCode 式 semibold/accent 匹配高亮和常用 type-specific material file icons；手动 wheel 滚动可用 | 仍缺完整 material icon 全集、跨会话持久搜索索引/FTS 扩展性，以及键盘移动时自动 scroll-into-view（Blood 公开 Scroll API 尚未暴露 offset setter） |
| 消息/工具呈现 | 富 Markdown、工具块 renderer、ask-user、side question、selection copy | ◐ Markdown/reasoning 已有；正文工具块已按 ZCode 第一阶段重构：Read/Search/List 单行摘要、Execute/Change 可展开详情、跨类型连续 Explore/Run/Change 分组、运行中滚动摘要、失败状态、文件 basename+图标、编辑 diff 统计/内联 diff、Plan 工具隐藏、Subagent 使用 16px 彩色 WorkflowAgentFace 风格头像和身份/任务单行摘要，重启后可从会话历史重建 | 仍缺 ask-user/side-question/选择复制体系；Subagent 还不能打开 child transcript side pane，WorkflowAgentFace 无动画眼珠/完整结果描边；工具展开状态不跨重启持久化；Thinking 尚未参与跨类型分组；长组内部 16 项滚动/遮罩和 hover-only chevron 未完成 |
| 终端 | 完整终端、tab、后台输出 side pane、profile/font/shell 设置、keepalive | ◐ 真 PTY、多 tab、剪贴板、文件链接、cwd 跟踪、跨 workspace 保活 | 无 font/palette 继承、完整 profile 编辑 UI、bell/更多 OSC；登录 shell 环境继承已有第一阶段；后台输出 Tasks side-pane tab 已完成第一阶段（列表、输出、运行时自动刷新、取消） |
| Side Pane | tabbed files/diff/plans/artifacts/browser/background/plugins | ◐ Review/Files/Plan/Tasks 已在统一、可拖拽 resize 且宽度持久化的独立 Side Pane frame 中运行，会话/终端/Side Pane 已按 ZCode 形成 4px gap 的独立 rounded frames；Side Pane tab 有紧凑图标；Files 面板已迁移第一阶段 ZCode file tree：28px 行、8+12px/depth 缩进、chevron-only 目录行、14px text-ui-base、material file icons、hierarchy guide lines、搜索清除按钮、workspace 标题行、changed-only 过滤、刷新和 More 菜单第一阶段、精确 git status letters/dots（untracked `U`、modified 优先目录聚合）、搜索平坦结果和真实折叠；搜索已包含目录，点击目录结果会退出搜索、展开祖先并选中目标目录；目录按 ZCode dirs-before-files/name-sorted 顺序深度优先渲染且空目录可见；Git deleted 虚拟文件行也按名称排序并禁止打开缺失文件；compact宽度下点击文件会在Side Pane内切换为真实预览，folder toggle返回导航；宽屏时已按 ZCode FileManagerPane 复制 navigation/preview split：192px 默认导航、160px 最小、60% 最大并保留 160px preview、4px resize hit area/指示线，拖动后 file_nav_width 持久化；预览已有第一阶段语法高亮并排除 plain text；Markdown 文件已按 ZCode PreviewPane 默认渲染 Preview，并可在头部菜单切换 Preview/Source；Source 模式已有 ZCode 式 `Wrap long lines` 菜单项，开启后按可用宽度换行、首视觉行保留行号且语法色跨换行保持；Review 文件列表已有真实 git status 颜色；Tasks 可查看/自动刷新/取消后台任务输出；Plan 可保存/恢复 Markdown artifact；已有 UI 驱动 Approve/Implement/Revise，并有模型调用 `enter_plan_mode` / `exit_plan_mode` 的第一阶段协议（主动进入只读规划、required `plan` 参数、审批卡、动态工具面、同 run 继续实现、恢复进入 Plan 前的模式） | 仍缺 artifacts、browser、插件页面和 workflow tabs，Files 仍缺 lazy directory service/Open with/Save as/Open in browser/drag-to-chat/SVG 渲染/Shiki 级完整语法高亮和横向滚动（Blood 公开 Scroll API 目前仅 vertical）；位图图片预览已完成第一阶段：PNG/JPEG/GIF/WebP/BMP/QOI/PPM 真实解码、居中适配、@Nx 逻辑尺寸和 GPU slot 复用；文件/目录右键上下文菜单已完成第一阶段：256px ZCode 式菜单、Open、Reveal、复制绝对/相对路径、Add to chat、外部点击关闭，并随 Blood 0.0.24 的鼠标按键传递真实工作；Plan 的 `allowedPrompts` 已完成第一阶段（schema 约束、输出/事件保留、CLI/Desktop 审批投影），但仍不自动写入权限规则；已完成拒绝即结束当前 turn 的第一阶段；Desktop 审批卡已有内嵌反馈输入，拒绝后会把反馈自动提交为真实下一用户消息，空反馈仍会预填 `Revise the plan:`；已完成多行反馈第一阶段；仍缺审批状态元数据和富 artifact 系统；Plan 工具已切换为 ZCode 风格 `EnterPlanMode`/`ExitPlanMode` 并保留 snake_case 旧会话兼容，`plan` 非空/长度也在审批前校验；已批准 Plan 已写入 workspace `.astracode/plans`，手动 `/compact` 会把路径和完整内容重新注入压缩历史；CLI/Desktop/TUI 已持久化/恢复 per-session Plan mode 和 return mode；自动阈值 compact 也会注入已保存或同一 run 刚批准的 Plan 路径/内容 |
| Git | Git pane、review、上下文菜单、作者统计 | ◐ diff/stage/unstage/revert/copy/open/file preview | 无完整 Git pane、提交历史、文件上下文菜单、blame/author stats |
| Workflow | workflow mode、artifacts、todo、expert workflow、workflow linking | —/◐ typed subagent 已有 | 核心大型缺口；需实现任务分解、artifact、后台完成通知和 UI |
| Subagent | typed agent、后台运行、完成通知、目录/会话 side pane | ◐ typed profile、只读 explore/plan；父会话已有 ZCode 风格头像、身份名和任务单行摘要 | 无后台完成通知、subagent transcript/artifact side pane、child tool 滚动摘要 |
| Plugins | marketplace、builtin/CDN/personal source、UI plugin、extension host、权限、日志、mention/file viewer surfaces | ◐ 本地 plugin manifest/trust/skills/commands/hooks/MCP/LSP/agents | 无市场、安装更新、UI plugins/extension host、权限层、插件配置/日志/surfaces |
| MCP | stdio/http、OAuth、plugin runtime merge | ◐ stdio/http 基础、plugin MCP 合并 | OAuth、更多传输/会话生命周期不足 |
| Hooks | 全生命周期、trust status、异步进度、settings 来源 | ◐ Pre/Post/Failure/UserPrompt/SessionStart/End 已真实实现 | Stop/Compact/Notification/Subagent、ask/defer、进度 UI 未完成 |
| Permissions | mode、AST Bash 权限、broker、audit、CUA permissions | ◐ compact rules、persistence、trust-gated settings、audit | 无完整 shell AST、ask rules、broker UI 细节、CUA/browser 权限 |
| Models | provider family、团队/套餐/quota、cache hit、usage stats | ◐ BYOK providers、models.dev、tokens/cost、effort/reasoning | 无 usage dashboard/cache hit/quota；厂商套餐/支付不适用 BYOK |
| Memory | memory extraction/bench、数据库、隔离开关 | ◐ JSONL memory、prompt 注入、基础 CLI/Desktop commands | 无 workspace/global 分层完整语义、自动提取、bench、隔离开关 |
| Automations | cron/off-peak scheduler、限制、后台 workflow | ◐ manual/daily/weekly/loop、只读后台运行 | 无精确时间/cron/off-peak/write worktree/daemon、上限策略不完整 |
| Browser/CUA | browser-use、CUA、browser side pane | — | 缺失；可做本地 browser-use，但 CUA 安全模型需单独设计 |
| Attachments | `--attach`、本地媒体、图片粘贴、composer attachments | ◐ workspace `@` 文件 mention | 无任意文件/图片/语音附件和模型多模态输入 |
| CLI | `--output-format`、`--continue`、`--target`、workflow mode、batch eval、browser state、locale | ◐ prompt/resume、`--continue`、durable Plan mode/`--no-plan`、`--output-format text|json|stream-json` 已有 | `--target`、workflow mode、batch/eval/browser-state/locale、机器可读权限协议仍缺；但 json/stream-json 模式下权限提示已移到 stderr，stdout 保持可解析 |
| Settings | scoped settings、search、sync/import、terminal profile、i18n | ◐ model/provider/permissions/appearance 基础 | 无 settings search/scope/sync/import、完整终端 profile、语言系统；终端登录环境继承已有第一阶段 |
| Notifications | system notifications、sounds、global notice | — | 缺失 |
| Share/cloud | share UI、web-share、login/rewards/payment/highspeed quota | — / ⊘ | 与无强制登录/BYOK 冲突；本地 export/share 可补，云商业模式不复制 |

## 4. 近期实施优先级

P0（最贴近 ZCode 工作台价值，且不违反 Astracode 边界）：

1. **扩展 Side Pane 内容**：在已有 Review/Files/Plan/Tasks 第一阶段上接 Artifacts、browser 和插件页面；把 Plan 从当前 Enter/Exit/`allowedPrompts`/拒绝反馈/plan-file compact continuity 第一阶段继续升级为审批状态元数据和富 artifact 交接。
2. **Composer 输入系统升级**：外部附件/图片/语音与更完整的多行编辑器；当前多行是应用组合式第一阶段，不能冒充 upstream 完整编辑器。
3. **CLI 对标**：`--target` 目标模式第一阶段、机器可读权限协议和更完整的 stream-json 兼容。
4. **终端设置与 profile**：字体大小、shell 选择、默认 profile；把 Tasks 后台输出从第一阶段升级为实时流式、过滤和更强任务操作。
5. **Workflow/subagent 第一阶段**：后台 subagent 状态、完成通知、artifacts/result side pane。

P1：

- plugin marketplace 本地目录版、插件安装/启停/更新生命周期、插件权限与日志。
- settings search/scoped settings/import、i18n 基础。
- workflow artifacts、todo 面板、git pane/context menu。
- automation 精确调度、独立 daemon/write worktree。

P2/边界：

- SSH/WSL remote workspace 可作为长期桌面能力研究。
- Web/mobile remote control、强制账号、支付/rewards/厂商套餐与当前 Astracode 产品边界冲突；除非用户明确改变边界，不作为交付目标。
- Browser-use 可实现本地浏览器自动化；CUA 必须先完成权限/审计/隔离设计。

## 5. 立即 UI 调整规则

下一轮 Astracode UI 不再零散凭感觉修改，按以下合并规则执行：

- 布局保持 Codex 参考图的侧栏 + 会话列 + Review/Side Pane 结构。
- 密度、字体、控件高、图标尺寸、间距采用 ZCode 标尺：14px 基准、4px grid、16px 图标基线、24/28/32/36 控件高。
- 圆角采用 ZCode 层级：输入壳 16px；普通面板 12/8/6/4；菜单 8/6。
- 深色已对齐 Zai Dark：背景/侧栏 `#161616`，结构面板 `#202020`，输入/卡片 `#2b2b2b`；浅色已对齐 Zai Light 的 `#f8f8f8/#f0f0f0/#ffffff` 体系。
- 右栏已是可拖拽 resize 且宽度持久化的 Side Pane tab 框架；Files 面板宽屏使用 ZCode 式 navigation/preview split，compact 使用 navigation-only/replace-preview 行为；无 diff 时 Files 可用，Plan mode 或已保存 plan artifact 时 Plan tab 可用。
- Toast 第一阶段已按 ZCode 源码复制：top-center、3000ms、rounded-2xl translucent surface、copy feedback；缺 notice/action/error variants、manual/swipe dismiss、rich content 和真正 backdrop blur。
- Tooltip 第一阶段已按 ZCode 源码复制：instant floating surface、rounded-lg、12px text、精确深浅 tooltip 色、hover leave 隐藏；已接主要 icon-only controls，缺 Radix collision alignment、zoom animation、focus/rich content。
- 已完成第一批 frame/topbar/menu/composer/file-status 迁移和 Command Center/quickpick 第一阶段；下一批 UI 重点是 richer toast variants、Artifacts/browser/plugin surfaces、workflow/subagent detail side pane，以及 ZCode 多 pane split/full-view 的取舍。
