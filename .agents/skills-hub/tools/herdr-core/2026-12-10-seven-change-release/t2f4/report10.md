# task10 · Inbox 千行窗口化

t2f4 交回 t2dd。候选 `8b8e60f7eed1a696331a056f5c7e82c06b6c757b`，分支 `batch/seven-inbox-virtual-groups`，父基线 e00c92e34。A09 的独立分支已保全。工作树干净。

旧分组的集成版 efd376305 在 Web 跨宽度收件箱动作中，浅色 27 个非 GC 长任务、67/250 个慢帧，深色 21 个非 GC 长任务、65/261 个慢帧。[旧 Web 1280 指标](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-web-blocks-metrics/web-1280-1796922890285-1340528/metrics.json)

## 产品变化

复用 a84675505 的 TanStack 分组测量、原生滚动、焦点组及相邻组保留，移入 UI 的 VirtualRowGroups。滚动容器、样本行和组样式由调用者提供。Tasks 保留原 24/32 行分组和依赖展开、退场保留。Inbox 以 8 行分组、12 行拆分上限处理可变行高，超过 64 行时按视口装配。去掉每帧再挂 96 行的路径和原块级 content-visibility。已执行 Modern Web Guidance 的 search/retrieve。

计数与勾选来自完整逻辑集合，挂载行带有逻辑序号和集合总数。已挂载的离场记录保留至折叠完成，屏外批选的记录照常处理回执。详情及删除操作记住原记录与原前后记录的 ID；返回时从逻辑列表决定目标，再定位已挂载控件。外部深链可打开远端分组并在返回时聚焦该记录。产品弹窗调用处未修改。

## 已验证

使用获准的 `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/inbox/test/inbox-navigation.test.tsx` 在本检出运行，17/17 通过。三档模拟行高各跑 1,000 条，验证有限挂载、中段滚动、真实总数、勾选、归档和返回原顺序的下一条 DOM 控件。其余原有导航、筛选、状态与窄宽切换回归同文件通过。git diff --cached --check 通过。[定向单测日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/inbox-window-8b8e60f7e-unit.log)

pnpm 运行前对复用依赖的根 symlink 发出依赖自动安装警告，随后 Vitest 在指定 worktree 完成全部用例并以 0 退出。本次临时依赖链接已回收。该文件是 jsdom 验证，物理滚轮和浏览器返焦由以下用例覆盖。

## 候选待验（Lead 串行）

- `pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx`，复核 Tasks 既有稳定分组、焦点保留和 1,000 条逻辑位置。
- `pnpm e2e tests/e2e/workflows/inbox-long-list.spec.ts`，新增“UX08 千条收集的三密度滚轮、顺序键盘、批选与尾行返焦”。真实 Electron 三密度下原生 Tab/Shift+Tab 跨组，物理滚轮到尾、首尾跨窗勾选、跨断点后原 DOM 身份与焦点；同用例从独立 390 宽触屏 Chromium 的中间记录深链进入、返回并核对搜索和清除。
- `pnpm e2e tests/e2e/workflows/tasks-long-list.spec.ts`，保留原 Tasks 三密度滚轮、键盘、AX 及尾行返焦用例。
- `pnpm e2e tests/e2e/workflows/inbox-ux08.spec.ts`，保留原三条 UX08 Electron / 公开 Web / 整理提醒走查。
- `tests/e2e/motion-perf.spec.ts` 的 Inbox 准备步骤改查完整业务计数并确认首行可操作；原输入、反馈、样本和预算沿用。按原 Lead 夹具重跑 Web 1280 的 inbox-width-interruption、H5 390 的 inbox-detail，并复查非 GC 长任务、慢帧和真实 resize 中的布局工作量。

本轮未运行上述 Tasks 单测、E2E、构建、全仓检查或性能采样。新候选能否满足帧预算待实测。
