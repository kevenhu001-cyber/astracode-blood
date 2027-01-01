# ZCode UI 移植技术审计

来源审计时间：2026-12-29。本文只记录已经直接从源码验证的事实；未验证项标为未知或待验证。

## 固定上游

- ZCode 仓库：`https://github.com/zai-org/zcode`
- 固定提交：`82a618d43999f50b22115cfba5d602ec2c6b9e8b`
- 本地检出：`/home/ubuntu/repos/zcode`
- 版本标记：ZCode v4.2.0 source sync（2026-12-07）
- 许可证：ZCode 第一方源码 Apache-2.0；`NOTICE.md` 明确第三方软件、复制代码、原生二进制、字体、图标、网页素材和其他资源可能具有独立条款。移植工具已复制 `licenses/ZCODE-LICENSE-APACHE-2.0` 和 `licenses/ZCODE-NOTICE.md`。
- Blood：`blood 0.0.24`，workspace 固定 `toolchain: "0.0.24"`。
- AstraCode Blood：`core`、`cli`、`desktop`、`tuiapp` 四个 workspace package；桌面端是 Blood 原生 GPU UI，不使用 Electron/WebView。

## ZCode 前端结构

已从 `packages/ui/package.json`、`packages/desktop/package.json` 与源码确认：

- UI 包：`packages/ui`，React + TSX + Tailwind CSS v4。
- 桌面端：`packages/desktop`，Electron shell；Electron 只作为 ZCode 自身宿主，不进入 AstraCode 最终运行时。
- Web 端：`packages/web`，同一 UI 包的浏览器宿主；AstraCode 不移植 Web 运行时。
- 主样式：`packages/ui/src/styles.css`，包含 Tailwind v4 `@theme`、`.dark`、`.theme-zai-light`、`.theme-zai-dark`、动画与平台 variant。
- 基础组件：`packages/ui/src/components/ui/*`，大量采用 Radix/shadcn 结构、`cva` variant、Tailwind utility。
- 业务页面和复杂面板直接在 `packages/ui/src/*.tsx` 与子目录中实现。
- 图标：Lucide 与自定义/材质图标并存；第三方资源必须逐个确认许可证，不能默认全部可再分发。
- 重要前端依赖：`radix-ui`、`class-variance-authority`、`tailwindcss`、`motion`、`zustand`、`lexical`、`xterm`、`shiki`、`streamdown`、`react-resizable-panels`、`@tanstack/react-virtual`。
- Electron/浏览器强依赖包括 DOM 事件、CSS layout、Radix floating/focus 行为、Web 剪贴板、xterm、PDF/文档渲染、浏览器 iframe/webview 等；这些不能进行机械符号替换，必须经 IR 报告和原生适配层处理。

## Blood UI 已验证能力

已从 Blood 0.0.24 源码和 AstraCode 实机运行验证：

- 声明式 row/col/stack/scroll/tree 布局，固定/填充/包裹尺寸，padding/gap/radius/border/hover/pressed/focus。
- GPU 渲染、frost/glass/overlay/canvas、自绘矢量图形、图片纹理、图标渲染。
- `Style.transition`、`animate`、spring、fade/enter/exit track、canvas 时间驱动动画；AstraCode 已用这些实现弹窗缩放、toast、rolling labels、子 Agent 表情。
- 文本测量、单行 `TextField`、自定义多行 composer、键盘/焦点/IME 基础能力。
- 垂直 Scroll、VList；横向滚动和公开 programmatic scroll 仍有限。
- Linux、Windows、macOS host；Linux X11/wgpu 是当前主要验证环境。
- 自定义 canvas 可以承担复杂图形/局部绘制；不能直接执行 DOM/CSS/React。

## AstraCode 边界

必须保留：

- Blood Agent Core、provider/BYOK、会话、工具、权限、hooks、MCP、skills、automations、worktree、Git、终端/PTY。
- CLI 与 TUI 独立入口。
- 三平台原生构建与安装包。

可以替换：

- `desktop/main.blood` 中手工近似 ZCode 的视觉实现。

需要新增：

- 可重复执行的 ZCode UI port 工具链。
- 自动生成代码与手工适配层的明确边界。
- 视觉基线/差异报告和性能对比。

## 当前转换架构

```text
ZCode styles.css/TSX
  → tokens extractor / TypeScript AST parser
  → serializable IR + unsupported-feature report
  → Tailwind utility mapper
  → Blood code generator
  → desktop/zcode_*_generated.blood
  → hand-written adapter in desktop/main.blood
  → AstraCode Core real state/events
```

