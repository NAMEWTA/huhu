# Task 10 Tasks 运行结果卡回执

- 执行人 Herdr Core `t27q`，对应 [task10.md](task10.md)。在 [task09 完成](report09.md)后接续。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `aa9213e1`。执行状态 `done`，改动留在共享工作树，由 Lead 提交。

## 根因与判定

两条用例共用的 `openRun` 每次都点击任务标题。目标任务的详情已经打开时，这会触发规格 S4 定义的关闭动作。随后的详情子树查询自然得到 0 张运行卡。详情的「Agent 执行」区仍渲染运行记录，卡片保留 `managed-task-run` 测试 ID。 [规格 S4](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:42) · [标题点击行为](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksModule.tsx:295) · [运行记录挂载](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDetail.tsx:346) · [运行卡](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDispatchPanel.tsx:277)

- **TW1** 在失败前读到成功、失败、结果未知的运行卡。停止分支的 `ojvn@986–991` 先打开「TW1 用户停止」，确认有一张运行卡，再操作停止。终态检查通过后，`ojvn@1003` 重复点击该标题，`ojvn@1004` 查询详情下的卡片失败。 [Pass 7 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/task-journey.log:109) · [失败上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-TW1-各可信终态显示独立运行结果并释放已证结束的占用/error-context.md) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-TW1-各可信终态显示独立运行结果并释放已证结束的占用/trace.zip)
- **受控 Task** 的 `gaak@224–225` 打开「SSH 和账本联合运行」并派遣。撤权、结果正文和单次派遣检查通过后，`gaak@254` 重复点击该标题，`gaak@255` 查询详情下的卡片失败。 [Pass 7 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/task-journey.log:150) · [失败上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-受控-Task-经公开入口使用-SSH-和账本，撤权后原运行仍可读/error-context.md) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-受控-Task-经公开入口使用-SSH-和账本，撤权后原运行仍可读/trace.zip)

两份 trace 的证据来自压缩包内的 `test.trace` 调用与结果时间线。详情关闭由调用顺序、规格和选择状态代码交叉确认。

## 改动

修正 E2E 夹具 `openRun`。它用详情测试 ID 和完整无障碍名称定位目标，详情已可见时直接读取，否则走原标题入口。进入详情后仍要求恰好一张运行卡，并按需展开结果。两条用例继续验证原有的运行结果、状态、占用释放及撤权后可读性。 [夹具](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:62) · [TW1 用例](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:1530) · [受控 Task 用例](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:1647)

## 验证

- 用共享 `verify.lock` 串行执行 `pnpm exec vitest run plugins/tasks/test/dispatch-panel.test.tsx` 和 `pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx`，分别通过 4 项和 50 项。
- `node --check tests/e2e/workflows/task-journey.spec.ts` 和 `git diff --check` 通过。
- 按派发约定，未运行 Electron E2E、构建、lint 或 knip。

## Lead 验收

在同一候选版本复跑上述两条用例。

```bash
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g 'TW1 各可信终态|受控 Task 经公开入口使用 SSH 和账本'
```
