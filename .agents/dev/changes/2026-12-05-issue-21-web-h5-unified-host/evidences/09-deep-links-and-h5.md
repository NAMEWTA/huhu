# 09 模块 URL 解析与生成

提交 `39fb74cbc07d078dfe31db79250d5fcc417cf537`。从唯一的 15 项登记表生成及解析路径，按段编码中文、空格和文件名中的标点。浏览器现有首载、popstate 的两处读取与静态 Host 使用同一规则，原仅识别任务/笔记的函数已移除。邮件 OAuth 回调由协议端点处理，残缺编码和未知模块返回缺页。Lead 的 Linux 静态端口回归先观察到错误的 200，修复后通过。契约文件 69 项通过，含各模块来回编解码。实现参考冻结原型中的逐段编码和 Modern Web Guidance 的历史导航指南。[原票](../tasks/09-deep-links-and-h5.md) · [回归前](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/route09-before.log) · [回归后](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/route09-assets.log) · [契约](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/route09-contracts.log)

本项没有移动工作台装配，15 个模块里各自目标对象的选择、主动导航、手机主从布局、终端控制和编辑离开保护等待现有依赖和 P2 确认。Android Chrome、iPhone Safari 真机尚未验证。

独立检出发现 Desktop 的深链调用缺少 `@huhu/contracts` 直接依赖。在 `ae83337a70babd56bed5a26e700aacbb565f3727` 补齐 manifest 与锁文件，冻结安装和 Desktop 类型检查通过，随后从同一份源代码重新构建 Web 入口。[修正前](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-8801d1a3-types-desktop.log) · [冻结安装](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-ae83337a-install.log) · [修正后](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-ae83337a-types-desktop.log) · [Web 构建](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-d4a33fe3-web-build.log)
