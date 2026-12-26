# 按真实宿主区分的后续回执

本目录仅记录这四次独立运行，不是最终同 SHA 验收。

## [#456](https://github.com/NAMEWTA/huhu/actions/runs/51708797856)

Windows #449 后的新候选 `79163c6d1e267bd68b934fa502fc456e6189023b`。frozen 安装、构建、Chromium 及全部限定套件通过。原生两见证 **2/2**，原生邮件整份 **24/24**，完整邮件项目 **182/182**，Notes 文档会话 **138/138**，完整 session-flush **35/35**。五套均 0 失败/跳过，未报告未处理错误。见证与整套有重叠，不跨组累加为唯一用例；不替代其它平台、真实用户宿主或 A24。

CI `dc47c4a7ac368544445f45b17ef6f48cfcad6bf2` · [GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51708797856/artifacts/17819185756) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/windows-456-linux-463-465/456.zip) · 76287 B · SHA-256 `7feb190da89f5abc52e053fd7238d5807aa185294301abc421fa1d92bb5ed22e`。

## [#463](https://github.com/NAMEWTA/huhu/actions/runs/51710019840)

新建计划的 window/vault 退出许可。旧版 `0d7b733c3dfa1a6b0a00dc76dab4e7265b17ecf8` 22/24，两个预期标题确实失败；产品 `fde01b815233bf517be79a45d6699637b2574464` 24/24，均 0 skipped/todo。正式总结果仍为失败：旧侧脱敏证据没有具体断言行，不能将 line 731 或 true→false 归因写成已证。不是一次监督器启动失败，也不等于 A05 整票验收。

CI `ce2511a43339e64bffcb5280eab730aae4a0a2d6` · [GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51710019840/artifacts/17817589578) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/windows-456-linux-463-465/463.zip) · 32245 B · SHA-256 `d652e6210c507a16d9b470c05efb9798d6b0d2c74e8bb993604def5538bcadfa`。

## [#464](https://github.com/NAMEWTA/huhu/actions/runs/51710222293)

A15 产品 38fb1c345c992a14c21af01004625efceb208246，使用与 #461 相同的原 Chromium/React 夹具。5 类控件 × 4 种主题/强制色状态，在切换当下和稳定后均 **20/20** 匹配浏览器参考色，切换当下从 7 行失配降至 0。未延长等待或删改既有断言。此结果仅为禁用颜色归因/修复，不替代 #455 原整套或 Mono 实际字形。

CI `427e1f4d546bc62ba1d21b9b23f1a7b08b938ac7` · [GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51710222293/artifacts/17818023940) · [同字节 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/windows-456-linux-463-465/464.zip) · 24217 B · SHA-256 `9cfc8f8330d521cbb3ed6741db20d3e35a1a325a008f4bc023bb0b258a1123a6`。

## [#465](https://github.com/NAMEWTA/huhu/actions/runs/51710685656)

A22 首个包装在测试前的准入步骤无法解析一个报告模块。远端确认 0 个制品，安装/产品用例均未运行；没有实际产品红或绿。[GitHub 作业元数据（脱敏）](465-job.json)。
