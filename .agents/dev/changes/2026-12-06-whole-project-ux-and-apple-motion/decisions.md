# 关键设计、交互与工程决策台账

> 本文记录 `2026-12-06-whole-project-ux-and-apple-motion` 的核心取舍。每条标明状态：**已定（Locked）** 来源于用户本次请求、根 `AGENTS.md`、`dev-huhu-mode` 或已核实的缺陷事实，实施阶段可直接执行；**原型确认（Prototype-Gated）** 需在 [01 原型校准与顾问评审](tasks/01-prototype-alignment-and-gemini-advisory.md) 中由 Gemini 顾问与用户通过可交互原型最终定版后再全面铺开。

---

## D01 — 单一全局 Toast 宿主与自适应深浅色（已定）
- **现状问题**：全仓并存 3 个 `<WorkbenchToaster>`（`SettingsModule`、`ReminderToasts`、`desktop/renderer/main.tsx`）且全部硬编码 `mode="light"`、在 `bottom-right` 互相叠压；`RichMarkdownEditor` 还挂了第 4 个 `<Toaster richColors>`；`Automations` 完全无 Toast；`Notes` 删除用永久静态 `<p>`。
- **决定**：
  1. 整个应用壳层（`AppShell` / 顶层 `WorkbenchApp`）只保留 **1 个** `<WorkbenchToaster>`，自动订阅 `appearanceController` 的解析明暗模式（`light`/`dark`），消除跨模块重叠与暗色白底刺眼问题。
  2. 移除 `RichMarkdownEditor` 内的独立 Sonner `<Toaster>`，编辑器反馈经回调桥接到 Huhu 统一反馈通道；`showWorkbenchFeedback` 支持 `action: { label: "撤销", onClick }` 标准 5 秒撤销语法。
  3. 同步修正 `vendor-overrides.css` 与 `overlays.css` 的冲突规则，去掉 Toast 上触发布局的 `height` 过渡与重复 `.toast` keyframe。
- **取舍**：放弃模块独立 `<Toaster id={scope}>` 多实例模式；仍允许业务通过统一 `feedback()` Hook 在页面卸载时清理自身发出的非跨页提示。

## D02 — 统一模态、抽屉与锚定浮层原语，删除未使用的双轨组件（已定）
- **现状问题**：`MotionDialog`、`MotionSurface`、`ActionButton`、`IconActionButton` 及 `[data-huhu-popover]` 全部为 0 使用的孤立代码；全仓所有 Popover/ContextMenu 均无动画，部分模块（Tasks 文件夹菜单、Automations 行菜单）甚至用全屏居中 `<Dialog>` 替代右键/更多菜单。
- **决定**：
  1. 按「未发布不做兼容」直接删除未使用的 `MotionDialog`、`MotionSurface`、`ActionButton`、`IconActionButton`，以原生 `<dialog>` 的 `Dialog` 与 `SlideDrawer` 作为唯一模态/抽屉原语。
  2. 统一增强 `Dialog`：补齐中断接续（读取当前计算 `opacity`/`transform` 而非硬编码从 0 开始）、将退场时长统一为 `MOTION_TOKENS.exit`（144ms，快于 180ms 入场），全仓消除条件卸载（`{open && <Dialog open />}`）改由 `open` 驱动 + `useRetainedValue` 保内容。
  3. 新增/收束共享 `AnchoredPopover` / `ContextMenu` 原语（优先原生 `[popover]` + CSS Anchor Positioning `position-area` / `position-try-fallbacks`，对不支持锚定定位的浏览器走项目已有定位回退），供 `TabStrip`、`Combobox`、`VaultMenu`、`DateFields`、`TaskFolderMenu`、`TaskQuickAdd` 目标选择、`NoteContextMenu`、`ArchivesViews`、`PlanDirectory` 行菜单、`Ledger` 行更多菜单统一使用，彻底废除「用居中 Modal 当 3 项操作菜单」的反模式。

