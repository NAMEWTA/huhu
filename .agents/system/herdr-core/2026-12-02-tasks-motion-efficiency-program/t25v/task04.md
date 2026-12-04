# Task 04：nx07（派发准入与发送前复核）+ nx06 后端能力（分类复制、跨边删除恢复与批量写）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25v`（`codex-nx-core`）
- **派发单**：`task04.md`（承接 `task03.md` / `e0602f56`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report04.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- **关联业务票**：
  - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/07-dispatch-admission.md`
  - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/06-folders-and-batch.md`（后端/契约/存储/恢复部分；UI 交互将由后续前端票对接）

## 必读权威资料与上游复刻源码
1. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（重点 S2 复制/删除、S4 批量、S5 派发与准入点、S7 并发/恢复日志）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/06-folders-and-batch.md`、`07-dispatch-admission.md`
3. `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（重点 B7 新增不变量 T3）
4. 上游 NextTodo 固定源码（`/home/wta/projects/huhu/temp/sources/nexttodo`，commit `6d9f9316`）：
   - `apps/web/src/domain/copy.ts`（`copyFolder` 子树复制与重名「副本」「副本 2」逻辑）

## 目标与要求

### 一、nx07：等前置完成后再派发给 Agent（S5 + T3）
1. **三道准入点与发送前最终复核（不变量 T3）**：
   - 扫描预览（`plugins/automations/src/engine/scan.ts`）、发生冻结（`task-scan-occurrences.ts`）、人工/CLI 首次派发及**真正向执行器发出第一份输入前**（`plugins/tasks/src/engine/dispatch.ts`），都必须重新读取同一 Vault 的权威任务图快照并校验：
     - `status === "open"`、全部直接前置均为 `completed`、无损坏/悬空/成环前置、`startAt` 为空或已到时、`availableAt` 已到时（桌面已有的显式提前派发**只能覆盖 Agent 的 `availableAt`，严禁越过未完成前置或 `startAt`！**）、有效执行配置、非只读 Vault、当前输入未被提交/未被旧运行或未知送达占用、且不处于未解决的批量/删除恢复冻结状态；
     - 在预览、冻结、首发前任意阶段若前置被重开、边被修改、`startAt` 改到未来、任务被完成/删除或配置失效，必须撤销尚未投递的资格，明确记录跳过理由（如「等待前置」「可做时间未到」「前置关系异常」「任务已完成」「配置失效」），**不产生实际投递**；
2. **互斥占用、同一 `dispatchId` 幂等与重启对账**：
   - 人工派发与自动扫描并发争领同一输入（`taskId + inputRevision + inputHash`）时，串行互斥保证至多一个成功受理与占用；
   - 同一 `dispatchId` 重交返回原回执，绝不二次投递；
   - `pending` / `claimed` / `sending` / `unknown` 均不得冒充「已送达/已派发」，`unknown` 占用任务且禁止猜测失败自动重发，必须沿原请求对账核实；
   - 收到结果、失败或等待回答均不修改任务完成态，且已处理输入不会在下次普通扫描中被重新领取；旧输入仍在运行或未知送达时继续占用任务（新输入显示未派发 + 被旧输入占用），旧运行结束后解除占用；
   - 确认 `tasks.dispatch.summaries` 批量投影返回列表行和详情所需的完整可信摘要（不含每行 N+1 读全历史，对外只返回调用方有权看到的摘要）。

### 二、nx06 后端能力：分类子树复制、跨边删除与批量写入口（S2 + S4 + S7）
1. **`tasks.folders.copy`**（复刻 `temp/sources/nexttodo/apps/web/src/domain/copy.ts`）：
   - 接收源 `folderId`、目标 `parentId`（可省略或显式 `null`）、可选自定义 `name` 与 `expectedTreeVersion`（支持幂等 `intentKey`）；
   - 同父重名时默认自动加 ` 副本`、` 副本 2`、` 副本 3`…（或按原件规则且通过同父重名校验）；
   - 复制整棵子分类树（保留名称、外观 `color`/`icon`、手工顺序）以及树内所有任务（保留标题、正文输入、普通标签 `tags[]`、日期 `due`/`startAt`、手工顺序、`type` 与普通执行模板配置，生成全新任务 ID 和全新文件夹 ID）；
   - 所有复制出的任务状态重置为 `open`（`completedAt: null`、`inputRevision: 1`）；
   - **边重映射**：仅保留「前置和后续都在本次复制子树内」的依赖边并重映射到新 ID；所有跨出子树的外部前置/外部后续**不复制**；
   - **安全隔离**：历史评论、运行记录、派发回执、凭证、动态 MCP 授权（`mcpAuthorization`）与已绑定提醒计划**一律不复制**；Agent 任务复制后保留基础配置但清除任何已授权/绑定状态，若配置欠缺由既有 `dispatchBlockers` 暴露原因；复制本身绝不触发派发；
   - 返回新根文件夹 ID、新树版本及复制统计（文件夹数/任务数）。
