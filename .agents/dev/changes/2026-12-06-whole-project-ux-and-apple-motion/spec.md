# 规格说明：全仓用户体验深修与 Apple 级状态变化动效体系

## 问题
Huhu 已具备桌面与独立 Web/H5 双宿主及 10 大完整业务模块，但当前实现（`main@b2b1352b`）在两方面显著拖累日常使用体验：
1. **系统复杂度外泄给用户**：多处系统本可自动判断的默认值仍留给用户手填（如邮件默认只看「今天」且不按域名识别服务商、HomeCLI 忽略默认智能体、账本半自动筛选与先选来源再选文件）；壳层与笔记区存在冗余常驻栏位、假下拉箭头与全局 `display: none` 吞掉表单说明；七处工作台反馈宿主挂载加一处编辑器反馈宿主 + 无反馈异步操作与倒挂的破坏性确认；大量内部工程黑话与原始 UUID 暴露给用户。
2. **状态变化动效割裂、重排且缺手机手感**：共享动效体系缺少物理阻尼曲线与退场节奏；所有 Popover/ContextMenu 均为 0ms 闪现；30+ 处条件挂载 `<Dialog open>` 丧失退场动画；`Dialog`/`CrossfadeSwitch` 不可平滑打断；`base.css` 减少动效规则冻死加载旋转并扼杀 80ms 淡变；5 处动效触发逐帧重排或整树 `filter` 重绘；10 大插件几乎零状态过渡；Web/H5 缺少 `safe-area-inset`、320px 适配与跟手边滑返回。

## 目标体验
用户无论在桌面宽屏、窄窗还是手机 H5、深色或浅色、常规或减少动态效果下使用 Huhu：
- **复杂全由系统兜底**：默认即合理、一步直达高频操作、无效控件不出现、跨模块交互和文案浑然一体；每次操作立刻有回应、可逆动作 5 秒可收回、危险操作清晰保护且绝不无故打断当前草稿/焦点/筛选。
- **Apple 级细腻丝滑的状态解释**：界面上大到模块切换与主从推入，小到按钮按压、菜单展开、复选框勾号、图标替换、列表折叠与数值更新，全都沿用同一套克制、轻快、可打断、零重排的物理动效语言，在 1,000 条真实数据下依然稳定满帧，并细腻尊重系统的「减少动态效果」。

## 来源与约束

普通按钮、选中、折叠、忙碌及反馈的造型和动效由 `@huhu/ui` 的公开控件承担。业务传动作、状态、文案与焦点目标，插件 CSS 只部署 Q01 允许的自有容器布局。ECharts、OK、终端等具名区域再经 Q02 的适配器接主题、输入与减动策略。[核心 UI 契约](../2026-12-07-core-ui-plugin-contract/spec.md)

- **需求原文**：[source/request.md](source/request.md)（2026-12-06）
- **审计证据**：[research.md](research.md)（基于 `main@b2b1352b` 全仓只读源码审计）
- **设计规范与文案词典**：[design.md](design.md)
- **决策台账**：[decisions.md](decisions.md)（D01–D18）
- **复用与现代 Web 策略**：[reuse.md](reuse.md)（已核对 12 篇 Modern Web Guidance 指南；Electron 44.9.1 / Chromium 152 + 独立 Web Baseline Widely available 与显式回退）
- **仓库与用户锁定硬约束**：
  - **原型边界（D17，2026-12-07 锁定）**：本 Change 原型（`59901219851b`）为**「方向与动效校准原型」**——100% 保留现有全部功能与页面骨架（及 `#21/#24/#25/#27` 已确认原型、`#28` 规格功能），UX 原型仅约束动效语言、共享原语、壳层减噪与局部痛点交互，**严禁以原型演示浓缩或演示合并 Tab 为由删减任何现有模块功能或入口**。
  - **零兼容与结构性重构铁律（D18，2026-12-07 强调）**：未发布阶段无需任何兼容性，允许并要求对存在缺陷的代码结构、架构边界与设计模式进行全面重构重建；**代码是最新的证据**，严禁保留冗余、残旧、无用的兼容代码或双轨实现导致代码膨胀，更不允许在设计模式/架构本身存在问题的情况下继续打补丁修补——发现结构性缺陷必须果断重建重构，并在同一提交彻底删除旧实现、旧样式与旧测试（深化 `AGENTS.md`）。
  - 严守本机资源上限（主检出 + ≤3 额外 worktree，≤7 存活 CLI 会话，同机 1 项重负载，`MemAvailable` ≥12/20 GiB，见 `.agents/dev/context/environment.md`）。
  - 必须走完：**复用已签原型 → 分片实施 → 亲手全路径走查与性能实测 → 独立 GPT（`gpt-6.2-sol high`）两轴审查闭环 → 合并至 `main` 与三平台 CI 产物验证**。

