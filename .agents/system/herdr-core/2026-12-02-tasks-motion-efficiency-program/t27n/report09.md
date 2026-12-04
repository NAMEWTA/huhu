# Task 09 · workbench-pages UX06 两例

- 主题 — `2026-12-02-tasks-motion-efficiency-program`，任务 `t27n/task09.md`，执行者 `HC_TERMINAL_ID=t27n`。按用户的顺序派发，在 task08 的回执发布后开始。
- 派发时 manifest 仍指向已有回执的 task08。依照用户这次明确的顺序派发执行 task09，清单由 Lead 维护。
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，基线 `aa9213e17ac4f6629bf5721994c836a6027495de`。改动留在共享工作树，由 Lead 提交。
- 结果 — `done`。两处都是与已确认界面不一致的 Playwright 定位，已更新。三个定向单测文件共 40 项通过，E2E 由 Lead 复验。

## 根因与改动

1. **UX06 快速捕获斜线菜单。** Pass 7 的 `error-context.md` 和 `trace.zip` 显示切到收件箱成功，`ijtt@40` 等待按钮「快速捕获」30 秒超时，对话框尚未打开。原型确认的新建入口在收件箱页头，生产按钮显示「新建」、可访问名称为「新建收集条目」。原「快速捕获」继续作为对话框标题。测试通过收件箱模块内按钮打开同一个 `quick-capture-dialog`，继续核验斜线菜单命中、Esc、编辑器焦点、中文输入法、来源保存和响应丢失后核实原转换。 [错误上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/wb-pages/workflows-workbench-pages--ead0e-的斜线菜单在模态框内，中文正文和来源可保存并核实原转换/error-context.md) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/wb-pages/workflows-workbench-pages--ead0e-的斜线菜单在模态框内，中文正文和来源可保存并核实原转换/trace.zip) · [原型入口](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/index.html:41) · [生产入口](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:528) · [改动](/home/wta/projects/huhu-program-work/tests/e2e/workflows/workbench-pages.spec.ts:182)
2. **UX06 / TW8 AT-A14 归档后原任务与投递。** `qlkm@213` 成功点击「归档记录」。失败时的 Web 快照显示已整理列表为 0 条，右侧仍是「验收源任务」，状态为「已归档」且有「放回收件箱」。task04 已按确认原型将原大提示块换成详情中的状态与恢复入口。现在以记录准确标题限定 `article`，在其内点击归档并断言「已归档」和「放回收件箱」均可见。后续仍核对原记录 ID、`dismissed`、转换结果 ID、任务来源与状态、待回答项以及原投递数据。 [错误上下文](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/wb-pages/workflows-workbench-pages--31709-A14：转换身份、待处理跳转与通知清除保留原任务和投递/error-context.md:67) · [Trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/wb-pages/workflows-workbench-pages--31709-A14：转换身份、待处理跳转与通知清除保留原任务和投递/trace.zip) · [原型归档](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/inbox.js:107) · [task04 交付](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report04.md:15) · [改动](/home/wta/projects/huhu-program-work/tests/e2e/workflows/workbench-pages.spec.ts:349)

## 验证

| 定向单测文件 | 实际结果 |
| --- | --- |
| `plugins/inbox/test/inbox-actions.test.tsx` | 13/13，含新建入口、标题焦点、草稿与成功写入 |
| `plugins/inbox/test/inbox-navigation.test.tsx` | 14/14，含归档后仍显示当前详情和列表回焦 |
| `plugins/inbox/test/service.test.ts` | 13/13，含归档、恢复及转换结果身份 |

单测通过 `/home/wta/projects/huhu/temp/dev/verify.lock` 逐个运行。限定文件 `git diff --check` 通过。对照 `oxfmt` 输出，本轮两个 UX06 块格式一致，共享文件的并行 UX05 块另有一处格式差异。

## 未运行与 Lead 复验

Lead 重跑 `UX06：快速捕获的斜线菜单在模态框内，中文正文和来源可保存并核实原转换` 和 `UX06 / TW8 AT-A14：转换身份、待处理跳转与通知清除保留原任务和投递`。第一例在 Pass 7 停于打开对话框之前，后续行为仍待实机确认。本轮未运行 E2E、构建、lint 或 knip。

```bash
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm e2e tests/e2e/workflows/workbench-pages.spec.ts -g '^UX06' --trace retain-on-failure
```

## Modern Web Guidance

已核对 `dialog` 指南的触发按钮和对话框可访问名称。实现只调整验收定位，沿用现有原生对话框。

## Lead 验收
