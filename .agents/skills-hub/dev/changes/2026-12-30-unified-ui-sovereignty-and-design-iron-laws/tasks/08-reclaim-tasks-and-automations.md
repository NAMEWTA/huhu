# 08 收回 Tasks 与 Automations 前端至 `packages/ui`（含 `xyflow`、跨断线草稿与跨域视图槽）

- **规格**：[spec.md](../spec.md) S1、S2、S3、S4、S5、S8、S9（AC01、AC02、AC03、AC04、AC05、AC07、AC08、AC11、AC15、AC16）；[decisions.md](../decisions.md) D01、D03、D07、D14、D17
- **交付**：将 `plugins/tasks/src/ui/`（88 TS/TSX [16,053 LF]、12 CSS [1,639 LF]、23 测试）、`plugins/automations/src/ui/`（33 TS/TSX [4,784 LF]、1 CSS [345 LF]、9 测试）与原 `packages/workbench/src/AutomationPlanFields.tsx`（638 LF）完整收回至 `packages/ui/src/features/{tasks,automations}/`、`packages/ui/src/surfaces/xyflow/`、`packages/client-runtime/{src,test}/domains/{tasks,automations}/`、`packages/ui/test/features/{tasks,automations}/` 与 `tests/integration/{tasks,automations}/`；按 `VaultScope` + `WritableGenerationScope` 严格拆分快速草稿库绑定与可写连接；接入 `CrossDomainViewSlots`；拆解 **9 个**超限文件、拆分全部 **3 个**后端值混合测试并将 `dispatch-panel.test.tsx` 改接共享 DTO 类型；Lead 串行接入 `@xyflow/react@12.12.0`、`elkjs@0.12.1`（`ui`）及 `date-fns@^4.4.0`/`@date-fns/tz@^1.5.0` 与 `./domains/{tasks,automations}` 导出。
- **直接依赖**：
  - [05](05-editor-decycle-and-shared-pierre-surfaces.md)：无环 `@huhu/editor`（`tasks/compact.tsx` 消费）及票 01 纯调度契约、票 04 三寿命 `bindings/` 与 `CrossDomainViewSlots`
- **边界**：
  - 唯一写入范围：`packages/ui/src/features/{tasks,automations}/**`、`packages/ui/src/surfaces/xyflow/**`、`packages/client-runtime/{src,test}/domains/{tasks,automations}/**`、`packages/ui/test/features/{tasks,automations}/**`、`tests/integration/{tasks,automations}/**`、原 `plugins/{tasks,automations}/test/**`（3 个后端值混合测试拆分保留纯引擎断言，`dispatch-panel.test.tsx` 及全部 UI 测试迁出后清理原副本，`ui-shared.test.ts` 已在票 01 处理）、3 个业务 E2E：`tests/e2e/workflows/{task-journey,tasks-long-list,ui09-calendar-targets}.spec.ts`；**Lead 串行依赖锁**（解决 R3 B2）：Lead 串行向 `packages/ui/package.json` 登记 `@xyflow/react@12.12.0`、`elkjs@0.12.1`（及 UI 侧消费的 `date-fns`/`@date-fns/tz`），向 `packages/client-runtime/package.json` 登记域消费的 `date-fns`/`@date-fns/tz` 与 `./domains/{tasks,automations}` 并刷新锁文件（保留插件后端仍消费的日期依赖）；阶段验证消费 `@huhu/plugin-{tasks,automations}/{shared,manifest}` 使用独立阶段目标解析环境（严禁造 `ui → 旧插件` 环）。
  - **严格零横向耦合**：`features/tasks/` 与 `features/automations/` 零互相导入；跨域视图（`PlanScheduleControls`、`TaskRunDetails`、`AutomationPlanFields`）全走 `bindings/CrossDomainViewSlots` 懒注入。全部文件 `<= 450/500/400 LF`。
- **当前代码指针**（观察于 `baee3560`，含 **9** 个超限文件 + **3** 个后端值混合测试 + **1** 个仅引类型 UI 测试）：
  - Tasks 7 件：`TasksModule.tsx (912)`、`TaskEditor.tsx (912)`、`TaskGraphView.tsx (754)`、`TaskDetail.tsx (565)`、`TaskRows.tsx (565)`、`TaskOrganization.tsx (527)`、`TaskReminderPlans.tsx (477)`
  - Automations 2 件：`PlanDirectory.tsx (468)` + 原 `packages/workbench/src/AutomationPlanFields.tsx (638)`
  - 裸观察器 6 处：`tasks/{TaskGraphView.tsx:166,228,268, TaskDetail.tsx:139, columns.ts:116}`、`automations/PlanDirectoryList.tsx:24`
  - 关键源码：`tasks/task-drafts.ts:38–56,159–193`（跨断线库绑定与可写连接双寿命）、`tasks/HomeWidget.tsx:67,91–99`（5s 撤销/版本回读/提前完成确认）、`tasks/{TasksModule.tsx:63,138–143,TaskEditor.tsx:427–441,task-graph.css:2}`（保留 `@import "@xyflow/react/dist/base.css" layer(vendor)`）、`automations/PlanDirectoryList.tsx:213–251`、`tasks/i18n.ts:188`
  - 3 个后端值混合测试：`plugins/automations/test/scan.test.ts:5–7`、`plugins/tasks/test/{task-drafts-engine.test.ts:7–16,28, task-graph-scene.test.ts:7–12,38,303–304}`；1 个仅引引擎类型 UI 测试：`plugins/tasks/test/dispatch-panel.test.tsx:2,8–9`（改用共享 `TaskDispatchView`/`TaskRunSummary` 后迁 UI 测试，保留面板与草稿行为）