已实现的第一阶段闭环：

1. `tools/zcode-ui-port/src/cssTokens.mjs` 从 ZCode `styles.css` 提取 `@theme`、`.dark`、`.theme-zai-light`、`.theme-zai-dark`，解析 `var()`、hex、rgb/rgba、`color-mix(in srgb/oklab)`、Tailwind v4 `oklch()` 和内置 Tailwind 色板引用。
2. `tools/zcode-ui-port/src/bloodgen.mjs` 生成 `desktop/zcode_tokens_generated.blood`，包含 light/dark/default/Zai 四套语义 token。
3. `tools/zcode-ui-port/src/tsxAst.mjs` 使用 TypeScript compiler API 解析 TSX，不使用字符串替换处理 JSX；提取组件树、props、事件、cva variant、静态 className、动态表达式和位置。
4. `tools/zcode-ui-port/src/tailwind.mjs` 转换第一批 Tailwind utility：尺寸、spacing、flex、grid、对齐、圆角、边框、颜色 token、字号 token、字重、overflow、状态 variant、transition 基础。
5. `tools/zcode-ui-port/src/componentBloodgen.mjs` 将 `buttonVariants` cva 生成 `desktop/zcode_button_generated.blood`。
6. `desktop/main.blood` 的手工适配层已经改用生成的 ZCode token 和 button spec；这不是静态截图或假组件，按钮仍连接真实消息和业务逻辑。
7. `npm test` 已有 token、Tailwind、AST、button codegen 单元测试；`blood check desktop` 验证生成 Blood 可编译。

## 兼容矩阵（第一批）

| ZCode 特性 | 当前状态 | 说明 |
|---|---:|---|
| Zai light/dark semantic color tokens | 已转换 | 包括精确 hex/rgba/color-mix 结果 |
| UI font size tokens | 已转换 | 以 14px 基准展开 calc |
| cva variant 提取 | 已转换 | TypeScript AST，不是正则替换 |
| Button variant/size | 已生成并接入 | default/outline/secondary/ghost/destructive/warning/link；size default/xs/sm/lg/icon* |
| JSX component tree IR | 已生成 | 动态表达式保留原文并报告 |
| Tailwind spacing/flex/radius/colors | 部分转换 | 第一批规则已测 |
| Radix focus/roving/floating 行为 | 未转换 | 需要 Blood 原生语义适配 |
| Motion/motion package | 未自动转换 | 目前手工映射到 Blood motion |
| Lexical composer | 未转换 | 需要复杂原生编辑器适配 |
| xterm | 不转换 | AstraCode 保留 Blood `ui.terminal`/PTY |
| virtualizer | 未转换 | Blood VList/Scroll 适配 |
| PDF/docx/xlsx/mermaid | 未转换 | 后续按功能必要性适配 |
| SVG/图标资产 | 部分已手工 vendored | 批量移植前需许可证矩阵 |

## 不支持特性报告原则

任何无法转换的 JSX 表达式、Tailwind arbitrary selector、Radix 行为、DOM API、Electron API 或资产都必须进入 `tools/zcode-ui-port/reports/*.json`，并包含源码位置、原因、当前处理方式和影响。禁止静默丢弃。

## 后续实施路线

1. 扩大 token/utility 覆盖率：阴影、grid、position/inset、transform、animation keyframes、focus/disabled/data-state。
2. 把 switch、badge、input、dialog、popover、tabs、scroll-area、tooltip 等基础组件纳入生成器。
3. 建立组件级 visual fixture：同一静态数据同时生成 ZCode 参考截图和 Blood 截图。
4. 转换主窗口 shell、左侧导航、会话列表、聊天消息、composer、设置导航；优先生成纯布局，再由适配层接真实状态。
5. 建立 SSIM/边界/颜色/文本位置对比，不允许只靠全图像素通过率。
6. 记录移植前后启动、内存、流式渲染、滚动、大文件树和大型 diff 性能。
7. 逐页替换旧手工近似 UI；在达到高保真基线前不删除回滚路径。


## 2026-12-30 当前移植状态补充

