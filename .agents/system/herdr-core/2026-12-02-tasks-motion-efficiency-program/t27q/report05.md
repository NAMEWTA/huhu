# 关系图解除连线后详情回执

- 执行人 Herdr Core `t27q`，对应 [task05.md](task05.md)。在 [task04 补齐](report04.md#lead-授权后的补齐)完成后按 Lead 指示接续。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `58fcab16`。
- 执行状态 `done`。已核对刷新路径、覆盖该回归并更新 Electron E2E。实机复跑待 Lead。

## 失败分析和修复

Pass 6 日志显示，点图上确认移除「补充素材 → 发布上线」后，`tasks.read` 已返回移除了该项的 `prerequisiteIds`，而旧断言在整个依赖区按文本匹配，持续命中一个元素。trace 保存了断言事件和报错，缺少浏览器 DOM 快照，无法从原 trace 直接读取该元素标签。 [原始日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/tl-graph.log) · [失败上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/r/tl-graph/workflows-tasks-layout-分类轨道与关系图共用依赖/error-context.md)

旧版 `TaskDependencyPanel.tsx` 在同一区域渲染已关联任务按钮和内联下拉候选项。由其第 11–12、39–49 行可知，移除成功后「补充素材」会从关系行变为可添加前置的 `<option>`，所以宽泛文本计数仍会命中一次。Graph 删除成功走 `useDependencyEdit`，使 `tasks.list` 查询失效并重读。打开的详情每次从该查询结果按选中 ID 读取。回归单测模拟重读结果，验证同一个详情保留「评审文案」、去掉「补充素材」关系按钮，并可在添加对话框重新选中后者。 [图删除入口](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskGraphView.tsx:233) · [刷新回调](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/dependency-edit.ts:30) · [详情数据源](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksModule.tsx:148) · [回归单测](/home/wta/projects/huhu-program-work/plugins/tasks/test/tasks-module.test.tsx:535)

产品层已在 task04 把候选项收进「添加前置」对话框，详情卡直接显示实际关联。task05 保留共用刷新链路，把 E2E 断言限定为依赖区内精确命名的实际关系按钮。用例在新增边后与取消删边后核对按钮出现，确认删除后核对其消失及另外两条前置仍可见，最后核对用键盘重新添加时按钮恢复。后端状态断言一并保留。 [候选项与详情卡](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDependencyPanel.tsx:82) · [E2E 回归](/home/wta/projects/huhu-program-work/tests/e2e/workflows/tasks-layout.spec.ts:241)

## 验证

通过共享 `verify.lock` 逐文件运行 `tasks-module.test.tsx`（49 项通过）和 `task-graph-view.test.tsx`（25 项通过），`git diff --check` 通过。未运行 E2E、构建、lint、knip 或截图采集。Lead 复跑当前候选版本的 `tests/e2e/workflows/tasks-layout.spec.ts -g '分类轨道与关系图共用依赖'`。

## Lead 验收
