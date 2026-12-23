REQUEST_CHANGES

# A07 返修独立只读复审

`t1gq`（`codex-review-2`）按 `task05.md` 复核 `t1gq/report04.md`、`t1gn/task07.md` 和 `t1gn/report07.md`。审查 `feat/a07-tasks-conflict-drafts` 的 `7704b669c7ecf388aa3f693b7c601d77b4c375bb..21c49f05fb474118fa5536ec263998c89bd4ea90`。基准是直接父提交及合并基点。以下行号指目标提交。

七项首审反例的原路径均已修复。B1、M3、M4 各有一条新增边界路径尚未关闭，建议返修后再合入。**新增 Blocker 0 项、Major 3 项、Minor 1 项。** 以下复现步骤来自对固定提交的静态推演。

## Major

### R1 · B1 的全局守卫会阻止从另一资料库切回待补写的库

- `plugins/tasks/src/ui/task-drafts.ts:10-19,27-31,50-66` 按库筛选缓存读取和重试，但全局退出参与者对所有非 navigation 请求只判断整个 pending.size。它跨卸载存活。`plugins/tasks/src/ui/TasksModule.tsx:121-132` 注册的当前库守卫通过也无法覆盖该否决。
- 沿用 `plugins/tasks/test/tasks-module.test.tsx:2812-2839` 的跨库场景。A 有写失败的稿，卸载 A，挂载 B。在第 2831 行模块导航通过后调用 `checkExitParticipants(localExitRequest("vault"))`，结果仍为 false。B 无权补写 A，A 的重试钩子已卸载。第 2834 行测试直接替换 endpoint，绕过了 `packages/workbench/src/shell/AppShell.tsx:244-253` 的真实切库检查。普通切库从 A 出发时本就受保护，此反例针对已经重挂到 B 的情形。
- `packages/workbench/src/state/exit-participants.ts:17-29` 和 `apps/desktop/src/renderer/main.tsx:85-98` 也说明全局否决会阻止关窗。应区分返回待恢复库与真正销毁窗口，允许安全切回 A 或提供可执行的恢复入口，继续保护未落盘数据。回归应经过真实参与者检查，验证 B 不读写 A、可返回 A、A 补写后方可正常关窗。

### R2 · M3 超限后继续修改，另存仍写出旧内容并报告成功

- `plugins/tasks/src/ui/TaskEditor.tsx:777-798,1237-1242,1313-1318` 仅在点击复制时保存一次 exportText，另存直接使用该字符串。编辑、采用新版和放弃修改均未使它失效。
- 让长正文触发标题冲突，在标题为 A 时点“复制本地修改”，出现超限提示。点“取消离开”，把标题改为 B，再点“另存完整草稿”。`TaskEditor.tsx:435-436,832,1160-1167,1333-1335` 允许继续编辑且冲突中不会失焦提交。导出仍含 A，界面却提示完整草稿已另存。此时用户据此放弃修改会丢失 B。
- 应在另存时取当前应抢救的完整稿，或在对应修订变化、恢复、放弃时撤销旧入口及成功提示。扩展 `plugins/tasks/test/tasks-module.test.tsx:2706-2747`，在超限与另存之间修改内容并核对文件全文，另测放弃后旧入口消失。

### R3 · M4 已确认的任务被删除后，重开会永久占用同一新建入口

- `plugins/tasks/src/ui/TaskEditor.tsx:175-179,400-416,603-619` 将 taskId 持久化，但 confirmedTask 只存在本次挂载中。任务创建响应丢失，原键回查已成功，提醒列表读取失败，关闭并重开之前另一端删除该任务。此时 `plugins/tasks/src/engine/service.ts:314-318` 的 tasks.read 返回 NOT_FOUND，流程到不了 setConfirmedTask。
- `TaskEditor.tsx:1367-1405` 仍以 creating 锁住整个表单，唯一的“放弃续办提醒并打开任务”又要求 confirmedTask。取消时 `TaskEditor.tsx:321-327` 将相同意图写回。再次点同一范围的加号只会恢复这条锁定记录，无法新建其他详情任务。`plugins/tasks/test/tasks-module.test.tsx:2778-2785` 只模拟了重开后任务可读。
- 对已持久化 taskId 的续办记录，应允许在读不到任务时保留重试，也能经明确确认仅放弃本地续办记录，不依赖打开已删除任务。不可自动清稿、把 NOT_FOUND 当成功或重发建单。补测删除后重开、失败仍保留、主动结束后同范围可正常新建，原任务创建次数始终为一。