审计后移植链路已持续扩展，不再停留在 token/Button 第一阶段。当前已经通过同一套 AST/Tailwind/IR/Blood 生成管线接入真实桌面端的主要面包括：设置框架、草稿工作区、composer、Provider/Model 设置、Memory、Personalization、用户消息与折叠、tooltip/control hint、执行/读取/diff/reasoning/web/skill/fallback/MCP/Agent/task/switch-mode/edit 工具卡片、权限确认及工具预览，以及 Workspace File Search 设置页。每项必须保留独立 evidence 目录；视觉对齐声明必须附带真实 ZCode DOM/截图与 Blood 实机截图的数值测量。

Workspace File Search 当前状态：核心 `.astracodeignore` 模板、同步、恢复默认、0600 原子写入、真实扫描过滤、设置页编辑/保存和 Linux reveal 已实机验证；ZCode 参考与 Blood 实机视觉测量 15/15 通过。上游 ZCode 当前把该设置入口列在 `HIDDEN_SETTINGS_SECTIONS` 中；Astracode 有意暴露该本地设置入口，差异已记录在生成报告而不是隐瞒。

Commands 插件命令分组当前状态：`pluginManagedResourceGroups.ts`、`CommandsSection.tsx` 与共享 canonical plugin display-name 源码均由 TypeScript AST 分析；本地/插件命令分离、插件名搜索字段、插件分组排序、分组 section 渲染和 AWS/MCP/ZCode 缩写规则进入 `commands-report.json`，缩写表直接生成到 `zcode_commands_generated.blood`。核心插件扫描现在保留真实插件名和 scope，桌面端按上游无 marketplace listing 的 Terminal fallback 渲染只读插件行。真实 ZCode desktop DOM/截图与 Blood X11 实机截图测量 32/32 通过（27 项完全相等，最大差 1 物理像素）；只读点击、插件名搜索、用户/插件 prompt 正文搜索和超高分组原生滚动均有实机证据。命令正文现在作为真实命令元数据参与搜索，但普通 skill 正文仍按需读取，不进入索引。marketplace avatar/listing 元数据和逐插件 enabled 投影仍未实现，已在同一报告显式记录。

Behavior and tools 当前状态：`settingsPageHelpers.tsx`、`SettingsRow/SettingsGroupCard`、`input` lg variant 与 locale copy 已进入 AST/Tailwind 生成管线，生成 `zcode_behavior_settings_generated.blood` 和 `behavior-settings-report.json`。真实回复语言、固定 15000000 token budget reminder、message-stream reasoning/todo 过滤已接入核心和桌面配置；Enter/blur 提交、Escape 还原、trim/长度校验和开关持久化均有 Linux X11 实机证据。当前视觉验证为 84/84 通过；token 行 27/24/24px pitch、第一卡片 x351..1182/宽832、输入边缘 x886/x1165、开关 x1134..1165 与 Browser 参考一致。未具备真实 runtime 能力的上游行仍省略并记录在 adapterBoundaries，不渲染 no-op 控件；主动会话 sticky 语义、provider-neutral reminder attachment、完整 token reanchor/compaction 算法和完整 turn-item reasoning 模型仍是显式边界。

Subagents 当前状态：`SubagentsSection.tsx`、ZCode select/input/button/textarea primitives、canonical agent markdown/frontmatter、tool/color/order/validation 语义和 workflow-agent-face 几何均由 TypeScript AST/Tailwind 提取进入 `subagentsBloodgen.mjs`，生成 `zcode_subagents_generated.blood` 与 `subagents-report.json`。核心内置 subagents 与 canonical tool mapping、enabled state、model/effort 配置传递已接入真实 spawn 路径。桌面端实现真实 user/workspace scope 切换、搜索、启停、创建/编辑/删除、模型/tools 选择、多行 system prompt 持久化和 canonical `v2/agents-state.json`。Linux 实机验证中行为探针 16/16 通过，真实 ZCode DOM/截图与 Blood X11 测量 122/122 通过（92 项完全相等，最大差 1 物理像素）。转换器额外生成 Linux fontconfig/system-ui 的 DejaVu Sans printable-ASCII 字宽表，用于复现浏览器分数像素文本宽度；这是明确的平台适配边界，不是跨平台排版解决方案。远程 scope/device、插件市场 artwork、structured provider/model override matrix、浏览器 textarea resize/scroll/caret、完整 line-clamp 和复杂文字 shaping 仍未实现，均已记录在报告。


