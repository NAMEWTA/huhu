# Task 08 · compact-inbox MO02 回归

- 主题 — `2026-12-02-tasks-motion-efficiency-program`，任务 `t27n/task08.md`，执行者 `HC_TERMINAL_ID=t27n`。
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，基线 `aa9213e17ac4f6629bf5721994c836a6027495de`。
- 结果 — `done`，诊断和最小修复建议已交付。产品问题复现于共享 `SwipeActionRow` 的点击拦截，生产修复交由 Lead 整合。

## 根因与证据

- 规格要求窄屏返回恢复原触发行焦点，重新选中同一项继续阅读，键盘路径在快速切换时可用。确认原型的宽窄往返也保留选中与焦点。现有 MO02 对 Enter 后 `data-detail="open"` 的期待仍有效。 [规格](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:38) · [快速交互验收](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:64) · [原型确认](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md:26)
- Pass 7 日志共 11 项通过、1 项失败。读取 `error-context.md` 和 `trace.zip` 内的 `test.trace`。宽屏选择、缩窄保持详情、点返回、原行复焦及「待处理」分类断言全部完成。 `lswy@872` 在 36127.898ms 确认焦点，`lswy@874` 在 36131.247ms 发出 Enter。下一条 `lswy@875` 首次观测到 `data-detail="closed" data-moving="closing"`，5 秒后仍为关闭。Pass 6 同一用例通过，符合短时拦截的间歇表现。 [Pass 7 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/compact-inbox.log:19) · [错误上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/compact-inbox/knowledge-compact-inbox-MO-3b9ab-情，窄屏推入详情、返回恢复触发行焦点，并随窗口宽度往返/error-context.md) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/compact-inbox/knowledge-compact-inbox-MO-3b9ab-情，窄屏推入详情、返回恢复触发行焦点，并随窗口宽度往返/trace.zip) · [Pass 6 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/compact-inbox.log:5)
- 共享 `SwipeActionRow.update` 将非组件程序滚动的 `scroll` 和 `scrollend` 记为最近滚动，`guardClick` 在 120ms 内对行面 click 调用 `preventDefault` 和 `stopPropagation`。该分支同时拦下原生按钮由 Enter 产生的 `detail=0` click。收件箱按钮本身用 `onClick` 设定阅读意图，拦截发生在该处理之前。存档 trace 只有 Playwright 调用时序，缺少 renderer 的滚动事件和 click 取消状态。本轮单测确认该机制能产生同一失败，原实机运行里哪一次滚动进入窗口待 Lead 复验。 [共享更新](/home/wta/projects/huhu-program-work/packages/ui/src/components/SwipeActionRow.tsx:110) · [拦截](/home/wta/projects/huhu-program-work/packages/ui/src/components/SwipeActionRow.tsx:150) · [收件箱按钮](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:164) · [阅读意图](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:384)

## 最小修复与验证

- 修复点在 `SwipeActionRow.guardClick`。仅给 120ms 的防误触条件增加 `event.detail > 0`，继续保留操作按钮豁免、展开中点行收起，以及指针末尾误触拦截。原生按钮继续走同一个 `onClick`，`MasterDetailPane` 正常处理已返回焦点后的新推入意图。

```tsx
if (open || (event.detail > 0 && performance.now() - lastScroll.current < 120)) {
  event.preventDefault();
  event.stopPropagation();
  if (open) close();
}
```

- 在共享 `swipe-action-row` 定向用例里，用关闭行的近期 `scroll` 分别验证 `detail=0` 可激活、指针 `detail=1` 仍被拦截。保留原 MO02 的 Enter、详情标题焦点、Esc 和原行焦点断言。
- 临时探针借用 `plugins/inbox/test/inbox-navigation.test.tsx` 的实际 Inbox 入口。返回后先确认触发行焦点，再在同一时间点发送 `detail=0` click。只有滚动组在发送 click 前将滑轨偏移设为 1px 并派发 `scroll`。减动效探针中，无滚动对照直接重开，有滚动组得到 `{ cancelled: true, detail: "closed" }`。正常动效探针先点宽屏行、缩窄、返回，确认 `data-moving="closing"` 后再做相同对照，得到同样结果。两轮各有 14 个既有用例和 1 个无滚动对照通过，1 个滚动探针因预期的重开失败。
- 每次只运行一个定向单测文件，使用 `/home/wta/projects/huhu/temp/dev/verify.lock`。探针运行后撤回，原生产代码和 E2E 断言保留。

## Lead 复验

- 共享修复整合后重跑下列用例，仍在返焦后直接发送 Enter。重复 5 次用于观察间歇表现。若仍失败，在 renderer Trace 或诊断日志中同时记录该行 `scrollLeft`、`scroll`/`scrollend` 时间，以及 Enter 产生的 click 的 `detail` 和 `defaultPrevented`。
- 本轮未运行 E2E、构建、lint 或 knip。上述 Pass 6／7 来自 Lead 既有日志。

```bash
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02 收件箱宽屏分栏只换右侧详情' --repeat-each 5 --trace retain-on-failure
```

## Modern Web Guidance

- 已核对 `natural-interactions` 的原生按钮键盘激活与 `swipe-to-reveal` 的指针手势和键盘入口约定。修复建议继续使用浏览器产生的 click，避免额外注册 Enter/Space 监听。

## Lead 验收
