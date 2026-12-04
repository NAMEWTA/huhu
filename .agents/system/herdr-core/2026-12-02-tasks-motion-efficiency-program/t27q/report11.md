# Task 11 受控 Task 撤销工具授权回执

- 执行人 Herdr Core `t27q`，对应 [task11.md](task11.md)。工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `0d3783fc`。
- 执行状态 `done`。改动保存在共享工作树，由 Lead 提交。

## 根因与判定

撤销授权遇到了产品侧的任务文件版本冲突。Pass 8 的 trace 中，`ihrc@669` 确认第二项任务的受控运行已经启动，`ihrc@674` 打开授权对话框，`ihrc@675` 点击撤销，`ihrc@676` 等待「未授权工具」超时。失败快照中「受控工具撤权」详情仍打开，Agent 派遣区仍显示「已授权 2 项工具」及运行卡，授权对话框显示「文件已被修改」，时间线显示系统「已派发」活动。 [Pass 8 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/task-journey.log:54) · [失败快照](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/r/task-journey/workflows-task-journey-受控-Task-只调用授权工具，结束和撤销后旧会话失效/error-context.md:157) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/r/task-journey/workflows-task-journey-受控-Task-只调用授权工具，结束和撤销后旧会话失效/trace.zip)

派发链接会将「已派发」写入任务文件并推进文件版本，原授权修订可以保持不变。对话框打开时会锁定来自详情的任务版本，原实现遇到 `VERSION_CONFLICT` 只显示错误，撤权没有提交。规格 S4、原型与实机审查保留了详情的 Agent 执行入口，MCP 操作约定要求撤权后旧会话立即失效。详情原有的「未授权工具」仍由任务授权状态驱动，本次保留该断言。 [派发活动写入](/home/wta/projects/huhu-program-work/plugins/tasks/src/engine/dispatch.ts:1591) · [任务文件条件写](/home/wta/projects/huhu-program-work/plugins/tasks/src/engine/service.ts:494) · [授权状态呈现](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDispatchPanel.tsx:245) · [规格 S4](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:42) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:474) · [第三轮对照](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r3/b2.md:7) · [MCP 撤权约定](/home/wta/projects/huhu-program-work/docs/mcp.md:38)

## 改动

撤销遇到版本冲突时，通过 `tasks.read` 读取当前任务。授权修订相同才用新文件版本重试一次，服务端依旧原子检查任务版本。若授权已撤销，对话框刷新详情后关闭。若授权修订已变化，刷新详情并提示重新打开对话框核对。保存非空工具清单仍使用打开时的版本做条件写。原 E2E 对详情、受控结果、旧会话拒绝和上游调用计数的断言均保留。 [撤权处理](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskMcpAuthorization.tsx:40) · [E2E 用例](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:1403)

## 验证

- 修复前新增组件回归用例因撤权只提交旧版本而失败。修复后通过共享 `verify.lock` 运行 `pnpm exec vitest run plugins/tasks/test/dispatch-panel.test.tsx`，7 项通过，其中新增覆盖派发推进版本、并发更换授权、已撤权三个情形。 [组件回归](/home/wta/projects/huhu-program-work/plugins/tasks/test/dispatch-panel.test.tsx:240)
- 持同一把锁单独运行 `pnpm exec vitest run plugins/tasks/test/persistence-http.test.ts -t '排序未提交时，撤销另一任务的 MCP 授权立即关闭原凭据'`，1 项通过，71 项由筛选跳过。 [服务端用例](/home/wta/projects/huhu-program-work/plugins/tasks/test/persistence-http.test.ts:935)
- `git diff --check` 通过。
- 按派发约定，未运行 Electron E2E、构建、lint 或 knip。

## Lead 验收

```bash
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '受控 Task 只调用授权工具，结束和撤销后旧会话失效'
```

复跑应经过界面撤权，并继续验证「未授权工具」、旧会话和新建会话被拒、结果可读及上游调用次数。
