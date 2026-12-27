# C1 · HomeCLI实施计划

[简报](brief.md) · [规格](spec.md) · [设计](design.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

当前只交规划，计划内的测试与产品改动尚未执行。以下依赖按交付产物列出。界面确认只约束对应界面，独立的引擎、数据和测试准备不受其阻塞。

| 票据 | 直接依赖 | 体验范围 | 主要验收入口 |
| --- | --- | --- | --- |
| [01 协议帧与拓扑快照](tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 无 | 行为回归 | `packages/herdr-client/test/frames.test.ts` |
| [02 历史、状态、投递与尺寸](tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) | [C1.01](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 待确认 | `plugins/homecli/test/history-catalog.test.ts` |
| [03 休眠与进程恢复](tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) | [C1.02](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) | 待确认 | `plugins/homecli/test/workspace-lifecycle.test.ts` |
| [04 统一 AI 执行与自动化](tasks/04-unified-ai-execution-service-contract.md) | [C1.01](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 待确认 | `plugins/automations/test/workbench-plans.test.ts` |
| [05 多机派发与多仓工作区](tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) | [C1.03](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) | 待确认 | `plugins/homecli/test/hc-machines.test.ts` |

## 交接与整合

先 01，02 与 04 取得协议即可分别推进。03 取 02 的状态，05 取 03 的恢复与 02 的投递。接入设置、休眠显示和工作区进度时按原型。核对 agent-launch.md、docs/workbench.md 及定时提示词直接消费者。性能样本区分冷读与增量，同输入记录成功、失败与延迟。

## 规格覆盖
| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · `homecli.ai` 结构化提示词执行、幂等与兜底 | T04 | T04 单测 + `automations` 回归测试 |
| 场景 2 · `submit` + `ensureSubmitted` 与弹窗应答 | T02 | T02 投递夹具单测 |
| 场景 3 · `LinesBack` 60MB 倒扫、三层仲裁与 `spinnerless` 增量 Diff | T01 + T02 + T05 | T02 性能/解析单测 + T05 增量同步单测 |
| 场景 4 · 三级资源治理（Sleep / Rest / PTY Room）与 `Aqua` 恢复 | T01 + T03 | T03 状态机单测（含 PM-510/511 回归） |
| 场景 5 · `ParkedHolds` 列宽泊车、多机 `lookScript` 与多仓 Worktree | T02 + T05 | T02 泊车单测 + T05 多机/Worktree 单测 |

## 验收边界

改了哪里就测哪里。实施者按票逐个文件运行 `pnpm exec vitest run <文件>`。仅在需要验证跨入口行为时，由 Lead 在当时的本机环境串行执行对应 spec 和用例。其他环境默认放行并标为未实测。无需全量测试、推送、Actions 或发版。每票在本票记录接续点，实测后才创建同名报告。共享文件顺序与直接消费者见[总计划](../2026-12-27-huhu-next-architecture-program/plan.md)。
