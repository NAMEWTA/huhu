# 独立长期记忆插件与旧知识模块清除实施计划（C3）

目标：彻底删除全仓后期形成型 Knowledge/Wiki/Memory 代码（保留 `plugins/notes`「知识库」原名与笔记编辑器/档案资源）；从零构建独立外置长期记忆插件 `plugins/memory`（Alma 级形成/三档 Embedding 与无向量降级/生物睡眠巩固/Wiki 蒸馏），全部 AI 步骤经 C1 `homecli.ai` 严格走 AI CLI / `herdr-core`，全面通过 C2 CLI 与 Agent Surface 对所有 AI CLI Harness 开放。
共享上下文：[需求简报](brief.md) · [架构设计](design.md) · [行为规格](spec.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md)
接续点：待用户审核规格；开工依赖 C1（T04 `homecli.ai`）与 C2（T01/T02/T04 双轨网关与 CLI Skills）契约冻结（其中 T01 清除旧代码与 T02 存储检索底座可率先启动）；T05 UI 开发前先经 `dev-prototype` 确认原型。
交付点：合入整合分支并通过旧知识零残留检查、记忆形成/检索/睡眠全套行为单测、CLI 外置使用验证与工作台 UI 验收。

| 票据 | 交付摘要 | 直接依赖与产物 |
| --- | --- | --- |
| [01 彻底清除旧 Knowledge/Wiki/Memory 并净化 `plugins/notes`](tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md) | 一次性删净 `plugins/notes`、核心包、`automations` 与 `versioning` 中全部旧知识/Wiki/记忆代码与 `model-transport.ts`，`plugins/notes` 回归纯笔记与档案 | 无（开工前按最新 HEAD 核对引用） |
| [02 新建 `plugins/memory` 分层存储与双层混合检索](tasks/02-memory-plugin-layered-storage-and-vectorless-search.md) | 搭建 `@huhu/plugin-memory`、`.huhu/memory/` 文件层、`memory.db`（`node:sqlite STRICT`）、扁平 `Float32Array` 缓存、`words-rank` 无向量降级、项目加权与原文 `grep` | [01](tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md)（避免旧 `memory.*` 命名冲突） |
| [03 Alma 级长期记忆形成管线（经 `homecli.ai`）](tasks/03-alma-formation-pipeline-via-homecli-ai.md) | 实现多源采集、语种锁定、经 `homecli.ai` 提取与两阶段去重、`PERSON:` 分流、时间锚点防漂移、`WRITTEN_BY_AGENT` 主权防污染、游标幂等与故障健康态 | [02](tasks/02-memory-plugin-layered-storage-and-vectorless-search.md) 的存储检索 + C1 [T04](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/04-unified-ai-execution-service-contract.md) 的 `homecli.ai` |
| [04 生物睡眠三层巩固、Wiki 蒸馏与 30 天归档回滚](tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md) | 实现每日三层漏斗巩固（L1 规则 / L2 Cauchy-Schwarz+Hub Defense+Temporal Mediation / L3 `homecli.ai` 综合+Wiki 更新+PM-508 原子替换）、`automations` 统一排期与一键恢复 | [03](tasks/03-alma-formation-pipeline-via-homecli-ai.md) 的形成与时间锚点契约 |
| [05 外置 CLI/MCP 接入、`huhu-memory` 技能与独立工作台 UI](tasks/05-cli-harness-interface-agent-surface-and-memory-ui.md) | 接入 `huhu memory` 全套 CLI、右轨 `packages/agent-surface` 工具、`skills/huhu-memory` 指南及全新独立「长期记忆」工作台模块 | [02](tasks/02-memory-plugin-layered-storage-and-vectorless-search.md)–[04](tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md)、C2 [T02/T04](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/plan.md) 及已确认 UI 原型 |

## 规格覆盖

| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · 彻底清除旧知识/Wiki/记忆与 `model-transport.ts` | T01 | 全仓 grep 零残留 + `plugins/notes` 回归 + `typecheck`/`knip` |
| 场景 2 · 经 `homecli.ai` 的提取、语种锁定、去重、锚点与零静默失忆 | T03 | T03 提取与 PM-474/549 故障回归单测 |
| 场景 3 · 外置 CLI 双层检索、无向量降级、项目加权与 Query Rewrite 熔断 | T02 + T05 | T02 检索/加权/导出单测 + T05 CLI 端到端单测 |
| 场景 4 · 每日三层生物睡眠巩固、Wiki 蒸馏与 30 天软归档回滚 | T04 | T04 睡眠状态机与 PM-508/各向异性巨簇回归单测 |
| 场景 5 · 全新独立「长期记忆」工作台 UI | T05 | T05 UI 组件单测 + 四主题×三密度视觉对照 |

## 完成边界

- 跨仓清理边界：T01 一次性原子删除跨包旧知识引用并在同批通过 `pnpm typecheck` 与受影响插件测试，不留任何过渡壳。
- 最终验收：5 票合入后由 Lead 串行执行 `pnpm typecheck`、`pnpm lint`（含 `lint-scheduling`、`check-plugin-manifests`、`check-ui-authors`）、`pnpm knip`、`pnpm build`、定向单测与 Playwright E2E；同步重写 `.agents/skills-hub/dev/notes/context/knowledge-memory.md`（或更名为 `long-term-memory.md` 并更新索引）。