MCP Servers 当前状态：`PluginsSection/McpSettingsSection/McpServerList/McpServerForm`、共享 settings primitives、locale copy、MCP config semantics、Lucide CircleIcon 矢量几何和 Tailwind v4 状态色已进入 AST/Tailwind 生成管线，生成 `zcode_mcp_settings_generated.blood` 与 `mcp-settings-report.json`。通用 button 转换器现在提取 `has-data-[icon=inline-start/end]` 图标感知 padding 与默认 SVG 尺寸，MCP New 按钮使用生成的 Linux fontconfig/system-ui 字宽表对齐 Chromium 分数像素宽度；Select lg trigger 的 `pl-3/pr-2/gap-1.5/rounded-lg`、14px chevron 和表单 placeholders 同样来自真实组件 AST/Tailwind，SelectValue 以像素裁剪复现 upstream overflow clipping 而不是 ellipsis。`cssTokens` 新增 Tailwind v4 OKLCH 解析，connected/connecting/error 状态色来自真实 upstream 条件类和 palette。核心配置支持 timeout、enabled、protocolVersion、isolation、streamableHttp alias、workspace `.mcp.json`（写入原子化）；HTTP/stdio initialize 支持显式 2026-07-28 pin 校验与 initialize-only auto modern-probe/legacy fallback (method failures never duplicate `tools/call`（real stdio fixture evidence）)。桌面端接入真实 user/workspace scope、搜索、列表、刷新状态/tool count、创建/编辑/删除、启停、timeout/env/headers、协议选择、form/JSON 模式。真实 Linux 行为验证 4/4；真实 ZCode-vs-Blood 列表测量 34/34（26 项完全相等，最大差 1 物理像素）。表单已实现的全部控件测量通过，包括两项 clipped-text tail pixel checks；后续 Share process row 与 workspace 共享进程池已补齐，表单测量 44/44、真实进程复用行为 5/5 通过；较早 31/34 记录仅为该补齐前状态。没有 `node_modules` 的干净 ZCode checkout 可通过 lockfile 校验的 pinned source-derived Lucide/Tailwind 资产生成字节一致的 MCP spec，CI 因此保持可重复。上游 OAuth、remote sync/device scopes、workspace trust flow、marketplace rows/artwork/status projection、SSE、import dialog/More menu、persistent process/session pooling、failure presentation/tool badges、confirmation dialog、完整 Radix collision/typeahead、multiline env/header textarea、完整 SDK negotiation/cache、persistent session reuse 仍未完成。`isolation` 目前只解析/持久化，无 operational effect，因此不渲染虚假开关；这是后续核心 runtime 工作。


Appearance 当前状态：`settingsCodePreview.tsx`、共享 settings primitives、select/input primitives、code preview defaults/font bounds、十种 Shiki 主题和 preview code token 颜色已进入 AST/Tailwind 生成管线，生成 `zcode_appearance_settings_generated.blood` 与 `appearance-settings-report.json`。桌面端接入真实 app theme、UI font size、light/dark code themes、line-number/wrap switches、code font size、明暗 preview cards 和持久化配置；字体输入实现 upstream Enter/blur commit、Escape reset、round/min/max clamp，session diff/file preview syntax colors、字号和行号开关连接真实代码显示。Linux 实机验证中静态 ZCode-vs-Blood 测量 37/37 通过（宽度、行距、surface/border/switch 像素和 Shiki ink 均严格；仅 fractional border raster 边允许 1 device pixel，验证脚本已说明），真实 X11 行为探针 19/19 通过。行为探针还验证了 upstream @pierre/diffs 的关键反直觉语义：code font size 改变字形宽度但不改变固定 20px line box/card height，放大内容按 viewport clipping 而不是 ellipsis；Blood 使用 measured native paint-text 复现该行为。代码 preview 的横向 overflow arrows/scrolling 交互、完整 Radix keyboard typeahead/collision/exit animation、Chromium bit-identical shadow/font/SVG antialiasing，以及 UI font size 对旧固定尺寸界面的全局覆盖仍未完成，均记录在报告而不是静默丢弃。
Terminal 当前状态：ZCode 没有独立 Terminal 设置页，真实 upstream 将 `settings.terminalProfile` 与 `settings.terminalFontFamily` 放在 General settings；转换器从 `GeneralSectionContent`、共享 `SettingsRow`、Input/Button primitives 和 locale copy 中经 AST/Tailwind 提取行、间距、192px 控制列、520×32px mono 输入框、dirty-only Save 与 dirty-only Enter 语义，生成 `zcode_terminal_settings_generated.blood` 与 `terminal-settings-report.json`。桌面端保留现有 Terminal 深链但组件几何按 upstream 行测量；真实配置新增 `terminal_font_family`，实现 upstream 逗号 fallback 栈的有序解析、Linux fontconfig regular/bold/italic/bold-italic 文件解析、VSCode/kitty/Alacritty 字体检测和 live terminal face rebinding，空白恢复继承。Linux 实机 ZCode-vs-Blood 静态测量 26/26 通过，真实 X11 行为 19/19 通过；行为证据使用真实 kitty Courier fixture，验证 Enter trim、Save click、comma fallback、profile switch、live font pixel diff 3286、空白继承恢复，并将 settled/fresh inherited rendering 精确对齐到 0 差异像素。fractional horizontal border raster 与 Chromium stroke snapping 的位级差异仍作为测量边界记录；Windows Terminal/macOS Terminal/iTerm profile detection、继承 font size/theme、完整 xterm typography/theme、shell selector 和独立 General 页面仍未迁移，未伪造。


