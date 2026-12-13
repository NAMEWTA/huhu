# 06 已有 Linux 根密钥下的模块凭据

凭据存取分项提交 `1a95ea9e731d3a2c04477d68d936d1061fc8d2df`。在 Linux 临时 Vault 通过真实模块服务保存、重开、读取和移除凭据。覆盖同时创建、包裹文件被改、根改变、文件类型与权限、失败保全已有内容，以及另一模块仍可读取。15 项定向用例通过。根文件的属主不匹配场景使用注入的 stat 结果。[实现与日志](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report04.md)

用户已确认 D05 通过本机显式初始化私有根密钥。服务前台进程、Mail/SSH 真实业务、服务包、systemd、Compose、反代和恢复演练依赖 05/06 后续装配及 Linux 验收。[原票](../tasks/06-server-credentials-and-linux-release.md)

在 `509777266fc64fd2f229d9ffa1a5c96f85d10d03`，测试通过 Engine 私有 HTTP 入口建立真实 Mail、SSH 与 Safe 记录，关闭全部连接后用同一个 Vault 和根文件再次 boot。IMAP 使用已保存凭据取到关机后才加入的新邮件。SMTP 夹具完成认证并在收件人阶段返回 550，投递数据为零。SSH 对回环协议服务重新完成密码认证。Safe 保持锁定直至输入自己的主密码，原数据可读。独立 Linux 检出去掉 DISPLAY、WAYLAND_DISPLAY 和 DBUS_SESSION_BUS_ADDRESS 后通过。测试在同一 Node 进程中启动两次 Engine，服务根为受控夹具。正式 serve CLI、Compose、systemd 和发布制品仍待验收。[真实协议回执](../../../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report09.md) · [Linux 独立复验](../../../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-50977726-credentials.log)

2026-12-06，提交 `1332781e` 交付 Linux 命令 `huhu host init-credentials`。首次运行以专属权限原子创建根密钥，再次运行保全已有字节。实际 CLI 覆盖 Vault 内路径、权限过宽和同时初始化。三个 CLI 用例与十五个凭据提供器用例通过。 [修复前](../../../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/host-init-before.log) · [实际 CLI](../../../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/host-init-final.log) · [存取回归](../../../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/host-root-provider.log)

## 12 月 10 日集成复验

Linux amd64 开发包（0.0.3）SHA-256 为 `ed4dce653c316a59c800a3d666ed0073b983941f5b7a0b11b152f343bb56ac38`。在独立目录解压后通过首次启动、登录、重启和已有数据回读，检查了自带 Node、向量扩展和随包 CLI。正式版本制品仍待冻结。[构建日志](../../../../../../../temp/dev/2026-12-10-seven-release/public-server-package.log) · [干净服务包实跑](../../../../../../../temp/dev/2026-12-10-seven-release/public-server-start.log)

同一开发包在真实 systemd 用户服务内实跑 1/1，验证 MainPID 与写者 PID、HTTP 服务、排他写者、停止后端口与锁释放，以及原 Vault 重启。Compose 首轮构建成功，启动退出 127。原镜像中执行随包 Node 证实缺少 `libatomic.so.1`。已更新 [Dockerfile](../../../../../../../apps/server/deploy/Dockerfile)，新包的两条部署路径待复验。[systemd 实跑](../../../../../../../temp/dev/2026-12-10-seven-release/deploy-systemd.log) · [Compose 故障](../../../../../../../temp/dev/2026-12-10-seven-release/deploy-compose.log) · [动态链接器诊断](../../../../../../../temp/dev/2026-12-10-seven-release/compose-node-linker.log)

更新后的开发包 SHA-256 为 `b1ba93aaa4bb986f8d7ced022f8335666220168fd924ee412852a64fe8c410d2`。systemd 两轮启停与同库重启通过。随包 Nginx 配置在真实 HTTPS 下完成 Web 首登、深链刷新、WSS 升级及 ZIP 单次下载，下载内容与服务端报告的摘要一致。Compose 镜像内 CLI 已可启动，前台 ready 的独立对账继续排查。[新包](../../../../../../../temp/dev/2026-12-10-seven-release/compose-rebuilt.log) · [systemd 与 Compose](../../../../../../../temp/dev/2026-12-10-seven-release/deploy-fixed.log) · [Nginx HTTPS](../../../../../../../temp/dev/2026-12-10-seven-release/nginx-package.log)

12 月 11 日，Compose 的第二个启动故障定位到容器只提供数字 UID、没有对应 passwd 条目。修正后的 Vault 在 Unix 使用数字 UID 标记写者。针对无账户记录的 42001 和 42002 及原有生命周期断言，单测 14/14。重新构建的 0.0.3 Linux amd64 包 SHA-256 为 `bc4fe626796e6b0eef2813df67ce1ee2f829ce25375b5b0f49822f6259fc63fe`。同一个包通过 Compose 和 systemd 的启动、SIGTERM、释放写锁及同库重启（2/2），并通过 Nginx HTTPS 首登、WSS 和带校验的流式 ZIP 下载（1/1）。[容器退出原因](../../../../../../../temp/dev/2026-12-10-seven-release/deploy-state.log) · [Vault 单测](../../../../../../../temp/dev/2026-12-10-seven-release/compose-numeric-owner-unit.log) · [构建及摘要](../../../../../../../temp/dev/2026-12-10-seven-release/deploy-numeric-build.log) · [两条部署路径](../../../../../../../temp/dev/2026-12-10-seven-release/deploy-numeric.log) · [反代实跑](../../../../../../../temp/dev/2026-12-10-seven-release/nginx-numeric.log)