## D03 — Apple 级物理动效曲线体系与 Token 扩展（原型确认）
- **现状问题**：当前只有两条传统 cubic-bezier（`--ease-out`、`--ease-in-out`），没有物理阻尼/弹簧曲线；`CrossfadeSwitch` 缩放模式从 `scale(0.055)` 起步失真，`peer` 模式用机械 `linear`。
- **决定**：
  1. 在 `packages/ui/src/styles/tokens.css` 与 `MOTION_TOKENS` 保留既有语义命名，新增经 Apple 交互物理学调校的 CSS `linear()` 阻尼曲线（Baseline Widely available since 2023-12，声明前保留 `cubic-bezier(...)` 安全回退）：
     - `--ease-spring-snappy`：微阻尼迅速落位（几乎无过冲，用于 Popover、按钮回弹、菜单、分段滑块、复选框勾号）
     - `--ease-spring-smooth`：临界阻尼平滑滑行（0 过冲，用于抽屉、主从推入、侧栏/面板展开、列表重排）
     - `--ease-spring-settle`：极轻微质感过冲（≤ 1.03，用于拖拽释放落位、勾选完成脉冲、收藏/状态徽标点亮）
     - `--ease-exit`：`cubic-bezier(0.32, 0, 0.67, 0)`（退场干脆利落，略快于入场 20%–25%）
  2. `CrossfadeSwitch`：`zoom` 模式起始缩放由 `0.055` 收敛为 `0.96`（配合触发点 `transform-origin` + `opacity: 0 → 1`），`peer` 模式改用 `--ease-out` + 微幅 4px 纵/横沉降或纯柔和透明度交叉，并支持中断时从当前计算透明度接续。
  3. 精确手感参数在 [01 原型校准](tasks/01-prototype-alignment-and-gemini-advisory.md) 中通过交互滑块实机比对定稿。

## D04 — 减少动态效果（Reduced Motion）精细化策略（已定）
- **现状问题**：`base.css:3–6` 使用 `:root[data-motion="reduced"] * { transition: none !important; animation: none !important; }`，导致：(a) 加载 Spinner 被完全冻僵；(b) `vendor-overrides.css` 里设计的 80ms 轻柔淡入淡出被强行扼杀；(c) `*` 不匹配 `::before`/`::after`/`::backdrop`；(d) `versioning.css:382` 重复核弹覆盖；(e) 多处模块只监听 `@media (prefers-reduced-motion: reduce)` 而忽略应用内 `data-motion="reduced"`。
- **决定**：
  1. 严格遵循 Modern Web Guidance `motion` 规范：停止一刀切 `transition: none !important; animation: none !important;`。
  2. 在减少动效模式下（同时兼容 `html[data-motion="reduced"]` 与 `@media (prefers-reduced-motion: reduce)`）：
     - **消除**所有空间位移、缩放、旋转弹跳、视差与装饰性循环动画；
     - **保留** 80ms（`--motion-reduced-fade`）轻柔透明度交叉与按钮/链接的 `color`/`background-color`/`border-color` 状态反馈；
     - **保留**真实加载进度指示（采用温和低频旋转或清晰进度条/脉动，绝不将 Spinner 冻死成静止缺口圆）。
  3. 删除 `versioning.css:382–389` 与 `homecli.css:680–687` 的局部覆盖/死代码，由共享层与 OK 映射层统一承接。

