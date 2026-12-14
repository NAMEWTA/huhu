# #21 / 04 MCP HTTP handler 与监听注册回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cy`
- task — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report03.md`
- 业务验收报告 — [04-public-host-routing.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md)，由 Lead 维护
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

主检出 `/home/wta/projects/huhu`。派发起点 `ac85bc5e`，最终核对 HEAD `ac032058`。改动交由 Lead 提交。

| 改动路径 | 交付 |
| --- | --- |
| `packages/kernel/src/server/http-app.ts` | 从真实私有 /mcp 路径提取并使用 `createMcpHttpHandler({ sessions, admit })`。私有回环继续检查 Host、Origin 和转发头，允许自己的任务凭据，仍拒绝非 HTTP caller。通过包现有导出可访问新的 handler 和 registry。 |
| `packages/kernel/src/server/mcp-http.ts` | 每监听代次仍拥有独立的会话句柄、活性、请求取消和关闭信号。两处使用相同的 Dispatcher、当前工具目录及业务调用路径。 |
| `packages/kernel/src/server/mcp-registries.ts` | `McpRegistries` 按实际实例登记、注销并查询其当前主体。`McpSessionResources` 在 Vault 范围共享恢复存储、逻辑会话占位、会话额度及凭据并发额度。 |
| `packages/kernel/src/server/mcp-recovery.ts` | 将原恢复账本移至独立文件模块，继续核对物理 Vault、凭据、证明和服务配置代次，保留原存储格式及原子写。 |
| `packages/kernel/test/mcp-recovery.test.ts` | 真实私有入口与第二个 Tool-only 本机 HTTP 监听使用同一 handler。协议测试覆盖跨代句柄拒绝、停止与重绑、活性与枚举、双端抢同一恢复证明、共享限额、私有任务凭据隔离。 |

经指定串行入口逐文件运行。每次启动均满足资源门槛。

| 命令 | 结果及原件 |
| --- | --- |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/mcp-recovery.test.ts` | 7 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_mcp-recovery.test.ts.1796475390062954424.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/server.test.ts` | 21 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_server.test.ts.1796475392649614377.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/mcp-sources.test.ts` | 25 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_mcp-sources.test.ts.1796475395375114805.log) |

## 阻碍与接续

当前分项无阻碍。接线时由 boot 为每个 Engine 仅构造一份 `new McpSessionResources({ vaultInstance, mcpRecovery })`，其中恢复配置仍传 Vault runtime 目录及当前 Gateway MCP 恢复代次查询。把此对象传给私有 `startEngineServer({ ..., mcpResources })`，每个公开监听代次用同一对象构造 `new McpSessions({ dispatcher, registry, events, mcpHttp, mcpSignal, externalMcpTools }, mcpResources)`。两入口共用实际启用谓词、Gateway 的配置 lifetime、TokenTable 和外部目录。公开 router 只在 /mcp 调 handler，并在 `admit(req)` 完成公开来源检查且只接受 Tool Bearer。

监听绑定成功后分别调用 `mcpRegistries.add(privateServer.mcpRegistry)` 和 `mcpRegistries.add(publicSessions)`。停止或重绑先 `remove` 该实例，再关闭该代的 sessions 和 HTTP。失败代次不登记并自行关闭。`taskScanPrincipalCurrent` 调 `mcpRegistries.hasPrincipal(caller, subject)`，并沿用既有非 MCP TokenTable 的活性检查。私有 `hasMcpPrincipal` 仍为当前 boot 使用。

未运行类型检查、Lint、全量套件、构建或 E2E。实际公开 Host router、Gateway 使用真实 Key、boot 与 Tasks 接线待后续写者和 Lead 联验。

## Lead 验收

5 个代码及测试文件已在 `5126fdeb28e8ce237a5c763d76d46332766c4a57` 提交。三个真实入口的定向文件合计 53 项通过。首次包级编译只在同时改动的 #24 Kernel 作用域门面报告诊断，该票写者已接手。生产双监听须在 #25、#24 交出 boot 后装配。
