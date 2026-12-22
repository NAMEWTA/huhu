# 07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿

规格：[spec.md](../spec.md) 第一节待办与自动化、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第一节 B8 与第二节第 3 条、[adversarial-review-codex-r3.md](../adversarial-review-codex-r3.md) M05。
共享上下文：[plan.md](../plan.md) 共享上下文（严禁静默改变既有任务失焦保存与撤权拒写行为）。
影响关系：消除任务冲突区裸露原始 `JSON.stringify` 与 `<textarea>` 的高危体验缺陷，并明确区分新建任务与既有任务保存契约及双宿主离线草稿隔离；不拆解 `TaskEditor.tsx` 巨石（巨石拆解与列表虚拟化归 `19`）。
交付：接入 `<ConflictResolver>` 以可视化字段级冲突对比替代 `JSON.stringify`（保留可复制抢救、取消离开、基于最新版本重提）；严分**新任务须主动点击确认创建**与**已有任务保留失焦/切换/离开受控保存与撤权拒写**；离线草稿按宿主严格分域——桌面端暂存 `.huhu/local/task-drafts/`、Web 端沿用按资料库与登录身份隔离的浏览器草稿，原身份恢复连接后先按原 `intentKey` 回查未决写入再对照最新版本；移除 `TaskDispatchPanel` 空态占位并修复 `TaskGraphView` 首帧 `clientWidth=0`。
直接依赖：[03](03-shared-ui-primitives-and-css-baseline.md) 的 `<ConflictResolver>` 与 `<KeyValueGrid>` 共享原语。
边界：唯一写入者覆盖 `plugins/tasks/src/ui/{TaskEditor,TaskDispatchPanel,TaskGraphView}.tsx`、桌面任务本地草稿暂存辅助与 `plugins/tasks/test/**`（含对应 E2E spec 编写）；复用现有 `packages/workbench/src/state/browser-drafts.ts` 身份隔离机制，不破坏既有 `tests/e2e/workflows/alignment-workbench.spec.ts:137-144,177-195`。
体验依据（UI 交互参考）：离线原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（`views-business.js` `renderTasksView`、`app.js` `tasks-*` / `focusout`）。
当前代码指针：`plugins/tasks/src/ui/TaskEditor.tsx:180-181,390-437,446-453,466-495,636-648,1020-1024,1066,1089-1095,1134-1141,1163-1164,1185-1194`、`packages/workbench/src/state/browser-drafts.ts:7-22,42-55`、`tests/e2e/workflows/alignment-workbench.spec.ts:137-144,177-195`；实施前复核行号。

## 实施要点
- 新任务编辑态失焦或切换时不自动调用创建接口，仅保留草稿并等待用户主动点击创建提交；已有任务完整保留失焦/切换/离开受控写回及撤权拒写行为。
- 桌面端 `.huhu/local/task-drafts/` 位于 `.huhu/local/` 内，天然排除在 Git 同步与备份包外；Web 端草稿键必须包含 `(vaultId, principal/identity)`，切换登录身份后旧身份草稿绝不可见。
- 断线期间产生未决写入的，在原身份重连后须先按原 `intentKey` 查询 `/api/v1/operations` 确认是否已落盘，再与服务端最新版本进入可视化冲突对比。

## 验收
- [x] 触发并发修改冲突时渲染字段级可视化差异表（零原始 `JSON.stringify`），用户可复制抢救、取消离开留在原页或基于新版本重新提交；由单测及拟新增 E2E spec 验证。
- [x] 新任务失焦不触发新建，主动提交才建单；已有任务失焦保存、撤权拒写与现有 `alignment-workbench.spec.ts` 回归全绿；由单测与 Lead 串行执行 E2E 验证。
- [x] 模拟断线留稿 → 离线重开 → Web 切换身份（旧稿不可见） → 切回原身份重连按原 `intentKey` 查回结果再对照最新版本全闭环通过；由单测及 E2E spec 验证。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/tasks/test/<文件>`；E2E 交 Lead 执行 `pnpm e2e tests/e2e/workflows/alignment-workbench.spec.ts` 及新增任务冲突/离线草稿 spec。
