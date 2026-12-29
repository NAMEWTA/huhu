# 六个 Change 的总编排

## 当前接续点

2026-12-29。**只完善 Change，未授权实施、提交或推送。** 此轮改总编排和 C1–C5，保留未改的 C0。由 40 张增至 43 张。已核对[代码差异和协议](baseline.md)，上游产品能力仍待后续交付。

先看[工作区与监督模式走读](../2026-12-27-homecli-unified-ai-herdr-substrate/walkthrough.md)、[共享文件样本](../2026-12-27-homecli-unified-ai-herdr-substrate/collaboration.md)和[评审取舍](spec.md#待评审取舍)。C1.06 解决进度可信性，C1.07 处理启动和规则传递，C1.08 处理现场和控制。当前可以先核对交互与约束，无需运行任何 Agent。

- 先用[走查入口](prototype/index.html)按[版本记录](prototype-review.md)审阅各自页面，尤其是网关与权限分工、任务四级派发、手机控制范围。用户确认的界面仅对对应页面生效。
- 后续取得实施授权时先核对当前 HEAD 和受影响调用方，再从[依赖表](plan.md)中选输入齐备的票。C0.04、08 优先。可独立准备 C1.01、C2.01、C2.04、C3.01、C4.01、C5.01。C0 的独立布局与表单在相应界面确认后推进。依赖就绪不代表获得执行或并发名额。
- 成员票和计划是实施进度的唯一来源。票完成后在原处登记差异、证据与下一项，更新此处解除的阻塞。只在实际执行后创建对应报告；本轮不建占位 evidence。

## 验证与交付约定

**改了哪里就测哪里。开发和本批最终验收均不要求全量测试。** 先写明改变的入口、输入、输出、主体权限、副作用与直接消费者，再选择命中的行为。

| 改变 | 选择验证的办法 | 不扩大到 |
| --- | --- | --- |
| 规格、计划、HTML 原型 | 检查本地链接、票据依赖、脚本和模拟交互 | 产品单测、产品 E2E、构建 |
| 一个行为或接口 | 实施者逐个文件执行 `pnpm exec vitest run <文件>`，必要时用 `-t` 限定。变更描述符同时核对实际注册、处理函数、调用方和拒绝路径 | 全套 Vitest、全仓类型检查、全仓 lint、knip |
| 跨入口、宿主或可见变化 | 仅在需要时由 Lead 运行 `pnpm e2e <spec 路径> -g '<实际用例名>'`，1 worker，走确认原型对应状态并核对保存后回读、键盘、窄屏与恢复 | 全量 E2E、无关主题页面、额外平台和 CI 补跑 |
| Android 客户端 | 交付工程及应用代码，使用[对应 JVM 类](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md)和跨语言样本。宿主可独立使用模拟端 | 真机、模拟器、设备 E2E、安装包、签名和上架 |

**环境随实际执行机。** 当前为 Windows。若后续在其他系统工作，只在当时所在环境验证。其余平台默认放行，记录“按约免测，未实跑”，不计入通过数。已运行的失败不能据此免除。Windows 优先无头，Electron 或原生窗口须隔离整个进程树，无法隔离时如实记录本机缺口，不自动转 CI。共享样式或编辑器变更的构建守护留待另行授权发版前。

**只在本地交接。** 不逐票 push、不建远程 PR、不修改远程 Issue、分支、标签或工作流，不 dispatch、重跑或等候 Actions。独立的后续发布需另获授权。本次验收范围不修改项目长期发行规则。

## 交接关系

| 实际产物 | 消费方 | 何时可接，如何判断 |
| --- | --- | --- |
| [C0.01](../2026-12-25-issue-2026-12-23-fixes/tasks/01-multiline-tabs-header.md)、[C0.10](../2026-12-25-issue-2026-12-23-fixes/tasks/10-ssh-sidebar-ui-redesign.md) 顶栏与树头 | C0.11 → C1.08、C4.04 | 收起按钮移至侧栏，回焦与抽屉契约可用。新记忆和远控接同一插槽 |
| [C2.03](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md) 已更名的外部来源和授权策略 | C0.03 → C2.05 | 核心授权组件和外部来源组件分开交付；只重做一次页面 |
| [C1.02](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) 的授权历史与停靠尺寸 | C3.03、C1.03/05 | 来源、轮次、时间、游标可读。C0.08 只控制渲染，不拥有租约 |
| [C1.04](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/04-unified-ai-execution-service-contract.md) 的 `HomecliAiService` | C3.03/04、自动化单轮 | `packages/contracts/src/homecli-ai.ts` 的结构化输出、取消、失败与原键回查样本可用 |
| [C1.05](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) 的 `homecli.herdr` | C4.02、C2.05、C5.07、既有定时提示词 | `plugins/homecli/src/engine/execution/execution-service.ts` 的目标、派发、答复、停止、原标识对账均可调用 |
| [C1.06](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md) 同一主题的派发、回执与只读进度 | C1.07/08、C2.05、C5.07 | 给定同一授权范围，CLI、看板与手机摘要的可见节点和当前指针一致。失联与未知有独立结果 |
| [C1.07](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/07-mode-launch-and-skill-selection.md) 启动模式与版本绑定 | C4.05 | 受控新会话能返回支持范围和可核实的根运行关联，不支持者明确拒绝。单人及 C4.02 不依赖协作启动 |
| [C1.08](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/08-agent-board-and-inspection.md) 工作区与阻塞现场 | G7、G8 | 能从树、看板与提醒定位同一个问题。与 07 在真实模式下一起核验 |
| [C2.01](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/01-dual-registry-separation-and-agent-access-policy.md) 注册和授权边界 | C2.02、C5.03 | 设备入口仅复用主体和权限，C5 不等整个 MCP 服务改造 |
| [C2.05](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md) 汇合命令路由、工具注册和技能索引 | C3.05、C4.05 | C2 先以自身工具验证，不等待记忆或任务产品；领域票负责接入后回读 |
| [C3.04](../2026-12-27-standalone-long-term-memory-plugin/tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md) 归档与恢复服务 | C4.05 | 可登记记忆处理器和完成订阅，C3 形成不等待 Tasks 上线 |
| [C4.03](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/03-omni-ingress-and-multica-inbox-engine.md) 动作与收件，[C5.07](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/07-android-sessions.md) 手机会话及回执 | C5.08 | 当前事件、意图与已处理状态可核对，再联验手机答复和撤销 |
| [C5.01](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md) 双向样本 | C5.02、05 → 06 | 协议样本可独立消费；真实宿主联调另等 03，既有桌面和 Web 不新增远端启动器 |

## 谁来整合

Lead 维护同一候选差异和共享文件队列，按[计划](plan.md)逐项接入。全机限额按[根指令](../../../../../AGENTS.md)和[现场方法](../../context/environment.md)复测，最多 4 个检出、7 个存活会话、1 项验证或重任务。2026-12-29 开始时核到 2 个检出。本轮未增派会话或检出，后续以现场复测为准。资源排队不算业务依赖。运行原件放 `temp/skills-hub/dev/<change-id>/`。

组合验收只选[规格](spec.md)中被改动影响的场景；记录候选 SHA 或工作区差异、平台、命令、实跑用例、成功失败数、首次失败与修正、跳过、未运行和仍在执行的项目。复用已核实的同版本证据。各成员报告留在原处。

## 后续实施时可用的目标文本

> 获得实施授权后，按本目录 plan.md 和六个成员原票，在当前工作区完成 43 张票的本地实施与定向验证。先核对分支差异和对应界面确认范围。从真实依赖已满足的票推进，整合时仅验证受影响的组合场景。改哪里测哪里，只验当前环境，其他环境默认放行并标注未实测。远控只新增 Android 客户端，提交物为源码与定向 JVM 单测结果。不要推送、开 PR、触发 Actions 或发布。
