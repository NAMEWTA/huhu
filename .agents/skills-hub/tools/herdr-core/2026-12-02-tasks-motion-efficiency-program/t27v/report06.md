# Task 06 ｜ 前置解锁与 UX05 窄窗任务表单

已更新共享工作树 `/home/wta/projects/huhu-program-work` 中 task06 对应的两条 E2E 用例。基线 `aa9213e17ac4f6629bf5721994c836a6027495de`，改动留给 Lead 提交。

## 前置解锁、有效截止与循环拒绝

- **根因。** Pass 7 日志 `temp/dev/stage1-e2e-pass7/task-journey.log:190–204` 和 `r/task-journey/workflows-task-journey-前置解锁、有效截止与循环拒绝/error-context.md` 显示，依赖操作后点击旧的「任务筛选」导航超时。解压对应 `trace.zip` 后，`test.trace:76–86,92` 显示已执行关闭详情、验证唯一依赖边并断言环路被拒，随后等不到旧导航选择器。当前 `plugins/tasks/src/ui/TasksNav.tsx:152,178` 和 `i18n.ts:42–44` 采用「任务导航」与 `task-nav-next`，对应 Tasks v2 原型 `prototype/app.js:93–108` 及 `temp/dev/stage1-visual/reviews-r3/b1.md:7–8`。判定为过时的入口断言。
- **改动。** 点击当前「任务导航」的「接下来」，导航收起时先用现有按钮打开，再验证活动页标题。任务行限定在活动过渡层。`TaskRows.tsx:103–106` 与 `format.ts:5–9` 将当日继承截止显示为「后续 今天」，用例据 Tasks 规格 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:28–34,40` 更新可见文案断言，API 仍精确校验实际有效截止日期、来源 ID 和今天分组。保留 UI 的依赖增删与取消、拒绝闭环、下游在完成时出现及前置重开后重新隐藏，以及任务输入修订校验。见 `tests/e2e/workflows/task-journey.spec.ts:1719–1785`。

## UX05 窄窗长中文、多标签和 Agent 日期

- **根因。** Pass 7 日志 `temp/dev/stage1-e2e-pass7/wb-pages.log:12–24` 和 `r/wb-pages/workflows-workbench-pages--3f0ee-文、多个标签与-Agent-日期字段，保存后可重新打开/error-context.md` 显示几何读取抛出空对象错误。对应 `trace.zip` 的 `test.trace:126–135,142` 显示已成功选择 Agent、Space 与 CLI，随后测量旧的 `.hu-form-aside`。Task 04 的产品表单只传主列，`packages/ui/src/components/Dialog.tsx:274–282` 只有传了 aside 才生成该节点。`plugins/tasks/src/ui/TaskEditor.tsx:384–394,466–475` 将 Agent 执行目标和派遣时间放在正文之后，符合 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js:136–150`。第三轮 `temp/dev/stage1-visual/reviews-r3/b1.md:16` 也确认通用部分单列与完整正文框。判定为过时的布局断言。
- **改动。** 在 460×640 窗口用正文完整字段和主列的 Agent 执行目标组做几何比较，验证执行目标存在、在正文下方且同列对齐，同时维持原有网格横向溢出阈值。保留输入长中文、多个标签、截止日期键盘操作与日历浮层可达性、Agent 派遣日期录入、保存按钮入镜、API 持久化和重开回读。见 `tests/e2e/workflows/workbench-pages.spec.ts:60–174`，几何更新在第 125–142 行。

## 验证与 Lead 重跑

通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单文件>` 逐文件运行。**64/64 通过**。

- `plugins/tasks/test/task-board.test.ts` **14/14**，涵盖跨分类继承截止、日历边界、关系图和环路径。
- `plugins/tasks/test/tasks-module.test.tsx` **50/50**，涵盖依赖增删、前置完成后一起更新列表与下游解锁，以及正文与 Agent 目标的字段顺序。
- `git diff --check -- tests/e2e/workflows/task-journey.spec.ts tests/e2e/workflows/workbench-pages.spec.ts` 通过。单测日志在 `temp/dev/stage1-e2e-pass7/t27v-task06/`。

未运行 E2E、构建、lint 或 knip。两条原始流程及窄窗几何待 Lead 在 Electron 复验。

```bash
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '前置解锁、有效截止与循环拒绝'
pnpm e2e tests/e2e/workflows/workbench-pages.spec.ts -g 'UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开'
```
