# Task 05 · nx09 外部入口与实时刷新、Tasks 审查修复

已提交到 `feat/wave-tasks`。提交 `6a5e6ebd6dbdaa4b20514e59f74dcb3b8849287f`，直接基线 `30d1eedc6699001664d1bd948f14c921ba5e21c2`。提交后工作树干净。

## nx09

- CLI 的 `tasks list` 接受 `--category all|next|today|completed`、`--folder <folderId|root>` 与 `--include-descendants`。`tasks create` 接受分类、可重复的 `--prerequisite`、含时区的 `--start-at` 和 `--intent-key`。`tasks status` 支持显式提前完成确认。用持久键提交状态变更时同时提供原 `--expected-version`，重试复用原键和原版本，即使任务后来已重开也只返回原完成结果。CLI 帮助、Agent Guide 与 MCP 工具描述同步。
- CLI 和 HTTP MCP 的普通创建默认 `open` / `human`。来源依据受信的调用者及 MCP 会话写入，详情可区分外部 CLI、外部 MCP、工作台、收件箱和自动化。外部创建 Agent 任务通过 `tasks.agent.create`，核对已配置的工作区、已有会话或历史及执行配置。未开放能力、冒填来源或回执/完成时间、无权使用的目标、只读 Vault 均拒绝，覆盖用例核对未生成任务或改变任务字节。
- 普通创建、Agent 创建、更新、状态与依赖写入沿用引擎持久操作记录。HTTP MCP 将 `_meta["huhu.dev/intent-key"]` 与传输请求 ID 分开，原会话恢复后按同一键及输入返回原结果和操作 ID。实测同键不同输入拒绝、创建与依赖写入跨 Engine 重启重放、没有重复任务或边。
- Inbox 接受 `fields.folderId`，仍通过 `readConvertedTaskId` 确认原目标。按原转换输入重交返回同一 ID，分类路径中只有一次创建。规则模板继续按 `occurrence` 派生任务 ID，同一次发生的并发重交只发布一次 `entity.changed`。
- Tasks 列表、依赖图、前置与后续、分类计数和派发回执等查询按同 Vault 失效。普通重连也会重读，即使事件流没有补发任何记录，仍用原查询键读取列表、图版本和回执，重连续程只发读请求。按 ID 保留选中详情，外部删除后关闭并提示原因。回归覆盖查询文本、同 ID 详情和编辑草稿，现有列表和详情容器在后台重读期间保持挂载。

## 六项审查修复

| 审查项 | 结果与回归 |
| --- | --- |
| P1 #1 · 跨设备 Git 合并 | Engine 注入 Tasks 的候选树校验，按正式任务解析和依赖索引检查成环、悬空边及重复 ID。Git 应用前校验，涉及任务文件的候选在同 Vault 图写入队列内检查本地未提交改动。成环和悬空边保存双亲、原文件及 blob 证据，进入 Git 整文件冲突，解决后的候选再校验。两个离线副本测试覆盖无文本冲突仍拒绝、两侧证据保留、非法选边再次拒绝和合法解决生成双亲提交。另测不涉及任务的拉取保留本地未提交编辑。`plugins/versioning/test/sync.test.ts` |
| P2 #3 · 分类移动保留物理文件名 | 语义仓储仅在标题实际变化时重算文件名。用例先自定义任务文件名，再编辑分类并提交相同标题，检查原路径和双链仍有效。`plugins/tasks/test/service.test.ts` |
| P2 #4 · 严格日期和时间 | 创建、更新、文件与 DTO 使用真实 ISO 日历日期和含时区的有效时刻。覆盖闰日、非法月日、小时与时区偏移、非法完成时间以及 YAML 时间标签归一化；已有坏文件进入 `INVALID_SCHEMA`，文件原字节保留。`plugins/tasks/test/service.test.ts`、`plugins/tasks/test/persistence-http.test.ts` |
| P2 #5 · 跨过 `startAt` 的迟到快照 | 收到已经过点且仍标为 `waiting` 的快照时合并即时复核。同任务同时间点连续返回等待只补查一次，稍后的新时间点仍安排读取。使用假时钟覆盖晚到、重复返回和下一项到点。`plugins/tasks/test/task-today.test.tsx` |
| 规范 #1 · 拒绝 `reminders` | schema 3 显式拒绝退役字段，检查文件从普通列表排除、产生 `INVALID_SCHEMA` 且保留字节。`plugins/tasks/test/service.test.ts` |
| 规范 #2 · 分类色板 | 编辑器引用 `DEFAULT_FOLDER_COLOR`，守护只对白名单中的 `plugins/tasks/src/shared/folder-look.ts` 放行。默认色与蓝色预设及可保存色值一致的回归通过。`plugins/tasks/test/ui-shared.test.ts` |

