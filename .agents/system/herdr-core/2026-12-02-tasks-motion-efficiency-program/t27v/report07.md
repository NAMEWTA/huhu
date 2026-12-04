# Task 07 ｜ Pass 8 剩余 Tasks E2E

已更新共享工作树 `/home/wta/projects/huhu-program-work` 的两条用例。基线 `0d3783fc341c5dcb70601b43db13e7983400fbaa`，由 Lead 提交。

## U04 1280×800 100% 的派遣时间视口断言

- **根因判断。** `temp/dev/stage1-e2e-pass8/tl.log:8–9,17–38` 和 `r/tl/workflows-tasks-layout-U04-1280×800-100-个人待办和-Agent-单栏键盘创建/error-context.md:17–39` 记录。100% 档的日期控制组在焦点已进入后，视口交集为 `0.9961693286895752`，125% 档同用例通过。对应 `trace.zip` 的 `test.trace:160–165` 显示先执行 Playwright 的按需滚动，再聚焦年份段，最后测量整个日期组。Pass 8 的 UX05 在更窄窗口成功录入并核对同一派遣日期的五个分段，随后也完成保存，见 UX05 的 `test.trace:148–179,239–243`。日期位于可滚动表单内，正是该用例需要验证的使用方式。现有证据支持调整测试的滚动落点，原始 Trace 未保留边缘坐标，无法确定具体裁切边。
- **修改。** 先聚焦年份段，再把整个日期字段立即滚至可视区域中部，确认焦点仍在年份段，继续要求 `toBeInViewport({ ratio: 1 })`。保留垂直滚动、单列几何、横向不溢出、固定保存栏和键盘提交断言。见 `tests/e2e/workflows/tasks-layout.spec.ts:440–455`。100% 下置中后的真实视口交集待 Lead 确认。

## UX05 窄窗口返回后重新打开任务

- **根因判断。** `temp/dev/stage1-e2e-pass8/wb-pages.log:12–26` 与 `r/wb-pages/workflows-workbench-pages--3f0ee-文、多个标签与-Agent-日期字段，保存后可重新打开/error-context.md:12–18` 显示表单已保存，读取新任务和详情标题后一直等旧的「关闭任务详情」。对应 `trace.zip` 的 `test.trace:239–245,250` 记录同一序列。第三轮窄窗详情对照将共享返回控件放至标题右侧，见兄弟终端 `t27q/report06.md:15`。当前窄窗样式在 `plugins/tasks/src/ui/tasks.css:1257–1289` 放置共享返回按钮，并隐藏分栏用的关闭按钮。`packages/ui/src/components/MasterDetailPane.tsx:269–275` 以「返回」加来源页标题作为可达名称，`plugins/tasks/src/ui/TasksModule.tsx:305–310,680–690` 的返回处理只清除详情选择并交回列表焦点。该返回语义符合 Tasks `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md:42`。
- **修改。** 验证窄窗为堆叠详情，点击准确可达名称「返回接下来」，核对详情关闭且来源列表可见，再重开相同任务并确认稳定 ID。保留重开编辑后的标题、富文本和两个日期回读。见 `tests/e2e/workflows/workbench-pages.spec.ts:157–171`。

## 验证与 Lead 重跑

通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单文件>` 逐文件串行运行，**70/70 通过**。

- `plugins/tasks/test/tasks-module.test.tsx` **50/50**，覆盖窄窗返回焦点、单列表单及 Agent 执行目标字段顺序。
- `packages/ui/test/master-detail-pane.test.tsx` **20/20**，覆盖堆叠详情返回过程、原列表触发项焦点回位及断点切换。
- `git diff --check -- tests/e2e/workflows/tasks-layout.spec.ts tests/e2e/workflows/workbench-pages.spec.ts` 通过。日志在 `temp/dev/stage1-e2e-pass8/t27v-task07/`。

未运行 E2E、构建、lint 或 knip。Lead 用以下两个命令复验真实 Electron。U04 包含 100% 原失败与同路径 125% 回归。

```bash
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U04 1280×800 .*单栏键盘创建'
pnpm e2e tests/e2e/workflows/workbench-pages.spec.ts -g 'UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开'
```
