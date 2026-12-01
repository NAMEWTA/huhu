# v0.0.1 反馈专项技术审计

调查基线：Huhu `main@a0ffef81b9f6901e734d7bb8070e0fa46cefee20`（`v0.0.1` 正式标签）。审计由 `huhu-development-gpt.md` 团队的只读调查角色（Codex `t24r` / `gpt-6.2-sol medium`，报告见 `.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md`）与 Lead 现场核实共同完成，并结合 `zh-modern-web-guidance`（`branded-select-styling`、`dialog`、`toolbar`、`menu`、`viewport-aware-dropdowns`、`content-first-noise-reduction`、`coordinate-global-events`）核对 Web 平台机制。

本轮为静态代码与上游对照审计，未改动业务代码、未在 Windows 实机复现运行；Windows 缩放像素、按钮热区与 Chromium 152 实机计算样式留待实施验收实测。

---

## 1. 桌面标题栏叠层与模态遮罩冲突（图 1）

### 代码事实
- **Main 进程窗口控制叠层**：`apps/desktop/src/main/window-chrome.ts:8–25` 使用 `titleBarStyle: "hidden"`，在 `win32`/`linux` 传入 `titleBarOverlay: { color: background, symbolColor: foreground, height: WINDOW_CHROME_HEIGHT }`，其中 `background` 是主题侧栏的不透明十六进制色；`apps/desktop/src/window-chrome-ipc.ts:1–9` 定义高度 `40px` 与 Windows 右侧回退留白 `160px`。`main/window-chrome.ts:38–72` 按主题调色板白名单校验并同步窗口叠层色，当前 IPC 不包含模态状态，也不允许透明色。
- **模态框渲染层级**：`packages/ui/src/components/Dialog.tsx:31–49` 调用原生 `dialog.showModal()`，`packages/ui/src/styles/components/overlays.css:230–252` 为顶层 `::backdrop` 绘制半透明暗化遮罩。Electron 的 OS `titleBarOverlay` 绘制在 WebContents 顶层之上，因此 DOM 标题栏被 `::backdrop` 暗化，而右上角 `- □ ×` 区域仍保持不透明浅底矩形。纯 CSS `z-index` 无法覆盖原生 `titleBarOverlay`。
- **顶栏布局与按钮位置**：`packages/workbench/src/shell/WindowTitleBar.tsx:38–69` 与 `packages/workbench/src/shell/shell.css:646–690` 使用 `env(titlebar-area-x/y/width/height)` 约束标题栏内容盒；`AppShell.tsx:206–214` 的同排控件在安全盒内，`AppShell.tsx:225–247` 的下一行标签栏右侧操作按钮（打开标签列表、切换侧栏、专注模式等）紧贴标题栏下方。图 1 蓝框中 `- □ ×` 正下方出现的模糊图标属于第二行标签栏右端按钮被遮罩暗化后的透出，但是否在特定 Windows DPI 下与 WCO 矩形边界产生挤压仍需实机验证。
- **上游参考**：`temp/sources/open-knowledge-latest`（`097499f376a521a4c991fefae153a5086817c51b`）同样使用主题不透明 `titleBarOverlay` 色，未实现模态遮罩透明同步。

### 根因与技术方案方向
- 根因：Windows/Linux 的 `titleBarOverlay.color` 为不透明色且不感知原生 `<dialog>::backdrop`。
- 主候选方案：将 `titleBarOverlay.color` 设为全透明 `#00000000`（保留 `symbolColor` 随主题/模态明暗对比），让底色完全由 WebContents 顶栏与原生 `<dialog>::backdrop` 统一合成；若 Windows DWM 合成/悬停状态在实机下存在异常，则回退为主进程按模态引用计数通过受白名单校验的 IPC 动态调用 `win.setTitleBarOverlay` 同步暗化底色与符号色。

---

## 2. 全仓 `<Select>` / `.hu-select` 垂直未居中（图 2、图 8、图 9）

