# UI08 开启全仓检查前的正反夹具

`c4cd3f7b` 用既有 Oxlint、Stylelint 及项目 CSS/颜色检查器扫描临时 Git 目录中的夹具，覆盖普通控件、布局、专业绘图和越界样本。Lead 执行 `node --test scripts/ui-author-fixtures.test.mjs`，1/1 通过。当前生产规则对 22 个预期位置命中 3 处，合计发出 4 条诊断，另 19 处漏报。该结果用于 UI08 切换时比较覆盖率。全仓切换须待 02–07 实际采用及根规则交接。[逐条诊断](../../../../../temp/dev/2026-12-10-seven-release/ui08-c4cd-fixtures.log) · [实施回执](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dr/report03.md)

`7a06f82e` 从桌面和 Web 的生产入口解析导入，夹具中 22 个已知越界位置均命中，合法布局与绘图样例通过，定向文件 2/2。根 lint 启用和实际存量的清理仍按顺序执行。[实现与验证](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dv/report06.md)
