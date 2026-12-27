# 03 渐进发现 MCP 与 `plugins/external-mcp` 正名

直接依赖为 [C2.02](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/02-agent-surface-package-and-core-tools.md)。

mcp.ts、server/mcp-http.ts、server/task-mcp.ts 和两个 builtin 注册表同批切换。清除旧公共目录视图。外部来源默认关，任务令牌不得扩大能力。

扩展已有定向入口 `pnpm exec vitest run packages/kernel/test/task-mcp.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-2渐进发现-mcpauto--direct--progressive) · [spec.md](../spec.md#场景-3外部-mcp-插件正名与默认关闭隔离)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `electron/tools/{activeToolSet,toolSearch}.ts`、`electron/turn-tool-gate.ts`
交付：在 `packages/kernel/src/agent-gateway/` 实现 `node:sqlite` 内存 FTS5 工具检索引擎与 2-Tool 渐进发现 `/mcp` 服务端（彻底删除旧 5 步 `KNOWLEDGE_GUIDE`）；一次性将 `plugins/mcp` 重命名为 `plugins/external-mcp`（默认关闭）并通过 `ExternalMcpBridge` 接入 AI 网关。
边界：写入 `packages/kernel/src/agent-gateway/{tool-index,progressive-mcp,mcp-server,external-bridge}.ts`（删除旧 `packages/kernel/src/mcp.ts` 冗余逻辑）、将 `plugins/mcp/` 整体迁改名为 `plugins/external-mcp/`、更新 `packages/contracts/src/{builtin-plugin-meta,public-host}.ts` 与 `apps/engine/src/builtin-engine-registry.ts`。
当前代码指针：
- 已有：`packages/kernel/src/mcp.ts`、`packages/kernel/src/server/mcp-http.ts`、`plugins/mcp/*`、`packages/contracts/src/builtin-plugin-meta.ts`（L41 `mcp`）、`apps/engine/src/builtin-engine-registry.ts`（L110 `mcp`）（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`packages/kernel/src/agent-gateway/{tool-index,progressive-mcp,mcp-server,external-bridge}.ts`、`plugins/external-mcp/*`

## 实施要点
- `tool-index.ts`：使用 Node 24 内置 `node:sqlite` 内存数据库建 FTS5 索引，复用 `packages/vault/src/index/search-tokenizer.ts` 中英文分词；4 权重列（`name/aliases: 4`、`title/tags: 3`、`source/domain: 2`、`description/params: 1`），用 `catalogHash` 做快照缓存，目录未变零重建。
- `progressive-mcp.ts` + `mcp-server.ts`：
  - `discoveryMode: "auto"` 按会话已授权工具总数自动判定（`<= progressiveThreshold`（默认 16）走 `direct`，`> 16` 走 `progressive`）；
  - `progressive` 模式下 `tools/list` 仅输出 `huhu_tools_search` 与 `huhu_tools_invoke`（`< 600 tokens`）；
  - 严格落实 4 条安全铁律：搜前白名单预过滤、调时实时重鉴（含插件态/上游态/`AbortSignal`/`TaskMcpCredentials`）、禁止自递归调用、命中自动附带已授权 `companions`；对 `> 3,000` 字符的单工具 Schema 返顶层摘要 + `schemaTruncated: true` 支持 `exact` 拉全；支持 `listChanged` 可选通知。
  - 删除旧 `structuredOutput` 冗余包装与旧 5 步 `KNOWLEDGE_GUIDE`。
- `plugins/external-mcp` 正名与净化：目录名、包名 `@huhu/plugin-external-mcp`、插件 ID `"external-mcp"`、能力前缀 `externalMcp.*`、`cssPrefix: "extmcp-"`、`defaultEnabled: false`；全部 27 个管理能力仅注册在左轨 `WorkbenchRegistry`；仅通过 `api.provide(EXTERNAL_MCP_BRIDGE, ...)` 向内核 AI 网关提供已批准外部条目。

## 验收
- [ ] 仓库中不再存在 `plugins/mcp/` 目录或 `"id": "mcp"` 插件元数据；新建 Vault 默认 `external-mcp` 处于停用态且内核 `/mcp` 仍可独立开启服务内置预设。
- [ ] 挂载 50 个模拟外部工具时：`discoveryMode: "auto"` 切换为 2-Tool（Schema `< 600 tokens`）；`huhu_tools_search` 耗时 `< 5ms`；未授权工具搜不到且直传 `huhu_tools_invoke` 被拒；尝试调用 `huhu_tools_search`/`huhu_tools_invoke` 本身立即报错拒绝；超大外部 Schema 返回摘要并通过 `exact` 可完整取回。
- [ ] 停用 `external-mcp` 或撤销某上游条目后，正在运行中的 MCP 会话下一次 `huhu_tools_invoke` 在发往上游前被立即拒绝。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/kernel/test/progressive-mcp.test.ts`、`pnpm exec vitest run plugins/external-mcp/test/external-mcp.test.ts`。
