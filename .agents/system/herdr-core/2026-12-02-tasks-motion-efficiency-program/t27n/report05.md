# Stage 1 · mo11 剩余长任务与 MO02 · t27n 回执

- 主题 — `2026-12-02-tasks-motion-efficiency-program`，`t27n/task05.md`，执行者为 `HC_TERMINAL_ID=t27n`。已先交付 `report04.md`；按用户的排队指令读取 task05，执行时共享派发表还显示 task04，未改动派发表。
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`。Pass 6 基线为 `58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6`，实施接在 task04 未提交工作之后，交 Lead 统一提交。
- 执行结果 — `done`。收件箱在授权范围内实现分帧挂载，MO02 校正了拖动的初始条件。6 个定向单测文件共 76 项通过。实机性能和 E2E 留待 Lead。

## Pass 6 证据

用 `node temp/dev/stage1-motion-perf-analysis/analyze.mjs` 重算同线程 `input` 至 `settled` 窗口内重叠的长任务。表中脚本与样式时间为代表性最长任务中的嵌套区间，不能相加。

| 1,000 条旅程 | 旅程首次反馈 P95 | 慢帧 | >50ms 任务 | 任务定位 |
| --- | ---: | ---: | ---: | --- |
| Electron 三个工作台标签 | 21.8 ms | 3.78% | 20 | `tab-inbox` 每次 1 个，独立首次反馈 P95 140.3 ms。最长输入任务 139.21 ms，React 根任务 132.33 ms，最大样式 22.11 ms / 1,526 元素。 |
| Web 三个工作台标签 | 18.4 ms | 2.39% | 20 | `tab-inbox` 每次 1 个，独立首次反馈 P95 120.3 ms。最长输入任务 126.33 ms，React 根任务 119.64 ms，最大样式 25.05 ms / 1,525 元素。 |
| Electron 宽栏连续选记录 | 14.3 ms | 0.00% | 0 | 本旅程各步均为 0。 |
| Web 窄栏连续选记录 | 72.9 ms | 0.21% | 1 | `inbox-open-1` 的输入任务 52.29 ms。点击期间 React 根任务 42.66 ms，包含 27.10 ms / 1,828 元素的样式重算和随后 5.73 ms 布局。此次输入任务没有请求或响应。 |

- Electron 和 Web 标签切回的这些长任务分别包含 21 和 20 个 `ResourceSendRequest` 事件，在对应的同线程输入任务内均没有 `ResourceReceiveResponse`、`ResourceReceivedData` 或 `ResourceFinish`。重新订阅可能发请求，已有查询快照足以触发当前这轮同步挂载。轨迹的 React 根任务时间也包含其同步浏览器工作。没有 CPU profile，可从代码确认重挂载，无法按组件分解剩余 JS 时间。[性能日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/motion-perf.log) · [指标](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf/metrics.json)
- `AppShell` 仅把当前普通模块作为 `panes` 条目。收件箱离开后，`CrossfadeSwitch` 临时保留离场元素，200ms 完成后卸载。切回会重新创建组件、行和对应的 React 树。保留型 pane 的 `hidden`、`inert` 切换保留节点。基线 Inbox 的表行不订阅 `useCrossfadePaneActive`。缓存的列表数据也不能让已经卸载的 React 节点复用。[AppShell.tsx:229](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/AppShell.tsx:229) · [AppShell.tsx:250](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/AppShell.tsx:250) · [CrossfadeSwitch.tsx:139](/home/wta/projects/huhu-program-work/packages/ui/src/components/CrossfadeSwitch.tsx:139)
- Web 的单次窄栏输入长任务与表行重挂载不同。列表继续保留，超线任务包含同一输入批次内的移入、按下、点击、React 提交、样式、布局、焦点交接及预绘制。该步是否仍超线需要实机复测。

## 已实现

- `CaptureRows` 首屏同步挂载最多 96 行，其余每帧最多补 96 行，用 React `startTransition` 给交互让出优先级。分类计数、记录数据和排序从一开始使用全量快照。行、键盘和归档删除复用原实现。首批节点保留，多批结束后全部行可访问。离场停止补行。此调整压低单次同步挂载规模，仍遵循外壳当前的挂载生命周期。若要消除切回时的重复挂载，可由 Lead 在 `AppShell` 按已打开标签保留 Inbox，关闭标签或换 Vault 时释放。该文件仍有其他工作并且超出本票范围，本轮未修改。[InboxModule.tsx:189](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:189) · [分帧单测](/home/wta/projects/huhu-program-work/plugins/inbox/test/inbox-navigation.test.tsx:169)
- Pass 6 MO02 在 `Click 待处理` 返回约 46.3ms 后开始按下，期间上一段可持续 220ms 的滑行可能仍在推进。0.2→0.55 栏宽相当于 1.05 个分类槽，起步进度超过 0.45 就可能吸附到索引 2。现有代码有意从实际视觉位置接手，原型也确认快速反向的行为。该 trace 只有操作时间与失败断言，无法还原具体起步矩阵。单测用同样 1.05 槽的拖动证明从 0.6 起步到第三类，从已落位的 0 起步到第二类。E2E 先观察只剩「待处理」面板，然后保持原拖动位置和 `aria-selected` 终态断言。分类生产逻辑、动效时长和阈值沿用原实现。[Pass 6 错误日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/compact-inbox.log) · [E2E](/home/wta/projects/huhu-program-work/tests/e2e/knowledge/compact-inbox.spec.ts:424) · [滑动单测](/home/wta/projects/huhu-program-work/packages/ui/test/swipe-category-bar.test.tsx:259)

## 定向验证与待验收项

| 文件 | 结果 |
| --- | ---: |
| `plugins/inbox/test/inbox-navigation.test.tsx` | 14/14 |
| `plugins/inbox/test/inbox-actions.test.tsx` | 13/13 |
| `plugins/inbox/test/inbox-image-origin.test.tsx` | 5/5 |
| `packages/ui/test/swipe-category-bar.test.tsx` | 17/17 |
| `packages/ui/test/crossfade-switch.test.tsx` | 9/9 |
| `packages/ui/test/master-detail-pane.test.tsx` | 18/18 |

每个文件独占 `verify.lock`，验证时主机可用内存约 23.7–24.0 GiB，相关分区可用空间约 139 GiB，磁盘 51%，inode 16%。四个受影响文件的 `oxfmt --check` 和限定路径的 `git diff --check` 通过。

本轮未运行 E2E、构建、截图、打包、全仓类型检查、lint 或 knip。请 Lead 以整合版本复验：

- `pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02 收件箱状态分类'`。另复查快速反向起手及减少动效。
- `pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈'`。验收原预算与样本窗，重点看两端 `tab-inbox` 和 Web `inbox-open-1`，核对首屏反馈和 1,000 个真实行节点的终态。当前没有修改后实机 trace，不能判定长任务已归零。

## Modern Web Guidance

- **`break-up-long-tasks`** 我把列表挂载分给多帧低优先级 React 提交，落实 “Yield to the main thread periodically to keep the UI responsive”。首屏行仍在初始提交可操作。
- **`tabs`** 我保留语义选择断言，并让测试先观察面板滑行落位。指南要求 “Use `aria-selected` to indicate which tab is currently selected.”

## Lead 验收
