# v0.0.1 反馈专项：产品决策记录

## 来源与目标

- 来源：2026-12-01（台北）本会话用户上传的 9 张 `v0.0.1` Windows 截图批注与指令，见 [原始反馈转录](source/feedback-2026-12-01.md) 与 [技术审计](audit.md)。
- 要解决的问题：修复 `v0.0.1` 上暴露的 7 类桌面交互、全局表单组件、时区一致性、任务行控件、`homecli` 远端 Space 与实时终端接入、以及 SSH 文件抽屉视觉与交互缺陷。
- 本次完成表现：先就仍存在产品取舍的 4 个问题完成 `dev-grill` 对齐，再交付完整的 `spec.md`、可离线交互核验的 `prototype/index.html`、`prototype-review.md`、`plan.md`、`tasks/` 与同名 `evidences/`；经用户确认原型版本后进入实施。

## 已确认

- **D01 独立新 Change**：所有文档、原型、任务与验收报告落在 `.agents/dev/changes/2026-12-01-v001-ux-repair/`，不修改已归档或已完成的旧 Change。（来源：用户 2026-12-01 指令）
- **D02 窗口标题栏与模态框遮罩和谐显示（图 1）**：修复 Windows/Linux 下 `titleBarOverlay` 在原生 `<dialog>::backdrop` 上方呈现不透明亮色矩形的视觉断层，并核验顶部右侧 WCO 留白与下排标签栏按钮边界。（来源：图 1 批注 + 审计 §1）
- **D03 全仓下拉选择框垂直居中（图 2、8、9）**：在共享样式层修复 `appearance: base-select` 垂直对齐与箭头间距，并核对全仓 82 个第一方 TSX 文件中的 `<Select>` 与裸 `<select>`，消除所有文字与箭头贴顶问题。（来源：图 2、8、9 批注 + 审计 §2）
- **D04 去除局部「修改时区」折叠（图 3）**：移除 `ScheduleSummary` 及任务提醒、跟进、自动化定时中的「修改时区」局部输入，以工作台「设置 → 日期与时间」为全局时区来源。（来源：图 3 批注 + 审计 §3；具体规则与账本边界见 [Q01](#q01-统一时区的模块覆盖与修改设置后的生效语义)）
- **D05 任务列表行首仅保留状态图标下拉（图 4）**：删除任务列表行首的 `CompletionCircle`（含只读态假圆圈）及无引用组件导出/样式，仅保留三态 `TaskStatusMenu`（未开始 / 进行中 / 已完成）。（来源：图 4 批注 + 审计 §4）
- **D06 homecli 移除只读预览卡、点击 Agent 直接接入真实 `hc` 交互终端（图 5）**：删除底部只读 `AgentPeek` 快照卡，点击运行中 Agent 按 `herdr-app` 交互逻辑直接聚焦或打开真实可交互的 `hc` 终端。（来源：图 5 批注 + 审计 §5；承载与权限细节见 [Q03](#q03-homecli-点击未入布局的运行中-agent-时的承载与输入权限)）
- **D07 SSH 文件抽屉视觉与交互重构（图 7）**：删除「更多文件工具」巨型展开框与嵌套裸 `<details>` 按钮墙，改为紧凑地址栏（面包屑与可编辑路径合一）+ 单行图标工具栏 + `⋮` 溢出菜单 + 轻量二级弹层。（来源：图 7 批注 + 审计 §7；SSH 相邻面板范围见 [Q04](#q04-按钮墙与裸-details-审美治理的本次范围)）
- **D08 未发布不做兼容**：所有替换直接删除旧代码、旧组件、旧样式与废弃断言，不保留过渡开关或旧数据迁移器。（来源：`AGENTS.md`）
- **D09 彻底单一全局时区（[Q01](#q01-统一时区的模块覆盖与修改设置后的生效语义)）**：全仓所有业务表单（提醒、跟进、自动化定时、新建账本、账本设置）移除时区选择，统一读取工作台「设置 → 日期与时间」全局时区；修改设置时区后，自动化定时规则与既有账本均动态按新时区重算触发时间与自然日归集；仅第三方账单与 HomiBook 外部导入保留「来源文件时区」。（来源：2026-12-01 第 1 轮答复 A1）
- **D10 `homecli` 不与 `herdr-app` 共享写入文档，以「每个运行中 Agent 都归属对应机器下的 Space」为心智模型（[Q02](#q02-homecli-远端机器-spaces-与-herdr-app-的同步策略)）**：不读写 `herdr-app` 的 `docs.json` 做双向协作；已连接机器（含远端 `ubuntu26`）上已启动的运行中 `hc` Agent 必须能在 `Spaces` 该机器下归属并可见其对应 Space。（来源：2026-12-01 第 1 轮答复 A2）
- **D11 `homecli` 移除只读预览卡及「固定/标为已读」，点击运行中 Agent 直接打开真实可交互 `hc` 终端（[Q03](#q03-homecli-点击未入布局的运行中-agent-时的承载与输入权限)）**：彻底删除 `AgentPeek` 与「固定」「标为已读」功能；点击运行中 Agent 直接在主工作区附着打开真实可交互 `hc` 终端（默认允许键盘输入，关闭仅 detach 不杀远端进程）。（来源：2026-12-01 第 1 轮答复 A3）
- **D12 SSH 文件面板与相邻 5 处高优先面板同批治理（[Q04](#q04-按钮墙与裸-details-审美治理的本次范围)）**：重做 SSH `FilesPanel`（抽屉 + 独立页签）与 `ArchiveTools`，并同批治理 `MonitorSidebar`、`TransferCenter`、`ForwardingPanel`、`WorkspaceRunView`、`SshSharedTools` 5 处相邻高优先按钮墙/裸 `<details>`。（来源：2026-12-01 第 1 轮答复 A4）
- **D13 `homecli` 活跃终端自动派生 Space 的生命周期（[Q05](#q05-homecli-自动发现远端本机活跃终端派生-space-的生命周期)）**：已连接机器（本机与远端如 `ubuntu26`）上在 Huhu 外启动的活跃 `hc` 终端，若其 `cwd` 未匹配该机器已保存 Space，则按规范目录动态派生 Space 并显示在 `Spaces` 该机器下（相同 `cwd` 的多个活跃终端归入同一 Space）；点击该 Space 或点击下方 Agent 均直接进入并打开真实可交互终端；顶部提供「保存为常用 Space」一键持久化；未手动保存的派生 Space 在其全部终端退出后自动收起，不留空目录。（来源：2026-12-01 第 2 轮答复 A1）

## 术语

- **工作台全局时区** → `settings.dateTime.zone`；适用领域：工作台设置及各消费模块；代码定位：`packages/contracts/src/settings.ts`、`packages/workbench/src/settings/SettingsModule.tsx`。
- **WCO / 窗口控制叠层** → Electron `titleBarOverlay`（Windows/Linux 右上角 `- □ ×` 原生绘制区）；适用领域：桌面端外壳；代码定位：`apps/desktop/src/main/window-chrome.ts`、`packages/workbench/src/shell/WindowTitleBar.tsx`。
- **`herdr-app` 共享布局文档** → 存放在每台 `herdr-core` `state/docs.json` 中键名为 `herdr-app` 的版本化 JSON 文档，记录该机器的 Spaces / Tabs / Panes；适用领域：`homecli`；参考定位：`temp/sources/herdr-app-latest/src/mirror_sync.rs`、`temp/sources/herdr-core-latest/crates/herdr-core/src/api/doc.rs`。
- **只读预览卡（待删）** → `AgentPeek`；适用领域：`homecli`；代码定位：`plugins/homecli/src/ui/WorkbenchAgentTree.tsx:185–274`。

## 当前问题前沿

- 空（第 1、2 轮 5 个产品取舍 `Q01`–`Q05` 已全部确认，见 `D01`–`D13`，可冻结 `spec.md`、制作确认原型并拆出实施票）。

## 待前置决定后再问

- 无。

## 明确不做

- 不修改已完成并入 `main` 的 4 个旧 Change 目录。
- 不改动任务看板、任务月历的交互模型，不重做首页仪表盘小组件的快捷完成按钮。
- 不将邮件正文引文折叠、账本报表展开数据表、关于页开源许可等合理信息披露强行改写。
- 本阶段不改动业务代码，待决策对齐、原型确认后再进入实施。

## 待查证事实

- Windows 实机 100%/125%/150% 缩放下 `titleBarOverlay` 透明色 `#00000000` 在 DWM 亮/暗主题与悬停态下的合成效果，以及 WCO 右侧边界与第二行标签栏按钮的实际几何（阻塞：实施期 U/T 票实测，不阻塞本轮产品决策）。
- Chromium 152 实机上 `appearance: base-select` 修正后的中英文与不同密度像素对齐（阻塞：实施期验证，不阻塞本轮产品决策）。

## 讨论记录

### Q01 统一时区的模块覆盖与修改设置后的生效语义

- 第 1 轮提问：已查明工作台「设置 → 日期与时间」已有全局时区（`settings.json`），当前有两类持久域数据仍独立带时区：一是自动化 Cron/任务扫描规则的 `trigger.zone`；二是账本（图 9 新建账本的「业务时区」），账本所有流水/对账/预算/报表均按该时区归集自然日；此外账本第三方 CSV/HomiBook 导入有「来源文件时区」用于解释无偏移量的外部记录。请问是否按以下方案统一：
  1. 移除提醒、跟进、自动化定时和**新建账本**中的所有时区输入，默认全部采用全局设置时区；
  2. 自动化定时规则**动态跟随**全局设置时区（修改设置时区后立即按新时区重算未来触发时间，已发生的历史记录不变）；
  3. 账本新建时自动继承当前全局时区且不在创建弹窗显示；修改全局设置时区时，已有账本**不**自动重算历史自然日（避免历史流水/对账/余额跨日跳动），如需调整个别异地账本仅在「账本设置」中修改（或者您希望连既有账本也一并动态跟随全局时区？）；
  4. 第三方账单/HomiBook 导入保留「导入数据来源时区」（默认预填全局时区）。
  - 依赖：无前置依赖。
  - 推荐：采用上述 1–4（新建统一无时区项、规则动态跟随、账本创建继承+设置页可改、导入保留来源解释）。
  - 理由与代价：既彻底消除所有日常表单里的局部时区控件、符合「设置里统一配一次」直觉，又避免更改系统/工作台时区时把已有账本的历史月结与对账日期意外串日；代价是如果用户确实跨时区搬家且想统一迁移旧账本日期，需要在账本设置里切一次（若用户更偏好彻底单一全局时区，也可直接让账本全部跟随全局时区，代码更简洁但历史日期会随设置变更重新归集）。
  - 影响范围：`packages/ui`（`ScheduleSummary`）、`plugins/tasks`、`plugins/automations`（UI 与调度器）、`plugins/ledger`（建账弹窗、账本设置与引擎）。
- 第 1 轮答复：选择「彻底单一全局时区：连既有账本也随全局设置变更动态重算自然日（仅外部导入保留来源时区）」。未提供额外理由（明确倾向彻底统一，不留局部或账本级覆盖）。来源：2026-12-01 本会话 `dev-grill` 第 1 轮 A1。影响：移除账本建账与账本设置的时区字段；`apps/engine/src/boot.ts` 将动态 `settingsZone` 注入 Ledger 引擎与 Automations 调度器；修改设置时区时同步重建 Cron 计划并失效 Ledger 查询缓存。

### Q02 `homecli` 远端机器 Spaces 与 `herdr-app` 的同步策略

- 第 1 轮提问：已查明本机 `ubuntu26` 的 `herdr-core` 状态目录中确实存在 `herdr-app` 共享布局文档（`docs.json` 键 `herdr-app`，`version: 92`），而 Huhu 之前只读 Vault 私有的 `SpaceStore` 与 `h-<hash>` 文档，导致你在 `herdr-app` 或远端打开的 Space 在 Huhu 中看不到。请问 `homecli` 对远端（及本机）Spaces 应采用哪种同步方式：
  - **选项 A（推荐）**：直接与 `herdr-core` 的 `herdr-app` 布局文档**双向共享同步**（完全复刻 `herdr-app` 的 `mirror_sync` 与带 `herdr.space/herdr.tab` 标签孤儿终端认领）。你在 `herdr-app` 与 Huhu 任一侧打开、编辑、关闭的 Space 实时互通。
  - **选项 B**：只读发现远端 `herdr-app` 的 Spaces 并列在机器下方，点击可打开或一键导入为当前 Vault 的 Space，但不回写 `herdr-app` 文档。
  - **选项 C**：除同步 `herdr-app` 文档外，若远端没有文档但存在运行中终端（如无标签的 `ubuntu26/t23z`），也按其 `cwd` 自动生成临时/持久 Space 挂在机器下。
  - 依赖：无前置依赖。
  - 推荐：选项 A（并与 Q03 配合：文档里已有的 Space 全部实时显示互通；纯裸跑、未归属任何 Space 的活跃终端点击即直接在主区打开真实终端，并提供「保留到 Space」按钮）。
  - 理由与代价：与用户「和 herdr-app 是一样的交互逻辑」完全一致，消除双份状态割裂；代价是 Huhu 与 `herdr-app` 共享同一份布局真源，在 Huhu 里删除/关闭 Space 也会同步反映到 `herdr-app`。
  - 影响范围：`plugins/homecli/src/engine/`（`spaces.ts`、`target-workspaces.ts`、`hc-machines.ts`）、`plugins/homecli/src/ui/`（`WorkbenchSpaces.tsx`、`HomecliModule.tsx`）。
- 第 1 轮答复：否决与 `herdr-app` 协作；用户明确原话：「不是让你与herdr-app协作，无需协作。我只是疑问 为什么 homecli 没有看到 已启动的远程的hc agent 但是space却没有？每个agent应该都是属于某个space吧？」。来源：2026-12-01 本会话 `dev-grill` 第 1 轮 A2。影响：不读写 `herdr-core` 的 `herdr-app` 文档；改为由 Huhu `homecli` 将各已连接机器上的活跃 `hc` 终端按目录归属至该机器下的 Space，解锁第 2 轮 [Q05](#q05-homecli-自动发现远端本机活跃终端派生-space-的生命周期)。

### Q03 `homecli` 点击未入布局的运行中 Agent 时的承载与输入权限

- 第 1 轮提问：已查明图 5 中点击的 `ubuntu26/t23z` 属于未写入任何 Space 布局的外部运行中终端；在真实 `herdr-app` 中，点击已在布局里的 Agent 直接跳转并聚焦对应 Space 窗格，点击未入布局的运行中终端则直接打开真实可交互 `hc` 终端（可键盘输入），并提供「保留到 Space」动作。另外 Huhu 目前禁止向非本 Vault 启动的外部终端发送键盘输入（`observed: true`）。请问是否按以下规则实现：
  1. 彻底删除底部只读预览卡（`AgentPeek`）；
  2. 点击已归属某 Space 的 Agent：直接切换到该 Space/Tab 并聚焦其交互终端窗格；
  3. 点击未归属任何 Space 的运行中 Agent：直接在主工作区附着打开真实可交互 `hc` 终端（**默认允许键盘输入**，保留进程代次校验与单输入租约，顶部提供「保留到 Space / 新建 Space」按钮，不擅自替用户新建持久 Space；关闭该临时附着视图只 detach，不 kill 远端进程）；
  4. 原预览卡上的「固定」「标为已读」移到侧栏 Agents 列表项的右键/悬停菜单中保留（还是您希望彻底去掉这两个标记？）。
  - 依赖：与 Q02 配合（互不阻塞）。
  - 推荐：采用上述 1–4（保留轻量行菜单里的固定/标为已读；默认允许交互输入；关闭临时视图仅 detach）。
  - 理由与代价：主工作区不再空白、点击即直接进入真实终端与 `herdr-app` 体验一致，同时避免点击看一眼就自动污染 Space 列表或误杀外部终端；代价是外部非 Vault 终端在已信任 `hc` 机器上默认可输入（需确保仅对已验证 Core/机器/进程代次的连接放行，且不提供误触 kill 按钮）。
  - 影响范围：`plugins/homecli/src/engine/`（`hc-machines.ts`、`terminal-bridge.ts`、`workbench-agents.ts`）、`plugins/homecli/src/ui/`（`HomecliModule.tsx`、`WorkbenchAgentTree.tsx`、`TargetWorkspaceCanvas.tsx`）。
- 第 1 轮答复：选择「主区直接附着打开真实可交互 hc 终端、默认可输入，且彻底移除『固定/标为已读』」。未提供额外理由。来源：2026-12-01 本会话 `dev-grill` 第 1 轮 A3。影响：删除 `AgentPeek` 组件及「固定」「标为已读」全部前后端状态与动作；点击任何运行中 Agent 直接进入其所属 Space（含自动发现的活跃终端 Space）并聚焦可交互 `TerminalView`。

### Q04 按钮墙与裸 `<details>` 审美治理的本次范围

- 第 1 轮提问：已全仓审计所有裸 `<details>` 与按钮墙。除图 7 直接指出的 SSH「文件」抽屉与独立文件页签（`FilesPanel` + `ArchiveTools`）外，同一 SSH 工作区内还有 5 处高优先的同类密集按钮墙 / 裸 `<details>`：`MonitorSidebar`（监控侧栏）、`TransferCenter`（传输中心）、`ForwardingPanel`（端口转发）、`WorkspaceRunView`（工作区运行配置）与 `SshSharedTools`（SSH 共享工具）。请问本次 Change 的界面重做范围选哪一项：
  - **选项 A（推荐）**：彻底重做 SSH 文件面板（右侧抽屉 + 独立文件页签 + ZIP 归档）为「可编辑面包屑地址栏 + 紧凑单行图标工具栏 + `⋮` 溢出菜单 + 轻量二级弹层」，并**同批统一治理上述 5 处 SSH 相邻高优先面板**，使整个 SSH 工作台审美一致；其他模块（如邮件设置、账本报表折叠表格）不动。
  - **选项 B**：仅重做 SSH 文件抽屉、独立文件页签与 ZIP 归档，不扩展到 SSH 其他面板。
  - 依赖：无前置依赖。
  - 推荐：选项 A。
  - 理由与代价：SSH 抽屉内「文件」「隧道」「监控」「传输」紧挨着彼此，只改文件页签会导致切到隔壁页签瞬间又看到同类按钮墙；同批治理只增加约 1 个中等前端原型与实施票据，就能把整个 SSH 工作台的交互质感一次拉齐。
  - 影响范围：`plugins/ssh/src/ui/`（`FilesPanel.tsx`、`ArchiveTools.tsx`、`MonitorSidebar.tsx`、`TransferCenter.tsx`、`ForwardingPanel.tsx`、`WorkspaceRunView.tsx`、`SshSharedTools.tsx` 及 `ssh.css` / `workbench.css`）。
- 第 1 轮答复：接受推荐选项 A（重做 SSH 文件面板并同批治理相邻 5 处高优先面板）。未提供额外理由。来源：2026-12-01 本会话 `dev-grill` 第 1 轮 A4。影响：本 Change 原型与实施覆盖 `FilesPanel`、`ArchiveTools`、`MonitorSidebar`、`TransferCenter`、`ForwardingPanel`、`WorkspaceRunView`、`SshSharedTools`。

### Q05 `homecli` 自动发现远端/本机活跃终端派生 Space 的生命周期

- 第 2 轮提问：按 Q02 与 Q03 结论，Huhu 不与 `herdr-app` 共享文档，而是让已连接机器（如 `ubuntu26`）上所有运行中的 `hc` Agent 都归属到该机器下的 Space（若其 `cwd` 尚未匹配已保存 Space，则按 `cwd` 目录在左侧 `Spaces` 该机器下呈现对应 Space，如 `/home/wta/projects/huhu` → `huhu`，相同目录的多个活跃终端归入同一 Space，点 Space 或点 Agent 都直接进入并打开真实可交互终端）。请问这类由运行中终端自动发现的 Space 应采用哪种生命周期：
  - **选项 A（推荐）**：**动态派生 + 一键保存为常用 Space**——只要该目录存在运行中终端就在 `Spaces` 下自动显示（带轻量「运行中」标识，顶部可一键保存为持久 Space）；若用户未保存且该目录下全部终端均已退出，则自动收起不留空目录。
  - **选项 B**：**首次发现即自动持久化**——自动写入当前 Vault 的 Space 列表，终端退出后仍保留在 `Spaces` 中，直到用户手动隐藏或删除。
  - 依赖：前置依赖 Q02（已决：不协作 `herdr-app`，按活跃 Agent 归属 Space）。
  - 推荐：选项 A。
  - 理由与代价：满足「每个运行中 Agent 都有明确归属的 Space」且随时可点击进入，同时避免在远端临时跑一次一次性命令就在 Vault 里永久堆积大量空目录；用户常用的项目点一次「保存 Space」即可持久保留。
  - 影响范围：`plugins/homecli/src/engine/workbench-agents.ts`、`plugins/homecli/src/engine/spaces.ts`、`plugins/homecli/src/ui/WorkbenchSpaces.tsx`、`plugins/homecli/src/ui/HomecliModule.tsx`。
- 第 2 轮答复：接受推荐选项 A（动态派生 + 一键保存为常用 Space；未保存的派生 Space 在全部终端结束后自动收起）。未提供额外理由。来源：2026-12-01 本会话 `dev-grill` 第 2 轮 A1。影响：最终锁定 `homecli` 远端/本机 Space 发现模型与主工作区交互终端入口，全部决策闭环。
