# Task 12 · Pass 8 C01 保存后打开任务

## 根因

C01 的测试步骤过时。Pass 8 的 `test.trace` 显示 `maua@456–459` 已完成任务保存、编辑器关闭和历史 B 绑定校验，`maua@461–464` 也通过了过期历史拒绝和无意外会话检查。`maua@465` 再点「任务」成功，`maua@466` 等待「打开任务 从运行历史 B 派遣」30 秒后超时。该压缩包只有测试调用时间线及源文件，无页面快照。 [Pass 8 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/task-journey.log:23) · [失败上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/r/task-journey/workflows-task-journey-C01-8f28d-开与-Web）-·-两个获邀页面共用设备名额与原生等待/error-context.md:12) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/r/task-journey/workflows-task-journey-C01-8f28d-开与-Web）-·-两个获邀页面共用设备名额与原生等待/trace.zip)

保存成功后，原型和实现都会选中新任务。C01 将 Electron 窗口设为 960×600，Tasks 容器低于 980px 时详情接管列表，列表同时设为 `inert` 和 `aria-hidden`。可交互列表中的普通行仍叫「打开任务 <标题>」。共享 `openTask` 适用于从列表进入详情。它先全局点击「任务」，当前模块已经是 Tasks 时这一步只切换外壳侧栏，详情仍然打开。宽屏重复点选当前任务还会关闭详情。二轮窄屏对照记录了详情接替列表，t27q 对运行卡的修正也已按当前详情复用入口。 [已确认原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js:181) · [设计断点](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md:17) · [规格 S4](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:42) · [保存处理](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksModule.tsx:859) · [列表与详情可达性](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:266) · [普通行按钮](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskRows.tsx:244) · [外壳导航](/home/wta/projects/huhu-program-work/packages/workbench/src/state/ui-store.ts:105) · [视觉对照](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b1.md:16) · [t27q 运行卡修正](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report10.md:15)

## 改动

C01 保存后在活动「任务」tabpanel 内按完整无障碍名称等待详情，校验其稳定 ID 与持久化任务一致，再在该详情点击「立即派遣」。从列表进入详情的调用路径继续用于 C01 重开后的场景及其他用例。保留历史 B、原生问答、引擎重开及双 Web 页面共享资源名额的检查。此次变更涉及两份测试文件。 [C01](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:326)

新增单测覆盖 900px 容器中的保存切换。核对编辑器关闭、详情 ID 和可达名称、详情可交互、后台列表退出交互，同时保留行按钮的原有可达名称。 [定向单测](/home/wta/projects/huhu-program-work/plugins/tasks/test/tasks-module.test.tsx:1010)

## 验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx` 通过，51 项。
- `git diff --check` 对两份变更文件通过。
- 未运行 E2E、构建、lint、knip。改动留在工作树，未提交。

## Lead 重跑

在当前 Linux 候选下沿用 Pass 8 的 Codex 固定二进制和启动夹具，只重跑 `tests/e2e/workflows/task-journey.spec.ts` 中的「C01 任务编辑器直接恢复所选的 Codex 持久历史并完成原生问答（TW3 Engine 重开与 Web） · 两个获邀页面共用设备名额与原生等待」。可用 `-g 'C01 任务编辑器直接恢复'` 选中并保留失败 trace。 [用例](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:234)

### Modern Web Guidance

我按 `accessibility` 中可达名称的建议核对按钮和详情，并按 `tabs` 的活动面板语义将断言限定在当前「任务」面板。
