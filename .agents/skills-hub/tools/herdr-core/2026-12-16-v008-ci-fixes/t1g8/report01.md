# Task 01 受控派遣与任务编辑器 CI 修复回执

- 实施终端 `t1g8`，工作目录 `D:\Document\code\huhu`，2026-12-16，Windows。
- 基线 `ae4487b8f66fe8e6bdb9b00fe936742b9646987a`，核对 `v0.0.7` 和工作台改造 `93ad02760..0ab3f4b05`。改动留在共享工作区，未提交。其他分片的改动不计入本报告。
- 已阅读 `release-and-acceptance-pitfalls.md#dispatch-checks`、工作台改造的复盘、规格 E/A/D、票 04/06 和已确认的 S05/S06 原型。复用现有 Engine 测试沙箱、计划 API、目标查询和派遣执行器，未增加依赖。

## 1. 包内自动化扫描错误地报目标不可用

**复现与根因**

1. 通过 `homecli.runtime.settings.update` 把 Codex 设为 `{ command: process.execPath, args: ["--help"] }`。程序可定位，扫描的安装条件成立。新建目标进入候选，缺失的已有会话在扫描预检时被跳过。
2. `plugins/homecli/src/engine/dispatch.ts` 的 `AgentDispatch.targets` 对新建目标调用 `sessions.freezeLaunch`。`sessions.ts` 的 `prepareLaunch` 交给已注册的受控驱动。`codex-dispatch.ts` 的 `configuration` 在协议探测前拒绝非空自定义参数，抛出 `HEADLESS_UNSUPPORTED`，具体原因是 `controlled_configuration_unavailable`。本次通过真实的 `plugin:tasks → homecli.workspaces.targets` 调用断言了这个原因，目标为 `codex / new / available=false`。
3. `v0.0.7` 的目标查询把该错误码统一映射为 `provider_acceptance_unavailable`，命中旧版 `Unsupported`。提交 `0ab3f4b05` 开始保留 `error.details.reason`，无具体原因时才返回错误码。Tasks 未将上述具体配置拒绝列入集合，`targetReadiness` 因而走到 `unavailable`。任务引擎 `plugins/tasks/src/engine/dispatch.ts` 按就绪结果落库，导致同一条扫描记录为 `blocked / target_unavailable`。
4. 修复集中在 Tasks 的 `Unsupported` 集合，并为原先只显示通用提示的原因补充可公开、不带路径的中文说明。保留 Home CLI 的具体原因、冻结目标复核、忙时等待和安全检查。没有修改 `dispatch.ts`、`sessions.ts` 或 `packaged.spec.ts`。

**分类依据**

下表针对首次选择且尚未冻结的新建目标。受控不支持指当前配置或协议不满足受控派遣条件，需更换程序、配置或能力。未安装、暂时无法探测和身份已变化仍按不可用处理。

| Home CLI 原因 | Tasks 分类 | 依据 |
| --- | --- | --- |
| `controlled_configuration_unavailable`、`controlled_arguments_unsupported`、`dispatch_environment_unavailable` | `target_unsupported` | 当前受控配置、附加参数或环境不被接受。Codex 夹具命中第一项。 |
| `HEADLESS_UNSUPPORTED`、`manual_launch_only` | `target_unsupported` | 前者是缺少详细原因时的明确拒绝，后者只允许手动启动。 |
| `claude_bidirectional_stream_required`、`claude_control_protocol_unsupported`、`pi_rpc_protocol_unsupported` | `target_unsupported` | 缺少双向流、控制参数或 RPC 与隔离能力。 |
| `claude_mode_unsupported`、`claude_model_unsupported`、`provider_option_unsupported` | `target_unsupported` | 选定模式、模型或参数组合不受支持。 |
| `provider_binary_unsafe`、`controlled_home_unsafe` | `target_unsupported` | 当前程序或目录明确未通过安全、隔离检查，原样重试无法满足准入。 |
| `provider_not_installed`、`AGENT_DISABLED`、`controlled_helper_missing` | `target_unavailable` | 程序未装、停用或本机助手缺失。 |
| `provider_binary_changed`、`provider_version_unavailable`、`claude_help_unavailable`、`pi_rpc_unavailable` | `target_unavailable` | 需重新核对身份或探测，尚未确认协议不受支持。 |
| `session_ended`、找不到指定会话 | `target_unavailable` | 原会话不可用。扫描时跳过，回执为 `session-unavailable`。 |
| `pi_extension_disabled`、`pi_tool_inactive` | 未新增映射 | 当前插件没有产生这两个原因码。若仅表示停用或未激活，按默认不可用处理。Pi 的工具和扩展隔离能力不达标实际返回 `pi_rpc_protocol_unsupported`。 |

