# 从 43 张票到同一候选版本

[总编排与授权边界](program.md) · [组合场景](spec.md) · [分支基线](baseline.md) · [原型](prototype-review.md)

本轮未实施。直接依赖表示需要实物或契约的先后关系，层次只说明最早可接入的位置。某票拿到输入即可开始，不等同层所有成员。界面须确认对应场景。票据正文保留在成员目录，不在总目录重复建票。

## 依赖顺序

共 43 张票、50 条直接依赖，按最早可接入时点分为 8 层。第一层 15 张没有前置产品票，仍要分别核对界面确认、同文件写入和本机资源。本次没有启动实施。

最长的一条路径为 C1.01 → C1.02 → C1.03 → C1.05 → C4.02 → C4.03 → C4.04 → C4.05。它决定任务派发和整合的技术顺序。C5 可先准备协议、宿主与 Android 配对，手机会话在 C1.05/06 后接入，待处理另等 C4.03。层数不代表工期。

**1**　[C0.01](../2026-12-25-issue-2026-12-23-fixes/tasks/01-multiline-tabs-header.md) · [C0.02](../2026-12-25-issue-2026-12-23-fixes/tasks/02-settings-host-access.md) · [C0.04](../2026-12-25-issue-2026-12-23-fixes/tasks/04-mail-credential-save-fix.md) · [C0.05](../2026-12-25-issue-2026-12-23-fixes/tasks/05-notes-properties-and-default-status.md) · [C0.06](../2026-12-25-issue-2026-12-23-fixes/tasks/06-ledger-trend-visualization.md) · [C0.07](../2026-12-25-issue-2026-12-23-fixes/tasks/07-notes-attachments-and-ai-copy.md) · [C0.08](../2026-12-25-issue-2026-12-23-fixes/tasks/08-homecli-terminal-jitter-fix.md) · [C0.09](../2026-12-25-issue-2026-12-23-fixes/tasks/09-ledger-bill-import-enhancement.md) · [C0.10](../2026-12-25-issue-2026-12-23-fixes/tasks/10-ssh-sidebar-ui-redesign.md) · [C1.01](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md) · [C2.01](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/01-dual-registry-separation-and-agent-access-policy.md) · [C2.04](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md) · [C3.01](../2026-12-27-standalone-long-term-memory-plugin/tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md) · [C4.01](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md) · [C5.01](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md)

**2**　[C0.11](../2026-12-25-issue-2026-12-23-fixes/tasks/11-unified-secondary-nav-collapse.md) · [C1.02](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) · [C1.04](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/04-unified-ai-execution-service-contract.md) · [C1.06](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md) · [C2.02](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/02-agent-surface-package-and-core-tools.md) · [C3.02](../2026-12-27-standalone-long-term-memory-plugin/tasks/02-memory-plugin-layered-storage-and-vectorless-search.md) · [C5.02](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/02-stateless-relay-server-cf-and-node.md) · [C5.05](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/05-android-pairing.md)

**3**　[C1.03](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) · [C2.03](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md) · [C3.03](../2026-12-27-standalone-long-term-memory-plugin/tasks/03-alma-formation-pipeline-via-homecli-ai.md) · [C5.03](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/03-device-authorization-and-remote-ingress.md) · [C5.06](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/06-android-tunnel-state.md)

**4**　[C0.03](../2026-12-25-issue-2026-12-23-fixes/tasks/03-mcp-management-ui.md) · [C1.05](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) · [C3.04](../2026-12-27-standalone-long-term-memory-plugin/tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md) · [C5.04](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/04-desktop-pairing-and-diagnostics.md) · [C5.09](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/09-direct-routing.md)

**5**　[C1.07](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/07-mode-launch-and-skill-selection.md) · [C1.08](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/08-agent-board-and-inspection.md) · [C2.05](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md) · [C4.02](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/02-four-dim-homecli-dispatch-and-unified-respond.md) · [C5.07](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/07-android-sessions.md)

**6**　[C3.05](../2026-12-27-standalone-long-term-memory-plugin/tasks/05-cli-harness-interface-agent-surface-and-memory-ui.md) · [C4.03](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/03-omni-ingress-and-multica-inbox-engine.md)

**7**　[C4.04](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/04-omni-console-ui-target-picker-and-board.md) · [C5.08](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/08-android-needs-me.md)

**8**　[C4.05](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/05-workbench-deeplink-badges-channels-and-cli-surface.md)