---

## 场景与行为契约

### S01 — 统一物理动效引擎、精细化减少动效与零重排基础
- **条件**：任意桌面或 Web/H5 页面，在 `no-preference` 或 `reduce`（系统偏好或应用内 `data-motion="reduced"`，含播放途中动态切换）下。
- **行为**：触发按钮按压、开关拨动、分段切换、列表行移除、头图滚动收束、主从推入或加载指示。
- **结果**：
  1. `tokens.css` 与 `MOTION_TOKENS` 暴露统一的物理弹簧曲线（`linear()` + `cubic-bezier` 回退）与 `instant/fast/exit/enter/peer/move/settle/reducedFade` 语义时长，所有重复旋转 keyframes（`spin`/`execution-spin`/`hu-mail-refresh-spin`）收敛为唯一 `hu-spin`，消除全仓散落硬编码时长/曲线。
  2. 减少动效开启时（同步覆盖 `html[data-motion="reduced"]`、`@media (prefers-reduced-motion: reduce)` 及 `::before`/`::after`/`::backdrop` 伪元素）：取消空间位移、缩放、弹跳与装饰性循环，**保留** 80ms 轻柔透明度交叉、按钮/链接色值反馈与可辨认的加载状态（Spinner 绝不冻死为静止缺口圆）。播放途中切换偏好时，在途动画立刻落到合法终态。
  3. 清除全部 5+ 处布局重排/高代价重绘动效：`collapsible-header.css` 不再动画 `font-size`；`ChoiceSegmented` 改用 `translateX() scaleX()` 且首帧静默不误滑；`toggle.css` 改 `scaleX()`；`MasterDetailPane` 改轻量 `::after` 遮罩层 `opacity`（废除 `filter: brightness`）；`MonitorSidebar` 柱条改 `scaleY()`；`swipe-categories.css` 闲置态不再常驻 `will-change`。
- **体验依据**：需经 [tasks/01](tasks/01-prototype-alignment-and-gemini-advisory.md) 交互原型曲线实验室确认后锁定精确 `linear()` 参数。

### S02 — 唯一自适应 Toast、可打断模态与锚定浮层原语
- **条件**：用户在任意模块触发提示、打开/快速连点关闭对话框、展开下拉菜单/右键菜单/日期选择/搜索下拉或复制文本。
- **行为**：触发对应浮层或反馈动作，并在动画进行到 30%–70% 时快速再次触发反转操作。
- **结果**：
  1. 全应用仅存在 **1 个**顶层 `WorkbenchToaster`，实时跟随 `AppearanceController` 切换浅色/深色主题且自动避让底部安全区，无多实例叠压；编辑器内独立 `<Toaster>` 删除并接入统一反馈通道；移除 `.toast` 与 `vendor-overrides.css` 的冲突规则和 `height` 动画。
  2. 删除孤立的 `MotionDialog`、`MotionSurface`、`ActionButton`、`IconActionButton`。`Dialog` 退场统一为 `MOTION_TOKENS.exit`（140ms）且中断时采样当前计算 `opacity`/`transform` 平滑接续；全仓消除 `{open && <Dialog open />}` 条件卸载，退场期间经 `useRetainedValue` 保持内容不闪空。
  3. 新增/收束 `AnchoredPopover` / `ContextMenu`：从触发器接触角展开并随边缘翻转自动调整 `transform-origin`（Chromium 原生 `[popover]` + `position-area` / `@starting-style`，不支持环境自动降级定位与 `data-closing` 退场）；覆盖 `TabStrip`、`Combobox`、`VaultMenu`、`DateFields` 及所有业务行/文件夹上下文菜单。
  4. `CrossfadeSwitch` `zoom` 收敛至 `scale(0.96 → 1)`，`peer` 改 `--ease-out` 并支持中断承接当前透明度；`CopyFeedbackButton` 实现固定槽位内 `Copy ↔ Check` 微缩放交替；`StepFlow` 跨步高度平滑衔接。