**包内后续断言**

新增 Engine 回归以真实计划调用 `automations.plans.runNow` 执行 `tasks.dispatch.scan`，核对 `scan-` 前缀、精确阻塞原因、缺失会话无派遣、`tasks.automation.receipt` 中的跳过原因与相同 `taskId/runId`、零会话和无 Home CLI 派遣文件。

静态核对 `tests/e2e/packaged/packaged.spec.ts:362–394`。触发记录仍经 `OccurrenceHistory` 的行与“查看触发记录”按钮打开，`OccurrenceDetail` 提供 `data-operation-ref` 和带标题的任务按钮。自动化“运行结果”默认进入任务与终端执行，`RunsPanel.ManagedRun` 的 `run-detail` 对话框内容保留 `data-run-id`，通过 `TaskRunDetails` 的 `showQueue` 显示“此 Agent 或会话目标不支持受控派遣。”。“打开原任务”携带同一运行 ID，任务详情保留区域名和 `managed-task-run`。未发现需改的下游选择器或文案，仍须包内实测。

## 2. Engine 测试沿用旧驱动假设

四个提供者已注册受控驱动。旧测试期待无适配器时的笼统原因，并只模拟 `AgentDetector.detect()`。驱动实际通过 `locate()` 和显式程序配置解析路径，模拟探测返回空数组仍可能读取开发机已安装的工具。

在测试沙箱内清除优先级更高的驱动程序覆盖，四家命令都指向沙箱内不存在的路径，逐个断言 `provider_not_installed`。未安装 Claude 的直接派遣为 `blocked / target_unavailable`。只将 AGY 改为可执行的 Node，实际帮助探测不具备受控双向流，返回 `manual_launch_only`，直接派遣为 `blocked / target_unsupported`。两者均检查原任务仍开放、无系统评论、无幽灵会话和无 Home CLI 派遣文件。保留 Automations、渲染端、CLI、MCP 的访问限制及不完整历史目标的拒绝和重选断言。退出沙箱恢复环境。

## 3. 编辑器测试仍依赖已移除的折叠入口

`git diff 93ad02760..0ab3f4b05 -- plugins/tasks/src/ui/TaskEditor.tsx` 显示旧 `catalog.detect`、`missingCli`、`showExecution`、展开按钮及 `hidden` 判断一起删除。新编辑器先选工作目录，再以 `tasks.dispatch.targets` 的实际可用性显示选项。规格 E1、A1、票 04/06 和已确认原型 `prototype/js/tasks.js` 的 `t.agent ? agentFields(t) : ''` 支持直接显示 CLI 和模型双栏，未要求无 CLI 时再折叠。

保留编辑器实现。移除无效的检测夹具，改测个人模式无目标、切换后目标可见、未选目录的提示、选目录后未安装 CLI 的禁用原因，以及模型和新建会话禁用。按 Modern Web Guidance 核对字段标签和禁用状态，未引入新前端能力。

## 修改文件

- `plugins/tasks/src/engine/agent-dispatch-executor.ts` 补齐受控拒绝分类。
- `plugins/homecli/src/shared/catalog.ts` 补充对应的公开中文提示。
- `plugins/tasks/test/agent-dispatch-executor.test.ts` 增加 14 个预检分类样例。
- `plugins/tasks/test/tasks-module.test.tsx` 更新无 CLI 交互断言并移除过时夹具。
- `apps/engine/test/task-dispatch.live.test.ts` 隔离安装环境，区分未安装与仅手动启动，新增真实自动化扫描回归。

