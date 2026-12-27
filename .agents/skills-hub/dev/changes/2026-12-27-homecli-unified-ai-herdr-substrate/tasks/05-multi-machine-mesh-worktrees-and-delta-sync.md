# 05 四维多机执行服务、远端镜像与多仓 Worktree

直接依赖为 [C1.03](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/03-lifecycle-sleep-rest-pty-guard-and-aqua-recovery.md)。界面对应[走查记录](../prototype-review.md)中的 C1，确认后再实现可见变化。

独占 execution/execution-service.ts。给 C4 提供四维目标、dispatch、respond、stop、inspect；C2 使用受权的 sessions 查询与交互。多仓部分失败列出结果，仅回滚本次新建且仍为空的资源。

扩展已有定向入口 `pnpm exec vitest run plugins/homecli/test/hc-machines.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-360-mb-大日志倒序扫描与三层状态仲裁) · [spec.md](../spec.md#场景-5终端列宽泊车parkedholds与多机多仓-worktree) · [design.md](../design.md#用法-2pluginstasks-执行四维多机受控任务提问作答与实时-steer)
共享上下文：[plan.md](../plan.md) · 本票产出直接解除 C4（`plugins/tasks`）与 C2（`sessions_*` 门面）的上游阻塞。
交付：冻结并实现 `HomecliExecutionService`（`homecli.herdr`）四维多机执行与统一 `respond` 服务、远端 `lookScript` 4MB 分片 Transcript 镜像、单仓/多仓联动 Worktree 以及 `/ws/events` 列表增量 Diff。
边界：写入 `packages/contracts/src/homecli-execution.ts`、`plugins/homecli/src/engine/execution/*`、`plugins/homecli/src/engine/snapshot/snapshot-delta.ts` 与相关测试；同步更新 `.agents/skills-hub/dev/notes/context/agent-launch.md`。
当前代码指针：
- 已有：`plugins/homecli/src/engine/dispatch.ts`、`plugins/homecli/src/engine/remote-task-dispatch.ts`、`plugins/homecli/src/engine/hc-machines.ts`、`plugins/homecli/src/engine/project-worktrees.ts`、`plugins/homecli/src/engine/workspace-worktrees.ts`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`packages/contracts/src/homecli-execution.ts`、`plugins/homecli/src/engine/execution/{execution-service,remote-mesh,multi-worktree}.ts`、`plugins/homecli/src/engine/snapshot/snapshot-delta.ts`

## 实施要点
- `execution-service.ts`：统一封装四维目标 `ExecutionTarget`（`machineId × spaceId × provider/model/profile × session(new|existing|resume)`）：
  - `listTargets(filter)` 同时覆盖本机与远端 `hc` 机器，返回可用 CLI 能力矩阵、在线可续接会话与原生历史记录；
  - `dispatch(req)` 冻结输入指纹与幂等 `dispatchId`，支持 `new_worktree` 自动开分支、保留 `inspect` 对账防重复写入；
  - `respond(req)` 在底层自动区分 `native_deferred` 问答、`normal` 续跑与运行中 Steer，屏蔽调用方对 `native-replies` vs `continuations` 的分裂认知；
  - `stop(req)` 与 `locate(sessionId)` 统一提供可对账的停止与终端定位。
- `remote-mesh.ts`：为无桌面 Huhu 的远端 `hc` 机器实现纯 POSIX `lookScript` 进程/锁探测与 4 MiB 分片（限频 800ms）Transcript 增量镜像，使本机 `LinesBack` 与三层仲裁透明支持远端会话。
- `multi-worktree.ts`：在现有单仓 Worktree 基础上支持多仓父目录协同创建同名分支、复制根协作引导文件、1 分钟内复用 `FETCH_HEAD` 跳过重复 `git fetch` 并输出 `STEP` 进度；新 Worktree 自动折叠回父项目工作区。
- `snapshot-delta.ts`：对 `workspaces / tabs / panes / layouts / agents` 5 张实体表计算 `upsert / remove / order` 与递增 `seq`，失步时触发全量重载。

## 验收
- [ ] `HomecliExecutionService` 集成测试覆盖本机与模拟远端机器的四维目标列举、新建/续接/恢复派发、同一 `dispatchId` 重试对账与统一 `respond`（覆盖 `answer`、`steer`、`continue` 三路径）。
- [ ] 远端 10 MiB 模拟 Transcript 经 `remote-mesh.ts` 按 4 MiB 分片镜像至本地缓存并由 `LinesBack` 正确读出状态，断片续传不损坏偏移。
- [ ] 多仓父目录（含 `api/` + `web/` 两个独立 Git 仓及根 `AGENTS.md`）创建 Worktree 后，两个子仓均切至同一新分支且根引导文件已复制，1 分钟内二次创建跳过 `git fetch`。
- [ ] `snapshot-delta.ts` 在连续 200 次增删改排序中，客户端应用增量后与全量快照严格深度相等；人为制造 `seq` 跳跃后准确触发全量重载。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/homecli/test/execution-service.test.ts`、`plugins/homecli/test/remote-mesh.test.ts`、`plugins/homecli/test/multi-worktree.test.ts`、`pnpm exec vitest run plugins/homecli/test/snapshot-delta.test.ts`。
