# Task 03：nx03 — 前置依赖、DAG 并发校验、可做清单与有效截止计算

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25v`（`codex-nx-core`）
- **派发单**：`task03.md`（承接 `task02.md` / `fa856d60`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report03.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/03-task-dependencies.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/03-task-dependencies.md`

## 必读权威资料与上游复刻源码
1. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（重点 S3、S5 共用资格、S7 `tasks.list`/`tasks.dependencies.*`）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/reuse.md`、`tasks/03-task-dependencies.md`
3. `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（重点 B7 新增不变量 T2）
4. 上游 NextTodo 固定源码（`/home/wta/projects/huhu/temp/sources/nexttodo`，commit `6d9f9316`）：
   - `apps/web/src/domain/board.ts`（特别是 `#L247-L340` 可做/有效截止/解锁数，`#L492-L560` 文件夹拓扑排序）
   - `apps/web/src/domain/graph.ts`（场景构建、传递约简、环检测）
   - `apps/web/src/domain/rail.ts`（列表轨道布局）
   - `apps/web/src/domain/dates.ts`（日界和 7 天内含端点分组）
   - `crates/core/src/dag.rs`（DAG 防环与环路径输出）
   - `fixtures/board.json`（双端共用测试样例，用于单测对照！）

## 目标与要求
实现 **nx03：连起前置和后续，得到可做清单**，交付 Tasks 依赖图、并发防环与首页/外部/自动化三处共用的可做读模型：

1. **Schema 3 补齐依赖与可做时刻字段**（`packages/contracts/src/kinds/task.ts`、`packages/contracts/src/dto/task.ts` 等）：
   - `prerequisiteIds: string[]`（默认 `[]`，只存直接前置的稳定任务 ID，去重，严禁把正文双链 `[[...]]` 当作依赖）。
   - `startAt: string | null`（ISO 8601 带偏移/UTC instant 或 `null`，表示任务的最早可做时刻；与 Agent 的 `availableAt` 独立保存）。
   - 调整 `TaskCategorySchema` 为 `z.enum(["all", "next", "today", "completed"])`：彻底删除退役的 `tomorrow`、`week`、`ended` 及其在全仓（CLI、UI、Automations、Agent Guide、示例与测试）中的旧枚举与文案（未发布阶段不做兼容！）。
   - 在 `TaskDto` 中提供清晰派生字段（全部实时由全图推导，不落盘）：
     - `dependentIds: string[]`（直接反向后续 ID）
     - `readiness: "ready" | "waiting" | "completed" | "broken"`（或等价明确字段，标明是否可做、等待前置/等待 `startAt`、已完成、或缺失/损坏/成环前置）
     - `waitingReasons: string[]` / `dependencyProblems: string[]`（含悬空前置 ID、循环等，明确暴露修复原因，绝不把异常当空前置集！）
     - `effectiveDue: string | null` 与 `effectiveDueSourceId: string | null`（自身截止相等时优先自身，多个后续同日取稳定 ID 升序）
     - `unlocksCount: number`（仅数完成此项后**立刻会可做**的直接后续，遇尚有其他未完成前置或 `startAt` 未到则不计）
     - `chainProgress: { depth: number; total: number; ratio: number } | null`（最长前置深度 / (深度 + 最长后续高度 − 1)，两端均计自己）
     - `reachableDependents` 摘要或独立读口供首页行尾展开（去重，标注「完成后可做」「另需…」或时间原因）
   - 保持 `graphVersion: string`（图级版本，每次边变更或影响图结构的任务变更递增/更新）。

2. **共享纯函数算法移植（`plugins/tasks/src/shared/`）**：
   - 从 `temp/sources/nexttodo` 移植并适配到 Huhu TypeScript（无框架依赖，供引擎与 UI 共用）：
     - DAG 校验、环检测与环路径输出（`findCycle` / `wouldCreateCycle`）；
     - 全图推导（`computeTaskBoard` / `computeReadiness` / `computeEffectiveDue` / `computeUnlocks` / `computeChainProgress` / `computeNextGroups`）；
     - 五组归类：`overdue`（`< today`）、`today`（`=== today`）、`week`（`today+1 .. today+7` 含端点）、`later`（`> today+7`）、`none`（无有效截止），全部按工作台全局时区当地日历计算，不把日期串当 UTC 零点；组内排序：`effectiveDue` → 分类树顺序 → 任务本层 `order` → `id`；分类筛选在全图推导之后应用；
     - 文件夹内拓扑排序、轨道布局（`railLayout`）与关系图场景/传递约简（`buildGraphScene`、`transitiveReduction`），供后续 `nx05` 直接调用！

