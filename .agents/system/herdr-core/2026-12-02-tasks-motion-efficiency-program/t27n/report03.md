# Stage 1 · mo11 · t27n 回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端与任务 — `t27n` · [task03.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task03.md)
- 回执 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report03.md`
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency@940b4fa8`。六个文件的改动和分析原件已交回，供 Lead 集成。
- 执行结果 — `done`。已定位并优化收件箱的全列表重算和离屏布局。4 个定向单测文件共 48 项通过，性能预算待同机实测。

## 基线与测量条件

Pass 5 在 Linux、60Hz、DPR 1 和 zoom 1 下取证。Electron 为 44.9.1，Chromium 为 152.0.7977.167。独立 Web 使用 Chromium 158.0.8127.18。两个夹具分别有 3 条和 1,000 条待处理记录，每个旅程 20 次。Electron 连续选记录在 1100 × 900 分栏下运行，Web 在 640 × 900 叠放下运行。标签切换两端均为 1000 × 900。下表每格依次列旅程首次反馈 P95、慢帧占比和 >50ms 的采样窗内主线程任务。预算为 ≤100ms、<5% 以及动效自身引起的长任务为 0。[Pass 5 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass5/motion-perf.log) · [基线指标](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf/metrics.json) · [mo11 验收协议](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md:39)

| 宿主与旅程 | 3 条 | 1,000 条 |
| --- | ---: | ---: |
| Electron 连选三条 | 12.5ms / 0.00% / 0 | 77.4ms / 0.00% / 60 |
| Electron 切三次标签 | 21.9ms / 0.33% / 0 | 24.7ms / 6.54% / 61 |
| Web 连选三条 | 31.1ms / 0.00% / 0 | 827.4ms / 31.90% / 224 |
| Web 切三次标签 | 19.8ms / 0.11% / 0 | 26.6ms / 4.99% / 62 |

## 主线程归因

1. **收件列表重渲。** 分栏连续点记录没有推入动画，Electron 仍然在每次点开记录的任务中出现一次长任务，共 60 次。最长的 `RunTask` 为 106.04ms，其中点击后的 React 调度微任务为 74.26ms，样式重算 11.48ms 涉及 1,015 个元素。候选包中 `index-DcEBU-QI.js:10974` 是 React 的同步根调度。收件箱每次选中变化都会重新按正文过滤分组，并为全部记录重建行，包含日期格式化。回归测试固定 60 行，选中另一行时旧代码重新格式化 60 次。[分析结果](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/trace-summary.txt:34) · [InboxModule.tsx:261](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:261) · [inbox-navigation.test.tsx:154](/home/wta/projects/huhu-program-work/plugins/inbox/test/inbox-navigation.test.tsx:154)
2. **叠放和切标签时的样式／布局。** Web 连选三条的 224 次长任务中，124 次包含输入事件。最长点击任务 829.38ms，Chrome 的 `UpdateLayoutTree` 在 React 提交内用时 537.56ms，涉及 26,053 个元素。标签用例的长任务只集中在进出收件箱的两个步骤。进入收件箱的最长任务为 Electron 506.24ms、Web 538.26ms，样式重算分别涉及 26,226、26,225 个元素，单次布局达 108.83、98.52ms。两端在进入该标签后还各有 20 次长任务落到含探针 rAF 的绘制帧。代表帧中探针脚本为 3.82、4.21ms，而样式重算为 56.74、50.24ms。DOMStats 显示列表 1,000 个直接子节点。叠放切换通过 `inert` 交接交互，标签切换通过 `hidden`、`inert` 管理主页，跟踪中有昂贵的整棵子树样式和布局。现有数据支持优化作用范围，缺少 CPU Profile／源码映射来给每一段强制样式刷新分配毫秒数。[分析结果](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/trace-summary.txt:43) · [MasterDetailPane.tsx:263](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:263) · [CrossfadeSwitch.tsx:134](/home/wta/projects/huhu-program-work/packages/ui/src/components/CrossfadeSwitch.tsx:134)
3. **帧回调、GC 与采样口径。** Web 窄屏剩余 100 次长任务落在含探针 rAF 的帧中。代表任务 114.14ms，探针回调 6.05ms，记录的最大样式、布局分别 3.72、1.54ms。现有采集不包含 CPU 调用栈，不能把其余时间归到探针、合成器或独立后台工作。标签旅程中另有 Electron 1 次、Web 2 次 V8 主线程 MajorGC，代表为 50.63ms 和 76.69ms。它们作为单独的 GC 任务被采样窗计入，反复分配与这些 GC 的因果关系未定。分析按现有条件重现全部计数，其中仅 Web 连选有 37 次渲染线程长任务在采样窗外。采集没有证据表明索引推送或轮询主导这些窗口，暂无可确认为独立后台工作而应扣除的事件。规格限制的是动效自身的长任务，脚本记录的是时间重叠。若 Lead 复测后仅剩 GC 或未归因帧，可同时列出全量重叠值和独立归因，保留原始验收值。[分析结果](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/trace-summary.txt:51) · [采样窗口实现](/home/wta/projects/huhu-program-work/tests/e2e/helpers/motion-perf.ts:138) · [mo11 验收协议](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md:39)