## D05 — 100% 合成层优先，清零布局重排动效（已定）
- **现状问题**：实测发现 5 处高风险重排/全子树重绘动效：`collapsible-header.css` 滚动驱动 `font-size`、`ChoiceSegmented` 动画 `width`、`toggle.css` 按下动画 `width`、`CollapsibleRow` WAAPI 动画 `height`、`MasterDetailPane` 动画 `filter: brightness`。
- **决定**：
  - `collapsible-header.css` 改用 `transform: scale()`（配合 `transform-origin: left center`）或双标题层 `opacity` 交叉；
  - `ChoiceSegmented` 指示条改用 `transform: translateX() scaleX()`，且首帧测量完成前禁用过渡（防止初始滑入）；
  - `toggle.css` 按下拉伸改用 `transform: scaleX()` + 精确 `transform-origin`，移除重复的 `.toggle span` 历史规则；
  - `MasterDetailPane` 主列表变暗改用轻量 `::after` 纯色遮罩层过渡 `opacity`（移除 `filter: brightness`）；
  - `CollapsibleRow` 在可控长度列表改用 CSS `grid-template-rows: 1fr → 0fr` / `interpolate-size` 或受控 FLIP，避免逐帧强读几何导致掉帧；
  - `MonitorSidebar` 柱条改用 `transform: scaleY()`（`transform-origin: bottom`），移除闲置态常驻 `will-change: transform`。

## D06 — 废除全局 `display: none` 隐藏说明的样式补丁，改为源头减噪（已定）
- **现状问题**：`core.css:1445` 强制隐藏所有 `.hu-page-head .hu-flex-fill > p` 和 `.hu-field-description`，`shell.css:3117` 强制隐藏 `.hu-focus-card > p` 等——导致表单必要约束和说明被误杀，同时 JSX 里留着大量废话文本。
- **决定**：移除这两个全局 `display: none` 黑名单补丁；按 UX 原则 P2 + P8 逐页清点 JSX，删掉所有空洞副标题和英文口号（如 `VISIBLE AND RECOVERABLE`、`ONE CAPABILITY, EVERYWHERE`），仅保留真正解释业务约束或格式要求的短句并让其清晰可读。

