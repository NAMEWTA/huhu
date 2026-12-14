# #20 SSH 工作台需求简报

用户希望在同一个工作区输入账号密码、经多级跳板打开目标终端，在旁边传文件，或让已授权的 CLI/MCP 客户端完成同一条流程。现有 SSH 已经由 TypeScript 和 ssh2 执行。此次重构要解决的是密码入口、逐跳反馈、文件和隧道的对象归属，以及外部客户端从空配置开始操作时的权限断点。[Issue 原文](source/issue-20.md) · [对象、时间与讨论](source/issue-20.json)

2026-11-30（台北）读取 `NAMEWTA/huhu#20`，作者 NAMEWTA，状态 OPEN，0 条评论。创建与最后更新时间均为 2026-11-29 23:42:30（台北）。初次调查时，本地与远端 main 同为 `06684d78`。#7 已交付的分栏、SFTP、转发与主机信任是当前基础，验收时区分既有行为、本次改动和本次实测。[调查提交](https://github.com/NAMEWTA/huhu/commit/06684d786d9ea84bffbb6814eb4a1f385dc46d5a) · [SSH 模块记录](../../../../notes/context/ssh.md) · [#7 归档](../feature_2026-11-19-issue-7-ssh-module/plan.md)

| 现场问题 | 在当前代码看到了什么 | 本次验收需要补的证据 |
| --- | --- | --- |
| 快速连接未填密码会怎样 | 新建主机默认 password。快速连接的 `SshManager` 会按密码有无在 password 与 agent 间选取。[新建偏好](../../../../../../../plugins/ssh/src/ui/device-preferences.ts) · [快速连接](../../../../../../../plugins/ssh/src/ui/QuickConnectionDialog.tsx) · [管理器](../../../../../../../plugins/ssh/src/engine/manager.ts) | 主动选密码后缺值应请求输入，临时连接结束可核对秘密和临时记录已释放。 |
| 经三台跳板能否访问第四台 | `routeForHost` 已能展开单父关系，`dialChain` 已沿前一跳打开下一段。当前编辑主机与查看完整路由分在不同入口。[路由](../../../../../../../plugins/ssh/src/shared/route.ts) · [编辑器](../../../../../../../plugins/ssh/src/ui/HostEditorDialog.tsx) | 四台分别认证的隔离 OpenSSH 环境，用可达性记录和终端、文件、转发结果证明实际路径。 |
| 工作台和外部入口是否等价 | 外部主机配置要求已有 hostId 和版本。外部 SFTP 拒绝 Engine 本机路径。当前策略保存只比较 SSH 主机组。[处理器](../../../../../../../plugins/ssh/src/engine/index.ts) · [策略持久化](../../../../../../../packages/kernel/src/exposure.ts) · [授权面板](../../../../../../../packages/workbench/src/gateway/SshHostGrants.tsx) | 明确配置管理授权后从零建主机、处理挑战、传输客户端文件和管理隧道。同时证明仅有主机使用权的旧身份仍受限。 |
| 大输出和本机依赖来自哪里 | 工作台 Exec 在 close 前累积 stdout/stderr。公开作业已有 UTF-8 解码及 64 KiB 环形保留。Engine 专为 SSH 的本机 Shell 装配 Herdr Core。[工作台 Exec](../../../../../../../plugins/ssh/src/engine/manager.ts) · [ExecOutput](../../../../../../../plugins/ssh/src/engine/job-output.ts) · [装配](../../../../../../../apps/engine/src/boot.ts) | 测大输出与慢消费者的上限。独立验证停用 homecli / 缺 HC 时 SSH 远程仍完整运作。 |

已读 Termix 固定提交中的跳板、分栏、文件冲突与隧道表单。R01–R12 的其他候选、精确 URL 及采用条件保存在原文 §3。本地 Motty 复用记录可追溯到项目台账。新的界面、真实性能和四机连通性均留待实施验证。[Termix 跳板](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/backend/hosts/jump-host-chain.ts) · [复用台账](../../../../../../../docs/upstream/ledger.md) · [规格](spec.md) · [决策](decisions.md) · [实施计划](plan.md)

2026-11-30 用户补充两点：一是 homecli 的远程机器与 SSH 插件分开、并行推进，SSH 不再为 homecli 提供连接；二是当前 SSH 页面的信息架构需要按本 Issue 重新整理。两点均已写入[决策记录](decisions.md)。
