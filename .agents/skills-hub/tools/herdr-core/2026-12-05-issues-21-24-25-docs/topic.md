# Issues #21、#24、#25 需求与文档完备化（非代码实施）

由 Lead 填写。交接时更新负责人、连接上下文和接续依据。

## 目标与验收

- 目标 — 获取 GitHub Issue #21、#24、#25 原文并留存至新建 Change 的 `source/`，按 `dev-workflow`、`dev-intake`、`dev-architecture`、`dev-spec`、`dev-plan`、`dev-program`、`dev-review`、`dev-huhu-mode` 与项目团队分工（`.agents/dev/context/team/huhu-development.md`），撰写三个独立 Change（`2026-12-05-issue-25-plugin-default-enabled`、`2026-12-05-issue-24-automations-refactor`、`2026-12-05-issue-21-web-h5-unified-host`）与一个批次编排 Change（`2026-12-05-program-issues-21-24-25`）的完整开发文档，**不进行任何代码实施**。
- 验收 —
  1. 三个 Change 均具备 `source/`（原文快照 + JSON + README）、`brief.md`、`research.md`、`reuse.md`、`decisions.md`、`design.md`、`spec.md`、`plan.md` 与 `tasks/*.md`（不预建 `evidences/` 占位报告或 `evidence.md`）。
  2. 批次 Change 具备 `program.md` 与独立审查者（Codex `gpt-6.2-sol` high）出具的 `review.md`，且所有阻塞缺陷均已修订并复核。
  3. 全部代码路径与符号按当前 `main` HEAD 核实；#21 的 `ab05a941..HEAD` 漂移完整对账；#25/#24/#21 跨 Change 接口与写入边界一致；严格遵守 `AGENTS.md`（未发布阶段不做兼容、复用优先、资源与测试边界）。
  4. 所有本地 Markdown 链接与锚点可解析，DAG 无环，通过仓库结构校验，生产代码文件零改动，所有临时 worker 已回收。
- 约束 —
  - **严禁代码实施**：只写 `.agents/dev/changes/2026-12-05-*` 与本协作目录文件，不修改任何源码、样式、测试、配置、依赖或运行构建/全量测试。
  - **资源上限**：本机最多 7 个存活 Agent CLI 会话（含 Lead 与已有其他 Huhu 会话）、最多 4 个 worktree（本任务 0 额外 worktree）、启动前 `MemAvailable` ≥ 12 GiB、磁盘空闲 ≥ 40 GiB。本任务每波最多并行 3 个 worker，验收后立即回收再开下一波。
  - **团队模型分工**：沿用 `.agents/dev/context/team/huhu-development.md`：
    - 调查与源码/上游核对：`claude-haiku-5-5`（`--effort high`）
    - 架构方案、决策、正式规格与切片规划：`claude-opus-5-5`（`--effort high`）
    - 独立双轴文档与规格审查：Codex `gpt-6.2-sol`（`-c model_reasoning_effort=high`）

## 共享位置与负责人

- 原 Lead 为 Antigravity 的 `t2c8`。Round 2 后由当前 Codex 主会话在同一检出接续，作为 Core 外部 Lead 从本主题收取报告。
- Core 连接 — 本机默认 Herdr Core（`hc 0.1.22`，主机 `wta-ubuntu`）
- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `/home/wta/projects/huhu`；对应四个活跃 Change：
  - `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled`
  - `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor`
  - `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host`
  - `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-program-issues-21-24-25`
- 各终端与 Lead 使用同一绝对路径，身份见清单当前行及相应 task/report。前两轮结果已由原 Lead 地址收取，本轮由现任 Lead 直接读取终稿。

## 决定与交接

### 波次安排

