# 09 从 CLI、MCP 与获邀 Web 完成一条 SSH 主流程

对明确授予 SSH 配置管理范围的用户，三个非桌面入口可从空配置到 D 的终端、命令、文件传输、隧道和回执，访问范围可验证。

- **规格范围**　S5 对接，规格 §1–5，主验 B02、F01、F02、F06–F08。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[05 在同一工作区切换终端、分栏与文件入口](05-terminal-workspace.md) 提供工作区与终端领域动作。[06 把客户端文件可靠传到绑定的 SFTP 目标](06-file-transfers.md) 提供流式文件、分块传输与绑定回执。[07 通过四类隧道传输真实数据并可回收](07-tunnel-rules.md) 提供四类规则和实例端口。[08 独立授予与撤销 SSH 配置管理范围](08-management-grants.md) 提供可撤销的主体管理授权与资源组保存。
- **实施范围**　复用现有描述符及 handler。补公开的创建/编辑凭据、临时连接、挑战、规则管理、CLI 文件流、MCP 有界分块、Web 可用性与文档。

当前实现可从以下位置查阅。[能力绑定](../../../../../../../../plugins/ssh/src/engine/index.ts) · [临时连接](../../../../../../../../plugins/ssh/src/engine/quick-connection-capabilities.ts) · [公开转发](../../../../../../../../plugins/ssh/src/engine/public-forwarding.ts) · [CLI](../../../../../../../../apps/cli/src/main.ts) · [MCP 说明](../../../../../../../../docs/mcp.md)。

## 验收

- [x] CLI 和真实 MCP SDK 各自从空配置创建 A/B/C/D、处理信任并连接 D，观察相应对象，执行可核对的只读命令，建立/改端点/启停/删除规则，不需要返回桌面逐个授权新 ID。
- [x] 让 CLI 与 Engine 使用不同文件系统，双向校验大文件摘要，演示取消、重复块及有条件的续传。MCP 通过限量块得到对应结果，猜另一作业 ID 或给出 Engine 私有路径应被拒。
- [x] 邀请 Web 完成密码建主机、配置链、终端、SFTP、隧道。界面标明 Engine 监听。与桌面同时编辑时收到 revision 冲突。核对各资源走同一 D 的路由且修改授权后其他组健在。

## 验证入口

Lead 在 [entry-parity.spec.ts](../../../../../../../../tests/e2e/ssh/entry-parity.spec.ts) 和 [owned.spec.ts](../../../../../../../../tests/e2e/ssh/owned.spec.ts) 对应场景之外，实际运行普通 CLI 和 MCP SDK。保留主体、意图、版本、对象及脱敏结果，凭据输入使用受保护通道。

[本票验收报告](../evidences/09-client-journey.md)