## D07 — 全仓去工程黑话与统一中文领域词表（原型确认）
- **现状问题**：用户界面大量出现 `Vault`、`Engine`、`HC`、`Space`、`worktree`、`L0`、`compile`、`墓碑`、`缓存代`、`同步游标`、`账本字典`、`原发生`、`停止接单`、原始 UUID、原始字节数等实现内部概念。
- **决定**：在 [design.md](design.md#二全仓文案与术语净化词典) 建立唯一权威的「工程词 → 用户中文词」替换词表；对于开发者确实偶尔需要排障的技术信息（如文件路径、`occurrenceId`、Message-ID、token 用量、文件编码），一律收进折叠的「技术详情」，绝不占据主阅读视线。涉及核心品牌词（如 `Vault` 是否统一为「工作区/资料库」还是在特定设置保留、`homecli` 标题中文名）在 [01 顾问评审](tasks/01-prototype-alignment-and-gemini-advisory.md) 中经 Gemini 顾问与用户拍板锁定。

## D08 — 可逆操作默认「立刻执行 + 5 秒撤销」，不可逆才弹确认（已定）
- **现状问题**：习惯删除、健康通知删除、外观恢复默认、收件箱归档、HomeCLI 删参数/环境变量均为 0 确认 0 撤销；而收件箱「撤销处理」、干净 Vault 切换却弹出阻塞模态框；SSH 关终端分屏与断开连接直接杀进程无提示。
- **决定**：建立统一的风险分级矩阵（详见 [design.md](design.md#四操作可逆性与防误碰分级矩阵)）：
  - **Tier 0（完全无损可逆）**：切换干净 Vault、收件箱撤销处理、展开/筛选 → 立刻执行，不弹确认。
  - **Tier 1（业务可逆）**：任务完成（含「评论并完成」）、收件箱归档/批量归档、习惯删除、自动化启停、设置恢复默认、删除单条环境变量/参数 → 立刻执行 + 5 秒带「撤销」按钮的 Toast，状态同步回滚。
  - **Tier 2（有中断/丢失风险）**：关闭有运行中进程的 SSH 分屏/断开连接、覆盖冲突文档、清空未保存草稿、停止公开访问 → 轻量精准确认框，写明受影响对象与后果，危险按钮与常用操作视觉隔离。
  - **Tier 3（永久不可逆）**：回收站拒收后的永久删除、撤销访问 Key、销毁插件数据、丢弃 Git 更改 → 强确认框，明确标出目标名称与不可恢复后果。

## D09 — 消除桌面 Vault 切换的全页 `window.location.reload()`（已定）
- **现状问题**：`VaultSwitchDialog` 和 `LaunchPage` 切换 Vault 时调用 `window.location.reload()`，导致整个 Electron 窗口白屏闪烁并丢弃所有外壳状态。
- **决定**：参照 `apps/web/src/main.tsx` 已验证的 React 状态切换模式，切换 Vault 时通过重设 Engine 客户端、清空 TanStack Query 缓存并以 `key={vaultId}` 重挂 `WorkbenchApp` 完成平滑过渡，彻底告别整页硬刷新。

## D10 — 壳层减噪：收束冗余常驻栏位与桌面窗口断点对齐（已定）
- **现状问题**：桌面 `BrowserWindow.minWidth = 800` 而 `SlideDrawer` 窄屏断点是 `< 820px`，导致 800–819px 桌面窗意外切入手机抽屉模式；Web 端假 Vault 下拉箭头误导点击；无侧栏页面仍显示灰置的侧栏开关按钮；顶栏/面包屑/底栏三处重复播报「引擎就绪 / Vault 就绪 / 版本号 / Vault 文件读写」。
- **决定**：
  1. 对齐断点策略：桌面最小宽与窄屏抽屉阈值保持一致（或在 `800px` 宽下默认不误触手机抽屉，窄屏断点统一调至 `width < 768px` 或将桌面最小宽同步至 `820px`，在 [01 原型校准](tasks/01-prototype-alignment-and-gemini-advisory.md) 核定）。
  2. Web 端移除不可点的 `<ChevronDown>`；无侧栏模块直接隐藏侧栏按钮；顶栏移除常驻版本号徽标（保留在设置 → 关于）；健康状态静默（仅在启动中/断开/异常时显现状态徽标与一键修复入口）；底栏移除静态废话「Vault 文件读写」。
  3. 笔记模块移除常驻 34px 模式说明条与常规 `UTF-8` 提示；`Wiki`/`记忆` 视图自动释放左侧笔记树空间。

## D11 — 手机 H5 与触屏手势一等公民体验（已定）
- **现状问题**：`apps/web/index.html` 缺少 `viewport-fit=cover`，全仓 0 条 `env(safe-area-inset-*)`，`core.css` 写死 `.hu-app { min-width: 360px; }` 导致 320px 手机横向溢出；`MasterDetailPane` 与 `SlideDrawer` 缺少跟手滑动返回/关闭手势；`Versioning` 窄屏下侧栏占半屏挤爆 diff。
- **决定**：
  1. `apps/web/index.html` 补齐 `viewport-fit=cover`，为顶栏、底栏、抽屉、对话框和 Toast 统一接入 `env(safe-area-inset-top/bottom/left/right)`。
  2. 移除 `.hu-app` 的 `min-width: 360px` 硬限制，确保 320px 视口无整页横向溢出；`Versioning` 窄屏接入 `MasterDetailPane`/`SlideDrawer`。
  3. 为 `MasterDetailPane`（`stack` 模式左边缘跟手右滑返回）与 `SlideDrawer`（跟手滑出关闭）补齐带速度阈值、边界阻尼与 `touch-action: pan-y` 保护的原生跟手交互；为 `SwipeActionRow` 补齐越过触发阈值时的图标放大/着色回馈。

## D12 — 高频业务模块的关键体验重构（已定）
- **Mail**：默认时间范围由 `"today"` 改为 `"all"`；新增账号按邮箱域名自动推断服务商并隐藏高级 IMAP/SMTP；进入验证步骤自动发起测试连接；邮件 AI 默认预选清洗后正文；持久化中断的恢复批次实现一键续跑。
- **Ledger**：统一筛选立即生效（搜索防抖 + 日期区间自动应用）；导入向导改为「先选文件 → 自动识别微信/支付宝/京东/通用格式与默认时区」；单币种自动带入金额筛选币种；行操作收敛为「编辑 + 更多菜单（含单条删除）」；ECharts 根据 `motionPolicy.reduced` 动态开启细腻过渡动画。
- **Notes**：点击「新建笔记」直接创建并聚焦标题，零弹窗阻断；修复源码模式 Undo/Redo；修复关联任务深链；精简「记忆」7 层子标签；`MoveDialog` 默认定位当前目录。
- **Tasks**：修复「评论并完成」走统一 5 秒撤销路径；前置/后续改为可搜索 `Combobox`；快速新建目录与详情日期改为就地锚定弹层；修复文件夹悬停抖动与列表完成退出折叠。
- **Inbox**：统一 inline 快速捕获主入口，去掉新建弹窗里冗余的手动「来源」选择；补齐转笔记/档案后的直达按钮；统一 3 种转换目标都使用 `CaptureBodyInput`。
- **Automations**：统一单一术语「计划 / 触发记录 / 运行结果」；补齐 Toast 与撤销；收敛 4 个新建按钮和 6 个筛选控件；新建提供智能「创建后立即启用」开关与行内校验提示；修复双滚动条。
- **Safe**：解锁框 `autoFocus` + `loading` + 真实 1 秒倒计时；保存后不清空搜索/筛选/目录闪白；全字段一键复制 + 30 秒剪贴板清除实时倒计时；URL 自动补全 `https://`；简化改密下拉。
- **SSH / HomeCLI / Versioning**：SSH 修复窄屏抽屉方向（`side="right"`）并给关分屏/断开加运行中进程保护；HomeCLI `LaunchMenu` 真正读取 `settings.defaultAgent`、理清工作区工具切换语义、恢复 `Segmented` 滑块；Versioning 补全「全部暂存/取消暂存」、计数徽标、异步 loading/toast、`FileHistory` 深链传 `file` 与窄屏响应式冲突页。

## D13 — 导航与数据加载的静默稳态策略（已定）
- **现状问题**：`CommandPalette` 每次按键清空旧结果导致「没有找到结果」频闪，且忽略 1 字中文搜索；`DataTable` 重拉时空白整张表；桌面/Web 启动加载页误用带「收件箱图标」的 `EmptyState`；多个模块加载显示裸 `<p>…</p>`。
- **决定**：`CommandPalette` 采用 stale-while-revalidate 保留旧结果并轻微降透明，放开单字中文搜索；`DataTable` 刷新保留旧数据 + 顶缘轻进度指示；启动加载与模块初次加载使用带温柔骨架微光（shimmer，减少动效下静态）的专用加载态。

## D14 — Gemini 顾问与独立 GPT 审查的制度化协作（已定）
- **决定**：严格落实用户要求的两类外部专家角色，写入 [guide.md](guide.md) 与 [tasks/01](tasks/01-prototype-alignment-and-gemini-advisory.md) / [tasks/12](tasks/12-integrated-verification-gpt-review-and-release.md)：
  - **Gemini 顾问**：作为方案、文案、交互顾问，参与「01 方案与原型定稿」及「高复杂度切片（Shell/Notes/Automations/Mail/Ledger）交互复核」，针对八项原则、中文文案自然度、动效物理隐喻给出独立评审并沉淀到 `decisions.md`。
  - **独立 GPT 审查**：全部实现并经亲手走查与性能取证后，由独立上下文的 Codex `gpt-6.2-sol`（`high`）执行 `dev-review` 两轴只读审查（不预设结论，提供精确 diff、规格、正常播放帧与性能轨迹），所有实质问题闭环后复核最终提交。

## D15 — 本机资源上限与分批实施纪律（已定）
- 严格遵循根 `AGENTS.md` 与 [environment.md](../../context/environment.md)：主检出 + 最多 3 个额外 worktree、最多 7 个存活 Agent CLI 会话、同机一次只跑 1 项重负载（`MemAvailable` ≥ 12 GiB 开工 / ≥ 20 GiB 跑构建与 E2E），实施者只跑单个受影响单测文件，E2E 与全量视觉/性能验收由 Lead 在整合阶段串行完成并彻底回收 worktree 与进程。

## D16 — 合并上线与三平台交付边界（已定）
- 遵循 `dev-huhu-mode`：即使本机开发与实机走查聚焦 Linux（桌面 AppImage + 独立 Web/H5 浏览器仿真），最终合并至 `main` 与发布上线时仍须通过 CI 产出并校验 **Windows x64、macOS Apple Silicon、Linux x64** 三个平台的完整安装包与 Linux Standalone Web 制品；不以本机验证范围缩窄交付范围。

## D17 — 原型边界锁定：方向与动效校准原型，保留全部既有功能与页面骨架（已定）
- **来源**：用户 2026-12-07 明确确认。
- **决定**：
  1. 本 Change 的离线原型（`prototype/index.html`，SHA-256 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`）定位为**「方向与动效校准原型」**，仅约束：**Apple 物理动效语言与手感、共享基础原语（唯一自适应 Toast + 5s 撤销 / `Dialog` / `AnchoredPopover` / `ContextMenu` / `SlideDrawer` & `MasterDetailPane` 手势）、壳层减噪与 320px/安全区、以及各模块在既有页面上落地的局部痛点交互修复与文案净化**。
  2. **100% 保留现有全部模块功能与页面骨架**：生产架构中已有的所有模块独立入口、整体页面骨架及完整功能点（含 HomeCLI 多机/空间/终端分屏/文件/变更/历史/`#28` 启动环境、SSH 主机树/跳板/SFTP/传输/隧道/监控、知识库笔记/档案/PDF/OK 编辑器/Wiki/记忆，以及 `#21/#24/#25/#27` 四套已确认原型结构）必须完整保留，**严禁以 UX 原型演示浓缩或演示合并 Tab（如 `ops-suite`、`mail-ledger`）为由删减任何现有功能或合并独立模块**。

## D18 — 零兼容与结构性重构铁律：代码是最新的证据，拒绝补丁堆叠，架构不良即重建（已定）
- **来源**：用户 2026-12-07 明确强调与授权（深化根 `AGENTS.md`「未发布阶段：不做任何兼容」）。
- **决定**：
  1. **无需任何兼容性**：不写旧格式读取器、迁移器、兼容别名、双轨过渡组件、保留旧版开关或“留着以防万一”的分支；所有被替换的代码、样式、组件、配置与测试在**同一提交内彻底删除**。
  2. **代码是最新的证据，允许并要求全面重构重建**：实施的目标不仅是表面功能通过，更要保持全仓**代码结构、架构边界、设计模式与实现的最新与最优状态**。
  3. **拒绝在错误架构或糟糕设计模式上打补丁**：严禁为了图省事继续叠加层层覆盖样式、条件特判或补丁式包装导致代码膨胀。一旦发现底层组件抽象、状态所有权、交互数据流或 CSS 分层设计本身存在结构性问题（如多处孤立双轨控件、重复 Toaster、全局 `display: none` 黑名单、失控的嵌套条件弹窗或死样式），**必须果断重构甚至整体重建该模块/原语的实现，使代码本身成为干净、最新的单一事实证据**。
  4. **与 D17 的协同**：保留用户的完整**业务功能与页面能力**（D17），但对支撑这些功能的**内部代码结构、架构与设计模式**彻底去冗重建、绝不留残旧包袱（D18）。