Shortcuts 当前状态：`ShortcutSettingsSection/ShortcutBindingRow/ShortcutSearchBar`、共享 input/button/kbd/ControlShortcutBadge primitives、locale copy 与 `shortcutCommands.ts` 已由 TypeScript AST/Tailwind 提取进入 `shortcutSettingsBloodgen.mjs`，同时生成核心命令表和桌面几何 spec。核心实现 upstream normalize/canonical physical-equivalence、explicit empty-array unassigned、default yielding、reserved-key blacklist、conflict/steal/restore-default 语义，桌面端接入真实搜索、按键搜索、录制、冲突、Reset all 确认和动态快捷键分发；composerSend/composerInsertNewline 改绑会影响真实 composer 行为。Linux 实机验证中静态 ZCode-vs-Blood 测量 64/64、快捷键行为 44/44、composer 运行链路 5/5 通过。Blood 输入层没有 DOM capture-phase/window keydown，因此录制器使用 focused hidden native input-control overlay 加 scoped native key registrations；纯 Super/Win 组合、部分 shifted-text/IME 边缘和 modifier-only transitional preview 仍是显式适配边界。macOS 菜单 accelerator、浏览器式物理 KeyboardEvent.code，以及 voice/full side-pane/onboarding/interface-mode 等 Astracode 尚不存在能力的执行仍未伪造；history 已不再属于该缺口。

Desktop zoom 当前状态：ZCode `desktopZoom.ts` 与 `desktopCommandHandlers.ts` 的 zoom level -3..5、1.1 倍步进、reset 和持久化 `desktopZoomLevel` 语义已接入 Blood 原生 `ui_scale`，配置字段为 `desktop_zoom_level`；`zoomIn/zoomOut/resetZoom` 不再只是可编辑但无执行的 shortcut。真实 Linux X11 验证 14/14 通过：baseline boundary x269、Ctrl+= 后 x296、真实进程重启后仍 x296、Ctrl+- 到 -1 后 x245、Ctrl+0/最终 reset 均回 x269，并验证 ±边界 clamp 与配置持久化。Astracode 将用户缩放乘以原生高 DPI baseline；Blood Linux host 当前把 ui_scale clamp 到 0.75..1.60，因此 level5 的最后约 0.7% 视觉缩放受宿主上限限制，这些差异记录在 `evidence/zcode-desktop-zoom/validation.txt`。

Task navigation 当前状态：ZCode `taskNavigationHistory.ts` 的浏览器式 entries+cursor 语义已接入 Astracode 真实会话/工作区切换，`navigateBack/navigateForward` 默认 Ctrl+[/Ctrl+] 不再只是可编辑但无执行的 shortcut。实现相邻去重、分叉截断 forward entries、50 条上限、跨 workspace 回放、删除任务时按 workspace+session 身份移除条目并调整 cursor；空草稿不作为历史条目，草稿首次 materialize 后进入历史。真实 Linux X11 验证 22/22 通过，覆盖 end no-op、分叉截断、相邻去重、跨 workspace 往返和删除后跳过。Automations/plugin-store entries、remote identity、unread cleanup、model restart blocking、draft-worktree restoration 与 async stale protection 仍是显式边界，详见 `evidence/zcode-navigation-shortcuts/validation.txt`。

