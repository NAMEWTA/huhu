# 全仓用户体验与状态变化动效深度审计报告

- **审计对象**：Huhu 全仓（`main@b2b1352b`，2026-12-06）
- **审计方式**：静态源码只读全量走查（覆盖 `packages/ui`、`packages/workbench`、`packages/editor`、`apps/desktop`、`apps/web` 与全部 10 个插件 `plugins/*`）+ Modern Web Guidance 规范核对。
- **尚未实跑项（留待实施与验收阶段取证）**：本阶段禁止代码修改与重负载构建，真实渲染截图、正常播放帧轨迹、Chromium Performance trace 及实机触摸手势测量均列入 [spec.md](spec.md#验证决定) 与 [tasks/12](tasks/12-integrated-verification-gpt-review-and-release.md)。
- **正面基线确认**：
  - 全仓 `window.confirm` / `window.alert` / `window.prompt` 出现次数为 **0**（所有阻塞确认均已走组件对话框）。
  - `@huhu/ui` 已沉淀优质底层原语：`MasterDetailPane`、`SlideDrawer`、`CrossfadeSwitch`、`SwipeActionRow`、`SwipeCategoryBar`、`SortableList`、`StepFlow`、`CopyFeedbackButton`、`shared-element.ts`。

---

## 一、全项目路由与模块覆盖矩阵

| 区域 | 源码范围 | 审计状态 | 核心 UX 摩擦等级 | 动效成熟度现状 |
| --- | --- | --- | --- | --- |
| 共享 UI 与动效原语 | `packages/ui/src/**` | 已验（源码） | P0（Toast 重叠与暗色失配、全局 `display:none` 隐藏说明、双轨组件） | 中（有原语但 Popover 全 0ms、reduced-motion 冻死 Spinner、5 处布局重排动效） |
| 工作台壳层与首页 | `packages/workbench/src/{shell,home,command-palette,notifications,launch}/**` | 已验（源码） | P0（Web 假下拉箭头、LaunchPage 错图标、`QuickCapture` 丢草稿无反馈、硬刷新换 Vault） | 中低（搜索/聚焦模式/侧栏/横幅 0ms 跳变） |
| 系统设置、插件、健康、网关 | `packages/workbench/src/{settings,plugins,health,gateway}/**` | 已验（源码） | P1（Host 表单未渐进显露、原生物件混用、大量内部术语、设置同步延迟与吞错） | 低（大量条件 Dialog 缺退场、Health/Storage 无切页过渡） |
| 桌面与 Web / H5 宿主 | `apps/desktop/src/**`、`apps/web/src/**` | 已验（源码） | P0（Web 缺 safe-area/320px 溢出、登录清空输入、桌面 800/820 断点错位） | 低（登录/退出弹窗条件卸载 0ms 消失、启动页借用收件箱图标） |
| Tasks（任务） | `plugins/tasks/src/ui/**` | 已验（源码） | P0（评论并完成绕过 5s 撤销、依赖原生大下拉无搜索、弹窗式文件夹/日期修改） | 低（1,671 行 CSS **0 条 transition**、悬停布局抖动、完成行无退场折叠） |
| Notes / 档案 / 知识库 / 编辑器 | `plugins/notes/src/ui/**`、`packages/editor/src/**` | 已验（源码） | P0（新建笔记强弹窗、5–6 层顶部栏位+常驻提示条、第 4 个冲突 Toaster、严重工程黑话） | 低（2,338 行 CSS **0 条 transition**、检查器 0ms 消失与重排、视图切换丢状态） |
| Inbox（收件箱） | `plugins/inbox/src/ui/**` | 已验（源码） | P0（归档 0 撤销而撤销处理弹确认、源码键 `quick` 泄漏、转笔记/档案缺跳转） | 极低（613 行 CSS **0 条 transition/animation**、半数 Dialog 缺退场） |
| Automations（自动化） | `plugins/automations/src/ui/**` | 已验（源码） | P0（计划/规则/自动化/激活/发生术语分裂、全模块无 Toaster、弹窗式行菜单） | 极低（771 行 CSS **0 条 transition/animation**、10+ Dialog 缺退场、双滚动条） |
| Mail（邮件） | `plugins/mail/src/ui/**` | 已验（源码） | P0（默认仅看「今天」看似空箱、不从邮箱域名推断服务商、缓存代/游标黑话） | 极低（仅 1 条 refresh spin、窄屏账号栏无抽屉滑入、悬停按钮 0ms 闪现） |
| Ledger（账本） | `plugins/ledger/src/ui/**` | 已验（源码） | P0（筛选一半自动一半手动应用、先选来源再选文件、无单条删除入口） | 极低（CSS 0 过渡、ECharts 硬编码 `animation: false`、汇总数字无 `tabular-nums`） |
| Safe（保险箱） | `plugins/safe/src/ui/**` | 已验（源码） | P0（解锁缺 autoFocus/loading/冷却冻结不倒计时、保存清空搜索与筛选） | 极低（CSS 0 过渡、锁/解锁与显隐密码 0ms 切换、固定 560px 弹窗手机溢出） |
| SSH（远程连接） | `plugins/ssh/src/ui/**` | 已验（源码） | P0（关分屏/断开直接杀运行中终端无确认、窄屏右面板从左侧滑出） | 极低（仅菜单硬编码 `0.15s/0.1s`、桌面右侧栏/折角/监控柱条无过渡） |
| HomeCLI（多机与 Agent） | `plugins/homecli/src/ui/**` | 已验（源码） | P0（`LaunchMenu` 忽略 `settings.defaultAgent`、工作区工具与分段语义重叠） | 低（主动禁用 `Segmented` 滑块、同文件 3 个折角缺过渡、连接/等待状态静态） |
| Versioning（版本与同步） | `plugins/versioning/src/ui/**` | 已验（源码） | P0（窄屏无抽屉侧栏挤爆 diff、「编辑当前文件」不传文件路径、缺批量暂存/loading） | 极低（核弹级 `.version-v9 * { transition: none !important }`、0 模块过渡） |

---

## 二、支柱一审计：UX 八项原则问题清单（按原则与优先级归类）

### 原则 1 — 系统能判断的，不留给用户

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | Mail · `plugins/mail/src/ui/MailAccountDialog.tsx:77,116-122` | 默认选 `custom_imap`，输入 `@gmail.com`/`@outlook.com`/`@qq.com`/`@163.com` 不会自动识别服务商，用户被迫面对原始 IMAP/SMTP 配置。 | 按邮箱域名自动匹配服务商与推荐认证方式，服务器细节默认折叠，仅自定义/失败时展开。 |
| **P0** | Mail · `plugins/mail/src/ui/MailModule.tsx:123,1137-1147` | 收件箱默认时间筛选为 `"today"`，当天无新邮件时整页显示「所选时间没有缓存对话」，造成邮箱为空的错觉。 | 默认展示 `"all"`（全部最近往来），时间筛选降级为按需过滤器。 |
| **P0** | HomeCLI · `plugins/homecli/src/ui/LaunchMenu.tsx:77` vs `HomecliSettingsPage.tsx:99` | 设置页承诺新建菜单首位与快速启动使用 `settings.defaultAgent`，但 `LaunchMenu` 硬编码默认 `"shell"`，用户每次都要重选。 | 改为优先从 `settings.defaultAgent`（已安装且启用）初始化并置顶排序。 |
| **P0** | Tasks · `plugins/tasks/src/ui/TaskDependencyPanel.tsx:133-142` | 添加前置/后续使用无搜索的平铺原生 `<Select>`，任务超过 30 条即极难定位。 | 换用可搜索的 `@huhu/ui` `<Combobox>`，按文件夹分组展示。 |
| **P1** | Shell · `packages/workbench/src/shell/VaultSwitchDialog.tsx:67-113` | 切换最近 Vault 时，即使无未保存修改也无备份门禁，仍弹出「没有未保存的修改」确认框要求二次点击。 | 先检查脏文档与备份门禁；均干净时直接切换，仅需人工介入时弹窗。 |
| **P1** | Settings · `packages/workbench/src/settings/StoragePage.tsx:325-343`、`VaultSwitchDialog.tsx:155-173` | 「导出数据包」按钮在用户先点「选择…」填路径之前一直禁用，硬拆成两步。 | 点击「导出数据包」直接唤起系统保存框（预填 `HUHU-YYYY-MM-DD.zip`），确认即开始导出。 |
| **P1** | Settings · `packages/workbench/src/settings/ShortcutsPage.tsx:9-17` | 初始状态写死 `"linux"`，Web 端无 `host()` 导致 macOS 浏览器用户看到 `Ctrl+K` 而非 `⌘K`。 | 无 `host()` 时回退读取 `navigator.userAgentData?.platform` / `navigator.platform`。 |
| **P1** | Ledger · `plugins/ledger/src/ui/ImportWizard.tsx:27,162-206`、`Records.tsx:138` | 导入强迫先选来源和外部时区再选文件（换来源还清空已选文件）；金额筛选在单币种账本下仍报错「请选择对应币种」。 | 改为先选/拖入文件，自动识别微信 XLSX / 支付宝 / 京东 / 通用 CSV，默认使用工作台时区；单币种自动带入默认币种。 |
| **P1** | Ledger · `plugins/ledger/src/ui/Backups.tsx:70-86,234` | 恢复备份强迫手工区分「Huhu 账本包」与「HomiBook」；取消依赖模块后禁用提交而非自动联动勾选。 | 按 ZIP 结构自动识别包格式；勾选/取消依赖模块时自动联动并说明原因。 |
| **P1** | Safe · `plugins/safe/src/ui/EntryEditor.tsx:281,390-413` | 网址栏要求必须手打 `https://`；编辑账号密码强迫先切「密码操作」三态下拉再解锁输入框。 | 失焦/提交时自动补全 `https://`；直接提供密码框（`placeholder="留空保持原密码"`）+ 独立「清空密码」开关。 |
| **P1** | Notes · `plugins/notes/src/ui/NoteDialogs.tsx:122`、`InboxModule.tsx:992-1052` | 移动笔记默认选中根目录而非当前目录；收件箱新建弹窗要求用户手动选择「来源」下拉。 | 移动默认定位当前目录（未变化时禁用提交）；收件箱手动新建由系统自动记为手动来源。 |
| **P1** | HomeCLI · `plugins/homecli/src/ui/HomecliModule.tsx:2543-2566` | 新建 Space 时「名称」排在「工作目录」上面，且仅桌面目录选择器会自动带入末级目录名，手工粘贴路径不触发。 | 将「工作目录」放在首位，选择或粘贴路径后若名称未手改即自动填入目录名。 |
| **P2** | Launch · `packages/workbench/src/launch/LaunchPage.tsx:49-56,147` | 新建/示例/导入要求用户先在系统里手动建好空目录，否则选定后报错。 | 选中非空父目录时自动建议/创建命名子目录（如 `HUHU-示例`）。 |

### 原则 2 — 此刻没用的，就不出现

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | Shell · `packages/workbench/src/shell/AppShell.tsx:455-463` | Web/H5 端标题栏 Vault 名称使用 `.shell-vault-title-button` 并带 `<ChevronDown>`，但点击完全无响应。 | 无切换能力时移除下拉箭头与按钮样式，呈现为纯标题文本。 |
| **P0** | Notes · `plugins/notes/src/ui/NoteDocument.tsx:285-318,398-403,445-461` | 编辑区周围常驻 5–6 层栏位，含永久占高 34px 的 `.notes-editor-mode-hint` 教学条与常驻 `UTF-8` 标记。 | 删除永久模式说明条，仅在非 UTF-8 编码时显示编码提示，保持沉浸写作空间。 |
| **P1** | Shell · `packages/workbench/src/shell/AppShell.tsx:469-473,594-610,651-654`、`ShellBars.tsx:49-61`、`apps/web/src/main.tsx:170` | 顶栏常驻版本徽标（Web 端极长 `Web x · Host y`）；无侧栏页面显示灰置侧栏按钮；顶栏与底栏重复显示「引擎就绪」「Vault 就绪」「Vault 文件读写」。 | 无侧栏模块隐藏侧栏开关；版本号仅留设置→关于；正常态静默（异常/启动中才显现状态徽标）；删除静态「Vault 文件读写」。 |
| **P1** | Home · `packages/workbench/src/home/HomeModule.tsx:132-146`、`Dashboard.tsx:249-268` | 欢迎横幅永久霸占首页顶部且不可关闭（与 PageHead 主按钮竞争）；「备份布局 / 恢复布局备份」非编辑态也常驻顶部。 | 欢迎卡提供关闭/有内容后自动收起；布局备份/恢复移入编辑模式或数据与存储设置。 |
| **P1** | Settings · `packages/workbench/src/settings/HostAccessPage.tsx:79-94` | 公开 Host 关闭时仍平铺监听地址（`127.0.0.1/0.0.0.0/::`）、端口、HTTPS Origin 输入框。 | 仅在开启「允许浏览器访问」后平滑展开网络配置（并默认收起高级 Origin 选项）。 |
| **P1** | Notes · `plugins/notes/src/ui/NotesModule.tsx:615-740`、`NoteInspector.tsx:81-91` | 切到 `Wiki` 或 `记忆` 时左侧 264px 笔记文件树仍死占宽度；`记忆` 内部再套 7 个子标签；检查器「历史」页仅有一句引导语占位。 | `Wiki`/`记忆` 视图自动让出左侧笔记树空间；收敛 `记忆` 子标签层级；检查器移除空壳「历史」Tab 改为头部直达链接。 |
| **P1** | Automations · `plugins/automations/src/ui/PlanDirectory.tsx:297-369` | 页头塞入 4 个按钮（`刷新目录`/`从模板新建`/`新建状态观察`/`新建计划`），筛选栏挤入 6 个控件。 | 合并创建入口为「新建计划」（内含模板/状态观察选择），去掉手动刷新，收纳次要筛选进「筛选」弹层。 |
| **P1** | Ledger · `plugins/ledger/src/ui/ImportWizard.tsx:267-296`、`Budgets.tsx:188`、`Records.tsx:377` | 导入修复表对支出/收入行仍展示「转入账户/转入金额」与无关的夏令时「重复时刻」；预算页无选中项仍显示禁用「批量编辑」；宽屏无筛选仍显示「清除筛选」。 | 按行类型与实际诊断条件按需显露字段；无选中/无筛选时隐藏对应条。 |
| **P1** | SSH / HomeCLI / Versioning · `HostEditorDialog.tsx:680`、`SshModule.tsx:510`、`MonitorSidebar.tsx:104`、`HomecliModule.tsx:1657`、`VersioningModule.tsx:439`、`SyncPage.tsx:167` | SSH 展示不可改的只读 `xterm-256color` 框、单按钮「导入」设置页与「GPU: 本采样器未提供」；HomeCLI 分段「终端」与 `PanelRight` 按钮功能重复；Versioning 提交历史页展示无效的文件搜索框，未配置远端时展示 4 个禁用同步按钮。 | 移除只读/无效/重复控件；未配置同步时聚焦引导卡片；HomeCLI 将辅助工具栏做成可再次点击收回的独立切换器。 |
| **P2** | Notifications / Focus / Gateway / Tasks / Safe | 0 未读仍启用「全部标为已读」；Focus 未开始仍显示 Reset；Gateway 默认展开 JSON 能力测试台；Tasks 每条普通任务都标「人工任务」且空依赖区常驻双卡片；Safe 编辑器底栏重复放「锁定保险箱」。 | 按状态按需显现或折叠次要功能，空依赖区收敛为单行 `+ 添加前后置关系`。 |

### 原则 3 — 能替人做的，就直接做

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | Notes · `plugins/notes/src/ui/NoteDialogs.tsx:61-119`、`NotesModule.tsx:941` | 点「新建笔记」弹出 3 字段模态框，未填文件名无法提交。 | 一键在当前目录创建无标题笔记并直接聚焦标题/正文；「从模板新建」作为次入口。 |
| **P0** | Versioning · `plugins/versioning/src/ui/VersioningModule.tsx:254-258` | 文件历史页点击「编辑当前文件」只切去 `notes` 不传 `file`，打开的还是上次笔记。 | 跳转前调用 `requestOpenPath(file, true)` 直达目标文件。 |
| **P1** | Web / Safe · `apps/web/src/session-screen.tsx:34-56`、`SafeModule.tsx:275-305` | Web 登录与保险箱解锁输入框均无 `autoFocus`；Web 提交立刻清空输入（遇网络抖动须重新粘贴），显示 Key 是独立宽按钮。 | 加 `autoFocus`、输入框内联眼睛切换图标，仅成功或鉴权明确拒绝后清空输入。 |
| **P1** | Mail · `MailAccountDialog.tsx:223-231`、`MailAiAssistant.tsx:75-87`、`MailSubsetSettings.tsx:190-248` | 添加邮箱进入「测试连接」步还需多点一次按钮；邮件 AI 需手动在只读文本框里划选文字再点采用；中断的备份恢复要求用户人工默记上次勾选批次。 | 进入验证步自动发起连接测试；AI 默认预选清洗后正文；持久化中断批次支持一键续跑。 |
| **P1** | Notes / Inbox · `NoteInspector.tsx:130`、`InboxModule.tsx:687-698` | 笔记检查器点关联任务不深链该任务；收件箱转任务有「打开原任务」，转笔记/档案却无直达按钮。 | 分别补齐 `requestOpenTask(x.id)` 与「打开原笔记 / 打开原档案」深链。 |
| **P1** | Automations / Versioning / HomeCLI / Safe | 自动化新建强制以暂停态保存；Versioning 缺「全部暂存/全部取消暂存」且同步远端+认证被迫两步保存；HomeCLI 删活跃 Space 仅禁用按钮无操作入口；Safe 用户名/网址/邮箱/电话无一键复制。 | 自动化提供智能「创建后立即启用」开关；Versioning 补全批量暂存与合并配置流；HomeCLI 提供「查看/停止活跃会话」直达；Safe 全字段加 `CopyFeedbackButton`。 |

### 原则 4 — 同一件事，处处一样

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | UI / Shell / Editor · `feedback.tsx:125`、`SettingsModule.tsx:124`、`ReminderToasts.tsx:39`、`desktop/renderer/main.tsx:146`、`RichMarkdownEditor.tsx:633`、`PlanDirectory.tsx` | 3 个 `WorkbenchToaster` 全硬编码浅色且在右下角重叠 + 编辑器内第 4 个 `<Toaster>` + Automations 无 Toast + Notes 删除用静态 `<p>`。 | 全工作台统一为顶层单实例自适应深浅色 `WorkbenchToaster`，删除其余 3 处。 |
| **P0** | Launch · `packages/workbench/src/launch/LaunchPage.tsx:163` | 错误横幅关闭按钮误用 `AlertCircle` 图标而非 `X`。 | 改为 `X`。 |
| **P0** | Ledger · `plugins/ledger/src/ui/Records.tsx:121-127,349-378` | 同一筛选栏内类型/账户/开关立即生效，而搜索/日期/高级筛选要点「应用筛选」才生效。 | 统一为防抖即时筛选（日期选定即生效）。 |
| **P0** | Tasks · `plugins/tasks/src/ui/TaskDetail.tsx:453-464` | 评论框「发表评论并关闭完成」绕过 `useTaskStatusChanges`，没有勾选完成时的 5 秒撤销窗。 | 统一经 `onStatus(updated, "completed")` 执行。 |
| **P1** | UI / 全仓 · 控件与菜单分裂 | `MotionDialog`/`ActionButton`/`IconActionButton` 与 `Dialog`/`Button`/`IconButton` 双轨并存；15+ 处混用原生 `<select>`/`<input role="switch">`/`<input type="search">`；Tasks 与 Automations 用居中 Modal 当右键/更多菜单，Notes 手写无翻转 `<div>` 菜单；SSH 窄屏右面板抽屉误用 `side="left"`；Safe 设置「立即锁定」误用 `Settings` 图标；Inbox 转任务用富文本编辑器而转笔记/档案退回 `<textarea>`；`NotificationBell` 与 `HealthModule` 通知文案/能力不一且前者不遵循 Vault 时区。 | 清理双轨孤立组件；全仓统一 `Select` / `ChoiceSwitch` / `Segmented` / `SearchBox` / `CopyFeedbackButton` / `AnchoredPopover` / `CaptureBodyInput`；修正图标、抽屉方向与时区格式化。 |

### 原则 5 — 按下去有回应，再按能收回

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | Safe · `plugins/safe/src/ui/SafeModule.tsx:91-95,275-305` | 解锁提交无 `loading` 态且立即清空密码；锁定态下不轮询也不倒计时，`30s` 冷却提示永久卡死。 | 补齐 `unlocking` 加载态与客户端 1 秒倒计时（归零自动刷新状态）。 |
| **P0** | Inbox / Automations · `InboxModule.tsx:485,641,699`、`PlanDirectory.tsx:204-255` | 收件箱归档/批量归档无 Toast、无 Undo、批量归档无禁用保护；自动化所有增删改启停与「立即运行」均无 Toast/Undo 反馈。 | 接入统一 Toast + 5 秒撤销与异步 `busy`/`loading` 保护。 |
| **P1** | Shell / Settings · `RangeField.tsx`、`SettingsModule.tsx`、`ShellBars.tsx` (`ThemeToggle`)、`QuickCapture.tsx`、`HealthModule.tsx`、`CommandPalette.tsx` | 滑块每拖动 1px 就打一次 IPC，但主题/外观反而等 IPC 返回才生效且 `ThemeToggle` 吞掉错误；`QuickCapture` 保存无确认且缺 `loading`/`busy`；Health 恢复动作与 CommandPalette 外部命令 `.catch(() => undefined)` 静默吞错。 | 外观/主题乐观更新（失败回滚+错误提示），滑块释放/防抖落盘；所有异步动作补齐 `loading`、成功确认与失败告警。 |
| **P1** | Notes / Tasks / Versioning · `NoteDocument.tsx:273`、`TaskDetail.tsx:479`、`VersioningModule.tsx:99-116`、`SyncPage.tsx:168` | 笔记源码模式错误禁用工具栏 Undo/Redo；任务评论空内容按钮仍可点却静默无反应；Versioning `useAct()` 全无 `busy`/loading/toast，`SyncPage` 点击 4 按钮全部禁用却不知哪个在跑。 | 解除源码模式 Undo/Redo 限制；空输入禁用或校验提示；补齐每操作 `loading` 态与完成提示。 |
| **P2** | UI / Safe · `SwipeActionRow.tsx:168-180`、`PersonalWorkspace.tsx:706` | 右滑越过阈值无视觉反馈；Safe 复制密码已设 30s 清除却未展示倒计时。 | 补 `[data-armed]` 视觉强调与 30 秒剪贴板倒计时胶囊。 |

### 原则 6 — 不打断人手上的事

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | Safe · `plugins/safe/src/ui/PersonalWorkspace.tsx:228-241` | 每次新增或保存条目都调用 `setCatalog(null)` + 清空 `query` 与 `tagFilter`，整页闪白并毁掉用户搜索上下文。 | 就地刷新数据不置空 `catalog`，保留搜索词与标签筛选。 |
| **P1** | Shell · `QuickCapture.tsx:25-29`、`VaultSwitchDialog.tsx:60`、`desktop/renderer/main.tsx:165` | `QuickCapture` 按 Esc/取消立刻清空已写段落；切 Vault 执行 `window.location.reload()` 全窗白屏重载。 | 关闭时保留草稿（仅成功提交或显式清空时重置）；切 Vault 改为 React 状态+缓存切换，零重载。 |
| **P1** | Tasks · `TaskQuickAdd.tsx:162-200`、`TaskDetail.tsx:267-284` | 快速新建改目录弹全屏模态框；详情改日期把用户抛进完整编辑弹窗。 | 改为锚定就地弹层，改完焦点留在原位。 |
| **P2** | Shell / UI · `CommandPalette.tsx:170,329`、`Combobox.tsx:75` | 搜索每敲一字就闪「没有找到结果」且跳过 1 字中文；`Combobox` 被 Tab 路过即自动弹出列表。 | Stale-while-revalidate 保留旧结果 + 放开 1 字 CJK 搜索；`Combobox` 改为点击/输入/方向键打开。 |

### 原则 7 — 常用的好做，会丢东西的难误碰

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | SSH · `plugins/ssh/src/ui/ConnectionWorkspace.tsx:395,455` | 关标签会检查活跃终端，但点分屏 `X` 或「断开」直接杀死正在跑的远端 shell，零确认零撤销。 | 复用 `closeImpact` 活跃进程检查，有活跃 shell 时给精准确认。 |
| **P0** | Versioning · `plugins/versioning/src/ui/versioning.css:209,346` | 窄屏/手机下侧栏常驻 185–250px，把 diff 阅读区压扁到不足半屏。 | 窄屏切换为 `MasterDetailPane` / `SlideDrawer`。 |
| **P1** | Ledger · `plugins/ledger/src/ui/Records.tsx:475-623` | 表格行尾平铺 6 个按钮（300px 宽），复制无撤销，删除单笔记录却要勾选→批量删除→预览→确认（4 步）。 | 收敛为「编辑 + 更多菜单（含直接单条删除）」+ 复制撤销提示。 |
| **P1** | Home / Health / Settings / Safe / HomeCLI | 习惯 `×`、健康通知 `Trash2`、外观/编辑器「恢复默认」、Focus「Reset」、HomeCLI 删参数/环境变量均零确认零撤销；Safe 编辑器底栏「锁定保险箱」跳过 `dirty` 检查直接丢草稿。 | 可逆操作全补 5 秒 Undo Toast；Safe 编辑器移除底栏锁库按钮或接入未保存守卫。 |

### 原则 8 — 界面自己说明自己

| 级别 | 模块与代码定位 | 现状与用户痛点 | 推荐最小改法 |
| --- | --- | --- | --- |
| **P0** | UI / Shell · `packages/ui/src/styles/components/core.css:1445-1448`、`shell.css:3117-3122` | 全局样式一刀切 `display: none` 隐藏了所有 `PageHead` 说明、`Field` 说明与 `FocusCard` 提示，表单约束被静默吞没。 | 删除全局 `display: none` 补丁，改为源头精简 JSX，只留真正有用的字段约束说明。 |
| **P0** | 全仓术语与黑话泄漏 | `Vault`/`Engine`/`HC`/`Space`/`worktree`/`L0`/`compile`/`墓碑`/`删除代次`/`缓存代`/`同步游标`/`受管凭证`/`账本字典`/`Mail 子集`/`原发生`/`受理检查结束`/`停止接单`/`硬依赖`/`期望开启`/`VISIBLE AND RECOVERABLE`/原始 UUID（`operationId`/`occurrenceId`/`instanceId`/`itemId`/`sessionId`）/原始字节数（`14,234,567 字节`/`B/s`）/未格式化 UTC 时间与 `quick` 源码键。 | 按 [design.md 文案净化词典](design.md#二全仓文案与术语净化词典) 全面替换为自然中文与人类可读单位，排障字段收纳至折叠「技术详情」。 |
| **P1** | Automations / Tasks / Notes / Versioning | 自动化保存禁用无行内原因提示、全局暂停确认按钮无主次样式；Tasks 批量按钮文字写死「全选 / 全不选」、`EarlyTaskCompletionDialog` 未格式化 `waitingReasons`；Notes `VAULT 文件` 标题竟是死 `<button>`；Versioning 冲突文件胶囊无完成度、同词两译（`共同基线` vs `共同祖先`）、`.hu-version-v9-stats` 无样式。 | 补全行内校验、动态标签、统一词表与语义色值。 |

---

## 三、支柱二审计：全仓「按状态变化」动效盘点

### 1. 现有动效基础设施与断层全景
- **共享 Token**：`tokens.css:55-64` 与 `motion.tsx:7-18` 定义了 `--motion-fast: 120ms` / `enter: 180ms` / `exit: 144ms` / `move: 220ms` / `peer: 200ms` / `reduced-fade: 80ms` / `stagger: 30ms` 与 `--ease-out` / `--ease-in-out`，**但缺少 Apple 物理弹簧曲线（`linear()`）与独立退场减速曲线（`--ease-exit`）**。
- **孤立/僵尸原语**：`[data-huhu-popover]`（`core.css:1089`）、`[data-stagger-enter]`（`core.css:1099`）、`MotionDialog`、`MotionSurface` 全仓 **0 使用**。
- **硬编码散落计时与重复 Keyframe**：
  - 3 套重复旋转动画：`hu-spin`（`base.css:36`）、`spin` / `execution-spin`（`global.css:21,36`）、`hu-mail-refresh-spin`（`mail.css:464`，硬编码 `800ms`）。
  - 散落硬编码：`vendor-overrides.css`（`cubic-bezier(0.2, 0.8, 0.2, 1)`、`height 180ms`）、`overlays.css:70`（`.toast` `slide-in 0.15s ease-out` 与 `vendor-overrides.css` 冲突）、`overlays.css:408`（`ease-out`/`ease-in`）、`toggle.css:20`（`0.12s`）、`core.css:56,1144`（`0.12s`、`90ms`）、`notes.css:392`（`knowledge-slide 0.14s`）、`tasks.css:870`（`tasks-fresh 1.3s`）、`task-graph.css:102`（`0.2s`）、`ssh/menus.css:125`（`0.15s`/`0.1s`）。
- **10 大模块样式表近乎零过渡**：`tasks.css`、`inbox.css`、`automations.css`、`notes.css`、`editor.css`、`ledger.css`、`safe.css`、`ssh.css`、`files.css`、`workbench.css`、`sync-page.css` 合计超过 10,000 行 CSS，日常交互状态过渡几乎全为 0ms 硬切。

### 2. 按「状态变化」分类的问题明细

| 状态变化类别 | 现状问题与典型位置 | 用户视觉体验缺陷 |
| --- | --- | --- |
| **1. 出现与消失（弹窗 / 抽屉 / 浮层 / 横幅 / 侧栏）** | ① 30+ 处条件挂载 `<Dialog open>`（Web 登录/退出、TabStrip、Dashboard、McpSources、Tasks 3 处、Inbox 4 处、Notes 全套、Automations 10+ 处）导致关闭 0ms 消失；② `HostAccessPage`/`OccurrenceHistory`/`RunsPanel` 退场未用 `useRetainedValue` 导致内容在淡出途中闪空；③ **全仓所有 Popover/ContextMenu/DateFields/Combobox/CommandPalette 列表 0ms 闪现闪灭**；④ `NoteInspector` 退场 0ms 且宽屏第一帧重排 330px；⑤ Shell 聚焦模式、侧栏折叠、Banner、`DataTable` 批量条、Mail 窄屏账号栏、SSH 桌面右侧栏、HomeCLI 侧栏/工具栏均 0ms 硬切。 | 浮层与面板没有「从触发处长出、回触发处收起」的空间因果，关闭时突然蒸发或内容闪空。 |
| **2. 移动与导航切换（模块 / 子页 / 标签 / 排序 / 主从）** | ① `CrossfadeSwitch` `zoom` 从 `scale(0.055)`（5.5%）拉大整屏；`peer` 用机械 `linear`；② `Notes` 顶视图与记忆 7 子页、`Automations` 3 子页、`Health`、`Storage`、`SSH` 设置与连接进度、`PluginCenter` 详情未接入平滑过渡；③ `TabStrip` 新增/关闭/切换与关闭图标无过渡；④ `HomeCLI` 主动把 `.hu-segmented-indicator` 设为 `display: none` 退回硬跳底线；⑤ `SortableList` 抬起无微过渡；⑥ `Tasks` 完成 5 秒后任务从列表直接蒸发（缺 `CollapsibleRow` 折叠）；⑦ `Versioning` 暂存/取消暂存行直接消失。 | 切换不知前后层级关系，列表条目消失时下方条目瞬间向上撞击。 |
| **3. 变大小与展开折叠（手风琴 / 树 / 详情 / 表单条件段）** | ① `Tasks` 子链/分组/文件夹树、`Notes` 档案侧栏、`Inbox` 待处理 `<details>`、`Mail` 正文展开/供应商组、`Ledger` 高级筛选与收支/转账切换、`Automations` 编辑器动作/调度切换、`FormDialog` 高级折叠均 0ms 撑开；② `StepFlow` 横滑平滑但高度突变导致底部按钮跳动；③ `ChoiceSegmented` 首次渲染非首项时可能从 `x=0` 滑入。 | 展开瞬间整屏内容突兀下推，阅读位置丢失。 |
| **4. 换内容与换图标** | ① `CopyFeedbackButton`（Copy↔Check）、`ThemeToggle`（Sun↔Moon）、`Safe` 显隐密码（Eye↔EyeOff + 密文↔明文）、`Tasks`/`HabitsCard` 勾选圆圈与勾号、`Inbox` 转换完成态、`Versioning`/`SSH` 排序箭头均 0ms 硬替换；② `Tasks`/`Notes`/`Mail` 多处用两颗 SVG 条件互换而非旋转同一颗 Chevron；③ `HomeCLI` 同文件 1 颗 Chevron 有过渡而另 3 颗无过渡；④ `SSH` 折角 `rotate(-90deg)` 无过渡。 | 状态变化毫无质感，用户难以察觉刚刚图标已经变了。 |
| **5. 数值跳动与等宽稳态** | 缺少 `tabular-nums` 导致数字跳动引发横向抖动：`swipe-categories.css`（`.hu-swipe-count`）、`HabitsCard`（`done/total`）、`DataTable` 批量计数、`WebLogin` 冷却倒计时、`StoragePage`/`VaultPage` 指标、`Mail` 时间戳与往来计数、`Ledger` 总计/预算进度/日历格、`Safe` 计数与审计时间、`SSH` 文件大小/修改时间/认证倒计时、`Versioning` diff 增删统计/冲突进度/Ahead-Behind。 | 倒计时、计数器与统计值跳动时相邻文字左右颤动。 |
| **6. 按下、悬停与聚焦** | ① `TasksNav` 悬停将 `.tasks-folder-actions` `inline-size` 从 `0` 改为 `24px`，**每次划过导致整行文字与计数左移 24px 抖动**；② `DataTable` 行与操作、`TabStrip` 项、`SwipeCategoryBar` 标签、`Mail`/`SSH`/`HomeCLI`/`Safe`/`Inbox`/`Versioning` 列表行与显露操作均 0ms 闪变；③ `core.css:1461` 广撒网给所有 `button/tab/.hu-card` 挂 `transition: transform`，与 WAAPI 存在潜在冲突；④ 独立变换属性（`scale`/`rotate`）未统一声明基态单位变换。 | 指针掠过生硬或引发抖动，缺乏 Apple 级细腻触感。 |
| **7. 跟手与可打断（Direct Manipulation & Interruptibility）** | ① `Dialog.tsx:95-131` 快速开关重入时硬编码从 `opacity: 0, scale(0.98)` 重播，产生明显闪跳（不如 `SlideDrawer`）；② `CrossfadeSwitch` 中途再切把新离场层强重置回 `opacity: 1`；③ `MasterDetailPane` `stack` 模式缺左边缘跟手右滑返回；④ `SlideDrawer` 缺触摸跟手滑出关闭；⑤ `AppShell` 侧栏拖宽缺 `setPointerCapture`/`pointercancel`/拖拽态反馈/双击重置；⑥ `SwipeActionRow` 右滑越阈无视觉武装反馈。 | 快速连点闪跳，触屏无法像原生 App 那样跟手推拉。 |
| **8. 加载、完成与出错** | ① 桌面/Web 启动页借用带收件箱图标的 `EmptyState`；② `DataTable` 重拉白屏；③ `Tasks` 骨架无微光、`Inbox`/`Notes`/`Versioning`/`HomeCLI` 加载为裸 `<p>…</p>`；④ `Health` 巡检球、`SSH` 连接点、`HomeCLI` 连接/等待态全静态无呼吸感；⑤ `Safe` 输错密码无轻微水平抖动或平滑错误入场；⑥ `Ledger` ECharts 硬编码 `animation: false`。 | 异步过程死寂无反馈，或加载瞬间整页闪白。 |
| **9. 性能与合成层红线（Layout Thrashing）** | ① `collapsible-header.css:103` 滚动驱动动画改 `font-size`；② `ChoiceSegmented` (`controls.tsx:116`) 动画 `width`；③ `toggle.css:36,39` 按下动画 `width`；④ `CollapsibleRow.tsx:39` WAAPI 动画 `height`；⑤ `vendor-overrides.css:29` 动画 `height`；⑥ `MasterDetailPane.tsx:65` 动画整棵主列表 `filter: brightness(...)`；⑦ `MonitorSidebar` 柱条每秒改 `blockSize`；⑧ `swipe-categories.css:78,90` 闲置态常驻 `will-change: transform`。 | 长列表与高刷屏（120Hz）下触发每帧 Layout/Paint，掉帧与显存浪费。 |
| **10. 减少动态效果、主题与多视口/H5** | ① `base.css:3-6` 核弹规则冻死所有 Spinner、扼杀 Toast 80ms 淡变、漏掉伪元素 `::before`/`::after`/`::backdrop`；② `versioning.css:382` 局部核弹覆盖；③ 多处模块只检查 `@media` 忽略 `data-motion="reduced"`；④ `apps/web/index.html` 缺 `viewport-fit=cover`，全仓 0 条 `safe-area-inset-*`；⑤ `core.css:1253` `.hu-app { min-width: 360px }` 导致 320px 手机横向溢出；⑥ 桌面 `minWidth: 800` 与 `SlideDrawer` `< 820px` 断点冲突；⑦ `WorkbenchTourDialog` 导航点 25×30px 低于 44px 触控标准；⑧ `Safe` 弹窗宽死锁 `560px` 手机溢出。 | 开启减少动效后加载指示卡死，手机 H5 刘海/底条遮挡与 320px 溢出。 |
