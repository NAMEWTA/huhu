# Task 02: Stage 1 Pass 5 —— t27n 剩余三项

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`，Lead 已提交上一轮改动）。同一工作树另有 worker，**不得 commit、stash、reset、checkout，不改可写范围外的文件**。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report02.md`；写完后终端输出 `DONE t27n`。
- **约束同 task01**：不兼容旧实现；前端改动先走 zh-modern-web-guidance；不放宽断言换绿；单测加锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单文件>`；不跑 E2E/构建/lint/knip。
- **本轮实机证据（Lead 在构建后的同一候选上运行）**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/<id>.log`，以及 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/<id>/**/{error-context.md,trace.zip}`（trace 可用 `unzip -p` 读取其中 `*.trace`/`*.network` JSON 行，或 `pnpm exec playwright show-trace --help` 了解格式；不要启动图形界面）。
- **上一轮 Lead 复验结果**：通过 —— W-A、U04 100%/125%、MO03 删除焦点、MO08 记忆详情、MO08 档案排序、添加邮箱三步、nx10、任务解锁自动派发。

- **可写范围**：同 task01，另加 `packages/workbench/src/home/**`。

1. **mail-rows**（`tests/e2e/workflows/mail.spec.ts` 「邮箱账号行独立刷新与管理两个账号…」）：在 907 行附近，点击「关闭写信」后 `draftSubject` 仍可见（`toBeHidden` 失败）。证据 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/mail-rows/`。查明关闭写信是否弹出了保存确认、是否被分栏切换后的 Dialog 状态卡住，或用例在错误布局下点击；按 mo/Mail 规格修复。
2. **ledger-u05**（`ledger.spec.ts:1557`）：仍 60s 超时。证据 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/ledger-u05/`（trace.zip 可定位最后一个未完成的动作）。找出卡住的步骤与根因再修。
3. **acc-board**（`acceptance.spec.ts:793` 首页看板宽屏拖动与缩放）：缩放预览几何偏差 2.92px（阈值 ≤2，827 行 `expectGeometry`）。上一轮 Pass 3 偏差 5px，t26r 已改为按网格落点绘制。查 `packages/workbench/src/home/DashboardGrid.tsx`、`dashboard.css` 中预览框与最终落点的取整、边框、gap 计算，使预览与最终格子几何一致（这是产品行为，不是放宽阈值的理由）。
