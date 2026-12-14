# 邮件与账本开发验证

邮件分栏在写入失败后保留原值。真实桌面等待菜单退场，再次关闭资料库时，等重试和下一笔写入完成后才退出。用例读回磁盘中的两栏宽度。[桌面复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux05-ui.log) · [实施回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dx/report07.md)

账本在开发制品 `dd400be9` 以 1,000 条流水和 Apple 浅深两种主题，实跑记账弹窗、类型筛选浮层、500 条收入明细的图表下钻。先从即时搜索打开首尾流水。下钻关闭以弹窗开始可见退场为首次反馈，以其消失为稳定点。六个动作在两个主题各采样 20 次，共 240/240 个显式呈现样本，实际呈现 P95 最大 35.342ms，慢帧比例最高 0.38%，非 GC 长任务 0 项。账本专用桌面性能旅程通过。独立 Web 及最终候选待验。[计量原件](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/compact-index-metrics/electron-ledger-1796905097896-612687/metrics.json) · [测试日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/compact-index-budget.log)

账本搜索防抖切换查询时，保留同一账本暂存页，直至新查询返回，键盘打开的菜单可对原流水最新版本执行复制与撤销。桌面部分走到公开 Host 配置，组合旅程的 Web 部分仍待完成。另在 `43cdeb6` 通过同一业务午夜的日历和报表下钻、九页空账以及有流水时的筛选空态三项。[原组合旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/controls-receipts.log) · [三项桌面回归](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui06-ledger-native.log)

## 公开宿主开发验证

手机宽度下的邮箱设置识别、自动验证和返回原往来通过。[实跑日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/web-entry-checks.log)

同批公开 Web 报表下钻与流水撤销通过。[独立浏览器结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/public-ux-domains.log)