**本轮新增三票的分工**。C1.06 在第二层用快照与已知文件样本验证进度。C1.07 和 C1.08 在第五层分别验证启动与工作台，不互等。CLI 和手机消费 C1.05/06，两者不等桌面图。C4.05 取得 C1.07 的受控选择后补入人工模式入口。[G7、G8](spec.md#协作联验)用同一组身份完成真实关联验收。

## 逐票索引

| 实施票与文件边界 | 直接输入 | 定向验收 |
| --- | --- | --- |
| [C0.01 多行文档标签与同排工具](../2026-12-25-issue-2026-12-23-fixes/tasks/01-multiline-tabs-header.md) | 无 | `app-shell-motion.test.tsx` |
| [C0.02 网页监听和连接地址](../2026-12-25-issue-2026-12-23-fixes/tasks/02-settings-host-access.md) | 无 | `public-host.test.ts` |
| [C0.03 SSH 授权与外部来源界面](../2026-12-25-issue-2026-12-23-fixes/tasks/03-mcp-management-ui.md) | C2.03 | `ssh-host-grants-readback.test.tsx` |
| [C0.04 保存邮箱并重开核对](../2026-12-25-issue-2026-12-23-fixes/tasks/04-mail-credential-save-fix.md) | 无 | `accounts-engine.test.ts` |
| [C0.05 新笔记默认属性与编辑器表单](../2026-12-25-issue-2026-12-23-fixes/tasks/05-notes-properties-and-default-status.md) | 无 | `service.test.ts` |
| [C0.06 半年趋势与下钻](../2026-12-25-issue-2026-12-23-fixes/tasks/06-ledger-trend-visualization.md) | 无 | `report-charts.test.ts` |
| [C0.07 附件、引用与复制](../2026-12-25-issue-2026-12-23-fixes/tasks/07-notes-attachments-and-ai-copy.md) | 无 | `service.test.ts` |
| [C0.08 终端绘制与尺寸稳定](../2026-12-25-issue-2026-12-23-fixes/tasks/08-homecli-terminal-jitter-fix.md) | 无 | `terminal-view.test.tsx` |
| [C0.09 账单识别、预览和导入](../2026-12-25-issue-2026-12-23-fixes/tasks/09-ledger-bill-import-enhancement.md) | 无 | `import-engine.test.ts` |
| [C0.10 SSH 目录和连接操作](../2026-12-25-issue-2026-12-23-fixes/tasks/10-ssh-sidebar-ui-redesign.md) | 无 | `host-sidebar.test.tsx` |
| [C0.11 统一侧栏收放](../2026-12-25-issue-2026-12-23-fixes/tasks/11-unified-secondary-nav-collapse.md) | C0.01、C0.10 | `app-shell-motion.test.tsx` |
| [C1.01 协议帧与拓扑快照](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md) | 无 | `frames.test.ts` |
| [C1.02 历史、状态、投递与尺寸](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md) | C1.01 | `history-catalog.test.ts` |
| [C1.03 休眠与进程恢复](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md) | C1.02 | `workspace-lifecycle.test.ts` |
| [C1.04 有界单轮 AI 执行](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/04-unified-ai-execution-service-contract.md) | C1.01 | `ai-service.test.ts`（拟增） |
| [C1.05 多机派发与多仓工作区](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) | C1.03 | `hc-machines.test.ts` |
| [C1.06 共享主题和进度](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md) | C1.01 | `collaboration-topic.test.ts`（拟增） |
| [C1.07 模式选择与启动](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/07-mode-launch-and-skill-selection.md) | C1.05、C1.06 | `mode-launch.test.ts`（拟增） |
| [C1.08 工作区看板与控制](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/08-agent-board-and-inspection.md) | C1.05、C1.06、C0.11 | `agent-board.test.tsx`（拟增） |
| [C2.01 工作台与 Agent 注册表](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/01-dual-registry-separation-and-agent-access-policy.md) | 无 | `kernel-exposure.test.ts` |
| [C2.02 门面、预算与预设](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/02-agent-surface-package-and-core-tools.md) | C2.01 | `schema-budget.test.ts`（拟增） |
| [C2.03 渐进发现与外部 MCP](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md) | C2.02 | `task-mcp.test.ts` |
| [C2.04 按主题读取技能](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md) | 无 | `bundled-skills.test.ts` |
| [C2.05 CLI、AI 网关与服务管理](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md) | C2.03、C2.04、C0.03、C1.05、C1.06 | `cli.test.ts` |
| [C3.01 剥离旧知识实现](../2026-12-27-standalone-long-term-memory-plugin/tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md) | 无 | `service.test.ts` |
| [C3.02 记忆真相与检索](../2026-12-27-standalone-long-term-memory-plugin/tasks/02-memory-plugin-layered-storage-and-vectorless-search.md) | C3.01 | `search-engine.test.ts`（拟增） |
| [C3.03 采集与去重](../2026-12-27-standalone-long-term-memory-plugin/tasks/03-alma-formation-pipeline-via-homecli-ai.md) | C3.02、C1.02、C1.04 | `formation.test.ts`（拟增） |
| [C3.04 睡眠、Wiki 和撤销](../2026-12-27-standalone-long-term-memory-plugin/tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md) | C3.03 | `sleep.test.ts`（拟增） |
| [C3.05 独立记忆页面、CLI 与 MCP](../2026-12-27-standalone-long-term-memory-plugin/tasks/05-cli-harness-interface-agent-surface-and-memory-ui.md) | C3.04、C2.05 | `memory-module.test.tsx`（拟增） |
| [C4.01 任务文件、依赖与派生缓存](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md) | 无 | `task-files.test.ts`（拟增） |
| [C4.02 派发、追问与对账](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/02-four-dim-homecli-dispatch-and-unified-respond.md) | C4.01、C1.05 | `run-coordinator.test.ts`（拟增） |
| [C4.03 双向动作与收件结清](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/03-omni-ingress-and-multica-inbox-engine.md) | C4.02 | `inbox-engine.test.ts`（拟增） |
| [C4.04 收件台、控制台与看板](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/04-omni-console-ui-target-picker-and-board.md) | C4.03、C0.11 | `inbox-workbench.test.tsx`（拟增） |
| [C4.05 插件接入、通知深链与对外工具](../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/05-workbench-deeplink-badges-channels-and-cli-surface.md) | C4.04、C2.05、C3.04、C1.07 | `tasks-cli.test.ts`（拟增） |
| [C5.01 跨语言握手、帧、流控与样本](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md) | 无 | [R1/2](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.02 Node 与 Workers 中继](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/02-stateless-relay-server-cf-and-node.md) | C5.01 | [R2](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.03 设备授权、受限入口与连接生命周期](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/03-device-authorization-and-remote-ingress.md) | C5.02、C2.01 | [R1/3](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.04 桌面常驻、配对管理与健康诊断](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/04-desktop-pairing-and-diagnostics.md) | C5.03 | [R1/3](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.05 Android 工程、扫码与按库配对](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/05-android-pairing.md) | C5.01 | [R1/4](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.06 Android 隧道、前后台恢复与状态合并](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/06-android-tunnel-state.md) | C5.05、C5.02 | [R2/4](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.07 Android 主机与 HomeCLI 会话控制](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/07-android-sessions.md) | C5.06、C1.05、C1.06 | [R4](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.08 Android 待处理、答复与交付确认](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/08-android-needs-me.md) | C5.07、C4.03 | [R4](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |
| [C5.09 局域网、Mesh 与 WebRTC 选路](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/tasks/09-direct-routing.md) | C5.03、C5.06 | [R2](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) |

## 共享文件和整合顺序

| 同一处写入 | 归属和冲突处理 |
| --- | --- |
| `packages/contracts/src/index.ts`、`builtin-plugin-meta.ts`、内置引擎及 UI 注册表 | Lead 按成员就绪顺序合并同一处导出。C1 服务 → C2 更名及策略 → C3 新插件 → C4 可选依赖 → C5 设备，先就绪的独立项可先写。包清单、锁文件、描述符和实际装配同时核对 |
| `packages/kernel/src/mcp.ts`、CLI、手册、技能索引 | C3.01 移除旧知识业务，C2.01–03 换目录，C2.04 换技能入口，C2.05 集成授权与命令；C3.05、C4.05 只注册自身能力，C5 本地配对命令不入 Agent 面。重叠删除由同一人处理 |
| `plugins/notes/src/engine/service.ts`、`plugins/ledger/src/ui/ledger.css` | 05 先于 07 合入，06 先于 09 合入；解析器可以独立准备。C3 清旧不重写普通模板、附件或档案 |
| `AppShell.tsx`、`ModuleSidebar.tsx`、`module-navigation.css`、各模块导航和设置 | C0.01 → 11。SSH 树由 10 先交付。C4 将侧栏插槽接到最终组件；C5 设置与 C0 网页地址共存，独立状态 |
| `plugins/homecli/src/engine/index.ts`、`plugins/automations/src/engine/workbench-plans.ts` | C1.04 接单轮，05 接既有定时提示词会话并回归 `workbench-plans.test.ts`。C3 调度记忆、C4 提醒使用相同调度契约。C0.08 不写 Herdr 协议，C5 不写派发引擎 |
| Tasks 文件、时间线、渠道及 CLI | C4.01–05 在本地一次切换，不暴露中间不可运行状态。[现有 65 项与渠道切换](../2026-12-27-tasks-omni-inbox-issue-console-refactor/capabilities.md)逐项交接。C4 拥有任务和操作回执，来源插件拥有业务动作，C5 只消费已授权结果 |
| `homecli.herdr`、模式指南、工作区导航和图 | C1.01 拥有终端身份，06 拥有主题投影。05 与 06 合入服务时对齐导出和授权样本。07 维护模式正文，C2.04 只维护离线说明。08 复用 C0.11 插槽，C4 保留自己的任务图和五列看板。C2、C5 均不另写投影 |
| `apps/android` 与双向样本 | C5.01 独占样本，05 建应用，06 接传输，07/08 按会话与任务拆开，09 补路由。03/04 独占宿主和管理页面。应用、网络与凭据代码不写入原型 |

同一模块内被替代的定义、实现、调用、测试与说明同批切换。涉及旧 UI 或协议的中间状态仅供本地整合，禁止发布兼容入口。每次换入新差异核对受影响的消费者，按[验证与交付约定](program.md)执行，不追加全量终验。
