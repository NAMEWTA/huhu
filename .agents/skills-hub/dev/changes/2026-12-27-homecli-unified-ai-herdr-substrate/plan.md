# C1 · HomeCLI 实施计划

[简报](brief.md) · [规格](spec.md) · [设计](design.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

当前只交规划，计划内的测试与产品改动尚未执行。以下依赖按交付产物列出。界面确认只约束对应界面，独立的引擎、数据和测试准备不受其阻塞。

先审 [P5 工作区、终端与控制](core-workbench.md)，对照 [Core 协议](design.md#本机协议核对)。这次覆盖 01、02、03、05 与 08 中普通会话的可见部分。06–07、08 的主题关系和[模式矩阵](walkthrough.md)在后续独立讨论。票据依赖记录完整交付所需能力，不要求普通会话先经模式启动。本轮没有执行产品开发或验收。

前置约束见[统一调用路径](design.md#统一调用路径)和[宿主尺寸与对照](core-workbench.md#宿主尺寸与对照)。01 先为官方 `hc` 建立唯一传输边界。02–05 的终端、历史、多机和 AI 调用都经该边界。08 直接移植 herdr-app、Orca 的 UX 逻辑，复用 HUHU 字体、组件和尺寸。普通关闭只移除视图，结束才核对进程影响。先验离线原型，实施后须补目标宿主与真实 `hc` 验证。

| 票据 | 直接依赖 | 体验范围 | 主要验收入口 |
| --- | --- | --- | --- |
| [01 协议帧与拓扑快照](tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 无 | 行为回归 | `packages/herdr-client/test/frames.test.ts` |
| [02 历史、状态、投递与尺寸](tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) | [C1.01](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 待确认 | `plugins/homecli/test/history-catalog.test.ts` |
| [03 休眠与进程恢复](tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) | [C1.02](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) | 待确认 | `plugins/homecli/test/workspace-lifecycle.test.ts` |
| [04 有界单轮 AI 执行](tasks/04-unified-ai-execution-service-contract.md) | [C1.01](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 待确认 | `plugins/homecli/test/ai-service.test.ts`（拟增） |
| [05 多机派发与多仓工作区](tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) | [C1.03](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) | 待确认 | `plugins/homecli/test/hc-machines.test.ts` |
| [06 共享主题和进度](tasks/06-shared-topic-and-progress.md) | [C1.01](tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 行为回归 | `collaboration-topic.test.ts`（拟增） |
| [07 模式选择与启动](tasks/07-mode-launch-and-skill-selection.md) | [C1.05](tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md)、[C1.06](tasks/06-shared-topic-and-progress.md) | W2 待确认 | `mode-launch.test.ts`（拟增） |
| [08 看板、检视与控制](tasks/08-agent-board-and-inspection.md) | [C1.05](tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md)、[C1.06](tasks/06-shared-topic-and-progress.md)、[C0.11](../2026-12-25-issue-2026-12-23-fixes/tasks/11-unified-secondary-nav-collapse.md) | W1、W3–W7 待确认 | `agent-board.test.tsx`（拟增） |

## 交接与整合

先 01，02 与 04 取得协议即可分别推进。03 取 02 的状态，05 取 03 的恢复与 02 的投递。接入设置、休眠显示和工作区进度时按原型。核对 agent-launch.md、docs/workbench.md 及定时提示词直接消费者。性能样本区分冷读与增量，同输入记录成功、失败与延迟。

06 在 01 的节点身份上独立输出授权进度。05 拥有执行服务，06 拥有进度读取。两者合入同一 `homecli.herdr` 时由 Lead 核对注册和导出，C2.05 与 C5.07 同时需要两项。07 不等 C2 的帮助命令即可通过文件完成派发，08 不等真实派发即可验证已有进程和样例。C4.05 在 07 的受控支持范围内接入显式模式。

## 规格覆盖
| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · `homecli.ai` 结构化提示词执行、幂等与兜底 | T04 | T04 单测。T05 回归既有定时交互会话 |
| 场景 2 · `submit` + `ensureSubmitted` 与弹窗应答 | T02 | T02 投递夹具单测 |
| 场景 3 · `LinesBack` 60MB 倒扫、三层仲裁与 `spinnerless` 增量 Diff | T01 + T02 + T05 | T02 性能/解析单测 + T05 增量同步单测 |
| 场景 4 · 三级资源治理（Sleep / Rest / PTY Room）与 `Aqua` 恢复 | T01 + T03 | T03 状态机单测（含 PM-510/511 回归） |
| 场景 5 · `ParkedHolds` 列宽泊车、多机 `lookScript` 与多仓 Worktree | T02 + T05 | T02 泊车单测 + T05 多机/Worktree 单测 |
| 场景 6 · MVP 1、2、5，挂载、实时树与可缩放关系图 | T01、05、06、08 | W1、W3、W7 与快照/看板用例 |
| 场景 7 · MVP 3、4，主会话启动、模式编辑及组员查进度 | T06、07，C2.05 接命令 | W2、四模式对照和 G7 |
| 场景 8 · MVP 6、7、8，阻塞汇总、双模检视与控制 | T02、05、08 | W4–W6、输入权与 G8 |

## 验收边界

改了哪里就测哪里。实施者按票逐个文件运行 `pnpm exec vitest run <文件>`。仅在需要验证跨入口行为时，由 Lead 在当时的本机环境串行执行对应 spec 和用例。其他环境默认放行并标为未实测。无需全量测试、推送、Actions 或发版。每票在本票记录接续点，实测后才创建同名报告。共享文件顺序与直接消费者见[总计划](../2026-12-27-huhu-next-architecture-program/plan.md)。