2. **`tasks.folders.delete`（及单任务/批量删除跨边清理与系统删除恢复）**：
   - 提供删除前影响预览（或 `dryRun`/独立 `tasks.folders.deletePreview`）：列出将受影响的文件夹数量、任务数量、以及受影响的跨界依赖边数量与明细；
   - 实际删除通过 Vault `OperationLog` + `SystemDeletion`（`packages/vault/src/operations.ts`、`system-deletion.ts`）逐项核对系统回收站结果：
     - 支持 `confirmPermanentToken` 等既有按版本二次确认流程；
     - **严格按已证实被移除的任务集合（`removed`）解除相连的入边和出边**；冲突项或未被删除项保留原 ID、原分类和原有链路；已成功移除的项恢复重试时不重复删；
     - 发生不确定/未完成恢复操作时，在 `TaskDependencies` 与派发准入中标记受影响任务/子树为恢复冻结态（暂停派发资格），恢复或核实解决后再放行；
   - 同时放开单任务删除（当任务存在后续边且通过系统删除真正移除时，在同一 Vault 图锁内清除指向该已移除任务的边，维持 T2 无孤儿边！）。
3. **批量写入口（`tasks.batch.*`）**：
   - 注册受权批量写能力（均带稳定任务 ID 列表、逐项 `expectedVersion`、可选 `expectedGraphVersion` 与持久 `intentKey`，只读 Vault 拒绝，显式声明作用域/风险/可见性）：
     - `tasks.batch.setStatus`（批量完成或重开；若包含等待项且未传 `confirmEarlyCompletion: true`，整组预检拒绝并列出等待项，不产生部分写入）；
     - `tasks.batch.move`（批量移动到目标 `folderId`）；
     - `tasks.batch.chain`（按传入的可见顺序依次串联 `id[0] → id[1] → … → id[k-1]`：在 Vault 图锁内整组预检是否冲突、缺失、或与现有图成环，若任何一条成环或版本不匹配，**整组拒绝且列出原因/环路，零写入**；全部合法时经 `OperationLog` 提交并返回新 `graphVersion`）；
     - `tasks.batch.delete`（逐项走 `SystemDeletion` 与上述按 `removed` 回执清边与恢复语义）。

### 三、测试与 E2E spec
- 补充定向单测（每次一个文件，用 `flock`）：
  - `plugins/automations/test/task-scan-occurrences.test.ts` 与 `plugins/tasks/test/persistence-http.test.ts` / `service.test.ts`：覆盖预览/冻结/发送前三阶段引入重开/关闭/配置失效均拦截不投递、人工与扫描并发争领仅一笔占用、同 `dispatchId` 重交幂等、旧输入占用与解除、显式提前派发仅覆盖 `availableAt` 不越过前置或 `startAt`；
  - 分类子树复制（含已完成/Agent/内外边/重名递增/无旧评论运行授权）、批量串联预检成环整组拒绝、批量完成含等待项预检、分类/批量删除按 `removed` 逐项清边与恢复冻结期间不误派；
- 在 `tests/e2e/workflows/automation-center.spec.ts` 编写场景「任务解锁至自动派发仅受理一次」（**只写不跑 E2E**）。

## 硬性约束
- 只写后端/契约/引擎/服务/测试和上述 E2E spec（若现有 UI 因删除/批量接口有最小类型适配可同步改，不做大 UI 重构，完整前端 UI 由后续 `nx04–06` 负责）；不修改 `.agents/dev/changes/` 下的验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-tasks` 分支提交干净的 commit（可分成两个 commit：`nx07` 一个、`nx06 后端` 一个，或合并为一个清晰提交）。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report04.md`，包含身份核对、执行状态、新增/修订能力完整签名（供 `nx06`/`nx09` UI 与外部调用）、已运行定向单测与单包 typecheck 结果、以及未运行验证清单（含 E2E spec 用例名）。