3. **串行化图写与 `tasks.dependencies.*` 能力（`plugins/tasks/src/engine/`）**：
   - 同一 Vault 的所有依赖增删（及创建时指定 `prerequisiteIds`）必须经过 Vault 级串行图锁校验：
     - **不变量 T2**：同一 Vault 并发写入 `A→B` 与 `B→A` 至多一笔成功，任何时刻依赖图无环、无孤儿边；
     - 拒绝自环、跨 Vault/不存在任务、任意长度的环（报错消息或详情中列出涉及的环路径，整次写入不生效）；
     - 重复添加已存在的边、移除已不存在的边均**幂等**（返回当前图版本、不增加重复计数、不产生多余写入）；
     - `expectedGraphVersion` 不匹配时返回 `VERSION_CONFLICT`；
     - 只读 Vault 拒绝写入；
     - 依赖变更（`prerequisiteIds` 或 `startAt` 变化）独立失效准入与查询缓存，但**不递增 `inputRevision`**（保持派发输入身份稳定）。
   - 注册 `tasks.dependencies.add`、`tasks.dependencies.remove`（以及按需 `tasks.dependencies.graph` / `tasks.next` 读口），并在 `tasks.create` 中允许传入 `prerequisiteIds`（创建前整体验证目标存在且合法）和 `startAt`。
   - 更新 `tasks.list`：
     - `category: "next"` 按 S3 全图推导后返回可做项（默认全部分类，带 `folderId`/`includeDescendants` 时在全图推导之后筛选）并附带分组与有效截止排序；
     - `category: "today"` 按任务**自身 `due`**（不含继承截止）；
     - `category: "completed"` 按 `completedAt` 倒序；
     - `category: "all"` 返回全部。
   - 更新 `tasks.setStatus`：
     - 在版本校验后、持久化前检查等待项：若任务处于等待中（未完成前置或 `startAt` 未到）且未显式传 `confirmEarlyCompletion: true`，拒绝并给出可读等待原因；传 `confirmEarlyCompletion: true` 时仅完成被选项；对已达目标状态的重交保持幂等。
   - 向 Automations 与 `nx07` 提供共用可做资格判定函数与权威快照读口（替换或增强 `scan.ts` 中对前置、`startAt`、损坏/悬空前置的过滤：缺失/损坏/循环前置或未完成前置或 `startAt` 未到一律关闭准入并给出跳过原因！）。

4. **测试与 E2E spec**：
   - 新增专门的算法对拍单测（直接读取或内嵌 `temp/sources/nexttodo/fixtures/board.json` 适用子集，核对可做、有效截止、解锁数、菱形、跨夹、多层链、已完成中间点、未来 `startAt`、T-1/T/T+1/T+7/T+8/无截止/跨午夜五组、先全图推导再筛分类）；
   - 在 `plugins/tasks/test/service.test.ts` 与 `persistence-http.test.ts` 中补充：
     - 并发写入 `A→B` 与 `B→A` 至多一笔成功（T2）；
     - 重复加边/删不存在边幂等、自环与 3 节点环拒绝并列出环路径；
     - 悬空/损坏前置暴露问题且关闭扫描准入；
     - 等待项未确认 `setStatus(completed)` 被拒、显式 `confirmEarlyCompletion: true` 成功且不误完成前置；
     - 重开中间节点重新计算未完成后续（已完成后续保持原状）；
     - `tasks.list({ category: "next" })` 与 Automations 扫描预览得出同一结论；
   - 在 `tests/e2e/workflows/task-journey.spec.ts` 中编写/更新场景「前置解锁、有效截止与循环拒绝」（**只写不跑 E2E**）。

## 硬性约束
- 仅写业务代码、单测和上述 E2E spec，不修改 `.agents/dev/changes/` 下的验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-tasks` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report03.md`，包含：
1. 任务身份核对（共享根、`t25v`、`task03.md`、工作目录、分支与最终 commit SHA）
2. 执行状态
3. 依赖契约、`tasks.dependencies.*`、`tasks.list` 新 category、共享纯函数（`railLayout`/`buildGraphScene`/`computeTaskBoard` 等）的精确导出与上游 fixture 对照结果
4. 已运行的定向单测清单与单包 typecheck 结果
5. 未运行的验证项清单（含 E2E spec 与用例名）
6. 供 `nx04–09` 直接复用的入口清单
