# Task 02 · Tasks 统一打磨第二批：清零 nx06-UI 与 nx08 全部审查缺陷（t26f/report01）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26j`（`codex-tasks-polish`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`，当前提交 `afd5118b`）
- 派发单：`t26j/task02.md`
- 回执：`t26j/report02.md`（完成后原子写入）

## 任务目标

完整修复独立审查 `t26f/report01.md` 中关于 `nx06-UI` 与 `nx08` 的全部 **3 项 P1 + 4 项 P2 + 2 项项目规范 + 月历完成色 + 2 项 E2E 修正**，补齐回归单测并在 `feat/wave-tasks` 上提交一次干净修复。

> **隔离边界**：可修改 `packages/contracts/src/task-*.ts`、`plugins/tasks/*`、`plugins/automations/src/ui/*`（仅当复用/导出提醒意图辅助时；**不要改 `plugins/ssh/*`、`plugins/homecli/*`、`plugins/versioning/*`、`packages/workbench/*` 或 `packages/ui/*`**，避免与并行 `wave-motion` 冲突）及 `tests/e2e/workflows/{task-journey,automation-center}.spec.ts`（E2E 只写不跑）。
> 顺带在 `plugins/automations/src/ui/i18n.ts` 的 `reasons` 中补齐 `"target-preflight-incomplete": "并发变化频繁，目标预检尚未完成"`（防止新后端原因码裸露）。

## 逐项必须修复清单（详见 `t26f/report01.md`）

1. **[P1 · 1 · 分类删除冻结首次呈现的 `deletePreview` 快照]**
   - 位置参考：`plugins/tasks/src/ui/TaskOrganization.tsx:126–129,147–153,171–179,270–274`。
   - 要求：弹窗打开并首次收到预览数据时即冻结预览快照（`treeVersion`、`graphVersion`、`tasks`、计数）；期间外部编辑/移入触发实体事件刷新查询时，绝不静默替换弹窗待提交的预览快照；用户确认提交必须使用首次展示并核对的冻结快照，若后端返回冲突或检测到变化则明确提示重新预览再确认。补齐「无缓存首次打开 -> 预览加载后外部修改刷新 -> 提交仍使用原预览快照」回归单测。

2. **[P1 · 2 · 批量提前完成绑定已披露等待项 ID 并按全局时区展示 `startAt` 未来时刻]**
   - 位置参考：`packages/contracts/src/task-mutations.ts`、`plugins/tasks/src/engine/task-batch.ts:69–94`、`plugins/tasks/src/ui/TaskOrganization.tsx:105–107,131,185–199,283–289`、`plugins/tasks/src/ui/format.ts:30–33`。
   - 要求：
     - 将批量提前完成确认从粗糙的整组布尔 `confirmEarlyCompletion` 升级为绑定明确已披露等待项集合（例如 `confirmedEarlyTaskIds: string[]`，按未发布无兼容原则直接替换并同步所有调用方与测试）；引擎投影时如果某项在等待但不在 `confirmedEarlyTaskIds` 中，拒绝整组并返回新的待确认等待清单，绝不静默提前完成弹窗未披露的新增等待项；
     - 保留并按工作台全局时区格式化 `startAt` 原因中的具体未来时刻（不要在 `readableReason` 里剥掉具体时刻）。补齐 Engine + UI 回归单测。