已复核 `30d1eedc` 的 P1 #2 首发边界。关系和状态写入与首发交接共用图队列，发送记录落盘后再查，HomeCLI 在本地 `claim` 与实际提交的同一同步轮次以及远端 `submit` 前按原运行身份复核。HTTP 用例覆盖前置重开、写入发送态后外部修改和执行器准备后仍可拒绝，远端用例覆盖拒绝后无 `submit` 且释放预留。

## 验证

19 个定向测试文件全部通过，共 379 个用例通过，另有 4 个真实 Herdr Core 条件用例由 Engine 测试自身跳过。每次执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。

| 测试文件 | 通过 | 跳过 |
| --- | ---: | ---: |
| `plugins/tasks/test/task-today.test.tsx` | 4 | 0 |
| `plugins/tasks/test/tasks-module-time-zone.test.tsx` | 4 | 0 |
| `plugins/tasks/test/ui-shared.test.ts` | 10 | 0 |
| `plugins/tasks/test/service.test.ts` | 41 | 0 |
| `plugins/versioning/test/sync.test.ts` | 20 | 0 |
| `apps/cli/test/cli.test.ts` | 17 | 0 |
| `plugins/tasks/test/persistence-http.test.ts` | 64 | 0 |
| `packages/workbench/test/engine-reconnect.test.tsx` | 1 | 0 |
| `packages/workbench/test/engine-client.test.ts` | 40 | 0 |
| `packages/contracts/test/sample.test.ts` | 8 | 0 |
| `plugins/inbox/test/service.test.ts` | 13 | 0 |
| `packages/vault/test/repository.test.ts` | 21 | 0 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 46 | 0 |
| `plugins/homecli/test/remote-task-dispatch.test.ts` | 1 | 0 |
| `packages/kernel/test/mcp-recovery.test.ts` | 3 | 0 |
| `packages/kernel/test/dispatcher.test.ts` | 29 | 0 |
| `apps/engine/test/engine.test.ts` | 49 | 4 |
| `plugins/versioning/test/safe-sync.test.ts` | 7 | 0 |
| `plugins/versioning/test/periodic-sync.engine.test.ts` | 1 | 0 |

每个包分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> typecheck`。

| 单包类型检查 | 结果 |
| --- | --- |
| `@huhu/contracts` | 退出 0 |
| `@huhu/vault` | 退出 0 |
| `@huhu/kernel` | 退出 0 |
| `@huhu/plugin-tasks` | 退出 0 |
| `@huhu/plugin-inbox` | 退出 0 |
| `@huhu/plugin-versioning` | 退出 0 |
| `@huhu/plugin-agent-guide` | 退出 0 |
| `@huhu/workbench` | 退出 0 |
| `@huhu/cli` | 退出 0 |
| `@huhu/engine` | 退出 0 |

`node scripts/check-ui-colors.mjs` 退出 0，输出为 `界面颜色检查：OK（没有硬编码颜色）`。`git diff --check` 和改动文件的格式检查通过。

## 未运行

- 已更新 `tests/e2e/workflows/external-task-web.spec.ts` 的「CLI 与 MCP 创建的待办即时进入 Tasks」场景。覆盖桌面和受邀 Web 已打开时的外部创建和关系刷新、屏蔽补发事件后的重连对账和草稿保留、CLI 完成后 UI 重开及 MCP 撤权。按派发要求只写用例，未运行 E2E，实际浏览器中的折叠和滚动仍需 Lead 验收。
- 未运行全量测试、全仓类型检查、构建或打包。测试文件内的条件跳过见上表。

界面范围核对了已确认 v2 的外部录入与详情来源。使用 `modern-web-guidance` 核对了断线刷新、保留输入状态与日历日期，继续沿用 Huhu 的事件流和 React Query，日期校验放在共享 Schema 中。

参考 NextTodo 固定提交的共用外部工具与已有依赖图逻辑。 [外部工具](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/docs/agent.md) · [DAG](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/crates/core/src/dag.rs)


---
## Lead 阶段核验（2026-12-02 15:41）
- 清单决定：`task05.md` 阶段实施验收通过（`6a5e6ebd`，19 个单测文件 379 通过、10 个单包 typecheck 退出 0、`check-ui-colors` 退出 0）。
- 后续安排：`feat/wave-tasks`（`nx01`/`nx02`/`nx03`/`nx06-BE`/`nx07`/`nx09` 及审查修复）零冲突双亲合入 `main`；回收临时后端终端 `t25v`，转入 Tasks 前端工作区与关系图（`nx04`/`nx05`/`nx06-UI`/`nx08`）。
