# 需求简报：双接口面架构、AI 网关（渐进发现 MCP）、外部 MCP 正名与 Orca 式 CLI Skills（C2）

## 用户目标

彻底重塑 Huhu 面向「人类工作台 UI」与「AI 代理（CLI + MCP）」的接口边界和技能分发方式：
1. **双接口面物理分离**：将服务于 Web/桌面/未来移动端的 ~758 个细粒度内部 UI RPC（左轨 `WorkbenchRegistry`）与服务于 AI 代理的 14–16 个高内聚粗粒度意图工具（右轨 `AgentToolRegistry` + `packages/agent-surface`）彻底拆开，MCP 与 CLI 共同复用右轨门面。
2. **厘清内外 MCP 边界并实现渐进发现 MCP**：把本机对外的 `/mcp` 服务与预设包收归内核「AI 网关」；将 `plugins/mcp` 正名为 `plugins/external-mcp`（默认关闭），专职连接外部第三方 MCP 上游；当总可见工具数超过阈值（默认 16）时自动启用 **2-Tool 渐进发现模式**（`huhu_tools_search` + `huhu_tools_invoke`，基于内存 `node:sqlite` FTS5），将固定 Schema Token 税压死在 600 tokens 以内。
3. **CLI 优先 + Orca 式 CLI Skills 交付**：围绕大模型最擅长的 Bash/CLI 范式，把 `huhu` CLI 升级为高频动词工具箱；**不再在打开资料库时向 `.agents/skills/` 自动安装随包技能**，改为复刻 Orca 的 `skills list` / `skills get` 版本匹配按需获取模式。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| 用户 2026-12-27 需求 | 2026-12-27 | 明确要求重构为“双接口门面”；缩减 MCP/CLI 过度暴露；清晰区分外部接入 MCP 与内部对外 MCP；深入实现 MCP 渐进式发现；以 `huhu` CLI 为主力；学习 Orca 通过 `huhu cli` 获取 skills 而不再安装到 `.agents/skills`；零历史兼容。 |
| 学习档案 `huhu-dual-surface-refactor` | `000001-2026-12-26-背景.md`、`000002-2026-12-26-问答.md` | 双注册表分离、`packages/agent-surface`、`.huhu/gateway/agent-access.json`、`plugins/external-mcp` 重命名、2-Tool 渐进发现 MCP 完整架构。 |
| 学习档案 `huhu-vs-alma-architecture` | `000002`、`000003`、`000004` 问答 | Huhu ~758 个能力盘点、Alma PM-011 工具数爆炸血坑、`activeTools` / `ToolSearch` / `turn-tool-gate` 约束、服务端 Facade vs 本地 CLI 分界黄金标准。 |
| Orca 参考源码 | `D:\Document\code\huhu\temp\sources\orca` (`f4cacbba`) | `src/cli/skills/{skills,skill-guide-get,skill-guide-host-gate,bundled-skill-guide-table,bundled-skill-guides}.ts`、`src/cli/specs/skills.ts`。 |
| Alma 参考源码 | `D:\Document\code\alma` (`df7b74cbd`) | `bin/alma`、`electron/alma-cli-help.test.ts`、`electron/tools/{activeToolSet,toolSearch}.ts`、`electron/turn-tool-gate.ts`。 |

正式行为规格：[spec.md](spec.md) · 架构设计：[design.md](design.md) · 实施计划：[plan.md](plan.md)

## 当前事实（观察于 `integrate/workbench-completion-20261226` @ `ea1aabcba`，2026-12-27）

- `packages/kernel/src/capabilities/define.ts` 将全部 ~758 个内部 RPC 塞入单一 `CapabilityRegistry`，仅靠 `exposable` / `defaultExposed` / `individualExposure` 字段过滤；`packages/kernel/src/mcp.ts` 直接用 `capability.replace(/\./g, "_")` 1:1 暴露并内嵌冗长的 5 步 `KNOWLEDGE_GUIDE`。
- `plugins/mcp/huhu-plugin.json`（`id: "mcp"`, `defaultEnabled: true`）同时混杂本机 `/mcp` 开关 UI 与外部上游聚合管理，且自身 27 个 `mcp.*` 管理能力全部标了 `exposable: true`；`plugins/ssh` 的 256KiB Base64 分块上传接口也在 MCP 暴露面内。
- `apps/engine/src/bundled-skills.ts`（`syncBundledSkills`）在每次打开可写 Vault 时向 `<vault>/.agents/skills/<技能名>/` 自动写入 `huhu-guide` 和 `huhu-dev`；`apps/cli/src/main.ts` 仅提供 `huhu --skill` 整包倾倒和极少快捷子命令，其余依赖 `huhu call <capability> --input-json`。

## 范围与非目标

- **在范围内**：
  1. 在 `packages/kernel` 中将单一 `CapabilityRegistry` 拆分为物理隔离的 `WorkbenchRegistry` 与 `AgentToolRegistry`，删除全仓所有 `exposable` / `defaultExposed` / `individualExposure` 字段及旧 `tool-access.json` 读写逻辑。
  2. 新建 `packages/agent-surface`，交付精选粗粒度 AI 门面工具、4 个一键预设包与统一字符预算守卫 `budget.ts`。
  3. 在内核 `agent-gateway` 实现 `/mcp` 的 `auto / direct / progressive` 三态发现引擎与内存 FTS5 2-Tool 渐进发现协议，同时重命名 `plugins/mcp` → `plugins/external-mcp`（`defaultEnabled: false`）并收敛核心「AI 网关」UI。
  4. 删除 Engine 自动写 `<vault>/.agents/skills/` 的 `syncBundledSkills` 与旧 `huhu --skill`，在 `apps/cli` 落地 Orca 式 `huhu skills list` / `huhu skills get <topic> [--references | --reference <name> | --full] [--json]`（含主机能力门控）与 Agent-first 高频动词命令。
- **不在范围内**：
  - 不在 C2 中实现全新的 `plugins/memory` 内部算法或新版 `plugins/tasks` 引擎（C2 先落好 `packages/agent-surface` 槽位与现存能力桥接，C3 与 C4 落地后无缝替换其内部实现）。
  - 不为外部 AI CLI 安装任何全局文件或 Hook。

## 成功条件

- 开启 `personal-assistant` 预设后，`/mcp` `tools/list` 精确输出 ≤ 8 个高内聚工具，总 Schema `< 3,500 tokens`；接入 50 个外部聚合工具后自动切入 `progressive` 模式，固定 Schema `< 600 tokens` 且未授权工具搜不到、调不动。
- 新建或打开可写 Vault 时，磁盘上零新增 `.agents/skills/huhu-*` 文件；外部 AI CLI Harness 通过 `huhu skills list` 和 `huhu skills get <topic>` 即可离线或按主机实际启用插件获得精准版本匹配文档，并用高频动词命令一轮完成查笔记、建任务等操作。

## 已确认决策（2026-12-27 用户拍板）

- **`huhu skills` 严格纯读、不提供导出命令**：仅提供 `huhu skills list` 与 `huhu skills get`，绝不提供 `export`/`install` 或向 `.agents/skills` 写文件，确保外部 Harness 读到的指南永远严格跟随当前已安装的 `huhu` CLI 版本走、零陈旧副本漂移。
