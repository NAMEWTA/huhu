# 七项开发认证和终审问题处理

2026-12-13，Lead 按用户调整的范围确认七项代码及配套文档已交付，五个 Issue 按开发完成关闭。[独立复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)针对 6b67391ec，原结论 HOLD 保留。[修复提交](https://github.com/NAMEWTA/huhu/commit/d740dfbeb6c482dcbe91c8e34face0c14472f11e) 后由 Lead 逐条复核，未另做一轮独立发布终审。

| 复核项 | 修复与复验 |
| --- | --- |
| P1-01 | 任务详情和关系图、收件箱、邮件、SSH 的普通展开入口改用核心 `DisclosureSummary`。作者检查补上祖先有类名、`summary` 自身无类名的静态选择器，保留合法 `:has()` 布局。作者夹具 6/6，根 lint 通过。 |
| P1-02 | 在 Electron 任务图以及 320、390 像素的任务详情、邮件账户和同步设置中，仿真粗指针，核对宽高至少 44 像素、九点命中、焦点及 Enter、空格切换。邮件账户的两个相邻入口另验不重叠。任务图首次复验发现画布截获空格，已修复并复跑通过。 |
| P2-01 | 长列表前插另起分组，保留原首批的身份、焦点与展开状态。覆盖小批和千条，任务模块 77/77。 |
| P2-02 | HomeCLI 同向嵌套分割逐层预留可调距离，覆盖 390 像素键盘及指针操作，画布 12/12。 |
| P2-03 | 核对 MCP、CLI 和接入指南，区分工具密钥与网页访问密钥，说明普通启动变量、桌面权限及会话输出边界。 |
| P2-04 | 校准插件作者与设计系统文档，列出现行根检查与 CI 的执行位置。 |

修复后的构建及 Electron 关系图、320 和 390 像素下任务和邮件共五条定向旅程通过。另有收件箱 17 项、邮件 5 项通过。记录在批次原件目录的 fixes 与 fixes/last。旧候选的全量结果和制品不外推为修复版全量通过。后续在[复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)选择含本次修复的整合提交。保留 Web 性能失败。本次不合入 main，不发版。

## 合并与关单回读

[归档提交 99327eced](https://github.com/NAMEWTA/huhu/commit/99327eced8e8cb8dbec8e2b650189eb64eeaa265) 包含七个成员、批次和 61 对票据及报告。[合并提交 5556dd1fd](https://github.com/NAMEWTA/huhu/commit/5556dd1fdc74a0a7d59815cf89e525b4ae11d79b) 的第一父提交为原工作分支 275d17084，第二父提交为归档提交。回读远端 `batch/seven-validated-patch` 确认 101 个临时分支的末端提交均在历史中。已回收这些本地分支、额外检出、本批临时终端和专用验证镜像。

2026-12-13 从 GitHub 逐项回读 [#21](https://github.com/NAMEWTA/huhu/issues/21)、[#24](https://github.com/NAMEWTA/huhu/issues/24)、[#25](https://github.com/NAMEWTA/huhu/issues/25)、[#27](https://github.com/NAMEWTA/huhu/issues/27)、[#28](https://github.com/NAMEWTA/huhu/issues/28)，均为 `closed`，原因为 `completed`。远端 `main` 保持在 c38e8c944，未创建 `v0.0.4` 标签。