### 代码事实
- **组件与全局样式**：`packages/ui/src/components/ui.tsx:4–6` 的 `<Select>` 直接输出 `<select className="hu-select ...">`；`packages/ui/src/styles/components/core.css:64–74,97–99` 对所有 `select` 设置 `padding: 0 10px; padding-right: 25px; width: 100%; min-height: var(--control-h);`（`--control-h = 36px`，见 `tokens.css:32`）。
- **Customizable Select 规则缺口**：`packages/ui/src/styles/components/view-etc.css:397–430` 启用：
  ```css
  @supports (appearance: base-select) {
    .hu-select,
    .hu-select::picker(select) {
      appearance: base-select;
    }
  }
  ```
  但未对关闭态 `.hu-select` 设置 `align-items: center`、合理的块向/行向内边距，也未对 `::picker-icon` 设垂直居中，导致在 Electron 44.9.1（Chromium `152.0.7977.167`）中：
  1. Blink `base-select` UA 默认为 `display: inline-flex; align-items: initial`；被作者 `padding: 0 10px` 与 `min-height: 36px` 覆盖后，内部文本行盒与 `::picker-icon` 全部顶在控件上边缘（图 2、8、9 现象完全一致）。
  2. 旧原生 `<select>` 遗留的 `padding-right: 25px` 叠在 `base-select` 内置 `::picker-icon` 右侧，使箭头无故偏离右边框过远。
- **全仓范围**：第一方生产 TSX 共 **82 个文件**，含 **90 处 `<Select>`** 与 **104 处裸 `<select>`**（另 1 处为 `ui.tsx` 的封装实现；`DateFields.tsx:144` 为日历月/年专用选择器）。
- **局部样式覆盖点**：`plugins/ledger/src/ui/ledger.css:31–35`（固定 `block-size: var(--control-h)`）、`plugins/inbox/src/ui/inbox.css:45`（`padding: 6px 8px; min-height: 30px`）、`plugins/versioning/src/ui/versioning.css:228`（`height: 33px`）、`plugins/tasks/src/ui/tasks.css:367,517`、`plugins/automations/src/ui/automations.css:592`、`plugins/notes/src/ui/notes.css:1602–1603`、`plugins/homecli/src/ui/homecli.css:458`、`plugins/safe/src/ui/safe.css:142`、`packages/workbench/src/shell/shell.css:396,3531,3713`。

### 根因与技术方案方向
- 在共享 CSS（覆盖 `.hu-select` 以及非特殊排除的裸 `select`，并结合 `branded-select-styling` 指南）的 `@supports (appearance: base-select)` 分支显式声明：
  - `display: inline-flex; align-items: center; gap: 8px; padding-block: 0; padding-inline: 10px;`
  - `::picker-icon { display: inline-flex; align-items: center; margin-inline-start: auto; flex: none; }`
  - 区分原生回退分支与 `base-select` 分支的 `padding-inline-end`，消除无意义的 25px 右留白；核对上述所有插件局部高度/内边距覆盖，避免二次破坏居中；同时审视无专用样式的裸 `<select>` 是否统一纳入共享样式或替换为 `<Select>`。

---

## 3. 全局统一时区（图 3、图 9）

