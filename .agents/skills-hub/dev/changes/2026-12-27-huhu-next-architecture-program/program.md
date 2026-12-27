# Huhu 下一代架构整体升级编排

将 Huhu 全面重构升级为「**HomeCLI 统一 AI/Herdr 执行底座（C1） + 双接口面 AI 网关与 Orca 式 CLI Skills（C2） + 独立外置长期记忆插件（C3） + Omni-Inbox×Issue×Todo×多机指挥台 Tasks（C4） + 零信任 E2E 加密远程访问与四端薄客户端底座（C5）**」的清晰模块化架构。严格遵守仓库零历史兼容原则，一次替换旧实现并清除冗余。

## 当前接续点

- **状态**：整体规格、架构设计与基于当前最新代码的初始实施计划已完成，**待用户审核确认**。尚未修改任何产品代码，尚未生成 UI 确认原型。
- **规划代码基线**：分支 `integrate/workbench-completion-20261226`，提交 `ea1aabcba`（2026-12-27）。
- **参考开源基线**：
  - Alma：`D:\Document\code\alma`（`main` @ `df7b74cbd`）
  - Orca：`D:\Document\code\huhu\temp\sources\orca`（@ `f4cacbba`）
  - Multica：`D:\Document\code\multica`（`main` @ `62f5ebd49`）
