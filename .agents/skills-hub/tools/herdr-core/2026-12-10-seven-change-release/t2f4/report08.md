# task08 · 三模块连续打断

t2f4 交回 t2dd。独立候选 `batch/seven-module-interruption`，基线 `5e487a6b9`，提交 `dc89e4db14af891393de79143366325c5958274c`。状态为已提交、待同版本实测。

## 真实帧与归因

原件为 [Electron 指标](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-extra-desktop-metrics/electron-module-interruption-1796905614135-625150/metrics.json) 和同目录两份正式 trace。采集版本为 59aa55fef，Electron 44.9.1、Chromium 152、1280×800、鼠标，任务、收件箱、账本各 1000 条，预访问后每主题 20 轮。浅色慢帧 63/565（11.15%），深色 61/565（10.80%），非 GC 长任务分别为 4、9。

按每轮 mark 的 :input 到 :settled 取同 pid/tid 的三个 click EventDispatch。下表各格为 20 轮中位数，单位 ms。相邻帧取包住 click 起点的 AnimationFrame::Render 起点间隔，布局为 click 内 Layout.dur 总和。两主题各 60 次点击都落在独立的 >33.4 ms 区间，解释了 124 个慢帧中的 120 个。

|目的模块|浅色 click / 帧间隔 / 布局|深色 click / 帧间隔 / 布局|
|---|---|---|
|任务|29.87 / 37.89 / 18.82|29.93 / 38.64 / 18.66|
|收件箱|39.35 / 57.73 / 25.22|41.09 / 59.57 / 25.20|
|账本|27.00 / 48.23 / 13.77|26.55 / 49.42 / 14.49|

浅色首轮三次 click 距输入约 3、97、233 ms；其中最重的一次 Layout 分别为 18.428、20.033、11.921 ms，根均为 #document，记录的 totalObjects 为 485、3797、4564。后两次发生在前一段交叉渐变尚在运行时。图标栏测中心后调用 openModule；路由提交切换 active/leaving/hidden，随后 CrossfadeSwitch 的 layout effect 在打断时读取参与者当前样式，zoom 时读取根矩形。进入任务和收件箱时复用已访问的 React 节点，账本走普通模块挂载路径。真实离场层仍在 DOM 上并参与布局。现有轨迹能归因到点击内同步布局，无法把每个 #document Layout 的毫秒数进一步分配给某条样式或某一次几何读取。

## 单差与复验

仅改 packages/workbench/src/shell/shell.css。在外壳已分配尺寸的 shell-page-surface 内，直属面板在激活、离场、隐藏时统一使用绝对定位铺满。原样式在活动面板的 flex 布局和离场面板的绝对定位间切换。候选去除该切换以检验它对布局成本的贡献。作用域限模块主区；现有动画、焦点与 inert 逻辑、模块生命周期和测量脚本均沿用原实现。已执行 Modern Web Guidance 的 search/retrieve，核对局部过渡和动效建议。

git diff --cached --check 通过，提交后工作树干净。未分配测试时段，未运行单测、构建、E2E 或视觉取证，性能收益待验证。由 Lead 在 5e487a6b9 和仅增加此提交的版本上，保持同一制品构建方式与夹具，串行运行 tests/e2e/workflows/ux-motion-extra.spec.ts 的“三模块连续切换打断交叉渐变”。核对双主题各 20 轮两次打断均命中、任务首反馈和账本最终可见、离场清零、面板尺寸与滚动区正常。对照各 click 的布局和跨 click 慢帧数、整体慢帧占比及原定预算。早期 trace 仅作定位，不能替代本次基线。
