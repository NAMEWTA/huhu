# t2f9 · task03 · Web 窄屏首次布局

独立提交 `254417576bd08b3a66093650c20489d399036c7e`，基于 Lead 已合入 className 修正的 `60e0b72376d4b6f1e430cb14f7842c3b50b0d3f2`。仅改 packages/workbench/src/shell/shell.css。工作台图标栏在 viewport 宽度小于 820px 的首次布局即退出排版。JSX 继续按原逻辑卸载导航；819px 命中、820px 不命中，分数宽度也与 useNarrowNavigation 的 matchMedia 条件一致。已检索并读取 Modern Web Guidance。

## 原始证据

主检出 `temp/dev/2026-12-10-seven-release/geometry-row-browser-metrics/web-1280-1796925810624-1431963/` 的 metrics.json 与两种主题的 inbox-width-interruption.trace.json，产品提交 `7e0e9c4c99f9ae46603651644f754257a8daabe8`。

|主题|慢帧|业务反馈 P95|长任务|首轮窄屏 Layout 与 resize 事件（相对输入）|
|---|---|---|---|---|
|浅色|9/180，5.00%|15.4ms|0|119.28ms 开始布局，耗时 11.53ms，671 个对象失效；132.11ms 派发 resize|
|深色|6/180，3.33%|14.7ms|0|114.09ms 开始布局，耗时 10.65ms，679 个对象失效；126.16ms 派发 resize|

两主题所有慢帧均为各次采样第七个渲染间隔，跨越缩窄。浅色正好 5%，未达到严格小于 5% 的预算。trace 记录的是整份文档的布局，不能据此算出图标栏单独占用的时间。

## 验证

本提交通过 git diff --check，工作树干净。已核对 AppShell.tsx 的直接子元素与条件、SlideDrawer.tsx 中的媒体查询，以及 CSS 的原图标栏样式。按派工约定，worker 未运行 E2E 或性能采样。待 Lead 在独立提交上复跑原 1280→390px、100ms 打断、20 次双主题路径，并复核 819/820 导航和焦点。新版本慢帧占比尚未测得。