## 实施要点

1. **纯逻辑下沉至 `packages/client-runtime/{src,test}/domains/{tasks,automations}/`**：
   - 任务页投影、完成计划、草稿队列、路由选择、列宽、`taskRunLabel`、`describePlanTrigger`、计划校验与纯图节点/边结果（不含 `@xyflow/react`/`elkjs`）迁为无 DOM 纯模块并配纯 Node 单测；核对 `date-fns`/`@date-fns/tz` 消费边界不误删后端依赖。
2. **双寿命快速草稿保护与跨域视图槽（解决 R2 RB05）**：
   - 严格拆分原 `task-drafts.ts:38–56,159–193` 两个寿命：`bindTaskQuickDraftVault` 交付至 **`VaultScope`**（由票 06 挂于 `EngineProvider` 外跨断线存活，确保 A 库待写 → 断线 → provider 卸载 → 切 B 库仍阻断或按协议结算）；`TaskQuickDraftConnection` 交付至 **`WritableGenerationScope`**（仅桌面+就绪+可写+Tasks 活跃+代次匹配挂载，离场被拒绝不提前设快速录入状态）；
   - `features/automations/slots.ts` 导出 `PlanScheduleControls` 与归位后的 `AutomationPlanFields`；`features/tasks/slots.ts` 导出 `TaskRunDetails`，经 `CrossDomainViewSlots` 注册。
3. **`surfaces/xyflow/` 隔离、9 件超限拆解与 3+1 测试拆分重构（解决 R3 B2/M1/M3）**：
   - `@xyflow/react`、`@xyflow/react/dist/base.css`（`@import ... layer(vendor)`）、`elkjs/lib/elk-api.js` 与 `elkjs/lib/elk-worker.min.js?url` 唯一收口在 `surfaces/xyflow/`（旁侧工具栏全用原语），清除 6 处裸 `ResizeObserver`；附兄弟目录导入、深层重导与近似包名必败反例；
   - 全部 9 件超限拆至 `<= 450 LF`；`PlanDirectoryList` 迁 `SelectionCheckbox`（半选+原生 label）；保 Tasks 5s 撤销/版本回读/提前完成确认、IME 保护与多阶段离场守卫；`tasks/i18n.ts:188` 空值在渲染端用 `<EmptyDash />`；13 原 CSS 收敛为纯结构 `.layout.css`；
   - 拆分全部 **3 个**后端值混合测试：`automations/scan.test.ts`（引擎留插件、UI i18n 迁 UI）、`tasks/task-drafts-engine.test.ts`（保留草稿重启与拒写引擎断言，跨包集成入 `tests/integration/tasks/`）、`tasks/task-graph-scene.test.ts`（保留真实目录快照与懒加载所有权）；将仅引引擎类型的 `plugins/tasks/test/dispatch-panel.test.tsx` 改引共享 `TaskDispatchView`/`TaskRunSummary` 迁入 `packages/ui/test/features/tasks/`（保留面板与草稿行为）；迁移其余全部 23 + 9 项测试并清理原已迁出旧测试副本，同步 3 个 E2E spec。

## 验收

- [ ] `packages/ui/src/{features/{tasks,automations},surfaces/xyflow}/**` 与 `packages/client-runtime/src/domains/{tasks,automations}/**` 通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>`（两域零互相导入；**`features/{tasks,automations}/` 与纯域零直引 `xyflow`/`elkjs`**，`surfaces/xyflow/` 为唯一允许消费点，且在独立阶段解析环境下验净 `@huhu/plugin-{tasks,automations}/{shared,manifest}`）与 `check-css-governance.mjs <本票目标路径>`（0 错误）。
- [ ] 迁入的 23 Tasks（含改接共享类型的 `dispatch-panel.test.tsx`）+ 9 Automations 测试、纯 Node 域测试、拆分后的 3 个后端与 `tests/integration/{tasks,automations}/` 跨包测试、**`VaultScope` 跨断线草稿阻断序列与 `WritableGenerationScope` 重连核对测试**及 `CrossDomainViewSlots` 测试全绿。
- [ ] 9 个超限文件均已拆解，全部新文件 `<= 450/500/400 LF`。
