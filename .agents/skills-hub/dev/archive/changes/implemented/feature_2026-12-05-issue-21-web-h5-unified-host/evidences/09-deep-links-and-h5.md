# 09 模块 URL 解析与生成

提交 `39fb74cbc07d078dfe31db79250d5fcc417cf537`。从唯一的 15 项登记表生成及解析路径，按段编码中文、空格和文件名中的标点。浏览器现有首载、popstate 的两处读取与静态 Host 使用同一规则，原仅识别任务/笔记的函数已移除。邮件 OAuth 回调由协议端点处理，残缺编码和未知模块返回缺页。Lead 的 Linux 静态端口回归先观察到错误的 200，修复后通过。契约文件 69 项通过，含各模块来回编解码。实现参考冻结原型中的逐段编码和 Modern Web Guidance 的历史导航指南。[原票](../tasks/09-deep-links-and-h5.md) · [回归前](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/route09-before.log) · [回归后](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/route09-assets.log) · [契约](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/route09-contracts.log)

上述提交只覆盖路径解析与生成。P2 已于 2026-12-06 签收。

独立检出发现 Desktop 的深链调用缺少 `@huhu/contracts` 直接依赖。在 `ae83337a70babd56bed5a26e700aacbb565f3727` 补齐 manifest 与锁文件，冻结安装和 Desktop 类型检查通过，随后从同一份源代码重新构建 Web 入口。[修正前](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-8801d1a3-types-desktop.log) · [冻结安装](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-ae83337a-install.log) · [修正后](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-ae83337a-types-desktop.log) · [Web 构建](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-d4a33fe3-web-build.log)

## 12 月 10 日导航与恢复

`20e5d5d6` 接入 15 模块路径、浏览器历史回退、Tasks 草稿主动离开与会话失效冻结、SSH 手机控制。7 个定向文件 129 例通过。Lead 已核对该提交与双亲合并，并在 `batch/seven-navigation@f8ae9610` 合入后续计划编辑修复。独立检出和 worker 均已回收，分支保留。正式 Host 接线后串行运行 h5-navigation.spec.ts 四条真实浏览器旅程，再接 #28 的 HomeCLI 入口。Android Chrome、iPhone Safari 真机按 G05 当版豁免，系统输入法、键盘、安全区及前后台网络行为未实测。[实施回执与逐例入口](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dq/report02.md)

`c48e977d` 接上 HomeCLI 的工作区、分栏与会话深链，并复用手机控制条。取得 45/45 项组件结果，包括同一会话定位、中文输入、只读观察、归焦及失效链接。该提交保存在 `batch/seven-homecli-navigation`，公开 Host 接线后再实跑 h5-navigation.spec.ts 的第五条旅程。[HomeCLI 交付和验证命令](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dx/report03.md)

## 12 月 10 日集成复验

在公开 Host 的 Chromium 工作台核对全部 15 个模块路径、中文定位以及 320、390、819、820px 的主从切换。两页共用登录态时，创建终端的页面可输入，另一页只观察；T2 会话失效后以原密钥显式恢复。五条 H5 旅程与一条 Linux 桌面普通变量实跑共 6/6。Android Chrome、iPhone Safari 真机依 G05 豁免。[逐例结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/h5-layout.log)
