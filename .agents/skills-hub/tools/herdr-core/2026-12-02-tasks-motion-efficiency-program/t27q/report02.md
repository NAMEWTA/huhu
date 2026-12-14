# 关系图连线节点点击超时回执

- 执行人 Herdr Core `t27q`，对应 [task02.md](task02.md)。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `940b4fa8`。改动留在工作树，交 Lead 统一提交。
- 执行结果 `done`。产品修复和定向单测已完成，Electron 复验待 Lead 运行。

## 根因

Pass 5 中打开「发布上线」右侧详情后再进入连线，「补充素材」按钮匹配成功。Playwright 记录按钮 `visible, enabled and stable`，实际落点连续被 `aside.tasks-sidebar` 下的 `nav.tasks-nav` 和 `.tasks-nav-title` 命中。连线提示出现后的首次鼠标点击持续重试约 30 秒。该 trace 只有 `test.trace`，其中没有可读取的浏览器几何快照。点击失败能直接定位到侧栏命中，取景失效的机制由当前代码和新增单测核对。 [原始日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass5/tl-graph.log) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass5/r/tl-graph/workflows-tasks-layout-分类轨道与关系图共用依赖/trace.zip)

图最初只在首次排版时取景。右侧详情打开后，图框变窄，普通浏览逻辑仍按原缩放把详情对应节点移回视野。开始连线时只切换标签和状态，缺少按当前图框重算取景，导致画布另一侧的候选节点可能被裁到侧栏方向。故障日志中拦截指针的是侧栏，ELK 返回及节点稳定性检查在该次点击前已通过。

## 修复

- 进入连线时按当前画布和 ELK 图范围立即取景。关系重排或画布尺寸变化时更新取景，点选前置不主动重置平移。取景沿用 React Flow，缩放下限仍为 0.35，超过取景容量的图可继续平移。 [TaskGraphView.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskGraphView.tsx:126)
- 按原型将连线状态提示放在画布上方，使提示和节点各有空间，避免取景后提示覆盖节点。 [task-graph.css](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/task-graph.css:62) · [v2 连线原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:393)
- 原 E2E 增加两个端点完整进入浏览器视口的断言，保留真实鼠标点击、写入回读、环路拒绝和 Esc 后详情仍在的断言。 [tasks-layout.spec.ts](/home/wta/projects/huhu-program-work/tests/e2e/workflows/tasks-layout.spec.ts:238)

## 验证

新增单测将已打开详情的图框模拟为 560px。修复前进入连线后取景调用为空，修复后按新图框缩至 0.5，并在关系重排后重新取景。既有的系统减少动效单测在修复前也失败，共享外观控制器持有首次读取的媒体查询对象。该用例的夹具改为复用同一窗口的媒体查询对象，原断言保留。 [task-graph-view.test.tsx](/home/wta/projects/huhu-program-work/plugins/tasks/test/task-graph-view.test.tsx:213)

```bash
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/task-graph-view.test.tsx
```

结果为 `24 passed`。四个改动文件的 `git diff --check` 通过。前端改动前已完成 modern-web-guidance 的搜索和指南读取，依据容器尺寸适配画布取景。

未运行 E2E、构建、lint 或 knip。Lead 在整合候选构建后复验原失败入口。

```bash
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '分类轨道与关系图共用依赖'
```

## Lead 验收