### 代码事实
- **已有全局工作台时区**：`packages/workbench/src/settings/SettingsModule.tsx:30–47,171–249` 已提供「日期与时间 → 时区」设置项，经 `packages/contracts/src/settings.ts:38–53`（IANA 校验，默认系统时区）与 `packages/kernel/src/capabilities/system.ts:532–545,611–635` 持久化至 Vault `stateDir/settings.json`。`apps/engine/src/boot.ts:355–364` 动态读取该时区并注入任务、知识库、首页（`:567`）和自动化（`:625`），但未注入账本（`:378–379`）。
- **分散的局部时区修改入口**：
  1. `packages/ui/src/components/ScheduleSummary.tsx:14–32,72–102`：只要调用方传入 `onTimeZoneChange`，就在时间摘要下方渲染裸 `<details className="hu-schedule-zone"><summary>修改时区</summary><Field label="时区"><input .../></Field></details>`（即图 3 所示）。
  2. 调用链覆盖：
     - 一次性提醒与跟进：`plugins/tasks/src/ui/TaskReminderPlans.tsx`（注：`:49` 展示还调用了无显式时区的 `toLocaleString()`）、`plugins/tasks/src/ui/TaskFollowUp.tsx`、`plugins/automations/src/ui/TaskReminderEditor.tsx`、`plugins/automations/src/ui/PlanScheduleControls.tsx`。底层均将输入转为 UTC 绝对时刻存储执行。
     - Cron 与自动化规则：`plugins/automations/src/ui/CronScheduleFields.tsx`、`RuleDraftDialog.tsx`、`RuleEditor.tsx`、`PlanScheduleControls.tsx`。引擎 `plugins/automations/src/engine/service.ts:308,330` 与 `scheduler.ts:37–60` 当前读取规则自身持久化字段 `trigger.zone`，不监听工作台设置变更。
  3. 账本业务时区（图 9）：`plugins/ledger/src/ui/index.tsx:18,90–100,211–212,316–333` 在新建账本弹窗硬编码 4 个时区选项（含 `Asia/Taipei`）写入 `book.timeZone`。账本引擎 11 个模块（`store.ts`、`records.ts`、`accounts.ts`、`reports.ts`、`budgets.ts`、`loans.ts`、`recurring.ts`、`reconciliation-matches.ts`、`csv-export.ts`、`imports.ts`、`backup/index.ts`）均按账本时区计算自然日归集。
  4. 外部数据导入来源时区：`plugins/ledger/src/ui/ImportWizard.tsx:205` 与 `Backups.tsx:124–159,234` 用于解析第三方无偏移量账单或 HomiBook 备份，属外部原始数据解释参数。
- **平台语义对照**：按 `coordinate-global-events`（Temporal 指南），绝对时刻、IANA 壁钟日程、纯日历日期三类语义在 Huhu `DateFields.tsx` 中已明确区分，DST 跳时/重叠提示可继续保留，无需保留每处弹窗的「修改时区」输入。

### 需决策点
- Cron/自动化规则与账本是否均动态跟随全局设置时区，以及修改设置时区对已有账本历史业务日与已打开表单的处理语义（见 `decisions.md` Q01）。

---

## 4. 任务列表行首冗余完成圆圈（图 4）

### 代码事实
- `CompletionCircle` 定义于 `packages/ui/src/components/ui.tsx:75–97`，全仓第一方生产代码**唯一调用方**为 `plugins/tasks/src/ui/TaskViews.tsx:132–139`（含 `readOnly` 分支的禁用圆圈 `span`）。
- 紧邻其右侧的 `TaskStatusMenu`（`TaskViews.tsx:21–101`）已完整支持三态（`未开始` / `进行中` / `已完成`）、键盘导航（`ArrowDown/Up`、`Home/End`、`Esc` 回焦）、`pending`/`readOnly` 禁开与 Agent 任务未开始时禁直选「进行中」。
- 任务看板（`TaskBoard`）、任务详情（`TaskDetail.tsx:83`）均已只保留 `TaskStatusMenu`，没有双圆圈；首页小组件（`plugins/tasks/src/ui/HomeWidget.tsx:18–107`）有独立快捷完成按钮。
- 关联 CSS 与测试：`plugins/tasks/src/ui/tasks.css:62–75,170,527` 存在对应列宽/圆圈样式；`tests/e2e/workflows/tasks-layout.spec.ts:24,48,50,65`、`tests/e2e/a11y.spec.ts:92`、`tests/e2e/shell.spec.ts:127` 存在旧 checkbox 断言。

### 结论
- 按用户明确指令与「未发布不做兼容」原则：删除任务列表行首 `CompletionCircle` 及只读仿圆，彻底移除未被引用的 `CompletionCircle` 组件、导出与样式，收紧表格首列列宽；仅保留 `TaskStatusMenu` 作为唯一状态入口并更新对应 E2E 断言。

---

## 5. `homecli` 点击运行中 Agent 的交互与终端承载（图 5）