### S03 — 壳层减噪、无闪切 Vault、搜索稳态与手机 H5 一等体验
- **条件**：桌面宽屏（1280px+）、窄窗（800–820px）、手机 H5（320px/390px）与登录/启动流。
- **行为**：浏览顶栏/侧栏/首页、快速捕获、切换 Vault、使用 `Mod+K` 搜索、打开通知抽屉或手机端操作主从视图与抽屉。
- **结果**：
  1. 移除 `core.css:1445` 与 `shell.css:3117` 一刀切 `display: none` 补丁，改为源头精简 JSX 无用副标题并正常展现有效字段说明；Web 端标题栏移除不可点的 Vault 下拉箭头；无侧栏页面隐藏侧栏开关；移除顶栏常驻版本徽标与底栏静态「Vault 文件读写」；健康状态仅在异常/启动中显现。
  2. 切换干净且无备份门禁的 Vault 时零弹窗直接切换，且改由 React 状态与查询缓存切换取代 `window.location.reload()`；`LaunchPage` 修复错误横幅关闭图标（`X`），新建/示例支持在非空父目录自动建子目录。
  3. `QuickCapture` 按 Esc/取消保留草稿、提交期间传 `busy={true}` 与 `loading={true}`、成功后弹「已收集到收件箱」+ 跳转/撤销 Toast；`CommandPalette` 保留旧结果防频闪、支持 1 字中文搜索并补齐关闭/下拉动效；`NotificationBell` 与健康通知统一文案与 Vault 时区并隐藏/禁用 0 项无效动作。
  4. 首页欢迎卡可关闭且不与主按钮冲突，布局备份/恢复移入编辑态；习惯删除与焦点重置补撤销/保护。
  5. Web/H5 接入 `viewport-fit=cover` 与全套 `env(safe-area-inset-*)`，移除 `.hu-app { min-width: 360px }` 支持 320px 零横向溢出；统一桌面 `minWidth` 与窄屏抽屉断点；`MasterDetailPane`（stack 左缘右滑返回）与 `SlideDrawer`（跟手滑出关闭）补齐触屏手势；`WebLogin` 自动聚焦、内联眼睛切换、失败保留输入、倒计时 `tabular-nums`。

### S04 — 系统设置、插件中心、健康中心与能力网关一致性
- **条件**：用户访问设置各子页、插件中心、健康中心或能力网关。
- **行为**：切换外观/密度/滑块/主题、配置网页远程访问、导出数据包、启停插件或执行健康恢复。
- **结果**：
  1. `AppearancePage` 密度换用 `Segmented`、恢复默认补撤销；`RangeField` 与 `ThemeToggle` 乐观更新 + 防抖落盘 + 失败回滚与错误提示；`ShortcutsPage` 在 Web macOS 正确显示 `⌘`。
  2. `HostAccessPage` 换用 `ChoiceSwitch`/`SearchBox`/`Select`，关闭访问时折叠 IP/端口/Origin，为 MCP 地址补 `CopyFeedbackButton`，替换全部内部术语。
  3. `StoragePage` 一键「导出数据包」直唤保存框并启动导出；`PluginCenterModule` 清除工程黑话、补齐 `useRetainedValue` 与 Toast/撤销；`HealthModule` 补齐所有 `.catch()` 报错、加载态与巡检呼吸态；`GatewayModule` 折叠开发者 JSON 测试台并统一 Dialog/Button 变体。

