# 验收范围

原件在 `temp/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/`。优先从 review-index.md、artifact-commands、motion.log、motion-load.log 和 regression-note.md 回溯。记录实测版本、宿主、系统压力和原始样本。

1. Web 1280 明暗两主题完整运行，1,000 条夹具，预热一次后各 20 次。输入至反馈呈现 P95 ≤ 100ms，60Hz 超过 33.4ms 的帧占比严格低于 5%，非 GC 长任务为零，GC、缺帧、显式呈现及 120Hz 的 8.3ms 分布另列。按原项目[测量协议](../../archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/guide.md)执行。不能拼接单次样本。
2. 解释任务详情关闭和收件箱跨宽度的慢帧、长任务及标题不符。原样保留失败，证明触发对象、选中行、焦点、反馈与真实存储一致。并对实包 SSH 工作区首次等待超时查因。
3. 以可比标记逐项核对样式重算与布局次数、总耗时、中位数和 P95，保留上升与缺失。缺少历史标记的窗口明确不可比。Windows、macOS 和跨平台正式附件留到用户决定发行时核验。
4. 同一后续候选按影响复验，复核全量基准和跳过项，提供独立两轴复核、失败及重试清单。未完成前不宣称发布放行。本版已豁免的实体第二台电脑和移动真机不记为通过。用户接受四环境自动操作加逐项读图，未做人工手操。
