# t2f9 · task02 · 收件箱宽度切换和可达详情读回

## 已交付

独立测试提交 `15a3293b2bd3b2e61680a241adf41cb575c4fea9` 只修改 compact-inbox.spec.ts。原来的 active 后代选择器越过了内层 leaving 边界。标题和正文现在以 inbox-pane 内的可达 article 为起点，并要求该记录直接属于 active 动画层且带 data-detail-capture-id。Modern Web Guidance 已检索并读取无障碍指南。原几何与焦点断言已保留。

Lead 追加授权后交付独立产品提交 `382abec9e4ba2d19ebc2b9bb27b9a66bbad789cc`。收件箱用现有 VirtualRowGroups 按单行测量和保留邻项及尾项，减少列表被详情盖住时仍需重排的屏外滑动控件。用例在三种密度下检查初始保留第 1000 条时第 999 条尚未挂载。真实详情手势、滚动容器、820px 断点、采样器和预算沿用原实现。

## 实际读回

证据目录为主检出 `temp/dev/2026-12-10-seven-release/`。

- `geometry-04-inbox.log` 与 MO02 的 `error-context.md` 对应 b1f75b3a3。严格模式同时匹配收件乙和离场的收件甲，该次仅此一项失败。UX08 千条数据、三密度滚动、原尾行节点返焦与 H5 深链通过。
- 集成测试提交后，`geometry-04-inbox-repeat.log` 的 MO02 通过（1/1）。覆盖分栏选择收件乙、原列表节点、首次缩至 390px 时两层宽度均为 390px、往返切换与两个方向的焦点。
- `geometry-04-browser-metrics/web-1280-1796925330265-1416215/metrics.json` 及同目录双主题 trace 对应产品 b1f75b3a3。输入跨帧最大间隔亮色 16.612ms、暗色 19.986ms，均低于慢帧阈值。慢帧亮色 17/180（9.44%）、暗色 14/182（7.69%），零长任务。31 个慢帧全部落在缩窄期间，30 个跨首次窄屏布局，亮色第 16 轮多一个后续慢帧。两主题首次 390px 文档布局中位数分别为 14.51ms 和 13.21ms，第二次为 5.00ms 和 5.06ms。
- 亮色首轮首次窄屏布局始于 input 后 118.0ms，848/848 个布局对象失效；resize 事件约 134.65ms 才派发。第二次布局时共 761 个对象。已展开的阅读层遮住主列表，布局树仍包含其已挂载行。页面壳的 rail 由 AppShell 的 useNarrowNavigation 订阅媒体变更后卸载。trace 只有 #document 布局根，无法从中分摊壳和列表的耗时。可由壳负责人单独尝试在现行窄屏媒体查询中提前移除 .workbench > .rail 的布局盒，与单行切片分开测量。
- 本检出两个独立提交均通过 git diff --check。

## 未运行

产品提交 382abec9e 尚待 Lead 在主检出串行运行 inbox-navigation.test.tsx、inbox-long-list.spec.ts 及原宽度性能路径。修正版标题定位的 MO02 已通过，正文富文本读取的用例本轮未运行。上述 9.44% / 7.69% 为该产品提交前的读数，两种主题均未达到 <5%。