### S05 — 任务（Tasks）流畅闭环与零抖动列表
- **条件**：用户在任务列表、看板/日历/依赖图、侧栏目录与详情面板操作。
- **行为**：快速新建并改目录、勾选/评论并完成任务、展开子链/分组、悬停目录项、添加前后置依赖、修改截止日期。
- **结果**：
  1. 「发表评论并关闭完成」统一走 5 秒撤销窗，空评论禁用提交；完成 5 秒后离场通过 `CollapsibleRow` 平滑收拢而非突兀跳行。
  2. 添加前置/后续改用可搜索分组 `Combobox`；快速新建改目录与详情改日期改为就地 `AnchoredPopover`；文件夹 `...`/右键改用定位 `ContextMenu` 而非居中 Modal。
  3. 修复 `TasksNav` 悬停改 `inline-size` 导致的整行抖动；统一文件夹/分类命名、格式化 `EarlyTaskCompletionDialog` 等待原因与动态「全选/全不选」；补齐复选框弹簧勾选、单 Chevron 旋转、子链平滑展开、宽屏详情柔现、骨架微光与全 Dialog 退场。

### S06 — 笔记、档案、知识库/Wiki/记忆与编辑器（Notes & Editor）
- **条件**：用户在笔记编辑、文件树、检查器、Wiki、记忆面板与查看器工作。
- **行为**：新建笔记、切换编辑模式/视图/标签页、使用 `@` 引用、打开检查器或操作删除/移动。
- **结果**：
  1. 点「新建笔记」直接创建无标题笔记并聚焦输入；删除常驻 `.notes-editor-mode-hint` 与冗余 `UTF-8`；删除 `RichMarkdownEditor` 独立 `<Toaster>` 与底部静态 `deletionNotice`，统一接入全壳层 `WorkbenchToaster`。
  2. 彻底清除 `L0`/`compile`/`_index`/`墓碑`/`删除代次`/`occurrenceId` 等工程术语；切至 Wiki/记忆释放左侧笔记树空间并收敛记忆 7 层子标签；检查器移除空壳「历史」Tab 改为头部直达链接，修复关联任务深链与源码模式 Undo/Redo；`MoveDialog` 默认当前目录并换用 `<Select>`；`NoteContextMenu` 与档案菜单接入自动翻转与键盘导航的 `ContextMenu`。
  3. `NoteInspector` 补齐平滑滑入/滑出且避免宽屏第一帧重排；顶视图/子页接入 `CrossfadeSwitch` 保留滚动与状态；补齐 `@` 弹窗、保存状态点、档案折角、所有 Dialog 退场及 OK 子树与 `data-motion="reduced"` 同步。

### S07 — 收件箱（Inbox）无阻收集与对称反馈
- **条件**：用户在收件箱浏览、收集、筛选、转换、归档或撤销条目。
- **行为**：快速收集、单项/批量归档、撤销处理、转为任务/笔记/档案。
- **结果**：
  1. 归档与批量归档立刻执行并弹 5 秒撤销 Toast（补 `busy` 防连点与单次精准失效）；「撤销处理」改为一步执行 + 撤销提示（取消冗余弹窗）。
  2. 全处应用 `sourceLabel()`（含筛选弹窗与首页卡片），已转换结果展示目标标题，并补齐「打开原笔记」「打开原档案」直达按钮。
  3. 收敛双新建入口，移除手动「来源」选择；3 种转换目标统一使用 `CaptureBodyInput`；补齐待处理 `<details>`、行悬停/选中、批量条、转换完成微庆祝与剩余 4 个 Dialog 退场动效。

### S08 — 自动化（Automations）术语统一与反馈闭环
- **条件**：用户在自动化模块创建、筛选、启停、立即运行或查看触发与运行记录。
- **行为**：新建计划、切换标签页、行菜单操作、查看详情或遇到草稿冲突。
- **结果**：
  1. 全模块统一术语「计划 / 触发记录 / 运行结果」，清除「规则/自动化/原发生/受理检查结束/原始 ID/裸 JSON 冲突」；接入全壳层 `WorkbenchToaster` 为增删改启停与立即运行提供 Toast 与撤销。
  2. 合并页头 4 按钮为统一「新建计划」（含模板/观察）并收纳 6 项筛选进「筛选」弹层；新建提供智能「创建后立即启用」开关与行内校验原因；行 `...` 改为 `AnchoredPopover` 菜单；补全侧栏图标与 `SearchBox`。
  3. 3 个视图接入 `CrossfadeSwitch`；修复 10+ 条件 Dialog 与 `useRetainedValue`；替换 `clamp(24rem, calc(100dvh - 17rem), 56rem)` 改用弹性列消除双滚动条；补齐编辑器条件区与徽标状态平滑过渡。