## 实际验证

均在同一 Windows 主检出逐文件串行运行，先检查资源并等待其他 Huhu 验证退出。测试进程使用 D 盘的 pnpm、依赖存储、缓存和临时目录，未修改全局配置。C 盘剩余约 20.6 GiB，低于门槛，未用作测试临时目录。D 盘为 NTFS，剩余约 234 GiB，使用率 74.9%，无独立固定 inode 配额。执行前后可用内存约 36–38 GiB。未另开工作树或派发其他实施者。

**修复前**

- 新增的真实 Engine 扫描回归在已断言目标具体原因后，复现与包内相同的差异。该文件 1 失败、1 通过、1 跳过。原始差异节选如下。

```diff
      "dispatchId": StringMatching /^scan-/,
-     "reason": "target_unsupported",
+     "reason": "target_unavailable",
      "state": "blocked",
```

- 执行器预检分类用例在产品修改前为 `Tests  10 failed | 8 passed (18)`。失败的 10 项均把预期的 `unsupported` 返回为 `unavailable`。另两处旧断言的失败依据为任务附带的 CI 记录，本机验证了修改后的用例。

**修复后**

| 单文件命令 | 通过 | 失败 | 跳过 | 耗时 |
| --- | ---: | ---: | ---: | ---: |
| `pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts` | 18 | 0 | 0 | 7.41 s |
| `pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx` | 90 | 0 | 0 | 15.64 s |
| `pnpm exec vitest run apps/engine/test/task-dispatch.live.test.ts` | 2 | 0 | 1 | 25.94 s |
| 合计 | 110 | 0 | 1 | |

```text
✓ Tasks production dispatch distinguishes missing CLIs from a manual-only AGY installation  5917ms
✓ Tasks scan blocks custom Codex arguments as unsupported before launching a session  6032ms
Tests  2 passed | 1 skipped (3)
```

五个改动文件的 `git diff --check` 和 `pnpm exec oxfmt --check` 均通过。Vitest 输出工作区配置弃用提示。任务组件中“接下来 1000 项首组前插后保留第二行的展开与焦点”和“详情只保留截止日期日历，并在取消后回到属性按钮”有 React `act(...)` 警告，两项均通过。已复核本任务没有残留测试进程和 `huhu-t21-*` 临时沙箱。

## 未运行及 Lead 验收

- 本机未设置 `HUHU_AGENT_LAUNCH_TEST_BIN`，故原有 `Tasks production HTTP dispatch keeps the original Core session, snapshot and provider ACK` 条件跳过。没有验证实机 Core 启动或提供者受理。
- 需 Lead 在隔离桌面或 CI 使用 Windows、macOS 候选安装包运行 `tests/e2e/packaged/packaged.spec.ts` 的 **打包后：自动化发生、运行抽屉与任务详情使用同一笔派遣**。保留第 362 行精确断言，并继续核对触发记录、运行抽屉、打开原任务、两任务仍为 open、零会话和无旧自动化运行目录。此次 Engine 测试不覆盖打包和真实桌面 UI。
- 未改 Home CLI 的 `dispatch.ts`、`sessions.ts`，因此未触发附加的 `launch-reconcile.test.ts` 和 `execution-receipts.test.ts`。按任务边界未运行全量单测、E2E、构建、打包、全仓类型检查、lint、Knip 或视觉取证。未执行 `git commit`。


---
## Lead 验收决定
- 清单状态：`done`（2026-12-16）
- 核对结果：改动严格落在写入边界内（5 份文件），完整查明并修复了包内 E2E #5 的 `target_unsupported` 分类原因，补齐真实扫描回归测试、Engine 未安装与 AGY 手动启动区分断言以及任务编辑器无 CLI 断言，定向单测 110 通过 / 1 条件跳过 / 0 失败。
- 后续安排：由 Lead 组织独立 Diff 审查，回收 worker 后执行串行全量验证，最终由 CI 验证 Windows/macOS/Linux 包内 E2E #5。
