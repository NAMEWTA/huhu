# task01.md 面向 v0.0.1 实机 9 图反馈的只读代码与参考源码全景调查

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/manifest.tsv`
- terminal_address — `t24r`
- 身份核对 — 本机默认 `herdr-core`，worker 进程中 `HC_TERMINAL_ID` 应为 `t24r`（名称 `codex-v001-audit`，模型 `gpt-6.2-sol`，强度 `medium`）
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md`
- 业务票据和验收 — 无（前置只读调查，供新建 Change 的 `brief.md`、`decisions.md`、`spec.md` 与 `prototype/` 使用）
- Lead 回告方式 — 外部 Lead；写完终稿回执后在终端输出终稿回执绝对路径并停止等待
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 无（首次派发）

## 目标与输入

用户安装 `HUHU v0.0.1`（Windows）后提交 9 张批注截图，要求新建独立 Change 并按 `dev-workflow` / `dev-grill` / `dev-prototype` 完善全部文档与原型。请在**严格只读**前提下（不修改任何仓库业务文件），调查以下 7 个专题的代码事实、`temp/sources` 参考项目实现、影响范围以及真正需要 `dev-grill` 请用户裁决的产品取舍点：

1. **Windows 窗口标题栏控制覆盖层（`titleBarOverlay`）在打开模态 `<dialog>` 时右上角显示异常**（图 0）：
   - 查清 `apps/desktop/src/main/window-chrome.ts`、`apps/desktop/src/window-chrome-ipc.ts`、`packages/workbench/src/shell/`（顶栏组件、标题栏高度、右上角按钮留白、Modal/Dialog `::backdrop` 层级）以及 `temp/sources/open-knowledge-latest`（原适配来源）如何处理 Windows `titleBarOverlay` 与 `<dialog>::backdrop` 冲突（例如透明色 `#00000000` vs 跟随模态暗化 vs 标题栏高度/右上角按钮重叠）。
   - 同时检查图 0 右上角白框下方为何出现被遮挡/紧贴的顶栏按钮（查 `TitleBar` / `Shell` 右侧 `padding-inline-end` 或 `env(titlebar-area-width)`）。

2. **全仓所有 `<Select>` / `.hu-select` 下拉框文字与箭头未垂直居中**（图 1 任务执行方式、图 7 账本选择器、图 8 币种与业务时区）：
   - 查清 `packages/ui/src/components/ui.tsx`（或 `Select` 定义）、`packages/ui/src/styles/components/core.css`、`view-etc.css`、`tw.css` 与各插件 CSS 中影响 `select` / `.hu-select` 的全部样式（特别注意 `@supports (appearance: base-select)` 在 Chromium 152 / Electron 44 下的 UA 默认 `align-items`、`padding`、`line-height`、`height` / `min-height` 与 `::picker-icon` 布局）。
   - 盘点全仓原生 `<select>` 与 `<Select>` 的使用点，确认是否存在覆盖样式会再次破坏垂直居中。

3. **全局统一时区设置 vs 各模块重复的「修改时区 / 时区 / 业务时区」输入**（图 2 任务提醒/排期、图 8 账本新建）：
   - 查清设置页 `packages/workbench/src/settings/SettingsModule.tsx` 现有的工作台时区设置（持久化位置、能力名、默认值、跨模块消费链路）。
   - 盘点全仓所有渲染「修改时区」「时区」「业务时区」的组件与调用点（`ScheduleSummary.tsx`、`ScheduledInstantField`、`TaskReminderEditor.tsx`、`PlanScheduleControls.tsx`、`CronScheduleFields.tsx`、`RuleEditor.tsx`、`RuleDraftDialog.tsx`、`plugins/ledger/src/ui/`、`plugins/inbox/`、`plugins/notes/` 等）及其后端引擎依赖（例如自动化规则、一次性提醒、账本 `book.timeZone` 业务日切分）。
   - 明确哪些地方可直接完全移除每项时区输入改为读取工作台统一时区，以及哪些地方存在真正产品取舍（例如：账本 `业务时区` 是改为默认继承工作台时区并从创建弹窗隐藏，还是彻底统一为工作台时区？自动化规则是否允许隐藏单规则时区、全跟工作台时区？更改设置页全局时区后已有账本/已有定时规则如何表现？）。

4. **任务列表行冗余勾选圆圈（`CompletionCircle`）**（图 3）：
   - 查清 `plugins/tasks/src/ui/TaskViews.tsx` 及任务模块其他视图（看板、日历、详情抽屉、首页待办小组件 `Dashboard`、收件箱转换等）中 `CompletionCircle` 与 `TaskStatusMenu` 的全部使用点与测试/E2E 依赖。
   - 核对删除行首 `CompletionCircle` 仅保留 `TaskStatusMenu` 后，键盘操作、只读态、单测和 E2E 选择器（如 `role="checkbox"`）的受影响清单。

