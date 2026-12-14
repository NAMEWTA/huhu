# #21 / 03 格式 2 Key 存储回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cy`
- task — `task05.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/task05.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report05.md`
- 业务验收报告 — [03-access-keys-and-browser-sessions.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/03-access-keys-and-browser-sessions.md)，由 Lead 维护
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

主检出 `/home/wta/projects/huhu`，派发起点 `c7da7bc8`。改动交由 Lead 提交。

| 路径 | 交付 |
| --- | --- |
| `packages/kernel/src/gateway-tokens.ts` | 原 `gateways.json` 入口严格读取 `{ format: 2, tokens, mcp? }`。Key 记录保存共享元数据及 SHA-256，创建显式接收 `{name, purpose}` 并一次返回明文。整个文件核验成功后才加载，重复 ID 或哈希也整份拒绝。使用普通私有文件、排他临时文件、`0600`、flush 及原子换名。读取失败、旧格式或权限过宽时保存原字节并经管理入口返回明确原因。移除 `StoredMcp.transport` 与 `legacy` 代次。 |
| `packages/kernel/src/capabilities/system.ts` | 现有仅发工具凭据的调用显式指定 `tool`。现有工具清单、计数、撤销和 SSH MCP 授权主体只取 Tool Key。 |
| `packages/kernel/test/gateway-tokens.test.ts`、`packages/kernel/test/kernel-exposure.test.ts` | 真实临时 Vault 验证两种用途、重开以及实际 WebSessions 和 Tool 信号的撤销。拒写注入使用 POSIX 目录权限，覆盖先落盘再登记、撤销和旋转。原直接调用夹具显式指定 `tool`。 |
| `apps/engine/test/endpoint-contract.test.ts` | 按追加授权替换旧 stdio 容忍用例。真实 Engine 拒绝加载并保全旧 Key 文件。测试环境归档旧文件后，通过真实入口生成格式 2 Key，重开后仅新 Tool Key 可使用 MCP。 |

全部通过指定串行入口逐文件在 Linux 验证，退出码均为 0。

| 命令 | 结果及原件 |
| --- | --- |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/gateway-tokens.test.ts` | 18 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_gateway-tokens.test.ts.1796476853828523863.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/kernel-exposure.test.ts` | 101 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796476855554470135.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one apps/engine/test/endpoint-contract.test.ts` | 4 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_endpoint-contract.test.ts.1796476861846028888.log) |

端口用例与本次变更独立。修复前后 Linux 该文件均为 4 例通过。Lead 提供的 Windows 端口基线失败未在本轮复验。[Linux 基线日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_endpoint-contract.test.ts.1796476587343500750.log)

## 阻碍与接续

分项无阻碍。WebSessions 接线可直接传 `authenticateKey: (bearer) => gatewayTokens.authenticateKey(bearer)`。Web 解析只返回已持久化 Web Key 的 ID 和 lifetime。Tool 经原有 `TokenTable` 验证。撤销提交文件后中止对应信号，已签发的 WebSessions 随即关闭。最终 `access.keys.*` 用现有 `gatewayTokens.list/create/revoke` 及共享 schema 完成管理能力，再按交接收口 UI 和旧邀请。

未运行 Windows、类型检查、Lint、全量套件、构建、打包或 E2E。完整管理能力及浏览器接线由后续票验证。

## Lead 验收

5 份代码和测试已在 `29a6a8502f373479f039bbea2b05e2d8521805f7` 提交。Lead 核对共享 schema、唯一文件、明确用途、撤销信号和三份 Linux 测试日志。原有工具管理能力输入在 Key 与邀请整体接线时切换。