Side-pane full view 当前状态：`useSidePaneFullView`、`taskSidePaneMemory`、`model.ts`、`ConversationHost`、`SessionPane`、`ChatPromptEditor` 与 WorkspaceFileTree 的关键几何/状态语义已进入 `sidePaneFullViewBloodgen.mjs` AST/Tailwind 提取管线，生成 `zcode_side_pane_full_view_generated.blood` 与 `side-pane-full-view-report.json`。桌面端实现真实 Ctrl+Shift+F `toggleSidePaneFullView`：面板关闭时先打开再进入；side-pane surface 占满内容槽并绕过普通窄窗口自动收起；conversation surface 收起面板宽度并使用 conversation-first full-view tab strip；关闭面板清除当前 workspace+owner 记录；退出后恢复正常 520px 面板宽度。内存模型按 upstream workspace-key LRU 上限 50 实现，多个 conversation owner 共享同一 workspace 记录，草稿 owner 在首次 materialize 时被领养且仅内存保存。floating composer 已实现 collapsed/expanded/minimized/focus drawer、真实 transcript 复用、运行 spinner、拖拽跟随、4px 点击阈值、七点最近吸附、grip 菜单与 Open in full view；吸附位置按 upstream 语义是全局偏好，持久化到 Astracode config 的 `side_pane_floating_anchor`，不是 owner memory。浮动回答气泡、markdown-reduced 两行预览、关闭后不重复弹出、点击展开 transcript、新 blocking interaction 自动恢复 minimized composer、数字键权限应答，以及 `Working for {duration}` 整秒运行占位符也已接入真实运行路径；turn key 目前用 run-scoped key 近似 upstream ConversationTimeline identity，duration 用单调时钟采样近似 upstream exact workDurationMs。真实 Linux X11 验证 110/110 通过，另有 focused collision probe 9/9，覆盖 560×44/16px 精确几何、640px 展开高度、展开态 1px border inset、焦点输入、minimize/restore、left-center/bottom-right 拖拽吸附、退出重进 anchor 保留、菜单几何/键盘/点击切换、窄窗口绕过、answer bubble 生命周期、blocking restore/permission writes、running-duration advance/completion；pinned lucide-react v1.17.0 ES module 的 `__iconNode` 和 defaultAttributes 也由 AST 自动提取，header minus/chevron/grip、minimized message-circle、menu maximize 的实机 IoU/相似度达标；menu minus 因 pkg/ui 固定 48px bitmap 再缩到 16px 的 thin-stroke 渲染边界 strict IoU 仅 0.5，但相似度 0.957 且中心线精确，未隐藏；loader-circle 按源生 24px viewBox/radius9/SVG center-start-span arc（span 5.0265rad，约288°）/stroke2/1000ms spin 原生绘制且实测旋转；ISC license 保留在 `assets/icons/LUCIDE-LICENSE.txt`；证据在 `evidence/zcode-side-pane-full-view/validation.txt`。upstream `duration-150` 已从真实 TSX 提取并接入 Blood 原生几何运动，实机测量到 expand/collapse 和 drag-release snap 的中间帧；crossing-minimized 的 opacity 0 / scale 0.92 → opacity 1 / scale 1 keyframes 已从真实 TSX AST 提取，anchor transform origin 按 upstream `resolveFloatingTransformOrigin` 逻辑实现；CSS ease-out 的 cubic-bezier(0,0,0.2,1) 控制点也进入生成规格，Blood 按 wall-clock elapsed time 在真实 UI update frame 上求值；实机在 750ms 慢动作诊断下测量到底部右锚点 width 531→541→547→552→560、中心强度 33→36→38→40→43 的渐进序列，且最终布局几何 x704 精确。几何 size/position springs 在 crossing 中按 upstream 规则绕过；视觉探针不把 transform 造成的绘制边缘移动误报为布局插值。floating geometry exact browser cubic-bezier 已覆盖 expand/collapse、focus、composer 行数、viewport、permission、drag snap 与 answer-click expansion，并实现 CSS reversing shortening factor；真实 reversing trace 曲线误差 0.0。left/top/width/height 现在有独立 per-property transition state machines：混合 focus+viewport 中 x/w 重启而 y/h 继续原 150ms 状态机，混合 permission+viewport 中 x/w 以 121.0139ms 反向缩短而 y/h 独立执行完整 150ms retarget，per-property final error 均为 0.0。grip 菜单几何、border-box 行高、top/end placement、100ms entrance scale/fade/slide 由共享 ZCode dropdown 源码与 Tailwind/tw-animate-css 提取；entrance 和 exit 现在都是 wall-clock state machine，`data-closed:animate-out fade-out-0 zoom-out-95` 的 100ms opacity 1→0 / scale 1→0.95 / ease cubic-bezier 合约已实现并覆盖 Escape、outside dismissal 与 activation close 路径；Xvfb 软件渲染下用诊断 750ms 连续 30fps 捕获真实中间帧，生产时长仍为提取的 100ms；pointer-open 无高亮、Enter no-op、keyboard first highlight、Arrow wrap、Home/End、typeahead、Enter accept、outside non-modal dismissal 与 click-through 均由实机验证。菜单现在实现 Radix 式 native focus 迁移：pointer open 聚焦 menu content、键盘/指针高亮聚焦对应 item、Escape 关闭后在退出动画 unmount 完成时恢复 trigger focus并可 Space 重开；grip/menu/item 不绘制上游明确隐藏的多余 focus ring。outside pointerdown 在鼠标释放前同步开始 dismissal，实机 trace 直接验证 close-outside-pointerdown。Radix collision-aware positioning 已从 pinned `@radix-ui/react-popper` 提取 avoidCollisions=true、collisionPadding=0 和 shift-before-flip 顺序，并在 Blood 中实现 horizontal shift clamp、精确顶部贴合、top/bottom flip 与 best-fit constrained-viewport placement；真实浏览器 Radix fixture 记录 12 个参考场景，focused X11 probe 分别在 top-right/bottom-right 锚点验证 y98 flip 和 y732.5 no-flip/end alignment。ZCode focusout `relatedTarget` containment 也作为生成规格输入提取；由于 pkg/ui 尚不提供 DOM 式 relatedTarget 元数据，Blood 适配使用原生 focus event timestamp、1ms focus settling 与显式 grip/menu/drag inside-host ownership cancellation，focused X11 probe 6/6 验证 composer→grip/menu 不产生 hide/apply、菜单关闭恢复 grip focus、外部 focusout 在原生 blur 后 4.012ms 应用并进入正常 150ms hide geometry。仍未完成 exact DOM `event.relatedTarget`/focusin ordering 元数据、minimized invisible full-width composer layout、完整 Unicode typeahead、collision-boundary/scroll-area behavior、多 item scroll buttons、严格单实例 SessionPane/no-remount 架构和精确 ConversationTimeline status reporting；programmatic focus-outside menu dismissal 仍使用短 blur timer 近似，但 pointer outside dismissal 已是即时语义；这些在证据和生成报告中显式保留为适配边界，不作为已完成能力宣称。