5. **`homecli` 点击 `Agents` 中运行中会话弹出只读预览卡，未像 `herdr-app` 一样直接打开真实终端**（图 4）：
   - 精读 `plugins/homecli/src/ui/`（`HomecliModule.tsx`、`WorkbenchAgents.tsx`、`WorkbenchSpaces.tsx` 及预览卡组件）与 `temp/sources/herdr-app-latest` 源码，准确对比：
     - Huhu 当前点击 `Agents` 行触发了什么（为何出现带「固定 / 标为已读」的卡片而主区空白）？
     - `herdr-app-latest` 点击 `Agents` 列表中的任意运行中终端（本机或远端 machine，例如 `ubuntu26/t23z`）的完整交互逻辑是什么（切到对应 Space？无对应 Space 时如何处理？在当前 Space 的分栏/标签直接打开真实终端？如果是外部非本 Vault 创建的终端如何 attach？）？
     - Huhu 的 `TerminalView` + Engine `/ws/terminal/:id` 是否已支持 attach 任意宿主 `herdr-core` 运行中终端（含远端 `ubuntu26/t23z`），还是缺少某个桥接/能力？

6. **`homecli` 远端机器（如 `ubuntu26`）侧栏 `Spaces` 为空但下面有运行中 `ubuntu26/t23z`**（图 5）：
   - 精读 `plugins/homecli/src/engine/`（Space 存储、machine 同步、live terminals 发现）与 `temp/sources/herdr-app-latest` + `temp/sources/herdr-core-latest` 源码，准确查明：
     - `herdr-app` 是如何获取每台机器（本机 + 远端 `ubuntu26`）的 Spaces 列表的？（是读取 `herdr-core` 的 workspace/space API？读取 `~/.config/herdr/...`？还是从 live terminals 的 `cwd` 自动派生/补齐 Space？还是用户曾经在 `herdr-app` 打开过的 space 存在哪里？）
     - Huhu 当前为什么在 `ubuntu26` 下只显示 `+ 在这里新建 Space` 而看不到已有运行的 Space？给出准确的机制对比与可选方案。

7. **SSH 右侧文件抽屉 `▼ 更多文件工具` 裸 `<details>` + 超大按钮墙重构，及全仓同类 UI 巡检**（图 6）：
   - 精读 `plugins/ssh/src/ui/FilesPanel.tsx`、`ArchiveTools.tsx`、`ConnectionWorkspace.tsx`、`ssh.css`、`workbench.css`，对照 `temp/sources/termix-file-manager`、`temp/sources/netcatty`、`temp/sources/electerm` 及本仓 `#20` 确认原型 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/`，完整盘点：
     - `FilesPanel.tsx` 当前有哪些功能动作（路径导航、历史前进/后退/上级/主目录、刷新、显示隐藏、新建文件/文件夹/软链、上传、收藏夹、远端 ZIP 归档、文件后端切换、递归搜索、独立标签打开等），哪些高频应以紧凑图标按钮/面包屑可编辑地址栏呈现，哪些低频应收入「更多（`⋯`）」弹出菜单或独立轻量弹层/工具栏，彻底消除裸 `<details>` 和巨型按钮堆叠。
     - 顺带盘点全仓（重点 SSH 隧道/监控/传输中心、Ledger、Homecli、Notes）中还残存哪些同样难看的裸 `<details>` + 堆叠按钮墙（仅列事实清单与分级，供用户决定本次是否一并纳入）。

## 读写范围与产物

- 可读范围 — Huhu 全仓源码、`temp/sources/herdr-app-latest`、`temp/sources/herdr-core-latest`、`temp/sources/open-knowledge-latest`、`temp/sources/termix-file-manager`、`temp/sources/netcatty`、`temp/sources/electerm`、`.agents/dev/changes/`
- 可写业务范围 — 无（纯只读调查，仅写回执文件 `report01.md`）
- 禁止改动 — 不得编辑任何代码、配置或 Change 文档；不得运行构建/测试；不得启动其他 agent
- 预期产物 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md`

## 验收与验证

- 7 个专题全部有精确的文件路径、符号/行号、根因分析、参考源码对照（固定文件定位）与待决产品取舍清单（明确区分“代码事实”与“需用户拍板的取舍”）。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID=t24r`、`task01.md`、`active`。
2. 严禁修改 `topic.md`、`manifest.tsv`、`task01.md` 及任何仓库业务文件。
3. 终稿 `report01.md` 先写临时稿核对身份后以不覆盖方式发布，发布后在终端输出终稿绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change
- terminal_address — t24r
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<按专题 1–7 分节给出精确代码定位、根因、参考项目源码对照，以及“明确可直接执行 vs 需 dev-grill 确认的产品取舍”清单。>

## 阻碍与接续

<无阻碍写无。>

## Lead 验收

<worker 留空。>
```
