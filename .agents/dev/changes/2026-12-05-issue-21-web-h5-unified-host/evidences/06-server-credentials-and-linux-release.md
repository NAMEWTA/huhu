# 06 已有 Linux 根密钥下的模块凭据

凭据存取分项提交 `1a95ea9e731d3a2c04477d68d936d1061fc8d2df`。在 Linux 临时 Vault 通过真实模块服务保存、重开、读取和移除凭据。覆盖同时创建、包裹文件被改、根改变、文件类型与权限、失败保全已有内容，以及另一模块仍可读取。15 项定向用例通过。根文件的属主不匹配场景使用注入的 stat 结果。[实现与日志](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report04.md)

D05 的根初始化方式待用户确认。服务前台进程、Mail/SSH 真实业务、服务包、systemd、Compose、反代和恢复演练依赖 05/06 后续装配及 Linux 验收。[原票](../tasks/06-server-credentials-and-linux-release.md)