### S09 — 邮件（Mail）智能接入与账本（Ledger）丝滑记账
- **条件**：用户在邮件与账本模块完成日常查看、筛选、导入与管理。
- **行为**：添加邮箱、浏览收件箱、使用邮件 AI、筛选流水、导入账单、查看图表与删除单笔记录。
- **结果**：
  1. **Mail**：收件箱默认 `"all"`；新增账号按域名自动推断服务商、进入验证步自动测连；邮件 AI 默认预选清洗正文；持久化中断的邮件备份恢复批次支持一键续跑；替换缓存代/同步游标/字节数等黑话；窄屏账号栏升级为 `SlideDrawer` 滑入并补齐行悬停、折角与定位高亮淡出动效及 `tabular-nums`。
  2. **Ledger**：所有筛选（搜索防抖、日期区间、类型、账户、高级）统一立即生效；导入向导改为先选文件→自动识别微信/支付宝/京东/CSV 与默认时区，仅对转账/歧义时刻按需显示对应列；单币种自动带入金额筛选币种；行尾 6 按钮收敛为「编辑 + 更多（含直接单条删除）」+ 复制撤销；改名「分类与标签」；ECharts 按 `motionPolicy.reduced` 动态开启动画，补齐统计/预算/日历 `tabular-nums` 与表单条件段平滑展开。

### S10 — 保险箱（Safe）、SSH、HomeCLI 与版本历史（Versioning）
- **条件**：用户解锁保险箱、管理远端 SSH 与本地/多机 Agent 会话、处理 Git 暂存与合并冲突。
- **行为**：解锁/保存/复制凭据、关闭 SSH 分屏或面板、启动默认 Agent、窄屏查看 diff 或批量暂存。
- **结果**：
  1. **Safe**：解锁框 `autoFocus` + `loading` + 真实 1 秒冷却倒计时；保存保留 catalog/搜索/标签不闪白；用户名/URL/邮箱/电话全补 `CopyFeedbackButton`，密码复制显示 30 秒实时倒计时；URL 自动补 `https://`、简化改密下拉；修正 `Lock` 图标与弹窗移动端宽度；补齐锁/解锁、密码显隐与错误微颤动效。
  2. **SSH**：分屏关窗与断开连接复用活跃终端进程确认；窄屏右面板抽屉改 `side="right"`；简化 `HostEditorDialog`（去掉只读 `xterm-256color` 与四选一重复清空）与 `AuthenticationDialog` 按钮；替换 `Engine`/UUID/原始字节速率；`menus.css` 统一使用 `--motion-*` token，补齐桌面右面板、折角、连接点呼吸与 `scaleY()` 监控柱条。
  3. **HomeCLI**：`LaunchMenu` 真正按 `settings.defaultAgent` 初始化与置顶；消除 `终端` 分段与 `PanelRight` 语义重复；新建 Space 目录优先自动填名，删活跃 Space 提供直达会话操作；去 `HC`/`Effort`/`Fast` 黑话；恢复 `Segmented` 滑块、统一全部 4 颗折角过渡、补齐侧栏/工具栏与连接/等待脉动。
  4. **Versioning**：窄屏接入 `MasterDetailPane`/`SlideDrawer`；文件历史「编辑当前文件」传入 `requestOpenPath(file, true)`；补齐「全部暂存/取消暂存」、计数徽标、`useAct` `loading` 与 Toast、提交历史搜索及单步远端认证配置；冲突页响应式网格 + 手工编辑 `autoFocus` + 完成度标注；删除核弹级 `.version-v9 *` 规则并补齐行退场与 `tabular-nums`。

---

## 验收标准

