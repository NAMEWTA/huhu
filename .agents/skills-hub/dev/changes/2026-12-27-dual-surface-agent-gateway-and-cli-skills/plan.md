# 双接口面架构、AI 网关、外部 MCP 正名与 Orca 式 CLI Skills 实施计划（C2）

目标：一次无兼容切换至物理分离的左右双注册表与 `packages/agent-surface`，交付 2-Tool 渐进发现 MCP、`plugins/external-mcp` 正名（默认关闭）、Agent-first `huhu` CLI 以及 Orca 式 `huhu skills list/get`（彻底移除 `.agents/skills` 自动同步）。
共享上下文：[需求简报](brief.md) · [架构设计](design.md) · [行为规格](spec.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md)
接续点：待用户审核规格；开工前按最新 `HEAD` 校准受影响的描述符与测试指针，T05 界面改造前先经 `dev-prototype` 确认原型。
交付点：合入整合分支并通过双注册表隔离、渐进发现 MCP 安全门禁、Orca 式 CLI Skills 与 CLI 契约验证。

| 票据 | 交付摘要 | 直接依赖与产物 |
| --- | --- | --- |
| [01 双注册表物理分离与新策略引擎](tasks/01-dual-registry-separation-and-agent-access-policy.md) | 拆分 `WorkbenchRegistry` 与 `AgentToolRegistry`，删除全仓 `exposable`/`defaultExposed`/`individualExposure`，落地 `.huhu/gateway/agent-access.json` 替换旧 `tool-access.json` | 无 |
| [02 新建 `packages/agent-surface` 共享门面](tasks/02-agent-surface-package-and-core-tools.md) | 创建 `@huhu/agent-surface`，实现 4 个场景预设、统一字符预算守卫 `budget.ts` 与核心粗粒度工具集并接入 `apps/engine` | [01](tasks/01-dual-registry-separation-and-agent-access-policy.md) 的 `AgentToolRegistry` 与契约类型 |
| [03 渐进发现 MCP 与 `plugins/external-mcp` 正名](tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md) | 落地 `node:sqlite` 内存 FTS5 工具索引与 2-Tool 渐进发现 `/mcp`；将 `plugins/mcp` 一次性重命名为 `plugins/external-mcp`（默认关闭）并通过 `ExternalMcpBridge` 挂载 | [01](tasks/01-dual-registry-separation-and-agent-access-policy.md) 的策略引擎与 [02](tasks/02-agent-surface-package-and-core-tools.md) 的门面工具 |
| [04 Orca 式 CLI Skills 与删除 `.agents/skills` 同步](tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md) | 彻底删除 Engine 的 `syncBundledSkills` 与旧 `--skill`；构建版本匹配技能表与主机能力门控，交付 `huhu skills list/get` 并重组 `skills/` | 无（与 T01–T02 写入面正交，可并行） |
| [05 Agent-First CLI 高频动词与 AI 网关 UI 重构](tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md) | 升级 `apps/cli` 高频动词、一屏 `--help` 契约单测与诚实连接诊断；重构核心「AI 网关」与「外部 MCP」工作台页面并更新文档与冒烟脚本 | [02](tasks/02-agent-surface-package-and-core-tools.md)、[03](tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md)、[04](tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md) 及已确认的网关 UI 原型 |

## 规格覆盖

| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · 双注册表物理隔离与 4 预设包 | T01 + T02 | T01/T02 单测 + Schema Token 上限门禁 |
| 场景 2 · 2-Tool 渐进发现 MCP（< 600 tokens / 4 条安全铁律） | T03 | T03 渐进发现与越权负例单测 |
| 场景 3 · `plugins/external-mcp` 正名与默认关闭 | T03 + T05 | T03 桥接与停用单测 + `check-plugin-manifests` |
| 场景 4 · Orca 式 `huhu skills list/get` 与零 `.agents/skills` 写入 | T04 | T04 CLI 技能单测 + 新 Vault 无写入验证 |
| 场景 5 · Agent-first CLI 动词、一屏 `--help` 与诚实连接诊断 | T05 | `cli-help-contract.test.ts` + `smoke-cli.sh` |

## 完成边界

- **跨仓机械重构说明**：T01 一次性移除全仓 10 个内置插件描述符中的 `exposable`/`defaultExposed`/`individualExposure` 字段，在统一整合分支上随 T02/T03 一并恢复全仓 `pnpm typecheck` 与 `check-plugin-manifests` 绿灯（中间提交不标为可部署交付）。
- 最终验收：5 票合入后由 Lead 串行执行 `pnpm typecheck`、`pnpm lint`（含 `check-plugin-manifests`、`check-ui-authors`）、`pnpm knip`、`pnpm build`、受影响单测与 `scripts/smoke-cli.sh` 验证；同步更新 `.agents/skills-hub/dev/notes/context/mcp-gateway.md`、`docs/mcp.md` 与 `skills/README.md`。