## Minor

### R4 · 提醒意图测试仍无法识别补写时换键

`plugins/tasks/test/tasks-module.test.tsx:92,2767-2768,2803-2808` 将 createPlanIntentId 固定为同一字符串。即使补写误生成新提醒键，断言仍能通过。建议使用独立递增桩，取建单前持久化的实际 reminderIntentId，对照恢复后的 intentId 和 idempotencyKey，并断言生成次数。此项与 N1 的任务请求键是两个不同的生成器。

## 七项逐项核对

| 首审项 | 复审状态 | 核对依据 |
| --- | --- | --- |
| B1 | 原断线丢稿反例关闭，跨库守卫仍有 R1 | `plugins/tasks/src/ui/task-drafts.ts:7-67,84-97` 按库和资源跨客户端串行，缓冲最新修订，只有当前记录的成功结果可移除保护。重挂及每 3 秒补写。`plugins/tasks/test/tasks-module.test.tsx:2625-2655,2812-2840` 覆盖无击键恢复和旧修订迟到。保护限同一渲染进程。 |
| B2 | 关闭 | `plugins/tasks/src/ui/TasksModule.tsx:672-680,1244-1247`、`TaskEditor.tsx:256-258,407-412`、`TaskQuickAdd.tsx:83-87` 以持久稿的实际来源覆盖本次绑定，来源缺失不消费。资源与修订一致且无 attempt 才清理。双宿主测试 `plugins/tasks/test/tasks-module.test.tsx:2657-2679` 核对当场、重开及建单参数。 |
| M1 | 关闭 | `plugins/tasks/src/ui/TaskQuickAdd.tsx:39-43,88-121`、`task-drafts.ts:185-202` 以实例和资源令牌限制回查、后续读取、结果写回及通知，卸载清空令牌。`plugins/tasks/test/task-quick-add.test.tsx:310-341` 覆盖同一 endpoint 的两阶段晚到成功和失败。 |
| M2 | 关闭 | `plugins/tasks/src/ui/TaskEditor.tsx:910-915,1368-1375` 拦截表单提交，确认按钮保留原生键盘激活。快速栏仍有独立提交路径。单测 `plugins/tasks/test/tasks-module.test.tsx:2681-2704` 和 `tests/e2e/workflows/tasks-conflict-drafts.spec.ts:43-56` 核对空标签、加标签后再次 Enter 与确认后仅一条。 |
| M3 | 原假复制反例关闭，另存有 R2 | `plugins/tasks/src/ui/TaskEditor.tsx:779-797` 按完整文本长度判断，超过 100000 跳过复制，提供未复制提示与另存反馈。对照 `apps/desktop/src/main/index.ts:724-730,746-755`，正常上限及超限立即另存的断言有效。 |
| M4 | 原随单提醒丢失反例关闭，续办有 R3 | `plugins/tasks/src/ui/TaskEditor.tsx:603-619,753-764`、`TaskReminderPlans.tsx:30-44,56-86` 在建单前保存提醒键与时间，查到原任务后先记 ID，再分页核查。相同时间不重复创建，缺失用原提醒键，不确定时保留续办。`plugins/tasks/test/tasks-module.test.tsx:2749-2810` 覆盖缺失、第二页已有、核对失败与补写响应丢失。 |
| N1 | 关闭 | `plugins/tasks/test/tasks-module.test.tsx:98,241,2528-2531,2553-2562` 使用递增请求键，比较首次请求、落盘、回查和重提，并检查只生成一次。 |

## 范围与验证

Windows，按固定 Git 对象执行 git status、rev-parse、merge-base、diff --stat、diff --numstat、diff --check、show、grep。8 文件，+577 / −120，仅 `plugins/tasks/src/ui/` 5 文件、`plugins/tasks/test/` 2 文件和指定 E2E。差异检查退出码 0，未见兼容别名、新增 any、TODO 或越界修改。

实施者回执记录 6 文件 184 项通过。独立复审仅做静态核对，未运行单测、E2E、构建、类型检查或宿主交互，未修改源码、提交或派发。真实键盘、系统剪贴板、另存窗口、断线重连及既有 alignment、H5、U05 仍待 Lead 验收。首审 H5 T2 的基线疑点未计为本轮新增问题。

## Lead 验收

- 清单决定：`done`（首审 7 项原反例全部关闭；采纳新增 R1/R2/R3 Major 与 R4 Minor 四项外科修复，已派发 `t1gn/task08.md` 修复后终审）。