3. **[P1 · 3 + 规范 #2 · 提醒创建复用 `uncertainPlanWrite` / 意图恢复逻辑，关弹窗不丢未知结果意图]**
   - 位置参考：`plugins/tasks/src/ui/TaskReminderPlans.tsx:22–56,94–140`、`plugins/automations/src/ui/TaskReminderEditor.tsx:19–65`、`plugins/automations/src/ui/plan-write.ts:3–6`、`plugins/automations/src/ui/use-draft-dismissal.tsx:84–122`。
   - 要求：不要在 `TaskReminderPlans.tsx` 重复实现一套脆弱的意图/错误分类状态机；复用 `automations` 已有的未知写入判定与草稿离场/保留逻辑（或抽出清晰共享辅助），使首次提交结果未知后即使用户取消/关闭/按 Esc 关闭弹窗再重开，仍保留原未知意图与核对入口，绝不会生成第二个 `planId`，同时与明确新建另一条独立提醒区分开。补齐「未知结果 -> 关闭弹窗 -> 重开仍核对原意图不建第二计划」回归单测。

4. **[P2 · 1 · 删除恢复因 `treeVersion` 变化跳过删空夹时必须显式反馈并保留恢复/重预览入口]**
   - 位置参考：`plugins/tasks/src/engine/task-deletion.ts:158–169,356–379`、`plugins/tasks/src/ui/TaskOrganization.tsx:29–48,149–151,292–314`。
   - 要求：当所有任务已移除并清边、但最终移除空分类树因 `treeVersion` 变化被拦截时，保留树版本保护，在回执中明确给出分类未移除的原因（如 `folderConflictReason` 或明确项状态），UI 清晰告知用户分类未移除及提供重新预览/删除入口，刷新后恢复条也不静默吞掉未结清的分类删除操作。补齐 Engine + UI 回归单测。

5. **[P2 · 2 · 夹内手工排序验证读集并原子批量发布顺序（不逐项发布半批）]**
   - 位置参考：`plugins/tasks/src/ui/useTaskOrdering.ts:14–27,46–70`、`plugins/tasks/src/engine/task-batch.ts`、`packages/contracts/src/task-mutations.ts`、`plugins/tasks/src/engine/index.ts`。
   - 要求：新增或扩展原子批量重排能力（例如 `tasks.batch.reorder`，带 `folderId`、有序任务 ID 列表及逐项 `expectedVersion`，走 Vault 事务/操作日志与图队列一次校验全部受影响项并原子提交发布，不允许逐项调用 `tasks.update` 发布中间态或半批）；前端 `useTaskOrdering.ts` 改为调用该原子批量顺序能力（验证决定相对位置的相关邻居版本），冲突时整次拒绝并重读列表。补齐 Engine + UI 回归单测。

6. **[P2 · 3 · 详情创建启用提醒禁止已过时刻]**
   - 位置参考：`plugins/tasks/src/ui/TaskReminderPlans.tsx:33–43,119–140`、`plugins/automations/src/ui/TaskReminderEditor.tsx:23–25,90–94`。
   - 要求：对齐已确认原型与自动化中心，详情创建新提醒前校验所选时刻必须在未来（按全局时区解析后的绝对时刻 > 当前时间），过去时刻拒绝提交并给出清晰就地提示。补齐单测。

7. **[P2 · 4 · 分类复制后打开新副本分类；批量移动按可见顺序追加到目标夹末尾]**
   - 位置参考：`plugins/tasks/src/ui/TaskOrganization.tsx:168–170,185–193`、`plugins/tasks/src/ui/TasksModule.tsx:360–373,687–691`、`plugins/tasks/src/engine/task-batch.ts:101–112`。
   - 要求：
     - 分类复制成功后展示可读的新分类名称（而非仅裸露技术 ID），并支持/直接导航打开新复制出的分类（对齐原型 `actions.js:410–437`）；
     - `tasks.batch.move` 移动任务进入目标分类时，按提交的可见顺序重新分配目标分类末尾的新 `order` 值（大于目标夹现有最大 `order`），确保跨夹移动不会用旧夹 `order` 穿插打乱目标夹顺序。补齐 Engine + UI 回归单测。

8. **[规范 #1 · 新组织弹窗、复制回执与提醒创建弹窗统一受控 `open` + `onClosed` 144ms 离场]**
   - 位置参考：`plugins/tasks/src/ui/TasksModule.tsx:360–373,635–659,675–691`、`plugins/tasks/src/ui/TaskOrganization.tsx:217–245`、`plugins/tasks/src/ui/TaskReminderPlans.tsx:105–144`。
   - 要求：改用受控 `open` + `onClosed` 在离场动画结束后再卸载/清理状态，不再直接条件卸载跳过共享 `Dialog` 144ms 离场；保持取消初焦与忙碌防重入。

9. **[月历完成日标记色对齐原型]**
   - 位置参考：`plugins/tasks/src/ui/TaskCalendar.tsx`、`plugins/tasks/src/ui/tasks.css:264–272`（对比 `prototype/style.css:949–963`）。
   - 要求：月格仅有完成日标记时，明确赋予完成色 class/token（不要误命中 warning 截止色选择器），保持截止日与完成日视觉、形状与文字三者均清晰可辨。

10. **[E2E 脚本修正（只写不跑）]**
    - `tests/e2e/workflows/automation-center.spec.ts:995–1009`（场景「任务月历选日创建和统一提醒」）：修复暂停计划误断言 `time[datetime]` 的静态错误，改为断言「何时执行」格式化段落 +「未安排」+「启用」并保留接口 `planId`/`revision`/`trigger` 断言；同时使用确定性夹具日期/时钟避免午夜跨日抖动，并限定活跃层 `.tasks-views > [data-layer="active"]`。
    - `tests/e2e/workflows/task-journey.spec.ts:1865–1973`（场景「复制分类、批量串联和删除恢复」）：将所有菜单/列表/工具条定位限定到 `.tasks-views > [data-layer="active"]`，并通过结构化属性或分类接口定位新副本分类（不靠中文提示字符串 `split`）。

## 验证与交付要求

- **定向单测（共享锁串行逐文件运行）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  跑通修改涉及的全部 `plugins/tasks/test/*` 与 `plugins/automations/test/*` 单测文件（含 `service.test.ts`、`persistence-http.test.ts`、`tasks-module.test.tsx`、`task-reminder-plans.test.tsx`、`ui-shared.test.ts` 等）。
- **单包 typecheck 与静态检查（共享锁串行）**：
  - `packages/contracts`、`plugins/tasks`（确认相对基线 0 新增诊断）、`plugins/automations`（如有改动）typecheck；
  - 改动文件 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint`（如有 CSS 改动）、5 项 CSS 门控、`git diff --check`、两条 E2E 语法校验。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-tasks` 上提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26j/report02.md`。
