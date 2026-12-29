# 02 HomeCLI 四维多机派发协调与统一 `tasks.respond`

直接依赖为 [C4.01](../../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/01-schema-v4-sqlite-store-and-legacy-deletion.md)、[C1.05](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md)。

消费 C1.05 的执行服务。区分已受理、结果未知与确定失败，按 dispatchId / intentKey 查回，旧 bound_status 不覆盖手动完成。

拟新增定向入口 `pnpm exec vitest run plugins/tasks/test/run-coordinator.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-3homecli-四维多机派发与统一-tasksrespond) · [design.md](../design.md#用法-2人类或-agent-通过唯一入口-tasksrespond-互动彻底消灭假评论框与回答脑裂)
共享上下文：[plan.md](../plan.md) · 本票直接消费 C1 [T05](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md) 的 `HomecliExecutionService`（`homecli.herdr`）。
交付：落地精简 6 态 `RunCoordinator`（四维多机派发、离线排队、`bound_status` 防过期覆写、`inspect` 幂等对账、瞬态过程仅存本机 `runtime.sqlite` 且真实里程碑自动沉淀不可变 `thread/<uuidv7>-<kind>.md`）和统一响应入口 `tasks.respond`（一套代码屏蔽 `native_deferred` / `normal` / `steer` / 续跑 / 记笔记全部差异）。
边界：独占写入 `plugins/tasks/src/engine/{run-coordinator,respond-service}.ts` 及对应单测；对接 `plugins/homecli` 事件回调，不直接触碰 `herdr-core`。
当前代码指针：
- 依赖契约：`packages/contracts/src/homecli-execution.ts`（C1 T05 提供）
- 拟新增：`plugins/tasks/src/engine/{run-coordinator,respond-service}.ts`

## 实施要点
- `run-coordinator.ts`：
  - 实现统一触发谓词 `willStartRun`（非终态、非 `triage`、前置已就绪、`autoStart=true`、目标主机在线、无进行中同任务运行）；
  - 在途运行态写入本机 `<vault>/.huhu/runtime/<machineId>/tasks/runtime.sqlite`（不污染 Git）；选定离线远端主机时保留 `queued` 态并在主机上线事件到达时自动领单；经 `idx_task_runs_one_queued` 防止排队刷爆；
  - 派发前固化 `dispatchId`、输入指纹与 `bound_status`；发生网络未知时强制先调 `homecli.herdr.inspect` 对账绝不盲目双发；
  - 运行期间的 `progress`/心跳仅更新 `runtime.sqlite` 与实时事件流；一旦到达真实里程碑（`agent_question`、`agent_result`、`run_failed`），立即通过 `task-files.ts` 落盘为不可变 `.huhu/tasks/items/<taskId>/thread/<uuidv7>-<kind>.md` 并同步进 `index.sqlite`；
  - 运行结束回调严格校验 `bound_status`：若用户已将任务手动改为 `done`/`cancelled`，仅追加 `thread/*.md` 绝不回拉状态；正常交付将任务推进至 `in_review`（绝不置 `done`），终态失败回退至 `todo`；
  - 保留单任务 MCP 临时令牌授权接入（对齐 C2 `TaskMcpCredentials`）。
- `respond-service.ts`（实现 `tasks.respond`）：
  - `intent: "auto"` 按任务当前态自动路由：存在未答提问 → `answer`（指向原 `question` 文件 ID，内部经 `homecli.herdr.respond` 屏蔽 `native_deferred`/`normal` 差异）；运行中 → `steer`；空闲/待确认且指派 Agent → `continue` 自动携带最近上下文续接原会话（不可续则新开 Run）；指派 `me` → `note_only`（显式 `@` 预设可一键转派开工）；
  - 派发前记录 `actedAt` 供 T03 Inbox 结清使用，并先将用户回复落盘为不可变 `thread/<uuidv7>-(answer|comment).md` 再触发对应动作。

## 验收
- [ ] `willStartRun` 单测验证：`triage` 任务与未就绪前置任务绝不自动启动；指派本机/远端目标且 `autoStart=true` 建单即自动入队；前置全部完成后自动触发已停泊就绪任务。
- [ ] 模拟远端主机离线→上线与重复点击派发：仅执行 1 次，网络未知先 `inspect` 对账无双发；运行中间 `progress` 仅写 `runtime.sqlite` 不产生多余 `.md` 文件，交付/提问/失败精确落盘 1 个不可变 `thread/*.md`。
- [ ] 模拟 Agent 运行期间用户把任务标为 `done`，随后该 Run 返回 `completed`：任务保持 `done` 不被回拉为 `in_review`（`bound_status` 守卫）。
- [ ] `tasks.respond` 单测覆盖 `answer`（`native_deferred` 与 `normal` 两种模式）、`steer`、`continue`、`new_session` 与 `note_only` 五条路径，全部持久化为标准 `thread/*.md` 并实时入索引。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/tasks/test/run-coordinator.test.ts`、`plugins/tasks/test/respond-service.test.ts`。

## 同题答复和停止

按[运行关联](../spec.md#一次业务运行关联一个协作主题)复用 `dispatchId`。多个未答问题不能自动选错。以原问题身份串行受理并持久保存每个入口的意图，不能只按设备自己的键去重。`actedAt` 只作截点，写前记录或用户草稿均不代表已交。先前结果未知时先查原回执，不转新会话。停止同样按原运行和代际核对。用投影样本测试不同意图的双端并发、失联和同文第二问，无需等待 07 的模式入口。
