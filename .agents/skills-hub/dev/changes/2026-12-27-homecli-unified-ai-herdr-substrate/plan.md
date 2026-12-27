# HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口实施计划（C1）

目标：升级 `@huhu/herdr-client` 与 `plugins/homecli` 至 Alma 级六层虚拟化与三级资源治理标准，并交付跨插件唯一的内部 AI 与多机执行服务契约 `homecli.ai` / `homecli.herdr`。
共享上下文：[需求简报](brief.md) · [架构设计](design.md) · [行为规格](spec.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [环境记录](../../context/environment.md)
接续点：当前处于审核与规划完成态（基线 `integrate/workbench-completion-20261226` @ `ea1aabcba`）。正式开工前先按总编排执行基线校准，随后 **T01** 与 **T04** 契约冻结即可率先开工。
交付点：合入整合分支并通过 C1 全部定向单测、隔离 Core 集成验证及全仓 `typecheck`/`lint`，解除 C3 与 C4 的上游依赖。

| 票据 | 交付摘要 | 直接依赖与产物 |
| --- | --- | --- |
| [01 协议强化与统一拓扑投影](tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 升级 `@huhu/herdr-client`（`\x1b[?9001` 重绘哨兵、Credit 流控、DECCKM 原始按键、`Aqua` 会话检测）并落地统一 `CoreSnapshot` + 15s 离线宽限 + `spinnerless` 节流 | 无 |
| [02 倒序日志扫描、三层仲裁与可靠投递](tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) | 落地 2MB 尾向 `LinesBack` + 8192 缓存、三层状态真相仲裁、`submit` + `ensureSubmitted` 投递闭环与 `ParkedHolds` 列宽泊车 | [01](tasks/01-herdr-client-protocol-and-snapshot-projection.md) 的协议读屏/按键接口与 `CoreSnapshot` |
| [03 三级生命周期资源治理与恢复](tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) | 落地 `Active → Sleep(keptFlags) → 2MB Rest(OSC 7577) → PTY Room Archive` 状态机、`60s carry()` 无闪空唤醒与异常批退布局自愈 | [01](tasks/01-herdr-client-protocol-and-snapshot-projection.md) 的 `CoreSnapshot` 与 [02](tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) 的状态仲裁 |
| [04 跨插件统一 AI 执行契约与路由](tasks/04-unified-ai-execution-service-contract.md) | 冻结 `HomecliAiService`（`homecli.ai`）契约，实现无头受控单轮执行、宽容 JSON + Zod 校验、幂等对账、主备兜底与 `automations` 迁移 | [01](tasks/01-herdr-client-protocol-and-snapshot-projection.md) 的运行时接口（契约类型可同步起草） |
| [05 四维多机执行服务、远端镜像与多仓 Worktree](tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) | 落地 `HomecliExecutionService`（`homecli.herdr`）统一四维多机派发与 `respond`、远端 `lookScript` 4MB 分片镜像、多仓 Worktree 与 `/ws/events` 增量 Diff | [02](tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) 的可靠投递与 [03](tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) 的唤醒恢复 |

## 规格覆盖

| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · `homecli.ai` 结构化提示词执行、幂等与兜底 | T04 | T04 单测 + `automations` 回归测试 |
| 场景 2 · `submit` + `ensureSubmitted` 与弹窗应答 | T02 | T02 投递夹具单测 |
| 场景 3 · `LinesBack` 60MB 倒扫、三层仲裁与 `spinnerless` 增量 Diff | T01 + T02 + T05 | T02 性能/解析单测 + T05 增量同步单测 |
| 场景 4 · 三级资源治理（Sleep / Rest / PTY Room）与 `Aqua` 恢复 | T01 + T03 | T03 状态机单测（含 PM-510/511 回归） |
| 场景 5 · `ParkedHolds` 列宽泊车、多机 `lookScript` 与多仓 Worktree | T02 + T05 | T02 泊车单测 + T05 多机/Worktree 单测 |

## 完成边界

- 整合负责人：Lead（单人串行整合 C1 全部 5 票至整合分支）。
- 可并行性：T01 完成后，T02 与 T04 写入目录互不重叠（`transcript/ + delivery/` vs `ai/`）可并行；T03 与 T05 分别等待对应直接依赖解除后推进。
- 最终验收：5 票合入整合线后，串行执行 `pnpm exec vitest run packages/herdr-client plugins/homecli plugins/automations`、`pnpm typecheck`、`pnpm lint` 及隔离 Core 集成测试；同步更新 `.agents/skills-hub/dev/notes/context/agent-launch.md`。
