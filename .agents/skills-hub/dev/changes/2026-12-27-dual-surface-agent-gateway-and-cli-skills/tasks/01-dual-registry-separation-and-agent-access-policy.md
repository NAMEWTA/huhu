# 01 双注册表物理分离与新策略引擎

无前置任务。

替换 exposure.ts 与调用点。工作台 RPC、Agent 目录、主体资源权限与插件启停分离。保留任务专用 MCP 授权及 Web 单键撤销，设备主体归 C5.03。

扩展已有定向入口 `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-1双注册表隔离与预设包授权) · [design.md](../design.md#形态)
共享上下文：[plan.md](../plan.md) · 严格执行根 `AGENTS.md` 零历史兼容直接替换。
交付：将 `packages/kernel` 单一 `CapabilityRegistry` 拆分为物理分离的左轨 `WorkbenchRegistry` 与右轨 `AgentToolRegistry`，删除当前数百个能力描述符中的 `exposable`/`defaultExposed`/`individualExposure` 字段，以 `.huhu/gateway/agent-access.json` 替换旧 `tool-access.json`。
边界：写入 `packages/contracts/src/{workbench-rpc,agent-tool,agent-access,capability}.ts`、`packages/kernel/src/{workbench,agent-gateway}/*`、`packages/kernel/src/exposure.ts`（删除并替换）以及全仓各插件描述符清理旧暴露字段。
当前代码指针：
- 已有：`packages/kernel/src/capabilities/define.ts`、`packages/kernel/src/dispatcher.ts`、`packages/kernel/src/exposure.ts`（`TOOL_ACCESS_FILE`）、`packages/contracts/src/capability.ts`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`packages/contracts/src/{workbench-rpc,agent-tool,agent-access}.ts`、`packages/kernel/src/workbench/{registry,dispatcher}.ts`、`packages/kernel/src/agent-gateway/{registry,access-policy}.ts`

## 实施要点
- 在 `WorkbenchRpcContract` 中彻底去除 `exposable`、`defaultExposed`、`individualExposure` 字段，确保左轨 RPC 天然只对 `desktop`、`web:*`、`plugin:*` 及显式逃生舱 `huhu call`（受策略控）可见，永不进入 MCP 目录。
- 定义 `AgentToolContract`：强制要求 `publicName`、`domain`、`title`、`description`、`keywords`（中英文检索词）、`scope`、`risk`、`presets`、`maxOutputChars`、`companions?`、`idempotency`。
- 实现 `AgentAccessPolicyStore`：读写 `.huhu/gateway/agent-access.json`（含 `mcp.enabled`、`mcp.discoveryMode`、`mcp.progressiveThreshold`、`preset`、`overrides`、`external`），删除旧 `tool-access.json` 与 `ExposureStore`；保留 SSH 主机授权等细粒度资源策略并平滑归入新策略结构。
- 同批批量清理全部内置插件描述符中的旧暴露字段，更新 `scripts/check-plugin-manifests` 适配新双注册表契约。

## 验收
- [ ] 全仓源码 grep `exposable`、`defaultExposed`、`individualExposure`、`tool-access.json` 结果均为 0。
- [ ] 单测验证左轨 `WorkbenchRegistry` 能力在右轨 `AgentToolRegistry.discover("mcp")` 中绝对不可见、经右轨调用直接返回 `CAPABILITY_NOT_EXPOSED`。
- [ ] `AgentAccessPolicyStore` 单测覆盖 4 种预设展开、`overrides` 覆盖、并发乐观锁 `revision` 冲突以及撤销访问密钥后的实时策略重读。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/kernel/test/dual-registry.test.ts`、`pnpm exec vitest run packages/kernel/test/agent-access-policy.test.ts`。
