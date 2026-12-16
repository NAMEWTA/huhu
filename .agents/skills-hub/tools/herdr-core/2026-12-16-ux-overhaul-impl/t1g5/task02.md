# task02.md 实施票 15：自动化中心计划抽屉、触发记录可读可改与新建周期提醒

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g5`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g5`（`codex-impl-e`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\report02.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/15-automation.md`
- Lead 回告方式 — 外部 Lead，发布 `report02.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 01（`SlideDrawer` 窗控安全区、`Disclosure`、`formatVaultInstant`）与票 05（`AutomationPlanFields.tsx` 清理、`schedule-summary.ts` 接入 `@huhu/ui/vault-time`、提醒支持 `daily`/`weekly`）均已验收通过

## 目标与输入

完整实施票据 `tasks/15-automation.md`（S14）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/15-automation.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§P）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§04、§05）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D02、D09）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/js/{plans,review}.js` & `prototype/css/{pages,layers}.css`
   - `AGENTS.md`（零兼容、样式层/类名/无裸色/`@huhu/ui/controls`、先查 `zh-modern-web-guidance`）
2. 核心交付内容：
   - **清除 `plugins/automations/src/ui/` 内全部 4 处原生 `<details>`（核对审计表）**：
     - `NewPlanDialog.tsx:56` → 改为 `AnchoredPopover` / 模板选择浮层（「从模板填入」）；
     - `NewPlanDialog.tsx:317` → 改为 `@huhu/ui` `Disclosure`（「更多动作选项」，校验错误自动展开并聚焦）；
     - `OccurrenceDetail.tsx:91` → 改为结构化运行结果摘要与逐项回执列表，失败动作与原因直达（不再塞入 `<details>` 原始 JSON/技术折叠）；
     - `PlanDirectory.tsx:682` → 移除面向用户的原始计划编号和修订技术折叠（编号与修订仅内部校验用）。
   - **计划抽屉与触发记录（S14）**：
     - 沿用票 01 `SlideDrawer` 安全区（窗控不遮挡抽屉标题与关闭按钮）与票 05 `AutomationPlanFields` + `schedule-summary`；抽屉打开即见下一次触发时间（`formatVaultInstant`，跨年带年）、当前状态与可执行动作（改期/编辑、暂停/恢复、安全删除确认——默认焦点在取消）。
     - 触发记录清晰呈现无记录、成功、失败、跳过状态；点击单条记录查看当时数据（历史记录不因后续排期改动而被改写）；从触发记录返回计划详情或列表时维持单一焦点锁，保留筛选和滚动位置，Esc 逐层退出回列表。
     - 只读、来源已删除与旧修订冲突不误写，未保存修改有保护。
   - **承接票 05 交接**：同步更新 `plugins/automations/src/ui/TaskReminderEditor.tsx` 与 `NewPlanDialog.tsx`，使自动化中心独立新建任务提醒时同样支持「一次性 / 每日 / 每周」（与票 05 任务详情和后端策略保持一致！），同时注意保持 `NewPlanDialog.tsx` 中现有模板代码干净（Inbox 模板移除将在下一波票 02 整域删除时统一清理，本轮勿删除无关模块引用以免破坏当前编译）。
   - 统一 `plugins/automations/src/ui/**` 中全部可见时刻为 `formatVaultInstant`（不出现系统本地 `toLocaleString` 或重复时区标签）。
   - 同步更新定向单测 `plugins/automations/test/plan-directory.test.ts`（及其他受影响的 `plugins/automations/test/` 用例），并在 `tests/e2e/workflows/automation-center.spec.ts` 新增/更新命名用例 `计划改期后核对原触发记录`（只写不跑）。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g3`/`t1g4` 100% 互斥）：
  - `plugins/automations/src/ui/**`
  - `plugins/automations/test/**`
  - `tests/e2e/workflows/automation-center.spec.ts`（只写不跑）
- 禁止改动：
  - **严禁触碰** `packages/workbench/**`、`packages/ui/**`、`plugins/tasks/**`、`plugins/homecli/**`、`plugins/notes/**`、`plugins/inbox/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g5`，完成后发布 `report02.md` 并在终端回告绝对路径与摘要后等待。
