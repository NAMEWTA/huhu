# Task 02 · Tasks 组织操作与月历提醒审查修复

- 状态 `done`
- 工作分支 `feat/wave-tasks`，基线 `afd5118b`，提交 `026738115d57b844ea1f514a440bc8b8b9e1e6ff`
- 提交包含派发单列出的 10 项修复和 `target-preflight-incomplete` 中文文案。提交后工作树干净。

## 逐项交付

| 项 | 修复与回归证据 |
|---|---|
| 1 · 分类删除预览 | 首次可显示的数据即冻结分类树版本、图版本、逐项版本及计数。背景刷新期间仍提交已展示的预览，冲突后提供显式重新预览。`tasks-module.test.tsx` 覆盖无缓存打开、首份响应、外部更新、原快照提交和重新预览。 |
| 2 · 批量提前完成 | `confirmedEarlyTaskIds` 替换布尔确认。新增未确认等待项时引擎拒绝整组并返回最新待确认清单，界面按全局时区保留具体 `startAt`。`service.test.ts` 模拟两次确认间外部前置重开，`persistence-http.test.ts` 验证旧字段被拒，`tasks-module.test.tsx` 覆盖等待清单和返焦。 |
| 3 · 提醒意图恢复 | 详情与自动化中心共用提醒写入流程及未知结果判定。详情持有原意图，取消、Esc 或关闭后重开仍走核对，核对完成后可独立添加。未知的启用意图如果到期，核对只读取原计划。`task-reminder-plans.test.tsx` 覆盖三条关窗路径、意图重用、过期原计划查询及中心暂停创建。 |
| 4 · 分类删除恢复 | 任务和边已经清理、分类树版本冲突时，回执保留分类未移除的原因，刷新后恢复条仍可打开回执并重新预览。新操作移除分类后旧冲突从恢复条消失。`service.test.ts` 验证新服务实例读回同一记录，`tasks-module.test.tsx` 验证重新预览。 |
| 5 · 原子重排 | `tasks.batch.reorder` 校验夹内完整未完成任务版本和成员范围。复用图队列及 Vault 操作日志，事务期间读者看到旧投影，成功后发布新顺序。回滚成功的后置读集冲突返回版本冲突。`service.test.ts` 覆盖稀疏邻项、密集写入、事务内读取、一次仓储通知及外部变化回滚，HTTP 和 UI 单测覆盖实际入口。 |
| 6 · 提醒时间 | 新启用提醒的绝对时刻须严格晚于当前时间。表单在保存和读回意图时区分新建与核对。`task-reminder-plans.test.tsx` 覆盖过去、相等和表单打开后跨过时刻。 |
| 7 · 复制与移动落点 | 复制回执显示新分类名称并直接打开副本，E2E 使用结构化 `data-folder-id`。跨夹批量移动按提交顺序给目标夹末尾分配顺序值。`service.test.ts` 覆盖目标夹已有已完成任务，`tasks-module.test.tsx` 覆盖导航与按可见顺序发送。 |
| 8 · 受控离场 | 分类菜单、组织确认、分类编辑、复制回执和详情提醒通过共享 `open` 与 `onClosed` 离场。下一弹窗从离场回调启动。单测检查关闭中的原节点、取消初焦和忙碌防重入。 |
| 9 · 月历完成色 | 完成标记用 `--success-text`，截止标记用 `--warning-text`。保留 ✓、● 和日期按钮的状态名称。`tasks-module.test.tsx` 覆盖跨时区后的单独完成日和截止日。 |
| 10 · 两条 E2E | 月历脚本固定渲染时钟和完成夹具时间，暂停计划断言「何时执行」、未安排、启用及 API 身份。分类脚本限定活跃层内的菜单触发器、列表和批量工具，以结构化 ID 核对副本并断言移动后顺序。两条只更新和检查语法。 |

Automations 已显示 `target-preflight-incomplete` 对应的「并发变化频繁，目标预检尚未完成」。

## 验证

- 使用 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行逐文件执行 16 个 Tasks 和 Automations 定向测试文件，347 项通过。
- `packages/contracts` 类型检查通过。Tasks 与 Automations 各有 105 条既有 `vendor/cordis` 和 `vendor/cosmokit` 诊断，与基线逐条一致，新增 0 条。
- 28 个改动文件通过 `oxfmt --check`，改动 TypeScript 通过 `oxlint -c oxlint.json`，改动 CSS 通过 `stylelint`。
- 界面颜色、CSS 层、类名、归属和重复声明五项门控通过。`git diff --check`、提交差异检查以及两份 E2E 语法检查通过。
- 本任务的验证进程已结束。 [验收日志与类型基线](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-polish-t26j-task02)

## 未运行的验证

- Playwright E2E 按派发单只更新。对应场景是 `task-journey.spec.ts` 的「复制分类、批量串联和删除恢复」及 `automation-center.spec.ts` 的「任务月历选日创建和统一提醒」。
- 全仓单测、全仓 typecheck/lint、构建、打包、`knip` 和实机截图。

### Modern Web Guidance

- 执行 `search` 和 `retrieve`，检索对话框离场、焦点恢复、日历标记和未来时间校验。
- `animate-to-from-top-layer` 通过共享 Dialog 保留原生顶层与遮罩至退出结束。依据 “stays in the top layer for the duration of the animation”。
- `accessibility` 复用共享焦点移交，重新预览或新增等待项时把焦点移回取消。依据 “returns to the element that originally triggered the dialog box”。
- `forms` 在提醒时间字段旁显示明确的未来时刻校验。依据 “write clear error messages that explain how to fix the issue”。
- `coordinate-global-events` 复用已解析的绝对时刻和全局 IANA 时区，并用 `Intl` 格式化等待原因。依据 “for user-facing time displays instead of manual time calculations and padding”。

## Lead 验收

- 2026-12-02 18:36 Lead 核对：`02673811` 已落在 `feat/wave-tasks`，16 份单测 347/347 全通过、0 新增类型错误、全部格式/CSS/lint 与 E2E 语法全绿。回收 `t26j`（Context 83%），同步 `main@14a8b3d7` 进 `feat/wave-tasks`，并行派发 `t26n/task02.md` 复审 `afd5118b..02673811` 与 `codex-tasks-final` 闭合 `t26n/report01.md` 最后 8 项。
