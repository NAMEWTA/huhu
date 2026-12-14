# 01 冻结能力合同、来源和四节点基线验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/01-baseline.md)

## 实施记录

状态为**实施完成，待 Lead 验收**。源码基线为 `9cfd322c374bad1cd01dea1a8f464e2f78145c22`，实现提交为 `a077747cb03c30c200b728137ba11e8424ae7fde`。

| 验收项目 | 实施与观察 |
| --- | --- |
| descriptor、handler、Desktop/Web 和外部 owner | 逐项核对主机、路由、认证、作业、Shell、文件、传输、转发、布局和设置。记录了 descriptor 与 handler 上的不同 Web 限制、工具默认关闭、逐跳授权、外部结果归属。现有能力与 04/06/08/09 后续要做的合同见 [能力与测量基线](../../../../../../../../plugins/ssh/test/workbench-baseline.md)。 |
| 从空配置创建与增量授权 | 新建密码主机、首次指纹、KBI、临时密码、版本及意图、两种资源组保存顺序、过期 revision、清除单组、三种主体和 SFTP 分块均有 [测试夹具](../../../../../../../../plugins/ssh/test/workbench-contract.ts)。取原型的最多 4 个 SSH 节点，并为上传会话设 4 GiB、单块 256 KiB。生产管理范围和分块会话由后续票接入。 |
| R01–R12、资料保全、确认原型状态 | 登记 12 项采用范围、固定源码和 Huhu 所有者。台账固定 xterm 6.0.0 的类型文件和配套指南。盘点可移植主机、设备秘密、信任、Vault 配置、回执与恢复资料。按原型步骤覆盖密码主机、A/B/C/D、认证失败、终端+文件分栏和四类隧道方向。 [来源台账](../../../../../../../../docs/upstream/ledger.md#20-ssh-工作台-r01r12) · [状态矩阵与资料盘点](../../../../../../../../plugins/ssh/test/workbench-baseline.md#界面状态矩阵) |
| 四节点隔离和测量口径 | fake SSH 中只有 A 监听 TCP，B/C/D 使用 Unix socket。实际通过 A→B、B→C、C→D，A→D 被拒。四个节点账号、口令、指纹相互独立。D 返回预期 stdout 和退出码 0，断开后四端连接关闭；A→D 失败也未额外连接 D。文档固定真实复测所需的链路、负载、窗口、采样与回收观测。 [拓扑夹具](../../../../../../../../plugins/ssh/test/workbench-topology.ts) · [测量步骤](../../../../../../../../plugins/ssh/test/workbench-baseline.md#四节点夹具与性能复测) |

### Linux 定向验证

命令逐项持锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock`，使用 Volta Node 24.22.1。原始日志位于 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/01-baseline/`。

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/ssh/test/workbench-baseline.test.ts` | 4/4，含四跳、捷径拒绝和关闭 | `unit.log` |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/ssh/test/manager.test.ts` | 35/35，含主机身份、逐轮 KBI、连接、取消与回收回归 | `manager.log` |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/ssh/test/domain-exposure.engine.test.ts` | 2/2，CLI/MCP 设置工具开放与撤权回归 | `exposure.log` |
| `volta run --node 24.22.1 pnpm --filter @huhu/plugin-ssh run typecheck` | 0 错误 | `typecheck.log` |

### 未验证

- Lead 定向 E2E 新用例为 `tests/e2e/ssh/workbench-baseline.spec.ts` 的「SSH Engine 从空配置逐跳连接四个隔离夹具并回收连接」。
- Web 守卫可由 Lead 使用 `tests/e2e/ssh/trust.spec.ts` 的「SSH 回环 Web 工作台可核对指纹，已知主机管理写入限桌面」验收。CLI / MCP 既有版本化编辑可使用 `tests/e2e/ssh/entry-parity.spec.ts` 的 「CLI manages SSH authentication, transfers and versioned route edits」和「HTTP MCP manages SSH authentication, transfers and versioned route edits」。
- 真实 OpenSSH 四节点可达性、真实主机/密钥/远程机器、RSS、延迟、吞吐、真实资源回收、Windows/macOS 与 release 打包为**未验证（用户自测）**。延迟和吞吐预算等取得同条件实测后确定。

## Lead 验收

**通过（E2E 待整合后由 Lead 运行）**（2026-11-30，Lead t23z）核对了入口/授权矩阵、合同夹具、R01–R12 台账、资料保全与 fake 四跳拓扑（a077747c、755f5bef）。定向 E2E `tests/e2e/ssh/workbench-baseline.spec.ts` 在整合候选上由 Lead 运行后补记。真实 OpenSSH 四节点与性能为未验证（用户自测）。

补记：`tests/e2e/ssh/workbench-baseline.spec.ts` 在 main@6ac07fe2 与 main@261f75b9 两次运行均通过（lead/e2e-1-0、e2e-2-15）。