1. **Wave 1（调查与需求整理）**：3 个并行 `claude-haiku-5-5`（high）worker 分别对 #25、#24、#21 核对当前代码基线、上游 `temp/sources` 与复用依据，产出 `research.md`、`reuse.md`、`brief.md`。验收后回收 Wave 1 worker。
2. **跨 Change 契约对齐（Lead）**：汇总 Wave 1 发现，在本节锁定 #25 / #24 / #21 之间的跨 Change 接口、文件写入边界与 `AGENTS.md` 规则口径，写入 Wave 2 派发单。
3. **Wave 2（架构设计、决策、正式规格与实施计划）**：3 个并行 `claude-opus-5-5`（high）worker 分别按 `dev-architecture`、`dev-spec`、`dev-plan` 撰写 `decisions.md`、`design.md`、`spec.md`、`plan.md` 与 `tasks/*.md`。验收后回收 Wave 2 worker。
4. **Wave 3（批次编排与独立审查）**：Lead 撰写 `program.md`，派发独立 Codex `gpt-6.2-sol`（high）审查者按 `dev-review` + `plan-review` 对全部 4 个 Change 执行只读双轴审查并交付审查发现；Lead 落实修订、执行结构与链接校验并回收审查 worker。

### 额度兜底与 Wave 2 交接记录（2026-12-05 12:41 +08:00）

- 2026-12-05 12:40 +08:00，Claude Pro 周额度耗尽（提示 12 月 8 日 19:00 重置），Wave 2 三个 `claude-opus-5-5`（high）worker（`t2cg`、`t2ch`、`t2cj`）在 turn 2 进入限额阻塞，均已标记 `blocked` 并停止回收。
- 已有完整落盘产物（严禁丢弃重做，由接任者核对并沿用）：
  - `#25`：`.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/decisions.md`（23.9 KB）、`design.md`（17.7 KB）
  - `#24`：`.agents/dev/changes/2026-12-05-issue-24-automations-refactor/decisions.md`（34.8 KB）
  - `#21`：`.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/decisions.md`（36.6 KB）
- 依据 `.agents/dev/context/team/huhu-development.md`「额度兜底」，切换至 `.agents/dev/context/team/huhu-development-gpt.md`：Lead 继续留任 Antigravity（`t2c8`），Wave 2 接续由 3 个 Codex `gpt-6.2-astra`（`-c model_reasoning_effort=max`）执行，Wave 3 独立审查由 Codex `gpt-6.2-sol` 执行（并在 `review.md` 中诚实注明全 GPT 兜底下的同家族独立性限制）。

### Lead 锁定的跨 Change 契约（Wave 1 收敛结果，基线 `main@b391f0a6`）

所有 Wave 2 文档必须严格遵守以下八项跨 Change 统一约定：

1. **推荐整合与交付顺序：`#25` → `#24` → `#21`**（独立契约与不冲突模块可在批次计划中说明并行条件）。
2. **严格遵守 `AGENTS.md`「未发布阶段：不做任何兼容」**：
   - `#25`：Issue #25「旧 Vault 的确定性处理」与 `AGENTS.md` 直接冲突。当前批次唯一可执行规格严格遵循 `AGENTS.md`（直接替换为版本化显式 `userOverride` 偏好格式，不写旧格式迁移器、回退读取器或过渡分支，且绝不删除用户 Vault 业务文件或外部扩展包）；仅在 `decisions.md`、`spec.md`、`program.md` 如实注明仓库已存在 `v0.0.1–v0.0.3` 标签及内部升级说明，若未来另行决定变更项目兼容政策须单开新 Change。
   - `#24`：同批删除全部 11 处旧格式读取器与兼容分支（`PeriodicPlanSource.defaults?/legacy?`、`store.imported`、`importSources`、`readLegacyOccurrence`、`envRefs`、`hasLegacyTerminalEnvironment`、`mail readLegacy`、`versioning legacy`、`default-task-scan` tombstone），同时更新 `plugins/notes/src/engine/wiki/capabilities.ts:89-95` 改用 `ensureBuiltin`；绝不删除业务数据。
   - `#21`：同批替换 `WebInvitations`（`#invite=` 及旧临时邀请 CRUD/UI/测试）、为 `GatewayTokens` 增加必填 `purpose: "web" | "tool"` 且不写旧默认用途读取器、将 `apps/desktop/src/web` 迁为 `packages/workbench-app` + `apps/web` 并删除旧入口。
