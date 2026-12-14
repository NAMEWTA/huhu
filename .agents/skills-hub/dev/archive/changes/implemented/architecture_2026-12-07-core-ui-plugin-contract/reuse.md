# 现状与复用调查

2026-12-07，核对 Huhu `main@2d3425aa11e24e2bcfdbbe7761e40b552dbae806` 的生产源码。下文的数字是源码清点，交互效果留给[规格中的实机验收](spec.md)。对照本次审查起点 `18aa6bea6be8d15c80997ef41e80649ad5c7f8d8`，期间三个提交的 53 个变更文件均在 `.agents/`，生产调用点与清点口径相同。实施启动时由 UI01 再读取实际装配。上游机制如何落在 Huhu 的目录与生命周期见[实现架构](design.md)。[两次取样的文件差异](https://github.com/NAMEWTA/huhu/compare/2d3425aa11e24e2bcfdbbe7761e40b552dbae806...18aa6bea6be8d15c80997ef41e80649ad5c7f8d8)

## 一次任务操作经过哪些边界

1. 任务插件的 `contributions` 将 `TasksModule` 和首页卡片交给工作台。`WorkbenchShell` 在 `ContributionRegistry` 登记它们，Electron 与 Web 各自的入口都渲染 `WorkbenchApp`。这里已有容纳业务页面的插槽和生命周期。[任务贡献](../../../../../../../plugins/tasks/src/ui/index.tsx) · [贡献类型与注册表](../../../../../../../packages/workbench/src/contributions.ts) · [工作台](../../../../../../../packages/workbench-app/src/workbench.tsx) · [桌面入口](../../../../../../../apps/desktop/src/renderer/main.tsx) · [Web 入口](../../../../../../../apps/web/src/main.tsx)
2. 快速新建表单已有 `Button`、`IconButton` 和 `Dialog`，也有手写的提交按钮。草稿、输入法合成、只读判断、重试意图和创建回调在插件中，各有业务用途。批量操作则由插件选择器命中 `.hu-btn`，重写按钮高度、内边距、背景和悬停色。前者给出了业务与组件分工的样本，后者给出了检查应当报错的真实样本。[快速新建](../../../../../../../plugins/tasks/src/ui/TaskQuickAdd.tsx) · [批量操作](../../../../../../../plugins/tasks/src/ui/TaskOrganization.tsx) · [插件 CSS](../../../../../../../plugins/tasks/src/ui/tasks.css)
3. 核心 `Button` 已经处理加载、禁用和可访问状态，也接受通用 HTML 属性，包括 `className`、`style`。`@huhu/ui` 还直接导出 Radix `Popover` 命名空间。调用方可以在拿到核心类名后重写外观，也可自行拼浮层。这解释了为什么组件存在、颜色检查通过，仍不足以保证控件行为一致。[控件实现](../../../../../../../packages/ui/src/components/ui.tsx) · [公开导出](../../../../../../../packages/ui/src/index.ts) · [插件菜单用例](../../../../../../../plugins/homecli/src/ui/SpaceActionsMenu.tsx)

另一方向也有混用。核心 `tw.css` 用 `.hu-ssh-console-bar > .hu-btn` 定义特定工作区的按钮样式，`core.css` 则有知识文档工具栏的分段按钮规则。清点须同时检查插件覆盖核心和核心按业务页面改皮肤的两种情况。[SSH 工具栏](../../../../../../../packages/ui/src/styles/components/tw.css) · [知识文档工具栏](../../../../../../../packages/ui/src/styles/components/core.css)

## 能直接复用的 Huhu 实现

| 已有能力 | 在本 Change 中的用途 |
| --- | --- |
| 主题 schema、生成器、共享 Token 与 `AppearanceController` | 四套主题各有浅深模式，控制器下发字号、密度和动效偏好。沿用生成物漂移与对比度测试。插件通过公开角色取值，主题原值和组件内部变量由核心管理。[主题生成器](../../../../../../../packages/ui/scripts/gen-themes.ts) · [共享 Token](../../../../../../../packages/ui/src/styles/tokens.css) · [外观控制器](../../../../../../../packages/ui/src/theme.ts) · [主题测试](../../../../../../../packages/ui/test/theme.test.ts) |
| `PageLayout`、`SettingsGroup`、`DataTable`、`Dialog`、`MasterDetailPane`、动效与反馈 | 页面插槽、控件、受控开关、返回焦点和动效偏好已有生产消费者。缺少的标准变体在所属组件补齐。底层已有原生 HTML、React Aria、Radix、TanStack 和 Sonner，各依赖留在相应封装内。[页面骨架](../../../../../../../packages/ui/src/components/PageLayout.tsx) · [模态](../../../../../../../packages/ui/src/components/Dialog.tsx) · [分栏](../../../../../../../packages/ui/src/components/MasterDetailPane.tsx) · [动效](../../../../../../../packages/ui/src/components/motion.tsx) · [依赖](../../../../../../../packages/ui/package.json) |
| 七层 CSS、Stylelint、Oxlint、PostCSS 归属检查 | 现有层序将 `modules` 放在 `components` 之后。颜色字面量、部分类名、跨包归属和手写页面骨架已有检查，规则也有正反夹具。可以在相同的 `pnpm lint` 与 CI 入口补上插件属性、选择器和公共组件调用检查。[样式入口](../../../../../../../packages/ui/src/styles/index.css) · [CSS 归属](../../../../../../../scripts/check-css-ownership.mjs) · [界面颜色](../../../../../../../scripts/check-ui-colors.mjs) · [布局规则](../../../../../../../scripts/lint-shared-layout.mjs) · [规则夹具](../../../../../../../scripts/check-lint-rules.mjs) · [CI](../../../../../../../.github/workflows/ci.yml) |
| 业务几何与内容适配器 | 邮件保存联系人栏宽，任务树按深度缩进。账本 `LedgerChart` 在画布容器上读取角色色，监听外观变化。共享 `TerminalView` 把终端角色色交给 xterm。OK 编辑器在 `.ok-root` 内映射主题。三种输入分别需要布局、专业渲染、受限样式作用域。[邮件](../../../../../../../plugins/mail/src/ui/MailModule.tsx) · [任务树](../../../../../../../plugins/tasks/src/ui/TasksNav.tsx) · [账本](../../../../../../../plugins/ledger/src/ui/LedgerChart.tsx) · [终端](../../../../../../../packages/ui/src/components/TerminalView.tsx) · [编辑器](../../../../../../../packages/editor/src/rich/token-map.css) |

## 十个插件的清点起点

口径为 Git 跟踪的 `plugins/*/src/**/*.css` 和 `plugins/*/src/**/*.tsx`。按钮列是排除 `.test.tsx`、`.spec.tsx` 后字面 `<button` 开始标签的出现次数，含换行标签。它是逐处判断控件语义的线索。即便计数为零，画布颜色、内联样式和共享类覆盖仍要单独检查。

| 插件 | CSS 文件 | 按钮标签 | 核对入口 |
| --- | ---: | ---: | --- |
| automations | 1 | 5 | [计划编辑](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/plugins/automations/src/ui/RuleEditor.tsx) |
| homecli | 2 | 15 | [空间操作菜单](../../../../../../../plugins/homecli/src/ui/SpaceActionsMenu.tsx) |
| inbox | 1 | 6 | [收件箱与详情](../../../../../../../plugins/inbox/src/ui/InboxModule.tsx) |
| ledger | 1 | 0 | [报表与图表](../../../../../../../plugins/ledger/src/ui/ReportCharts.tsx) |
| mail | 1 | 8 | [账号行菜单](../../../../../../../plugins/mail/src/ui/MailAccountRow.tsx) |
| notes | 3 | 53 | [笔记菜单](../../../../../../../plugins/notes/src/ui/NoteContextMenu.tsx) |
| safe | 1 | 4 | [条目编辑](../../../../../../../plugins/safe/src/ui/EntryEditor.tsx) |
| ssh | 4 | 31 | [浮动菜单](../../../../../../../plugins/ssh/src/ui/FloatingMenu.tsx) |
| tasks | 2 | 20 | [快速新建](../../../../../../../plugins/tasks/src/ui/TaskQuickAdd.tsx) |
| versioning | 2 | 6 | [历史与差异](../../../../../../../plugins/versioning/src/ui/VersioningModule.tsx) |
| **合计** | **18** | **148** | **58 个 TSX 文件含这些按钮标签** |

另有 10 份插件样式表出现 `.hu-btn` 字样。任务与邮件的插件样式表各定义一组 `@keyframes`。检查需结合选择器的目标和声明内容判定。工作台内建页面、宿主与编辑器自有外框也在规格范围内，未计入插件表。

## GitHub 复用依据

| 固定版本 | 查到的机制 | Huhu 采用的部分与边界 |
| --- | --- | --- |
| DeepSeek Harness `fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159`，与 `temp/sources/deepseek-harness` 一致 | `ui-theme` 持有色阶、语义别名、字体与动效，业务包消费角色值。跨模块控件差异通过共享原语的参数表达。它也对所有客户端样式中的 hover 输入条件做可执行检查。[样式规范与所有者](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/docs/web-styling.md#component-rules) · [hover 正反检查](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/packages/client/ui-theme/tests/hover-styles.client.spec.ts) | 采用统一所有者、组件变体、可执行规则的做法。Huhu 继续使用现有 CSS 分层和组件技术栈。 |
| DeepSeek Harness，同一提交 | Web 配置加载右侧栏插件。插件登记关闭当前、其他或右侧标签的动作，提供可用性和回调。`MenuOverlay` 把动作交给共享 `Menu` 处理焦点、关闭和退场。插件还可向 `contextMenu.content` 注入自己的内容。[实际装配](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/packages/bundle/web-app/cordis.patch.yml#L284-L292) · [插件调用](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/packages/client/ui-sidebar-right/src/client/index.ts#L138-L163) · [宿主渲染](https://github.com/deepseek-ai/deepseek-harness/blob/fcc0ad462172522aaf5c93a7b2e01f6b9f0b0159/packages/client/ui-context-menu/src/client/View.tsx#L45-L60) | Huhu 可让菜单直接消费业务动作。插槽内容仍能绘制自己的 React 树，因此消费端约束和真实渲染验收都有独立作用。采用现有 `ContributionRegistry` 即可。 |
| Grafana v12.2.0，`92f1fba9b4b6700328e99e97328d6639df8ddc3d` | `PanelPlugin.setPanelOptions` 让作者描述选项，宿主选择标准编辑控件。Table 用标准开关，也给分页指定 `PaginationEditor`。公共主题接口支持自定义的 React 面板。[选项 API](https://github.com/grafana/grafana/blob/92f1fba9b4b6700328e99e97328d6639df8ddc3d/packages/grafana-data/src/panel/PanelPlugin.ts#L215-L265) · [实际 Table 插件](https://github.com/grafana/grafana/blob/92f1fba9b4b6700328e99e97328d6639df8ddc3d/public/app/plugins/panel/table/module.tsx#L175-L224) · [主题接口](https://github.com/grafana/grafana/blob/92f1fba9b4b6700328e99e97328d6639df8ddc3d/packages/grafana-ui/src/themes/ThemeContext.tsx#L65-L108) | 采用标准设置由核心渲染、专业内容有明确入口的分工。Huhu 进一步限制专业适配器的作用域与主题输入，业务页面继续由 React 组合。 |

## 平台依据

已执行 Modern Web Guidance 的 `search` 与 `retrieve`，核对 `css`、`color`、`dark-mode`、`motion`、`natural-interactions`、`dialog`、`accessibility` 与 `size-aware-styling`。据此将可见焦点、关闭回焦、尺寸随容器、触屏替代操作、减少动效时仍有结果反馈列入验收。当前工作区通过 Electron 二进制的 `process.versions` 读得 **Electron 44.9.1 / Chromium 152.0.7977.167**。独立 Web 的共同能力按 Baseline Widely available 判断，范围外特性的回退放在核心组件中。[Huhu 平台约定](../../../../../../../AGENTS.md) · [原生对话框的平台行为](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog)

## UI01 作者入口与生产调用交接

在 `c38e8c9443a3` 的两个宿主入口核对了 `WorkbenchShell` 的实际装配。以下每行的业务所有者负责操作、数据及卸载；共享控件、状态反馈与外观仍由 `@huhu/ui` 维护。每个插件的注册根均为 `plugins/<插件>/src/ui/index.tsx`。[双端组合根](../../../../../../../packages/workbench-app/src/workbench.tsx) · [登记与启停过滤](../../../../../../../packages/workbench/src/contributions.ts)

| 所有者 → 承接票 | 模块、设置与首页贡献 | 辅助界面、专业内容与待替换写法 |
| --- | --- | --- |
| tasks → UI03 / #27 | TasksModule；TasksHomeWidget 与配置 | TaskQuickAdd 的手写圆形提交、TaskRows 的完成操作；TaskOrganization 的批量按钮覆盖；TaskGraphView 的业务关系图节点与旁侧工具栏分别核对。 |
| inbox → UI03 | InboxModule；InboxHomeWidget | InboxModule 的列表按钮、批选条和详情。图像内容、选择项及焦点恢复由插件持有。 |
| mail → UI04 | MailModule；命令 mail.search；账号设置在模块内 | MailAccountRow 的账号菜单、MailPaneSeparator 的拖动与键盘、MailModule 的页头操作。MailOAuthControls 打开身份提供方页面。 |
| ledger → UI04 | LedgerModule；账本设置是模块分区；命令 ledger.record | LedgerChart 在 ledger-chart 容器内读取文字、表面、描边、身份色与字体并订阅外观；LedgerCanvas 管理 ECharts 实例。ReportCharts 中的图外筛选与表格仍走普通控件。 |
| notes → UI05 | NotesModule；RecentNotesHomeWidget | NoteContextMenu 的手写菜单。编辑内容的主题映射限 packages/editor/src/rich/token-map.css 的 OK 内容根，文档会话和草稿由 Notes 保留。 |
| versioning → UI05 | VersioningModule；SyncSettingsPage；VersioningHomeWidget | 历史选择、冲突和同步操作；VersioningModule 的原生按钮与 ReviewDiff/ReviewPatch、sync/SyncPage 的 CommitGraph 分开处理。 |
| homecli → UI06 / #28 | HomecliModule；HomecliSettingsPage；HomecliEntryHomeWidget；动态 homecli 命令 | SpaceActionsMenu 直接组合底层浮层。ScopedTerminal、LiveWorkspaceTerminal 消费共享 TerminalView 的 xterm、ANSI 与字体，周边启动工具栏归普通控件。 |
| ssh → UI06 | SshModule；SshSettingsPage；SshHomeWidget 与配置 | SshFileWindow、SshWorkspaceWindow、SshTerminalWindow、SshToolWindow 由组合根按 hash 装配。SshTerminal 使用共享 TerminalView；FloatingMenu 与核心 tw.css 中的 SSH 按钮选择器须同步收敛。 |
| safe → UI06 | SafeModule；SafeSettingsPage | EntryEditor 的确认及添加标签按钮手写 hu-btn。条目授权、敏感值的显隐与复制仍归 Safe。 |
| automations → UI07 / #24 | AutomationsModule；AutomaticRunSettings；AutomationHomeWidget | RuleEditor 的原生动作。InboxScheduleDialog 与 PlanScheduleControls 也经工作台注入其他模块，沿用其调用方的焦点目标。 |
| kernel → UI07 / #25 | home、health、gateway、plugins、settings；system-pages.tsx 注册外观、Vault、编辑器、日期时间、快捷键、Host 与访问、存储、关于 | 插件中心始终可达。桌面 LaunchPage / WindowTitleBar，浏览器 WebLogin / PreviousDrafts / WebLogout，工作台 AppShell、命令面板、设置行和首页卡片插槽都需核对。HomeModule 直接渲染 metrics、focus、habits、activity 四个内核卡片。AppearancePage 的主题卡片和密度控件交 UI07。 |
| mcp → #25；管理控件 UI07 | 内核可选能力，在 packages/kernel/src/mcp-sources/index.ts 登记；无独立 React 模块、设置贡献或首页卡片 | 用户从 kernel 的 gateway/mcp 及插件中心管理。贡献可见性归 #25，不能用十模块数推断可选插件数。 |

**普通动作取样。** UI09 在相同的默认密度、可写、空闲、键盘聚焦状态比较 TaskDetail 的“编辑”动作、MailModule 页头“邮件设置”和 AppearancePage“恢复默认外观”。三个都是标准档 ghost Button，文本或 aria-label 提供名称，默认最小高度 36px，默认焦点宽 2px，外观根的 `--focus-width` 决定宽度。快录另有选择目标文件夹的 secondary Button，其 `tasks-quick-target` 重设外形，UI03 负责移除。上述尺寸取自源码，UI09 记录实测值。[任务详情](../../../../../../../plugins/tasks/src/ui/TaskDetail.tsx) · [邮件工具栏](../../../../../../../plugins/mail/src/ui/MailModule.tsx) · [外观设置](../../../../../../../packages/workbench/src/settings/AppearancePage.tsx)

| #27 角色、名称与现状 | 已有部件、所需变体及命中要求 |
| --- | --- |
| Plus「新建任务」开详细表单 | 复用 IconButton 的 label、aria-haspopup 和回调。标准图标 18px，默认控件 36px；粗指针命中至少 44 × 44px。 |
| 向上箭头「添加任务」，与 Enter 提交同一草稿 | TaskQuickAdd 手写原生 submit，现有可见与命中盒均为 32px 圆。UI03 需具名圆形提交变体，保留 type=submit、名称、busy、disabled 与输入法保护，粗指针独立命中至少 44 × 44px。 |
| 行首完成/重新打开，名称随任务及状态变化 | TaskRows 的完成按钮内绘制 20px 圆，按钮当前最小 40 × 44px。UI03 需具名完成操作，映射已完成、等待、预览撤销与只读；粗指针至少 44 × 44px。 |
| 分类色点与文字标签 | tasks-chip-dot 为 6px 装饰圆，无独立焦点或命中区，名称来自相邻文字。沿用 identityColor 的分类槽，包围它的可点击分类另具名称和命中区。 |
| 普通文字按钮 | Button 沿用主题的 radius-control；standard / compact / micro 的基准高度为 36 / 28 / 20px。粗指针与 touch 档分别核查，现有 btn.css 的粗指针扩展限工具栏等作用域。 |

**作者参数与布局。** 从 `@huhu/ui/controls` 导入 Button，文字子节点或 ARIA 提供名称，ref 指向原生按钮。通过 variant、controlSize、disabled、loading 选择核心状态，type、form、onClick 等保留原生表单行为。实现与既有按钮共用同一函数。插件自有容器可使用 grid/flex、列轨、滚动与 `--space-1/2/3/4/5/6/8` 间距。UI08 在其余调用切换后收紧包根的宽 Button、ActionButton、IconActionButton 和底层 Popover 导出，并核对核心样式中的业务祖先选择器。外观由 SettingsModule 经现有 AppearanceController 写入；本票的焦点宽度角色不改变密度或动效数值。[公共按钮](../../../../../../../packages/ui/src/controls.ts) · [布局与间距](../../../../../../../packages/ui/src/styles/tokens.css) · [设置保存](../../../../../../../packages/workbench/src/settings/SettingsModule.tsx)
