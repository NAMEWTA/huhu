# Task 09 Tasks 关系图窄窗方向回执

- 执行人 Herdr Core `t27q`，对应 [task09.md](task09.md)。按 Lead 直接指示，在 [task08 完成](report08.md)后接续。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `aa9213e1`。执行状态 `done`，改动留在共享工作树，由 Lead 提交。

## 根因与判定

测试缺少进入窄窗状态的前置条件。Pass 7 的 `error-context.md` 和 `trace.zip` 中，`vcdu@305` 完成了 `setContentSize(620, 800)` 调用，`vcdu@306` 的 14 次查询均读到 `across`。旧 trace 未记录调整后的窗口尺寸。桌面 BrowserWindow 配置最小宽度 800px，而 Tasks 按实际容器宽度在低于 680px 时切到 `narrow`，关系图才使用 `down`。已验收的窄屏画面也显示窄容器内正常竖排。这次修正测试输入，沿用产品的取景、断点和 ELK 排版。 [失败日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/tl-graph.log:15) · [上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/tl-graph/workflows-tasks-layout-分类轨道与关系图共用依赖/error-context.md) · [桌面最小尺寸](/home/wta/projects/huhu-program-work/apps/desktop/src/main/index.ts:232) · [Tasks 断点](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/columns.ts:11) · [规格 S3](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:32) · [第三轮窄屏审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r3/b1.md:11)

## 改动

参照现有窄窗组合用例，在隔离 Electron 窗口里先调用 `setMinimumSize` 允许 620px，再调用 `setContentSize(620, 800)`。检查窗口内容宽度确实为 620px、Tasks 容器低于 680px 并进入 `narrow`，随后保留 `data-direction="down"` 断言，并用两个节点的实际坐标验证「评审文案」排在「发布上线」上方。整个宽屏到窄窗过程保留。此次仅改 `tasks-layout.spec.ts` 中指定用例。 [参考现有窄窗夹具](/home/wta/projects/huhu-program-work/tests/e2e/workflows/tasks-motion-combo.spec.ts:26) · [窄窗断言](/home/wta/projects/huhu-program-work/tests/e2e/workflows/tasks-layout.spec.ts:305)

## 验证

- 通过共享 `verify.lock` 执行 `pnpm exec vitest run plugins/tasks/test/task-graph-layout.test.ts`，7 项通过。task08 刚通过 `task-graph-view.test.tsx` 的 27 项，也覆盖同一图从横排切到竖排。 [task08 单测记录](report08.md)
- `node --check tests/e2e/workflows/tasks-layout.spec.ts` 和 `git diff --check` 通过。
- 按派发约定，未运行 Electron E2E、构建、lint 或 knip。Lead 复跑 `pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '分类轨道与关系图共用依赖'`，确认实际窗口尺寸、容器状态和节点布局通过。

## Lead 验收
