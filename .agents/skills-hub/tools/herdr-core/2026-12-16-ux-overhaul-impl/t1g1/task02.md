# task02.md 实施票 08：Home CLI 双行 Orca 主区、右侧工具抽屉与真实标签关闭

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g1`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g1`（`codex-impl-a`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report02.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/08-sessions.md`
- Lead 回告方式 — 外部 Lead，发布 `report02.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — `t1g1/report01.md`（票 01 已交付 `Disclosure` 与 `formatVaultInstant`）；同时承接 `t1g2/report01.md`（票 13 留给 `HomecliModule.tsx` 与 `workbench-tools.css` 的两项衔接）

## 目标与输入

完整实施票据 `tasks/08-sessions.md`（对应截图 S09、S10、S11、S12、S16，及 Q2/Q3 已确认方案）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/08-sessions.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§H、§C）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§01、§02、§04）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（S09–S12、S16）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/js/terminal.js` & `prototype/css/terminal.css`
   - `t1g2/report01.md`（消费 `HcMachinesDialog` 的 `onChanged(removedMachineId)` 并清理 `workbench-tools.css` 旧样式）
   - `AGENTS.md`（零兼容、样式层/类名/颜色/作者策略、`scripts/check-homecli-terminal-boundary.mjs`）
2. 核心交付内容：
   - **Orca 风格两行极简顶栏 + 最大化主终端区（S09、S16）**：
     - 彻底压缩 `HomecliModule.tsx` 中 6–7 行堆叠头部与 3 次重复路径为：第 1 行 36px 紧凑 Space 栏（侧栏开关 + Space 名 + 一次路径 + 新建会话 `+` + 右侧工具开关）+ 第 2 行 34px 标签栏（会话标签含状态点与 `×` + 右侧变更/历史快捷图标）；单窗格去掉多余的第三行窗格头和重复路径。
     - 右侧可折叠/可调宽 Orca 风格「工作区工具」抽屉承载 `文件 | 变更 | 历史`（共用宽度 220–560px 默认 310px，窄宽自动覆盖层，使用 `AdjustableSeparator` 支持键盘方向键/Home/End），应用票 01 的克制字阶（告别超大「工作区变更」标题！）。
   - **彻底移除丑陋的预览条与二选一关闭弹窗（S10、S11、S12，零兼容直接删除！）**：
     - 删除 `workspace-session-preview`（「放入当前标签 / 放入新标签 / 变更审查」及仅关预览的 `×`）——从树/搜索/链接打开任意有权的活会话时，以机器+Space+会话+进程代际为键，已有 placement 直接聚焦，无 placement 原子插入并选中真实唯一标签（即使无 `currentLeaf` 也能建首个标签）。
     - **彻底删除 `WorkspaceCloseDialog.tsx`**、`hide` /「仅收起视图」选项与分支！点击会话标签或窗格的 `×` 即直接执行统一关闭命令：先递增导航代次并取消迟到选中/重选（`requestedSession`、`browserRestore`、`lastLive`），校验权属与进程代际，普通会话经 Core 终止，任务持有会话走任务停止链（不完成任务），核实进程终态后再收敛布局与持久焦点（失败/待核实保留标签和重查入口，不静默降级为隐藏！）；外部 `hc run` 无终止权对象先进入只读观察态（带显式「返回」，无终止 `×`），明确接管授权后才转为普通可关标签；关闭最后一个标签后干净落到空态「新建会话」，切模块重进不会复活旧选择。
     - 同步处理远端 `target-workspaces` / `TargetWorkspaceCanvas` 的关闭语义一致。
   - **承接票 13 衔接**：
     - `HomecliModule.tsx` 消费 `HcMachinesDialog` 的 `onChanged(removedMachineId)`，当当前远端 Space 属于被删机器时自动切回本机有效 Space。
     - 清理 `plugins/homecli/src/ui/workbench-tools.css` 中的旧 `<details>` 样式。
   - **治理 Home CLI 剩余 4 处披露与统一 Vault 时间**：
     - `HcRuntimeStatus.tsx:90`（X：隐藏日常技术诊断，保留可复制脱敏错误）
     - `HistoryDetail.tsx:117`、`LaunchMenu.tsx:289`、`WorkbenchSpaces.tsx:429`（D：改用 `@huhu/ui` 的 `Disclosure` 组件！）
     - `HomecliSettingsPage.tsx`、`WorkbenchSpaces.tsx`、`HistoryPanel.tsx`、`HistoryDetail.tsx` 中的用户可见时刻统一改用 `@huhu/ui` 的 `formatVaultInstant`！
   - **更新/补齐 `plugins/homecli/test/` 中受影响的单测**（删除对 `WorkspaceCloseDialog`/`仅收起视图` 的旧断言，改为直接终止关闭、最后一个标签关到空态、防迟到导航复活的新断言！），并同步更新 `tests/e2e/agents/homecli-machines.spec.ts` / `tests/e2e/workflows/p7-sessions.spec.ts` 中过时的旧选择器（只改不跑 E2E）。

## 读写范围与产物

- 可写业务范围（严格限定）：
  - `plugins/homecli/**`（注意不要回退 `t1g2` 在 `HcMachinesDialog.tsx` 与 `hc-machines.ts` 已完成的票 13 改动，且本票只管会话/布局/UI/披露，不改动 `codex-dispatch.ts` / `dispatch.ts` / `dispatch-store.ts` 的受控派发核心——那留给 Wave 3 票 09–12！）
  - `tests/e2e/agents/homecli-machines.spec.ts`、`tests/e2e/workflows/p7-sessions.spec.ts`（只更新受影响选择器与新增命名用例，不运行）
- 禁止改动：
  - **严禁触碰** `plugins/tasks/**`、`packages/contracts/**`、`plugins/ssh/**`、`plugins/mail/**`、`plugins/ledger/**`、`apps/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g1`，完成后发布 `report02.md` 并在终端回告绝对路径与摘要后等待。
