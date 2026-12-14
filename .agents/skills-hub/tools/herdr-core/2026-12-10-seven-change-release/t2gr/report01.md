# t2gr · mo11 三模块标签切换

基线及本检出 HEAD 为 `04a71205e703b16ae6cbafcf4933344a141b9dd4`。20 轮共 60 次真实标签点击，出现 2 个非 GC 长任务，零长任务预算未达标。此次仅交归因报告，无产品提交。现有记录支持定位到布局阶段，尚不足以选择有验证依据的壳层改动。

## 两次超限

Linux Electron 44.9.1，Chromium 152.0.7977.167，1000 × 900，鼠标、正常动效、small 夹具。按同一渲染主线程 PID/TID 81585 及每步 input/settled mark 核对。全旅程首次反馈 P95 为 25.6 ms，慢帧 5/894（0.56%）。[原始指标](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/targeted-04a71205e703b16ae6cbafcf4933344a141b9dd4/mo11-evidence/metrics.json) · [原始 trace](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/targeted-04a71205e703b16ae6cbafcf4933344a141b9dd4/mo11-evidence/small-electron-three-workbench-tabs.trace.json)

| 第 0 轮目的标签 | RunTask 起点（trace µs）及耗时 | 该任务内主要 Layout | 与输入的关系 |
|---|---|---|---|
| 收件箱 | 9252359425，87.456 ms | 59.120 ms，线程 CPU 59.112 ms，13 个脏对象、396 个布局对象 | click 在任务内 +15.308 ms 结束，Layout 从 +15.714 ms 开始，首次反馈 132.2 ms |
| 工作台 | 9253087726，65.378 ms | 30.781 ms，线程 CPU 30.791 ms，13 个脏对象、693 个布局对象 | 主布局在 click 内的 React 调度微任务中，从任务内 +30.823 ms 开始。焦点切换附近另有一次 0.384 ms Layout。首次反馈 68.3 ms |

两次主要布局的根均是 nodeId 2 的 `#document`，`partialLayout=false`。对象总数是 trace 的 totalObjects，不能当作逐个重排的节点数。第 1–19 轮均无非 GC 长任务；逐步取采样窗内最长单次 Layout，后 19 轮收件箱的最大值为 14.642 ms，工作台为 12.828 ms。第 0 轮前已预访问三个模块。

## 代码与归因边界

- 真实入口是 `TabStrip.tsx` 的标签按钮。聚焦时 `reveal` 读标签和滚动区边界；点击未选标签时调用 `AppShell.tsx` 传入的 `openModule`。激活新标签后的溢出测量已有 ResizeObserver。工作台本轮的主要布局晚于 focus 和 focusout，收件箱本轮的主要布局晚于 click，不能据此把两次耗时归给标签聚焦测量。
- 壳层切换会更新标签选中态、模块外层 class、侧栏及 CrossfadeSwitch 的 active/leaving/hidden 层。三个目的模块已有访问保活，主区面板已按外壳分配的尺寸绝对定位铺满。标签点击走 peer 过渡；zoom 的根矩形读取属于带图标原点的导航。采样逐步等待离场结束，连续打断时读取动画参与者样式也不能直接解释这一旅程。
- 两次主要布局的 InvalidateLayout 只记录文档根。工作台事件的内层 FunctionCall 在同名构建文件 `index-wAcij4OR.js:94984` 对应 React 的 `scheduleImmediateRootScheduleTask` 微任务；trace 未给出触发布局的具体产品调用栈、脏节点身份或子树耗时。对收件箱也无法从 click 之后的文档根事件确定应隔离哪个容器。已执行 Modern Web Guidance 的 search 与 retrieve；对已有绝对定位工作区追加 containment 的收益仍缺同版本对照。
- 若继续定位，由 Lead 在同一基线的 small Electron 场景另采带布局失效节点和调用栈的诊断 trace，优先区分工作台 click 提交内的同步读取和收件箱 click 结束后的浏览器布局。正式预算仍使用现有旅程及采样口径。

## 验证

本轮已只读核对原始指标、20 轮 trace、同名渲染产物和基线源码。未获单测时段，未运行单测、E2E、构建、类型检查或新增性能采样。Lead 的原验收入口为 `tests/e2e/motion-perf.spec.ts` 的「mo11 交互动效首反馈 P95、慢帧占比与长任务预算」，其中本票对应 small Electron 的 three-workbench-tabs。Web 预热及证据写入由 Lead 负责。
