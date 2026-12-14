# 02 解除本机 PTY 耦合，交付有界的远程执行验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/02-independent-runtime.md)

## 实施记录

**实施完成，待 Lead 验收。** 实现提交 `d3676cf6e66651caa65f4523a9d7914257175389`。

| 验收 | 已实施及观测 |
| --- | --- |
| A01 独立运行与租约 | SSH 移除专用 `huhu-ssh-local` Core、`ssh-local-herdr` 运行目录装配、`ssh.local.{environments,list,open,close}`、私有 PTY 适配、侧栏「本地终端」与设备设置「默认本地 Shell」。SSH 清单解除对 Agent CLI 的可选依赖。真实 Engine 测试用空 PATH、缺 HC 与原生 PTY、Agent 启动即停用的隔离环境，完成密码 SSH、指纹、Exec、远程 Shell WebSocket、SFTP。关闭文件会话后 Shell 仍能输入回显，关闭 Shell 后另一文件会话仍可读取，期间只有一个 SSH 连接。显式断开回收该连接，隔离运行目录为空。 |
| F05 真实终态与回执 | Workbench 与公开作业共用退出事件解析，只有已收到的退出码或信号进入 exited。工作台 `ssh.exec.cancel` 返回 `requested`，结果另报 stopRequested 和实际终态。无退出回执时返回 unknown。CLI/MCP 按原 jobId、intentKey 与授权查回，缺回执、Engine 重启或 MCP 重连不重放，隔离主体仍无法访问原对象。 |
| G01 有界输出 | Workbench Exec 改用既有 `ExecOutput`。每流独立保留 64 KiB，返回 UTF-8 字节游标、跳过量与截断标记，工作台同一时刻最多 8 条 Engine Exec。定向测试流出约 4.5 MiB 单行输出，只保留 65,536 B，并独立恢复跨块的中文和 emoji。工作台显示 stdout/stderr、跳过字节数及未知终态。 |

复用 [01 冻结的可执行合同](../../../../../../../../plugins/ssh/test/workbench-contract.ts)、既有 [ExecOutput](../../../../../../../../plugins/ssh/src/engine/job-output.ts)、[公开作业和回执](../../../../../../../../plugins/ssh/src/engine/public-jobs.ts) 与 ssh2。上游沿用 [R11](../../../../../../../../docs/upstream/ledger.md#20-ssh-工作台-r01r12)。已移除的本机 Shell 来源 R-77 同批从台账和第三方声明去掉。验证使用共享 `wave/remote` 检出。Engine 的 [boot.ts](../../../../../../../../apps/engine/src/boot.ts) 提交只含 SSH 变更，t244 的 homecli 装配留在原工作树。

### 交给 #19 03

SSH 使用自己的 ssh2 远程连接及终端桥。Desktop 专用远程快速连接换用 `ssh-quick-`，其 Web 守卫仍按远程快速连接身份判定。已有本机 Agent PTY 的所有者仍是 Agent CLI 的 [终端桥与 InteractiveEnvironment](../../../../../../../../plugins/agent-cli/src/engine/index.ts)，[原生保护 helper](../../../../../../../../plugins/agent-cli/src/engine/native-pty.ts) 由 Agent 使用、Desktop 负责注入。用户全局 HC 与原生历史由各自的 Core/CLI 持有。SSH 私有 Core 是删除随包链的前置，Lead 整合后 #19 03 可接手。

### 已执行的 Linux 验证

逐文件持 `flock /home/wta/projects/huhu/temp/dev/verify.lock`，使用 Volta Node 24.22.1。原始日志位于 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/02-independent-runtime/`。

| 命令（均带上述锁与 `volta run --node 24.22.1` 前缀） | 结果 | 日志 |
| --- | --- | --- |
| `pnpm exec vitest run plugins/ssh/test/manager.test.ts` | 37/37 | `manager.log` |
| `pnpm exec vitest run apps/engine/test/web-share.test.ts` | 2/2，包括无 HC 的独立运行 | `independent-engine.log` |
| `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'CLI owns a separate SSH job\|SSH rejection, reported signals\|an admission left by an interrupted Engine\|MCP sessions'` | 3 通过，60 按筛选跳过 | `external-exec.log` |
| `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'HTTP MCP isolates SSH owners'` | 1 通过，62 按筛选跳过 | `mcp-owner.log` |
| `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts` | 4/4 | `terminal-runtime.log` |
| `pnpm exec vitest run plugins/ssh/test/workbench-baseline.test.ts` | 4/4 | `workbench-baseline.log` |
| `pnpm exec vitest run plugins/ssh/test/domain-exposure.engine.test.ts` | 2/2 | `domain-exposure.log` |
| `pnpm exec vitest run apps/engine/test/engine.test.ts -t 'SSH 使用模块凭据'` | 1 通过，52 按筛选跳过 | `engine-exec.log` |
| `pnpm --filter @huhu/plugin-ssh run typecheck` 与 `pnpm --filter @huhu/engine run typecheck` | 均为 0 错误 | `ssh-typecheck.log`、`engine-typecheck.log` |

### 未验证

- Lead 定向 E2E 为 `tests/e2e/ssh/independent-runtime.spec.ts` 的「SSH 工作台在 Agent 停用时运行有界 Exec 并显示未知终态」。`tests/e2e/ssh/workbench-baseline.spec.ts` 的「SSH Engine 从空配置逐跳连接四个隔离夹具并回收连接」已同步新输出结构。
- 完整无 HC 的四隧道、CLI/MCP 组合矩阵与实际 RSS 对照归 10 的整体验收。
- 真实 SSH、密钥、真实远程机器、Windows/macOS 与 release 打包为**未验证（用户自测）**。

### task05 回归修订

- `61a1439e8731543b79499a358470d2e31db323d5` 在 `tests/e2e/ssh/settings.spec.ts` 的「H10.2 文件表列宽可拖动、键盘调整、重载并恢复，SSH 设置应用到运行视图」移除已删除的「本地终端」入口和未定义的 `localShell` 断言。远端工作区保留拖动、键盘调整、重载、恢复及独立双栏列位置断言。
- 待 Lead 定向重跑该 Playwright 用例。[审查记录](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/review/t245-review01.md)

## Lead 验收

**通过**（2026-11-30，Lead t23z）在整合检出 main@261f75b9 运行 `tests/e2e/ssh/independent-runtime.spec.ts` 与 `tests/e2e/ssh/workbench-baseline.spec.ts` 均通过（e2e-2-14、e2e-2-15）。本机 Shell 已移除，已解除 #19 03 删除随包 HC 的前置。真实 SSH 主机为未验证（用户自测）。