### 代码事实
- **Huhu 现状**：侧栏组件 `WorkbenchAgentTree`（`plugins/homecli/src/ui/HomecliModule.tsx:1142–1150`）点击条目调用 `chooseAgent`（`:856–887`）。只有当该 `sessionId` 已写入本地或远端 Huhu Space 布局时，才切到对应 Space 并聚焦终端；否则进入 `setAgentPeek`，主工作区保持空白，下方渲染只读快照卡片 `AgentPeek`（`WorkbenchAgentTree.tsx:185–274`，调用 `terminal.read` 显示 `<pre>` 文本并提供「固定」「标为已读」）。
- **现有底层终端传输能力已就绪**：`packages/ui/src/components/TerminalView.tsx:65,293` 通过 `/ws/terminal/:id` 连接 `xterm.js`；`plugins/homecli/src/engine/terminal-bridge.ts:132–170,224–245` 已支持通过 `HcMachines.terminal` 路由到本地 `tN` 或远端 `machine/tN` 的 `attachTerminal`（framed relay）；缺口仅在于：
  1. `hc-machines.ts:267–296` 的 `observeTerminal` 为外部未托管终端注册了 `observed: true`，`allowsInput` 明确拒绝输入；
  2. `HomecliModule.tsx` 缺少「无已绑定 Space 布局时在主工作区直接挂载交互式 `TerminalView`」的路径，反而落到了只读 `AgentPeek`。
- **Herdr App 上游对照**（`temp/sources/herdr-app-latest`，固定提交 `f1669660ad4449dd26d99846a347b5d03b118abd`）：
  - 主行与已入布局子项调用 `pane.focus`（`defaults/mods/agents/main.js:169,305` → `src/window.rs:3485` → `Model::focus_pane` `src/model.rs:509`），直接切换 Space/Tab 并聚焦真实窗格。
  - 未入布局的运行中终端调用 `terminal.peek`（`src/window.rs:4277`），打开的**不是静态文本卡**，而是直接通过 `Core::attach` + `Core::input`（`src/hc.rs:527`）接入的**真实实时交互终端**，并带「keep / 保留到 Space」动作（`defaults/mods/peek/main.js:32`）。

### 需决策点
- 未入布局运行中 Agent 的主工作区承载方式（直接主区附着交互终端 + 可选「保留到 Space」vs 自动建 Space）、外部运行中终端是否默认允许键盘输入、原「固定 / 标为已读」动作的去留（见 `decisions.md` Q03）。

---

## 6. `homecli` 远端机器（`ubuntu26`）Spaces 缺失（图 6）

### 代码事实
- **Huhu 现状**：`plugins/homecli/src/engine/spaces.ts:70–90,165–218` 与 `target-workspaces.ts:25–90` 只从当前 Huhu Vault 的 `stateDir/homecli/spaces` 与 Huhu 私有哈希文档 `h-<hash>` 读取 Space；`WorkbenchSpaces.tsx:197,220–250` 按 `machineId` 分组时，若 Vault 里没有绑定过 `ubuntu26` 的 Space，就只显示 `+ 在这里新建 Space`。与此同时，`workbench-agents.ts:221–274` 独立调用 `machine.list` + `terminal.list` 列出远端活跃终端（`ubuntu26/t23z`），二者数据源割裂。
- **Herdr App 上游对照**（`herdr-app` `f1669660ad4449dd26d99846a347b5d03b118abd` + `herdr-core` `779b86394f304f4b433b4db6ac9218005754857a`）：
  - `herdr-app` 使用每台 `herdr-core` 托管的通用版本化文档 **`herdr-app`**（`crates/herdr-core/src/api/doc.rs:4–39`，落盘于 `state/docs.json`），通过 `mirror_sync.rs:75–104`（`doc.get` / `doc.set` on remote）与 `mirror.rs:10–145` 跨机器合并各机器的 Space / Tab / Pane 布局，并在 `window.rs:2584–2641` 自动认领带 `herdr.space` / `herdr.tab` 标签的孤儿终端。
- **本机 `ubuntu26` 现场核实（Lead 2026-12-01）**：
  - 本机 `/home/wta/.local/state/herdr-core/default/docs.json` 确实存在 `herdr-app` 文档（`version: 92`，`value: { spaces: [...] }`），证实用户环境中真实使用 `herdr-app` 文档同步；
  - `hc get t23z --json` 显示 `t23z` 为运行中无标签会话（`labels: {}`、`cwd: "/home/wta/projects/huhu"`、`title: "Herdr-core workbench wave report02"`）。

### 需决策点
- Huhu `homecli` 发现并展示远端机器 Spaces 的策略（共享 `herdr-app` 布局文档双向同步 vs 只读发现/显式导入 vs 无文档时按活跃终端 `cwd` 派生）（见 `decisions.md` Q02）。

