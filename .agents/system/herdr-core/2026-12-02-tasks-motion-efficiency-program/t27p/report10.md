# Task 10 · mo11 大 Vault 切回工作台的长任务

- terminal_address — t27p
- task — task10.md
- 工作区 — /home/wta/projects/huhu-program-work，feat/tasks-motion-efficiency，基线 aa9213e17ac4f6629bf5721994c836a6027495de。
- 结果 — 工作台普通浏览切换已复用看板与卡片。28 项定向单测通过。修复后真实长任务和 ≤35ms 目标待 Lead 复测。

## Pass 7 归因

- large Vault 录入 1,000 条收件记录。Electron Chromium 152.0.7977.167，1000 × 900，正常动效，20 次三标签旅程。Electron 旅程首次反馈 P95 24.5ms，慢帧 2.04%，3 个 >50ms 任务都在 tab-home。单独 tab-home 反馈 P95 52.8ms。tab-inbox 的 >50ms 任务为 0。Web Chromium 158.0.8127.18，同旅程首次反馈 P95 29.7ms，>50ms 任务为 0。[Pass 7 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/motion-perf.log)
- 沿用 `node temp/dev/stage1-motion-perf-analysis/analyze.mjs`，按各次 `mo11:tab-home:*:input` 到 `:settled` 匹配同一 renderer 主线程的 `RunTask`。三次任务均包住 click 的同步 React flush。浏览器在这段 flush 内重算了 1,933 个元素的样式，还有两次全局 Layout，第二次仅标记了 22 个布局对象。[原始 trace](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf/large-electron-three-workbench-tabs.trace.json) · [分析脚本](/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/analyze.mjs)

| 主线程 `RunTask` 时间戳（µs） | 整段（ms） | click 内 React 回调（ms，包含下列工作） | 主要样式重算（ms） | 两次 Layout 合计（ms） |
| ---: | ---: | ---: | ---: | ---: |
| 60119541179 | 51.171 | 42.68 | 24.35 | 3.68 |
| 60124774891 | 51.580 | 41.29 | 22.98 | 3.49 |
| 60135241410 | 50.533 | 43.88 | 24.78 | 3.47 |

- `FunctionCall` 指到 `index-DoF0BBWh.js:11045:29`，集成产物中对应 React `scheduleImmediateRootScheduleTask` 的同步刷新回调。trace 没有 CPU Profile 样本，无法把上述时间精确分给看板、小组件或 RGL。默认看板是概览、任务、最近笔记和专注，夹具的 1,000 条是 Inbox 记录。trace 能确认的最大开销是浏览器样式重算。源码同时显示每次工作台返回都重建 HomeDashboard 和卡片，RGL 的 `useContainerWidth({ measureBeforeMount: true })` 随之重新读取样式和容器宽度，再挂载网格。这一重复挂载和测量是本次消除的路径。[默认看板](/home/wta/projects/huhu-program-work/packages/contracts/src/home.ts:272) · [夹具](/home/wta/projects/huhu-program-work/tests/e2e/motion-perf.spec.ts:21) · [原测量实现](/home/wta/projects/huhu-program-work/packages/workbench/node_modules/react-grid-layout/dist/chunk-TW4BCTKD.mjs:20)

## 改动和边界

- 沿用收件箱的首次访问挂载机制，把普通浏览的工作台留在打开的标签内。切走时立即 inert，200ms 同级渐变结束后 hidden。焦点仍由顶部标签控制。已有网格直接用于切回，ResizeObserver 忽略隐藏时的 0 宽度，收到新的正宽度后仍按实际断点排版。首次进入仍先实测容器宽度。[外壳生命周期](/home/wta/projects/huhu-program-work/packages/workbench/src/shell/AppShell.tsx:79) · [看板测宽](/home/wta/projects/huhu-program-work/packages/workbench/src/home/Dashboard.tsx:97) · [MO03](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md:11)
- 编辑、恢复及备份会话按原有离开守卫流程处理，回到工作台重新建立这类会话的初始界面。离场网格释放排序的交互资格，专注卡暂停每 500ms 的界面刷新，激活后按引擎的结束时间重新计算显示。后台备份读取完成时会确认工作台仍活动，再打开保存界面。[首页会话](/home/wta/projects/huhu-program-work/packages/workbench/src/home/HomeModule.tsx:27) · [网格激活](/home/wta/projects/huhu-program-work/packages/workbench/src/home/DashboardGrid.tsx:52) · [专注界面](/home/wta/projects/huhu-program-work/packages/workbench/src/home/FocusCard.tsx:32) · [备份](/home/wta/projects/huhu-program-work/packages/workbench/src/home/useDashboard.ts:245)
- 每个工作台、每个当前 Vault 最多额外保留一份已访问的工作台树。加上 task07 的一份收件箱，本批新增的保活模块上限为 2 个。Home 标签关闭后释放，正在播放离场则等该动画结束。切换 Vault、引擎离开 ready 或外壳卸载时释放整树。其他模块按原有规则。卡片与查询订阅仍随当前布局和数据量占用内存，需阶段二测隐藏期间的内存差量。[内存相关设计](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md:40)

## 验证

用共享 `verify.lock` 逐个运行单元测试文件。

| 文件 | 通过 | 覆盖 |
| --- | ---: | --- |
| `packages/workbench/test/app-shell-motion.test.tsx` | 18 | Home 首次访问挂载、复用节点与状态、顶部标签焦点、关闭及换 Vault 释放，原有 200ms 渐变 |
| `packages/workbench/test/dashboard-draft.test.tsx` | 5 | 隐藏时保持网格宽度、激活后响应新宽度、干净编辑会话重新打开、保存及重试 |
| `packages/workbench/test/dashboard-grid-sort.test.tsx` | 5 | 单列网格拖动、键盘排序与取消 |

指定文件格式检查及 `git diff --check` 通过。改动留在共享工作树，未提交。未运行 E2E、构建、lint、knip、视觉取证或修复后性能与内存采样。

## Lead 复测

- `pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈'`。按同样的视口和 20 次样本比较大 Vault Electron 的 three-workbench-tabs。应无 >50ms 任务，另从新 trace 读取 tab-home 区间的最长主线程任务核对 ≤35ms 目标。同步观察 Web 与其他标签的首次反馈、慢帧和连续帧终态。
- 同一轮中复验 `home-flip-and-drag` 的网格、翻卡与拖动终态，另比较切走后的工作台内存。[用例](/home/wta/projects/huhu-program-work/tests/e2e/motion-perf.spec.ts:288)

### Modern Web Guidance

- **`faster-spa-view-transitions`** 我将新增保活限定在当前 Vault 已打开且访问过的一份工作台，把页面离场、标签关闭和 Vault 切换继续交给现有生命周期（“DO NOT unconditionally cache every view”）。