Toast 当前状态：`packages/ui/src/components/ui/toast.tsx` 已由 `toastBloodgen.mjs` 通过 TypeScript AST、Tailwind v4 theme 和 pinned Lucide source 自动提取，生成 `zcode_toast_generated.blood` 与 `toast-report.json`；几何、宽度、padding、行高、stack inset/gap、default/update/source/progress 结构、Lucide 图标节点、200ms cubic-bezier、`shadow-lg` 第一层和 duration/update/dedupe 合约均来自源码而不是手工猜测。Blood 原生适配层实现 default/info/warning/success/update/source-server-update/progress、top-center/top-right/bottom-left/bottom-center、标题/正文、action click、manual close、auto duration、dedupe replace-before-append、arbitrary-field `updateToast` patch、duration restart/invalidation、progress indicator/loader spin、明暗主题和响应式 500px 宽度。生产路径仍连接真实 workspace copy/save/error toast；`ASTRACODE_TOAST_FIXTURE` 只用于 validation，不作为生产数据源。最终 Linux X11 实机探针 26/26 通过：info/warning/source/update/success/progress/default root geometry 与 pinned ZCode zai-light Chromium DOM 测量对齐；notice 文本 glyph bounds、browser-composited text/surface color 和 1px underline offset 达标；action 真实写入 X11 clipboard 并有 200ms animated exit；warning/success/info icon ink、source/update dot ring overflow、progress spin/42% width、patch 后 72% width 与 duration restart、default intrinsic width、500px responsive height 88、dark foreground、生产 default auto-expiry 和四个 simultaneous stacks 均通过；证据在 `evidence/zcode-toast/validation.txt`。报告当前 0 个硬 extraction failure、10 个显式 adapter boundary：真实 backdrop blur、多层/负 spread shadow 的位级一致、方向性 translate、reduced-motion transform override、anchorId/observer anchored stacks、action color-transition interpolation、长 action 多行 wrapping、完整 SVG path arc/cubic conversion、anchorId patch 字段和上游不存在的 swipe/drag 不伪造；这些未被静默丢弃。