---

## 7. SSH 文件抽屉工具栏及全仓同类界面审美治理（图 7）

### 代码事实
- **直接范围**：`plugins/ssh/src/ui/ConnectionWorkspace.tsx:372` 在右侧抽屉挂载紧凑模式 `FilesPanel.tsx:581–643`（`FileWorkspace.tsx:234–265` 挂载独立页签版）。当前 `FilesPanel` 在顶部堆叠面包屑 + 两行按钮 + 巨大展开区 `<details className="ssh-file-tools">更多文件工具</details>`，内部又嵌套 `<details>远端 ZIP 归档</details>`（`ArchiveTools.tsx:14`）、`<details>文件后端</details>`（`FilesPanel.tsx:449`）、6 个超大换行按钮、重复「远端路径」输入和「递归搜索文件名」输入，把真正的文件列表挤到抽屉最底端。
- **上游与本仓基线**：
  - 本仓 `#20` 已确认原型（`.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/prototype/files.js:44–65`）已给出紧凑层次；
  - `temp/sources/termix-file-manager`（`5ce2d165`）：面包屑与可编辑路径合一的 AddressBar + 紧凑工具栏 + `DropdownMenu`；
  - `temp/sources/netcatty`（`9d579c10`）：按宽度自动收纳至溢出菜单 + 折叠长路径中间段 + 书签弹层；
  - `temp/sources/electerm`（`43ba6c79`）：历史/上级/主目录贴近地址栏 + 书签与文件行菜单分离；
  - `zh-modern-web-guidance`（`toolbar`、`menu`、`content-first-noise-reduction`、`viewport-aware-dropdowns`）：单行紧凑 `role="toolbar"`（按钮 `min-inline-size/min-block-size >= 24px`、`aria-label` + `title`）+ 末尾 `⋮` 溢出菜单（`popover="auto"` + `@supports (position-area: block-end)` 锚点定位及脚本回退）+ 高级操作（ZIP 归档、文件后端/sudo、新建符号链接）移入菜单触发的轻量弹层或对话框。
- **全仓裸 `<details>` 与按钮墙优先级清单**：
  - **高（抽屉直接范围）**：`FilesPanel.tsx:449,637`、`ArchiveTools.tsx:14`。
  - **高（SSH 同工作区相邻按钮墙/裸 `<details>`）**：`MonitorSidebar.tsx:89,112,211–254`、`TransferCenter.tsx:67,178–212`、`ForwardingPanel.tsx:320–345`、`WorkspaceRunView.tsx:316–360`、`SshSharedTools.tsx:107,127,143`。
  - **中（其他模块密集配置）**：`HcMachinesDialog.tsx:367,451`、`WorkbenchSpaces.tsx:250`、`Records.tsx:244`、`VersioningModule.tsx:391`、邮件各设置子页。
  - **低（合理信息披露）**：连接日志、图表数据表、引文折叠、法律/权限明细、共享表单 `高级` 折叠等。

### 需决策点
- 本次 Change 的 SSH 审美治理范围：覆盖文件面板 + SSH 相邻高优先面板，还是仅限文件面板（见 `decisions.md` Q04）。

---

## 附录：第一方生产代码 `<Select>` / `<select>` 清单摘要

共 **82 个文件**（90 处 `<Select>`，104 处裸 `<select>`，另有 1 处 `packages/ui/src/components/ui.tsx:6` 封装实现）：
- 共享与壳层（10 文件）：`packages/ui`（`DateFields.tsx`、`ui.tsx`）、`packages/workbench`（`McpSourceDialogs.tsx`、`McpSourcesPanel.tsx`、`SshHostGrants.tsx`、`WebSharePanel.tsx`、`DashboardCatalog.tsx`、`HomeModule.tsx`、`SettingsModule.tsx`、`StoragePage.tsx`）。
- 插件（72 文件）：`automations`（7）、`homecli`（7）、`inbox`（1）、`ledger`（12）、`mail`（5）、`notes`（11）、`safe`（3）、`ssh`（23）、`tasks`（3）。
完整逐行定位见 `.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md#附录--第一方-select-与裸-select-定位`。
