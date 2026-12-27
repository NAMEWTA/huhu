# Huhu 下一代架构整体升级编排（Program）

本批次将近期对 **Alma**（`df7b74cbd`）、**Orca**（`f4cacbba`）、**Multica**（`62f5ebd49`）及 Huhu 现有实现的系统调研，转化为 **5 个边界清晰、零历史兼容、可按依赖分层推进的独立 Change**，以及统一的总编排文档。

> [!IMPORTANT]
> **当前阶段仅交付审核级规格、架构设计与基线计划（未修改任何产品代码，未生成 HTML 确认原型）。**
> 规划基线基于 2026-12-27 当前分支 `integrate/workbench-completion-20261226`（提交 `ea1aabcba`）。实际启动开发前，应先对照当时最新 `HEAD` 按 [program.md](program.md#实施前基线校准协议) 重新校准受影响的 `plan.md` 与 `tasks/`，涉及新可见界面的 Change（C2 网关 UI、C3 长期记忆 UI、C4 Tasks 指挥台 UI、C5 远程配对与诊断 UI）须在 UI 实施前通过 `dev-prototype` 完成可视化确认。

## 五大成员 Change 一览

| 编号 | Change 目录 | 核心定位 | 主要来源与参考实现 |
| --- | --- | --- | --- |
| **C1** | [2026-12-27-homecli-unified-ai-herdr-substrate](../2026-12-27-homecli-unified-ai-herdr-substrate/spec.md) | **HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口**：学习 Alma `herdr-core` 六层虚拟化与治理，打造全仓唯一的内部 AI/CLI 执行抽象 `homecli.ai` + `homecli.herdr`，让所有插件通过 HomeCLI 统一调用 AI。 | `alma-herdr`、`alma@df7b74cbd`、`plugins/homecli`、`packages/herdr-client` |
| **C2** | [2026-12-27-dual-surface-agent-gateway-and-cli-skills](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/spec.md) | **双接口面架构、AI 网关（渐进发现 MCP）、外部 MCP 正名与 Orca 式 CLI Skills**：左轨 UI RPC 与右轨 Agent Surface 物理分离；`plugins/mcp` 改名 `plugins/external-mcp`（默认关闭）；支持 2-Tool 渐进发现 MCP；废除 `.agents/skills` 自动安装，改用 `huhu skills list/get`。 | `huhu-dual-surface-refactor`、`huhu-vs-alma-architecture`、`orca@f4cacbba`、`alma@df7b74cbd` |
| **C3** | [2026-12-27-standalone-long-term-memory-plugin](../2026-12-27-standalone-long-term-memory-plugin/spec.md) | **全新独立长期记忆插件（`plugins/memory`）与旧知识/Wiki/记忆彻底清除**：彻底删净 `plugins/notes` 与核心层中的旧 Knowledge/Wiki/Memory 代码（`plugins/notes` 保留原名「知识库」专注笔记与文件资源）；深度学习 Alma 长期记忆形成、三层 Embedding、双层检索与生物睡眠巩固，持久化与 `homecli.ai` 执行目录统一落在 `<vault>/.huhu/memory/`，设置页支持配置与 HomeCLI 统一的默认 AI CLI，做成所有 AI CLI Harness 可通过 `huhu memory` 搜索调用的外置长期记忆插件。 | `alma-long-term-memory`、`alma@df7b74cbd`、`plugins/notes` |
| **C4** | [2026-12-27-tasks-omni-inbox-issue-console-refactor](../2026-12-27-tasks-omni-inbox-issue-console-refactor/spec.md) | **`plugins/tasks` 从零彻底重构（双向事务中枢 Work Hub / Omni-Inbox × Issue × Todo × HomeCLI 四维多机指挥台）**：以 `<vault>/.huhu/tasks/items/<id>/{task.md, thread/*.md, inbox.json}` 纯 Markdown 为唯一真相源 + 可删重建 `.huhu/cache/tasks/index.sqlite` 为派生加速缓存；通过双向插件总线 `TaskHubBridge` 连接全工作台插件推入、卡片反向动作执行与结案订阅，融合 Multica 抗噪音机制与 HomeCLI 多机四维派发。 | `multica-issue-inbox-design`、`multica@62f5ebd49`、`plugins/tasks`、`plugins/homecli` |
| **C5** | [2026-12-27-e2e-relay-remote-access-and-thin-client-foundation](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/spec.md) | **独立内置插件 `plugins/remote-access`（1对1 零信任 E2E 加密中继）、Engine 常驻守护与四端薄客户端底座**：共享协议归 `packages/relay-e2e`，服务端 E2E 隧道/配对/直连/诊断封装为独立内置插件 `plugins/remote-access`（默认关闭，经内核 `RemoteIngressPort` + `GatewayTokens` 接入），零明文、一设备一 Key、BBR 流控与 30s 无损停车续传，铺平 Mac/Win/Linux/Android 四端演进之路。 | `alma-remote-access-relay`、`huhu-vs-alma-architecture`、`alma@df7b74cbd` |

## 推荐审核顺序

1. 先读总架构契约 [spec.md](spec.md) 与总编排 [program.md](program.md)，确认 5 个 Change 的边界切分、跨插件契约与先后顺序。
2. 按依赖顺序逐一审阅各 Change 的 `spec.md` 与 `design.md`：**C1 → C2 → C3 → C4 → C5**。
3. 重点核对每份 `spec.md` 末尾的「待决问题」与「范围之外」，如有方向调整直接在对应 Change 修订后进入原型或校准实施。

## 可复制的 Goal 文本（待用户审核通过后使用）

> 完成 `.agents/skills-hub/dev/changes/2026-12-27-huhu-next-architecture-program/program.md` 列出的全部 5 个 Change，交付到合并主线并完成组合验收。开工前先对照最新 HEAD 重新校准各 Change 的 `plan.md` 与 `tasks/`，对含新界面的 Change 完成 `dev-prototype` 原型确认，再沿依赖顺序推进实施、独立审查与行为验收，最后按组合规格验证跨插件端到端场景并给出完整证据。