旅程级 P95 只取每次旅程第一步。基线标签旅程两个 P95 都低于 100ms，但单独计算「切到收件箱」为 Electron 471.7ms、Web 503.7ms。分析文件另列各步 P95，供 Lead 核对改动是否触及实际热点。[指标聚合](/home/wta/projects/huhu-program-work/tests/e2e/motion-perf.spec.ts:269) · [分析结果](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/trace-summary.txt:45)

## 实现与核验

- 缓存收件箱的数据索引、筛选分组、行组件和列表组件。数据及筛选条件一致时复用结果。切换选中时仅重渲原选中行和新选中行，返回详情列表或切换标签时可复用整组。原 60 行测试现在最多格式化两次，行节点身份与详情断言均通过。[InboxModule.tsx:149](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:149) · [InboxModule.tsx:261](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:261) · [inbox-navigation.test.tsx:154](/home/wta/projects/huhu-program-work/plugins/inbox/test/inbox-navigation.test.tsx:154)
- 首 12 行照常布局，从第 13 行起让浏览器推迟离屏行的布局与绘制。使用 `contain-intrinsic-block-size: auto 110px`，以估算高度起步并记住实测高度。行保留在 DOM，浏览器仍可查找、聚焦及滚动到该行。正在收起的删除行即时布局。[inbox.css:273](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:273) · [CSS Containment](https://drafts.csswg.org/css-contain-2/#using-cv-auto)
- 主从面板在动画完成后释放当前引用。下一次推入／返回直接从终态起步，避免因已结束的动画触发 `getComputedStyle` 和测量盒尺寸。正在进行的反向过渡照常采样当前位置。修前的同步样式读取使新增断言失败，修后该断言以及原反向、焦点和滚动测试通过。[MasterDetailPane.tsx:174](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:174) · [master-detail-pane.test.tsx:156](/home/wta/projects/huhu-program-work/packages/ui/test/master-detail-pane.test.tsx:156)

| 单文件命令 | 结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/inbox/test/inbox-navigation.test.tsx` | 13/13 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/inbox/test/inbox-actions.test.tsx` | 13/13 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/inbox/test/inbox-image-origin.test.tsx` | 4/4 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/master-detail-pane.test.tsx` | 18/18 |

本任务六个文件的格式检查及 `git diff --check` 通过，验证进程已退出。复跑离线分析可执行 `node temp/dev/stage1-motion-perf-analysis/analyze.mjs`，可选首参数为获授权的另一组捕获目录。[分析脚本](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/analyze.mjs) · [分析输出](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/trace-summary.txt)

## 未运行验证与 Lead 接续

按任务约定，未运行 E2E、构建、打包、全仓类型检查、lint、knip 或图形界面。未采集修改后的轨迹，无法确认 P95、慢帧、长任务达到预算。Lead 在同机同配置对整合候选串行复验。实机走查包括第 12／13 行的 Tab 导航及滚动打开第 30 行后返回原行焦点。

```sh
pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈'
pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02 收件箱宽屏分栏'
pnpm e2e tests/e2e/knowledge/system-deletion.spec.ts -g 'MO03 收件箱行删除：初始焦点在取消'
```

## Modern Web Guidance

- **`defer-rendering-heavy-content`** 我让浏览器按视口延后深处行的布局，并配对使用高度估算和实测缓存，遵循 “once the element is finally rendered” 后使用实测尺寸的建议。已有 Tab 顺序由原生 DOM 保持。[CSS Containment](https://drafts.csswg.org/css-contain-2/#using-cv-auto)

## Lead 验收