### 功能与 UX 八项原则验收
- [ ] **全局清零项**：`window.confirm`/`alert`/`prompt` 为 0；全局吞说明的 `display: none` 黑名单为 0；全应用仅 1 个自适应明暗的 `WorkbenchToaster`；`MotionDialog`/`MotionSurface`/`ActionButton`/`IconActionButton` 及编辑器独立 `<Toaster>` 已彻底移除；`LaunchPage`（`X`）与 `SafeSettingsPage`（`Lock`）图标已修正。
- [ ] **P0 体验闭环**：Mail 默认显示全部且按域名识别服务商；HomeCLI 新建默认选中 `defaultAgent`；Notes 一键建无标题笔记直聚编辑；Tasks 评论并完成走 5 秒撤销且依赖可搜索；Ledger 统一即时筛选与文件优先导入；Safe 解锁自聚焦/实时倒计时且保存不丢筛选；Inbox 归档有 5 秒撤销且补齐转笔记/档案跳转；Automations 统一术语与 Toast 闭环；SSH 关分屏/断开保护活跃终端且窄屏右侧抽屉方向正确；Versioning 窄屏可读 diff 且编辑当前文件直达；Web 端无假 Vault 下拉箭头。
- [ ] **文案净化抽检**：10 个模块与设置/插件/健康/网关页主视线无 `Engine`/`HC`/`L0`/`compile`/`墓碑`/`缓存代`/`同步游标`/`账本字典`/`原发生`/`停止接单`/裸 UUID/裸字节数（技术细节均位于折叠区）。

### 状态变化动效、减少动效与性能验收
- [ ] **统一曲线与零重排**：所有共享与模块 CSS 动效均引用 `--motion-*` 与 `--ease-*` token（无孤立硬编码）；`collapsible-header`、`ChoiceSegmented`、`toggle`、`MasterDetailPane`、`MonitorSidebar` 不再动画 `font-size`/`width`/`height`/`filter: brightness`；闲置态零常驻 `will-change`。
- [ ] **打断与手势实测**：快速连续开关 `Dialog`、`SlideDrawer`、`AnchoredPopover`、`CrossfadeSwitch`、`MasterDetailPane` 无闪跳、无内容闪空、无残留遮罩、无焦点丢失；手机/触摸模式下 `MasterDetailPane` 左缘右滑返回与 `SlideDrawer` 滑出跟手流畅。
- [ ] **减少动效双路径实测**：分别在系统 `prefers-reduced-motion: reduce` 与应用内 `data-motion="reduced"`（含动画播放途中切换）验证：零位移/缩放/弹跳、保留 80ms 淡变与色值过渡、**所有加载 Spinner 保持可见活跃指示不冻僵**、焦点与业务终态完整。
- [ ] **硬性能预算达标**：固定 1,000 条记录夹具下实测 60Hz（及 120Hz 对照）Chromium Performance trace：首次可见反馈 P95 ≤ 100ms、过渡期 >33.4ms 慢帧占比 < 5%、动效引发 >50ms 主线程长任务为 0。
- [ ] **多端多主题矩阵全绿**：320px / 390px（含安全区与 44px 触控）/ 800–820px / 1280px × 4 主题 × 深浅色 × 3 密度 × 200% 文字放大，无横向溢出、无裁切遮挡、对比度与 A09 视觉比对全部过关。

### 质量门禁与交付验收
- [x] **原型版本与范围**：走查和已确认决定见 [prototype-review.md](prototype-review.md) 与 [decisions.md](decisions.md)。
- [ ] **亲手走查证据**：Lead 在真实 Electron 桌面与独立 Web/H5 浏览器完成全模块端到端操作走查，保留正常播放连续帧、trace 与终态对照证据于 `temp/dev/2026-12-06-whole-project-ux-and-apple-motion/`。
- [ ] **独立 GPT 审查闭环**：由独立 Codex `gpt-6.2-sol high` 会话完成两轴审查，所有实质问题已修复并复核最终提交。
- [ ] **CI 与发布就绪**：`pnpm lint`、逐包串行类型检查、全量单测、全量 E2E、OK 样式碰撞检查及三平台（Windows x64 / macOS ARM64 / Linux x64）+ Linux Standalone Web CI 构建全部通过后再合并上线。

---