- **下一步**：用户审核 [总体规格](spec.md) 与 5 个成员 Change 的 `spec.md` / `design.md`；决定启动开发时，先执行 [实施前基线校准协议](#实施前基线校准协议)，对含新界面的成员执行 `dev-prototype`，再按依赖 DAG 分 Wave 推进。

## 成员

- **C1 · HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口**：[brief](../2026-12-27-homecli-unified-ai-herdr-substrate/brief.md) · [design](../2026-12-27-homecli-unified-ai-herdr-substrate/design.md) · [spec](../2026-12-27-homecli-unified-ai-herdr-substrate/spec.md) · [plan](../2026-12-27-homecli-unified-ai-herdr-substrate/plan.md)（5 票）— 交付升级版 `@huhu/herdr-client`、六层虚拟化与三级资源治理、`homecli.ai` 跨插件统一 AI 执行契约及四维多机执行运行时。
- **C2 · 双接口面架构、AI 网关（渐进发现 MCP）与 Orca 式 CLI Skills**：[brief](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/brief.md) · [design](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/design.md) · [spec](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/spec.md) · [plan](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/plan.md)（5 票）— 交付物理分离的双注册表、`packages/agent-surface`、渐进发现 `/mcp`、`plugins/external-mcp` 重命名（默认关闭）、Agent-first `huhu` CLI 与 `huhu skills list/get`（废除 `.agents/skills` 自动同步）。
- **C3 · 独立长期记忆插件与旧知识模块彻底清除**：[brief](../2026-12-27-standalone-long-term-memory-plugin/brief.md) · [design](../2026-12-27-standalone-long-term-memory-plugin/design.md) · [spec](../2026-12-27-standalone-long-term-memory-plugin/spec.md) · [plan](../2026-12-27-standalone-long-term-memory-plugin/plan.md)（5 票）— 交付旧 Knowledge/Wiki/Memory 全仓彻底删除与 `plugins/notes`（保留「知识库」名）净化、全新独立 `plugins/memory`（Alma 级提取/三层 Embedding/两阶段去重/生物睡眠巩固/Wiki 蒸馏/CLI 外置搜索；持久化与 `homecli.ai` 工作目录统一落在 `<vault>/.huhu/memory/`，设置页支持与 HomeCLI 统一的默认 AI CLI 配置）。
- **C4 · Tasks 彻底重构（双向事务中枢 Work Hub / Omni-Inbox × Issue × Todo × HomeCLI 多机指挥台）**：[brief](../2026-12-27-tasks-omni-inbox-issue-console-refactor/brief.md) · [design](../2026-12-27-tasks-omni-inbox-issue-console-refactor/design.md) · [spec](../2026-12-27-tasks-omni-inbox-issue-console-refactor/spec.md) · [plan](../2026-12-27-tasks-omni-inbox-issue-console-refactor/plan.md)（5 票）— 交付全新 `plugins/tasks`（`.huhu/tasks/items/<id>/{task.md, thread/*.md, inbox.json}` 纯 Markdown 真相源 + 可删重建 `.huhu/cache/tasks/index.sqlite` + 本机 `runtime.sqlite`、双向插件事务总线 `TaskHubBridge`、Multica 级 Turn Settlement/零 Cron Snooze/结清机制、HomeCLI 四维多机路由、统一 `tasks.respond`、Outcome-First 指挥台 UI 与工作台深链）。
- **C5 · 独立 `plugins/remote-access`（1对1 零信任 E2E 加密中继）与四端薄客户端底座**：[brief](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/brief.md) · [design](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/design.md) · [spec](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/spec.md) · [plan](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md)（5 票）— 交付 `packages/relay-e2e`、`apps/relay`（CF DO + 自托管 Node）、内核最小 `RemoteIngressPort`、独立内置插件 `plugins/remote-access`（默认关闭，承载 Tunnel Agent/Responder、LAN/WebRTC 直连与扫码配对诊断 UI）、Engine 常驻守护、`ClientHostAdapter` 分层、弱网状态合并账本及多机控制基础。

## 顺序与依据

```mermaid
flowchart LR
    C1["C1: HomeCLI 统一 AI/Herdr 底座"]
    C2["C2: 双接口面 + AI 网关 + CLI Skills"]
    C3["C3: 独立长期记忆插件 & 清旧知识"]
    C4["C4: Tasks 彻底重构"]
    C5A["C5 (T01-T02): packages/relay-e2e + apps/relay"]
    C5B["C5 (T03-T05): plugins/remote-access + Engine Daemon + 多端底座"]

    C1 -->|"homecli.ai 契约 + 四维多机执行 + 原生历史扫描"| C3
    C1 -->|"homecli.herdr 四维派发 + 受控问答/Steer"| C4
    C1 -.->|"sessions_* 门面底层服务"| C2
    C2 -->|"AgentToolRegistry + huhu memory CLI + huhu skills"| C3
    C2 -->|"AgentToolRegistry + huhu tasks CLI + huhu skills"| C4
    C5A --> C5B
    C2 -->|"最终稳定 HTTP/WS/MCP 传输契约"| C5B
    C3 & C4 & C5B --> GA["跨 Change 组合终验"]
```

### 真实跨 Change 契约交接表

| 上游提供方 | 下游消费方 | 必须冻结的真实契约产物 | 解除阻塞核验入口 |
| --- | --- | --- | --- |
| **C1 · T04** | **C3 · T03/T04** | `HomecliAiService`（`completeText` / `completeStructured` / `inspect` / `cancel`）及 `homecli` 历史扫描接口 | `packages/contracts/src/homecli-ai.ts` + C1 T04 单测报告 |
| **C1 · T02/T05** | **C4 · T02** | `HomecliExecutionService` 四维多机目标查询、派发、统一问答/Steer/停止与对账接口 | `plugins/homecli/src/engine/execution-service.ts` + C1 T02/T05 单测报告 |
| **C2 · T01/T02** | **C3 · T05**, **C4 · T05** | `AgentToolRegistry`、`packages/agent-surface` 注册规范、输出预算守卫 `budget.ts` | `packages/kernel/src/agent-gateway/registry.ts` + C2 T01/T02 单测报告 |
| **C2 · T04** | **C3 · T05**, **C4 · T05** | `huhu skills list/get` 主题注册与主机能力门控（Host Gate）机制 | `apps/cli/src/skills/` + C2 T04 单测报告 |
| **C2 · T01/T03** | **C5 · T03** | 稳定后的 `GatewayTokens` 单设备 `keyId` + `AbortSignal` 撤销契约与 AI 网关路由 | `packages/kernel/src/gateway-tokens.ts` + C2 T01/T03 单测报告 |
| **C3 · T01** | **C2 · T02/T03** | C3 删除旧 `knowledge.*`/`wiki.*` 与 `model-transport.ts` 后，确保右轨门面完全切换到新 `memory_*` 工具（C2 先不继承旧 5 步 `KNOWLEDGE_GUIDE`，预留 `memory_*` 槽位） | `packages/agent-surface/src/tools/` + `pnpm typecheck` |

### 推荐分波推进计划（Wave）

- **Wave 0（原型与基线校准）**：按最新 `HEAD` 重校全部 5 个 Change 的 `plan.md`/`tasks/`；对 C2（AI 网关页 + 外部 MCP 页）、C3（长期记忆模块）、C4（Tasks 收件与指挥台）、C5（远程访问配对与连接诊断页）通过 `dev-prototype` 完成确认原型。
- **Wave 1（底座并行）**：同步推进 **C1（T01–T05）**、**C2（T01–T05，写入范围不与 C1 重叠）** 与 **C5（T01–T02，纯独立新包 `packages/relay-e2e` 与 `apps/relay`）**。注意共享文件 `packages/contracts/src/index.ts`、`packages/contracts/src/builtin-plugin-meta.ts`、`apps/engine/src/boot.ts` 按整合顺序串行合并，不并行覆写。
- **Wave 2（核心领域重构并行）**：待 C1 + C2 底座合入整合线后，并行推进 **C3（独立长期记忆插件 + 清旧知识）** 与 **C4（Tasks 彻底重构）**，两者的核心目录（`plugins/memory` + `plugins/notes` 清理 vs `plugins/tasks`）高度正交。
- **Wave 3（跨端远程与守护）**：在 C1–C4 稳定整合线上完成 **C5（T03–T05）**（内核 `RemoteIngressPort`、独立内置插件 `plugins/remote-access`、Engine 常驻守护、四级直连、`ClientHostAdapter` 与客户端状态合并账本）。
- **Wave 4（跨 Change 组合终验与收尾）**：回收全部临时 worker，在单一验收 worktree 内按根 `AGENTS.md` 串行执行全仓门禁、组合 E2E、视觉对照与文档/技能同步。

## 实施前基线校准协议

因用户明确指出当前仓库（`integrate/workbench-completion-20261226`）仍在并行推进其他工作，**在启动任一 Change 编码前必须执行以下步骤**：

1. 检查当前 `git status --short --branch` 与 `HEAD` 提交，对比与 `ea1aabcba` 之间的文件变更（`git diff --stat ea1aabcba..HEAD`）。
2. 逐项复核本 Change `spec.md` 末尾「现状证据」与各 `tasks/*.md` 中的「当前代码指针」，更新已移动、重命名或新增的模块路径与符号。
3. 核查在此期间新增的插件能力、UI 组件、CSS 规范或门禁脚本，将新增消费者补充到对应票据的写入边界与验收清单中。
4. 仅在完成校准并确认无未决冲突后，才向实施者派发票据。

## 资源与当前派发

本批次实施阶段统一遵守仓库根 [AGENTS.md](../../../../../AGENTS.md) 的本机硬限制与 [环境记录](../../context/environment.md)：
- 全机最多 4 个 Git worktree（主检出 + 3 个额外检出）、最多 7 个存活 Agent CLI 会话（1 Lead + 6 worker），跨全部 5 个 Change 共享同一额度。
- 同机一次只运行 1 项验证或重负载任务；实施者只跑受影响单测（每次 1 文件）；全仓 `pnpm typecheck`、`pnpm lint`、`pnpm build`、`pnpm knip`、Playwright E2E 与视觉验收由 Lead 串行独占执行。
- 当前状态：规划与审核阶段，0 个活跃 worker，0 个额外 worktree。

## 整体验收

全部 5 个 Change 合入同一整合分支后，按 [批次总体规格](spec.md#跨-change-组合验收场景) 在统一候选版本上验证 6 条跨 Change 端到端旅程，并由 Lead 串行通过 `pnpm typecheck`、`pnpm lint`（含 `check-ui-authors`、`lint-scheduling`、`check-plugin-manifests`）、`pnpm knip`、`pnpm build`（含桌面样式冲突检查）、定向与全量单测、Playwright E2E 及四主题×三密度视觉对照。终验通过后才编写本批次 `evidence.md`。