Command Center 当前状态：`CommandCenterDialog.tsx`、`commandCenterSearchHistory.ts`、quickpick/command/dialog primitives、`HighlightedMatchText.tsx`、locale copy 与 `@theme` 字号已由 `commandCenterBloodgen.mjs` 通过 TypeScript AST/Tailwind 提取，生成 `zcode_command_center_generated.blood` 与 `command-center-report.json`。规格覆盖 512px dialog、border/padding/backdrop/top inset/max-height reserve、32px input、24px scope buttons、4px group padding、34.75px effective rows/headings、52px transcript-snippet rows、36px title-only conversation rows、timestamp/metadata/More-results/history chip/header 几何、结果上限和英文文案；不再是手工近似。Blood 适配层接入真实 workspace 文件扫描、真实 session transcript/snippets、Astracode 命令、搜索历史、带 accent inline box 的匹配高亮、材料文件图标、More results、鼠标/键盘 scope 和 Enter 激活，并修正 browser border-box 与 pkg/ui border layout 的 1px inset 差异。真实 Chromium DOM reference 与 Blood X11 实机测量最终 135/135 通过：dialog/input/scope/rows/highlight mark/history chip/More row 位置宽高全部落在明确 raster tolerance 内，多数 x/y/width 完全相等；history chip 真实恢复 scoped query，More click 真实展开五个 workspace 文件，Enter 真实打开目标 transcript；完整日志和五张 measured crop 在 `evidence/zcode-command-center/`。浏览器证据还纠正了两个真实差异：title-only conversation hit 不得伪造首条 transcript snippet；history header 有效高度由 24px action 决定为 32px 而不是 30.75px。报告保留 12 个显式 unsupported Tailwind 实例和 10 个 adapter boundary（flex-wrap intrinsic rows、浏览器/SVG 图标位级 artwork、非 pinned Linux font 环境下的 inline mark font metrics、真实 CSS 文本截断、cmdk IME/typeahead/scroll ownership、多层 shadow、packed indexing、Unicode locale lowercase、Radix modal/focus/animation，以及 Astracode 产品边界之外的 cloud/login/docs commands），未静默丢弃。Linux 已实机测量；Windows/macOS 仍只有编译/打包覆盖，不能宣称物理像素一致。

## 当前诚实边界

- 转换工具已经覆盖多类页面和复杂工具卡片，但仍不是完整 React 编译器。
- 许多页面已接入真实桌面端并有独立测量证据；尚未覆盖的页面、状态和平台不能以“已完整迁移”描述。
- 生成的 token 是 CSS 计算语义的原生 Blood 表达，不依赖浏览器。
- 复杂动态组件仍需适配层；适配层必须连接 AstraCode 真实状态，不能用 mock 数据冒充。

## 2026-12-29 进度补记

下列内容已经超越上文“第一阶段”表述，后续整理文档时应合并而不是删除：

- Switch、draft empty state、workspace shell、project sidebar、composer、missing-model banner、provider-settings split panel 都已经有独立 AST/CSS 提取生成器或生成 spec，并接入真实 Blood 桌面端。
- Provider settings 当前使用源码提取的 16px section gap、12px card radius、576px split min-height、224px navigation column、24/96px detail padding、28px group title 和 32px navigation row；`provider-settings-report.json` 记录 5 个显式适配边界。
- ZCode input/card-selected/input-border/input-focused/brand tokens 已纳入生成 token；设置表单输入已改用这些真实 token。
- Provider navigation 状态点连接真实配置解析：disabled 灰色、可解析凭据绿色、启用了但凭据不可解析 warning 色；不是静态装饰。
- Linux 实机验证发现“外层 settings Scroll 内嵌 detail Scroll”会让 detail 输入/按钮命中错误；当前有界表单先使用静态 detail column，并把恢复 ScrollArea/内在 min-height 扩展记录为显式转换边界。
- 仍未完成：dnd-kit provider 排序、vendor preset/coding-plan entries、完整 InlineEditableProviderCard/model table/auto-save/rename/API key visibility/connectivity probe、品牌 logo 资产迁移、CSS min-height 内容扩展语义。