## 验证决定
- **真实入口**：Electron 桌面渲染进程（`apps/desktop`）+ 独立浏览器 / H5 移动仿真（`apps/web`，含 Chromium 移动视口 320px/390px 与触摸事件模拟）。
- **静态与单元测试**：`pnpm lint`（含 `check-css-layers`/`check-css-classes`/`check-ui-colors`/`check-ok-class-collisions`/stylelint）、逐包串行 `typecheck`、受影响定向 `pnpm exec vitest run <file>`（最终整合期串行全量单测，`maxWorkers <= 3`）。
- **行为、动效与性能验证**：
  - Playwright E2E（`workers: 1`，覆盖新交互与中断/焦点/键盘/撤销路径）；
  - A09 视觉基线比对（`pnpm visual:baseline` / `pnpm visual:compare`，仅验证静态终态）；
  - **正常播放连续帧录像 + Chromium DevTools Performance trace**（用于验证打断、跟手、掉帧与长任务，绝不用默认禁动画的 `toHaveScreenshot()` 替代动效验收）。
- **环境限制**：本机为 Linux（`wta-ubuntu`），Windows/macOS 实机触控板与原生窗控留给三平台 CI 产物产出后的真机复查，并在最终 `evidence.md` 如实单列。

## 范围之外
- 不重构后端领域持久化格式（Vault Markdown 结构、SQLite schema、MCP 协议或插件沙箱协议）。
- 不新增全新顶层业务插件或引入 `framer-motion` / `gsap` 等重型第三方动画运行时。
- 不为旧版组件别名、旧双轨 `MotionDialog` 或旧 CSS 补丁保留兼容层。

## 现状证据（观察于 `main@b2b1352b`，2026-12-06；实施前复核最新代码）
- **共享 UI 与动效**：`packages/ui/src/styles/{tokens.css,base.css,vendor-overrides.css}`、`packages/ui/src/styles/components/{btn.css,core.css,overlays.css,global.css,toggle.css,collapsible-header.css,data.css,tabs.css,swipe-categories.css,sortable.css,step-flow.css}`、`packages/ui/src/components/{motion.tsx,Dialog.tsx,SlideDrawer.tsx,MasterDetailPane.tsx,CrossfadeSwitch.tsx,CollapsibleRow.tsx,SwipeActionRow.tsx,controls.tsx,feedback.tsx,ui.tsx,Combobox.tsx,DataTable.tsx,DateFields.tsx,TabStrip.tsx}`
- **工作台与宿主**：`packages/workbench/src/shell/{AppShell.tsx,ShellBars.tsx,QuickCapture.tsx,VaultMenu.tsx,VaultSwitchDialog.tsx,shell.css}`、`packages/workbench/src/home/{HomeModule.tsx,Dashboard.tsx,FocusCard.tsx,HabitsCard.tsx}`、`packages/workbench/src/command-palette/CommandPalette.tsx`、`packages/workbench/src/notifications/{NotificationBell.tsx,ReminderToasts.tsx}`、`packages/workbench/src/settings/{SettingsModule.tsx,AppearancePage.tsx,HostAccessPage.tsx,StoragePage.tsx,VaultPage.tsx,ShortcutsPage.tsx,RangeField.tsx}`、`packages/workbench/src/plugins/PluginCenterModule.tsx`、`packages/workbench/src/health/HealthModule.tsx`、`packages/workbench/src/gateway/GatewayModule.tsx`、`packages/workbench/src/launch/LaunchPage.tsx`、`apps/web/src/{main.tsx,session-screen.tsx}`、`apps/web/index.html`、`apps/desktop/src/main/index.ts`、`apps/desktop/src/renderer/main.tsx`
- **10 大插件与编辑器**：`plugins/tasks/src/ui/**`、`plugins/notes/src/ui/**`、`packages/editor/src/**`、`plugins/inbox/src/ui/**`、`plugins/automations/src/ui/**`、`plugins/mail/src/ui/**`、`plugins/ledger/src/ui/**`、`plugins/safe/src/ui/**`、`plugins/ssh/src/ui/**`、`plugins/homecli/src/ui/**`、`plugins/versioning/src/ui/**`
