# 05 远程 CLI 通过 Tool Key 调用公开 Host

提交 `7313daf2828072d970b0678212f920954a9e0583` 为现有六个 CLI 命令接入公开 HTTP(S) 根 origin。公开地址只读取 HUHU_ACCESS_KEY，明确的原回环隧道继续读 HUHU_CLI_TOKEN。验证实际 CLI 子进程在本地 HTTP/TLS 测试 Host 上发现能力、调用、重查两种操作回执、传输和取消。对缺失或错误凭据、关闭的工具和重定向逐项观察了拒绝结果。等级为 CLI 与公开处理器联验。SSH 业务响应用受控资源夹具，另有隧道测试使用真实 SSH 协议。[原票](../tasks/05-headless-cli-and-control.md) · [25 项测试和命令](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cz/report06.md)

隔离检出 `d4a33fe366940f1453070e87baec9e33b5d7e830` 通过 CLI 类型检查、6 项真实子进程回归和 CLI 构建。另在 `ae83337a` 确认 Desktop/Kernel 类型检查和冻结依赖安装。前台 serve、本机 Unix 控制接口及正式包的业务验证仍待装配。[独立 CLI 测试](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-d4a33fe3-cli.log) · [类型检查](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-d4a33fe3-types-cli.log) · [CLI 构建](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-d4a33fe3-cli-build.log)

2026-12-06，提交 `0b3cdbda` 在真实 Unix 控制套接字接入本机 CLI 的 Host 状态、配置与 Key 的创建、列出和撤销。控制请求校验端点实例和凭据，使用同一公开监听配置服务和 Key 存储。独立 CLI 类型检查通过。启动进程的生产 boot 参数与前台 serve 仍待统一启动入口交接。 [真实 CLI 与 Unix socket](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/host-cli-control-local.log) · [配置服务回归](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/host-cli-control-config.log) · [CLI 类型检查](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/host-cli-control-types-fixed.log)

## 12 月 10 日接续

`ca137f92` 新增真实前台服务旅程，与 04 共计五个单文件 33 项通过。独立 CLI 启动、控制及 SIGTERM 的进程级结果须在正式 boot 接线后采集。[开发回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dj/report03.md)

## 12 月 10 日集成实测

`f55e02d1b` 将 Engine 的两个监听器接到同一资料库。新建实例的本机运行目录权限、MCP 返回的三元组、公开反代高级设置均已修复并复验。[无桌面 CLI 与公开路由 4/4](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/public-host-schema.log)。
