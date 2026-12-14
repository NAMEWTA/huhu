# Task 08 · 保活收件箱的 Esc 归属与 shell E2E

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program
- terminal_address — t27p
- task — task08.md
- 执行结果 — done。Esc 归属已修复，定向单测通过，shell E2E 待 Lead 运行。
- 工作区 — /home/wta/projects/huhu-program-work，feat/tasks-motion-efficiency，核对基线 58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6。

## 实现

- `MasterDetailPane` 复用 `useCrossfadePaneActive()`。仅在所在 pane 活动、窄栏且详情已打开时注册 document 级 Esc。用布局 effect 在 pane 状态提交时切换监听，离场和隐藏期间按 Esc 不会更改收件箱的阅读状态。普通容器使用 context 的默认活动状态。详情内的 Esc、输入法及弹窗判定沿用原行为。[监听](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:235) · [context 默认值](/home/wta/projects/huhu-program-work/packages/ui/src/components/CrossfadeSwitch.tsx:49)
- 03/04 的图标与标签断言只检查工作台 surface 的直接子 pane。切到知识库后验证唯一的 active、离场层清理、保留的收件箱同时具备 hidden 和 inert。窄栏步骤使用两条收件记录与可滚动长正文，按 Esc 后切回验证原记录仍打开且滚动位置一致，再按 Esc 验证活动详情返回列表。[外壳断言](/home/wta/projects/huhu-program-work/tests/e2e/shell.spec.ts:3715) · [窄栏步骤](/home/wta/projects/huhu-program-work/tests/e2e/shell.spec.ts:3790)

## 验证

- 加锁单文件执行 `pnpm exec vitest run packages/ui/test/master-detail-pane.test.tsx`。修复前 18 项通过、1 项失败，离场 pane 的全局处理器错误取消了其他模块的 Esc。修复后 20 项通过，覆盖离场中、隐藏后、切回激活，以及组件不在 CrossfadeSwitch 内的 Esc 行为。[回归测试](/home/wta/projects/huhu-program-work/packages/ui/test/master-detail-pane.test.tsx:363)
- 本票三处文件的 `git diff --check` 通过。修改限于任务指定范围，未提交。

## Lead 实机验收

- 用例名「03/04 转场：标签 200ms 双层交叉渐变，功能图标从各自实际中心展开，连续切换只留最后意图，减少动效直达终态」。按 `pnpm e2e tests/e2e/shell.spec.ts -g '03/04 转场'` 定向运行。窄栏步骤覆盖真实浏览器滚动位置与活跃面板的 Esc。[用例](/home/wta/projects/huhu-program-work/tests/e2e/shell.spec.ts:3715)
- 未运行 E2E、构建、打包、全量检查或截图。没有本票启动的后台验证进程。

### Modern Web Guidance

- **`faster-spa-view-transitions`** 我保留了现有的 inert，并让 document 监听跟随活动面板的生命周期。这样其他模块仍能接收 Esc，符合指南关于隐藏内容与键盘隔离的要求（“Use the `inert` attribute to ensure interface elements in the hidden content are not included in the keyboard tab order.”）。
