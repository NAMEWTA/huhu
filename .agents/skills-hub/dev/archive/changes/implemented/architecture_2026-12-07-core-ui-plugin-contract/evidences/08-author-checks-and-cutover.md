# UI08 开启全仓检查前的正反夹具

`c4cd3f7b` 用既有 Oxlint、Stylelint 及项目 CSS/颜色检查器扫描临时 Git 目录中的夹具，覆盖普通控件、布局、专业绘图和越界样本。Lead 执行 `node --test scripts/ui-author-fixtures.test.mjs`，1/1 通过。当前生产规则对 22 个预期位置命中 3 处，合计发出 4 条诊断，另 19 处漏报。该结果用于 UI08 切换时比较覆盖率。全仓切换须待 02–07 实际采用及根规则交接。[逐条诊断](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-c4cd-fixtures.log) · [实施回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dr/report03.md)

`7a06f82e` 从桌面和 Web 的生产入口解析导入，夹具中 22 个已知越界位置均命中，合法布局与绘图样例通过，定向文件 2/2。根 lint 启用和实际存量的清理仍按顺序执行。[实现与验证](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dv/report06.md)


`204f6755` 开始按实际渲染类名及选择器的每个分支区分业务与共享控件，`42c8106b` 区分被样式命中的控件与祖先的 :has / :not 条件。正反夹具 2/2。中间集成树扫描产生 561 条、分布于 120 个文件，其中包括需判定的业务布局。共享控件反向业务样式和插件控件正在逐项替换。[选择器夹具](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-selector-subject.log) · [中间集成树扫描](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-after-ops.log)

构建 `6b75e363` 的扫描余下 18 条，涉及 9 个文件，均在 HomeCLI、Safe、SSH。仍以生产入口和同一套规则扫描，根 lint 切换及零诊断尚未完成。[逐项输出](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-rail-scan.log)

构建对应源码 `84ae889e` 已按 replay 中固定的源文件与字节核验专业编辑器，继续追踪它们引入的本地普通控件。桌面和 Web 渲染入口扫描退出 0。独立 vendor 夹具 3/3，作者夹具 4/4，含指南中可运行的普通表单、越界写法与行号诊断。根 lint 接线仍依赖 #24 07、#28 06。[生产扫描](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-vendor-production.log) · [上游边界](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-vendor-unit.log) · [作者指南用例](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-author-guide.log)
