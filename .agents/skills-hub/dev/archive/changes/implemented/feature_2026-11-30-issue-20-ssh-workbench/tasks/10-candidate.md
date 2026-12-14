# 10 验收 P0、清理旧路径与复核现有监控

同一候选上，远程工作台在无 HC 环境可独立操作。既有高级入口仍可达，旧运行分支已退出，真实资料可恢复。

- **规格范围**　S6，规格 §6，主验 G03–G07，复验 A01 及完整 A–G。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[09 从 CLI、MCP 与获邀 Web 完成一条 SSH 主流程](09-client-journey.md) 提供已整合的领域能力、授权和全部真实客户端入口。
- **实施范围**　Lead 负责旧模型消费者清点、数据处置、台账/许可、用户说明、资源清理、平台矩阵和端到端签收。

当前实现可从以下位置查阅。[旧主机读取](../../../../../../../../plugins/ssh/src/engine/hosts.ts) · [文件能力](../../../../../../../../plugins/ssh/src/engine/capabilities.ts) · [监控计划](../../../../../../../../plugins/ssh/src/engine/monitor-plans.ts) · [部署包验收](../../../../../../../../tests/e2e/packaged/packaged.spec.ts) · [来源台账](../../../../../../../../docs/upstream/ledger.md)。

## 验收

- [x] 在备份/开发 fixture 上验证旧主机和 SFTP 读支线、repairRequired UI 与 SSH 本机 HC 装配已退出。记录仓库外保全和需要重新配置的内容，保留真正被 Agent 消费的 native PTY。
- [ ] 按 S0 条件对四节点、多 pane、慢终端、大文件/大目录重复建连和关闭。记录 RSS、事件循环、输入、吞吐及 socket/listener/channel 数。核对共享 TerminalView 其他消费者、监控、密钥/证书及受影响的高级入口。
- [ ] 按 44 项矩阵回读实际证据。Desktop、独立 Web、CLI、MCP、三平台安装包、真实服务与未验证项逐栏登记。无 HC 场景不能有隐藏本机 Core 进程。

## 验证入口

Lead 运行 [生命周期](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts)、[监控](../../../../../../../../tests/e2e/ssh/monitoring.spec.ts) 及其他实际受影响用例。完整套件集中在同一最终候选。核对帮助、来源与证据后再填写 Change 总验收。

[本票验收报告](../evidences/10-candidate.md)