3. **11 个内置插件默认启停矩阵（#25 × #24 × #21）**：覆盖 `plugins/*` 全部 10 个插件及内核内联注册的 `mcp`（`apps/engine/src/boot.ts:351`、`packages/kernel/src/mcp-sources/index.ts:127`）。推荐基线：`tasks`、`notes`、`automations` 声明 `defaultEnabled: true`；其余 8 个（`inbox`、`ledger`、`mail`、`safe`、`homecli`、`ssh`、`versioning`、`mcp`）省略或 `false`，并在 `decisions.md` 标为待用户实施前确认项，不设“内置全开”兜底。
4. **插件生命周期 × Automations 可用性词表（#25 × #24）**：统一使用 `plugin-disabled`；`plugins.list` 投影统一输出 `desiredEnabled`、`selectionSource`（`default` / `user`）、`runtimeState`、`reasonCode`（8 项共享静态诊断码：`plugin-disabled`、`missing-dependency`、`dependency-disabled`、`untrusted`、`hash-mismatch`、`read-only`、`activation-failed`、`invalid-manifest`；#25 另在停止路径区分 `cleanup-unconfirmed`、启动期区分 `awaiting-activation`，#24 调度与界面统一使用 `blocked / plugin-disabled`）。停用时先由 Dispatcher 拒新调用再 `dispose` 作用域；已存在计划保留并标 `blocked / plugin-disabled`，重新启用后经 `ensureBuiltin` 幂等恢复且不覆盖用户参数。此外修复 `ExposureStore` 原子写与 `readOnly` 保护（Lead 已核实 `dispatcher.ts` 只读检查仅覆盖持久 ledger，未拦截 `plugins.setEnabled`）。
5. **稳定 Web 操作主体与多 MCP 注册表（#21 × #24）**：由共享规范化函数生成稳定持久操作归属 `[vaultInstance, "web", webKeyId]`（临时资源仍用 `web:<sessionId>`）；`#24` 的 `TaskScanOccurrences` 与新 `PlanService` / `Occurrence` 意图摘要直接复用该稳定主体规则；`#21` 在 `boot.ts` 汇总私有与公开存活 MCP registry 供 `taskScanPrincipalCurrent` 查询，关闭公开监听时准确注销。
6. **共享入口装配与 T3 设计系统复用（#25 × #24 × #21）**：
   - `apps/engine/src/boot.ts` 统一 7 阶段启动顺序：① Vault/偏好读取 → ② 插件与服务注册 → ③ `#25` 内置插件期望激活 → ④ `#24` 内置插件动作注册与 `ensureBuiltin` → ⑤ 私有回环监听 → ⑥ `#25` 外部插件期望激活及 `#24` 已授权外部插件动作注册 → ⑦ `#21` 公开 Host 监听与 `McpRegistries` 汇总。
   - Lead 已核实 `apps/desktop/src/web/main.tsx` 直接渲染 `WorkbenchApp`（复用 `PluginFilter`）；`#25` 修复 `packages/workbench/src/contributions.ts` 首屏 `enabled === null` 隐藏插件贡献即可同步覆盖桌面与 Web；`#21` 抽出 `packages/workbench-app` 时迁移 `PluginFilter`、`WorkbenchApp` 与 `appearance.bindVault`（`contributions.ts` 留在 `packages/workbench`）。
   - 所有 UI 变更沿用 Issue #22 T3 设计系统（`SlideDrawer`、`<820px` 断点、`data-control-toolbar`、`appearance.density` 三档密度、`DataTable`、CSS `@layer` 顺序），实施前端前须执行 `zh-modern-web-guidance`。
