# C3 · 长期记忆实施计划

[简报](brief.md) · [规格](spec.md) · [设计](design.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

当前只交规划，计划内的测试与产品改动尚未执行。以下依赖按交付产物列出。界面确认只约束对应界面，独立的引擎、数据和测试准备不受其阻塞。

| 票据 | 直接依赖 | 体验范围 | 主要验收入口 |
| --- | --- | --- | --- |
| [01 剥离旧知识实现](tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md) | 无 | 待确认 | `plugins/notes/test/service.test.ts` |
| [02 记忆真相与检索](tasks/02-memory-plugin-layered-storage-and-vectorless-search.md) | [C3.01](../2026-12-27-standalone-long-term-memory-plugin/tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md) | 行为回归 | `plugins/memory/test/search-engine.test.ts`（拟增） |
| [03 采集与去重](tasks/03-alma-formation-pipeline-via-homecli-ai.md) | [C3.02](../2026-12-27-standalone-long-term-memory-plugin/tasks/02-memory-plugin-layered-storage-and-vectorless-search.md)、[C1.02](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md)、[C1.04](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/04-unified-ai-execution-service-contract.md) | 行为回归 | `plugins/memory/test/formation.test.ts`（拟增） |
| [04 睡眠、Wiki 和撤销](tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md) | [C3.03](../2026-12-27-standalone-long-term-memory-plugin/tasks/03-alma-formation-pipeline-via-homecli-ai.md) | 行为回归 | `plugins/memory/test/sleep.test.ts`（拟增） |
| [05 独立记忆页面、CLI 与 MCP](tasks/05-cli-harness-interface-agent-surface-and-memory-ui.md) | [C3.04](../2026-12-27-standalone-long-term-memory-plugin/tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md)、[C2.05](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md) | 待确认 | `plugins/memory/test/memory-module.test.tsx`（拟增） |

## 交接与整合

从 01 的旧业务清单开始，02 存储不等待 AI。03 等 C1.02/04，04 交归档与恢复服务，05 取 C2.05 及其上游接口。核对旧知识包的备份、恢复、版本历史和普通附件权限。更新 knowledge-memory.md 及索引、docs/workbench.md 和技能参考。

[协作来源与人工结案](spec.md#协作来源与人工结案)由 03 做授权来源过滤、排除项与撤销样本。C4.05 完成真实结案订阅，G8 验证一次人工确认只产生一次有效输入。无需读 C1 的共享目录，也不依赖模式 UI。

## 规格覆盖
| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · 彻底清除旧知识/Wiki/记忆与 `model-transport.ts` | T01 | 全仓 grep 零残留 + `plugins/notes` 回归 + `typecheck`/`knip` |
| 场景 2 · 经 `homecli.ai` 的提取、语种锁定、去重、锚点与零静默失忆 | T03 | T03 提取与 PM-474/549 故障回归单测 |
| 场景 3 · 外置 CLI 双层检索、无向量降级、项目加权与 Query Rewrite 熔断 | T02 + T05 | T02 检索/加权/导出单测 + T05 CLI 端到端单测 |
| 场景 4 · 每日三层生物睡眠巩固、Wiki 蒸馏与 30 天软归档回滚 | T04 | T04 睡眠状态机与 PM-508/各向异性巨簇回归单测 |
| 场景 5 · 全新独立「长期记忆」工作台 UI | T05 | T05 UI 组件单测 + 本次变更涉及的主题、密度和宽窄布局对照 |

## 验收边界

改了哪里就测哪里。实施者按票逐个文件运行 `pnpm exec vitest run <文件>`。仅在需要验证跨入口行为时，由 Lead 在当时的本机环境串行执行对应 spec 和用例。其他环境默认放行并标为未实测。无需全量测试、推送、Actions 或发版。每票在本票记录接续点，实测后才创建同名报告。共享文件顺序与直接消费者见[总计划](../2026-12-27-huhu-next-architecture-program/plan.md)。