7. **交互原型前置门禁（`dev-prototype`）**：本次仅写文档、不实施代码。三个 Change 涉及新可见布局与交互的 UI 票（#25 插件中心意图开关/状态原因/依赖启用确认；#24 统一自动化中心/动态参数表单/锁定展示/Tasks 与 Mail 投影；#21 Web Key 登录页/Host 与 Key 设置/H5 模块与终端控制条）须在 `plan.md` 与对应 UI 票中明确标为「须先完成 `dev-prototype` 交互原型并获用户针对固定指纹版本确认后方可实施」，非 UI 后端/契约票不受阻塞。
8. **上游源码核验诚实边界**：`deepseek-harness@841f76d3` 已在本地核验；`magpie@a8371c0b`、`orca@272f5641`、`t3code@6a00740f`、`Cronicle@58594f35`、`Kestra@61fba498` 未在本地对应提交核验，所有文档必须如实注明“依据 Issue 固定 URL 引用，复制源码前需拉取对应提交核对”。同时澄清 `#21 research.md §4` 提及的 `packages/boot/plugin-manager/...`、`apps/web/tests/preview-boot.e2e.ts`、`apps/web/src/components/chat/ThreadAutomationsPanel.tsx` 分属 DeepSeek Harness（前两项）和 T3 Code（最后一项）。Huhu 的 `apps/web` 为 #21 拟建目录。

## 接续后的文档核验

- 第二轮四个阻塞项和一处来源勘误按仓库现状修订，候选文件清单及指纹见[第三轮派发单](t2cq/task01.md)。本轮使用无父终端的独立 Sol High 审查者，外部 Lead 从文件收取结果。
- Lead 将三个 Markdown 原文段分别与原始 JSON 的 `body` 比对，三份逐字相同，各有 0 条评论。#21 的 43 个验收编号在原文、规格及计划逐项对应。#24 含 8 项验收、24 项消费者和 11 项旧入口清理。#25 规格含 P01–P42。
- 第三轮候选按每张票的直接依赖和成员计划索引核对总图，共 26 个节点、36 条成员内依赖、10 条跨成员交接，拓扑排序覆盖全部票。首批为 #25 01、#25 05、#24 01 和 #21 01。三个成员的 `dev-verify/scripts/check-evidence.mjs` 各退出 0，均为 0 份实施报告。仓库级检查退出 0，涵盖已跟踪的 23 项变更与 529 对记录。
- 在同机临时目录以普通用户和 Node 自带 SQLite 3.53.4 核对 B03 的存储约束。目录 0555、文件 0444。干净关闭后只有主文件的 DELETE 库可只读查到 360 行。原文件缺失返回 SQLITE_CANTOPEN。热回滚日志返回 SQLITE_READONLY_ROLLBACK。无伴随文件的 WAL 主库返回 SQLITE_READONLY_CANTINIT。四次只读查询前后文件列表和内容哈希相同。恢复写权限后由 SQLite 回滚，360 行原始值均保留。此观察覆盖数据库驱动。应用层错误呈现、调度与数据包的实际联验在成员票中安排。

### 最终交付

第四轮固定候选共有 57 件，三个成员各含原始快照、简报、调研、复用台账、设计、决定、规格、计划与实施票。Lead 复算 26 个节点、36 条成员内依赖及 11 条跨成员交接，47 条边逐一与消费票“直接依赖”吻合，拓扑无环。四张首波票保持独立，#21 10 汇合三项 Change 的最终候选。首轮七项阻塞与五项建议全部关闭。[批次计划](../../../dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/program.md) · [独立结论](../../../dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/review.md#结论) · [最终回执](t2cq/report02.md)

Lead 使用仓库现有的 remark-parse / remark-gfm 复查四个 Change 及本主题，共 56 份 Markdown、1055 处本地引用（其中 377 处带锚点）。连同全部派发单与回执，合计 79 份、1072 处本地引用、382 处带锚点，断链及无效锚点均为 0。工作区仅有本批次五个新文档目录，已跟踪文件和暂存区差异均为空。审查终端已回收，主检出为唯一工作树，本次没有残留的测试、浏览器或开发服务进程。产品单测、E2E、构建、打包和真机验收留在后续实施阶段。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-05-issues-21-24-25-docs/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
