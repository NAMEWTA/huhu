# 阶段一候选 5 打包验收用例对齐

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- terminal_address — `t29k`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29k/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29k/report01.md`
- 工作目录及基线 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，`d9b3eb9a` 上的未提交改动
- 业务验收报告 — 由 Lead 复跑后记录到阶段一整合验收
- 执行结果 — `done`（worker 交回，候选验收待复跑）

## 改动与证据

- `tests/e2e/workflows/task-journey.spec.ts` 的 T7.2、W8.1、W8.2/W8.3。
- `tests/e2e/workflows/web-terminal-widgets.spec.ts` 的 G7.2。
- `tests/e2e/agents/linux-environment.spec.ts` 的普通及受保护环境两例。
- `tests/e2e/helpers/candidate-desktop.ts` 的 Core 地址解析、身份核对和夹具回收，覆盖规则用例。

沿用 Lead 对 `openTask` 的修改。保留原模式、用例数量与 CI 期望。失败日志和复跑轨迹在 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/accept-<mode>.log` 与同批 `runs/rerun1/ctx/<mode>/`。

| 失败 | 根因判定与本次对齐 |
| --- | --- |
| T7.2 原生问答和人工完成 | **用例过期。** 两份轨迹都先通过原生问题、同会话回答、一次结果与 ACK 检查，随后二次点「打开任务 原生问答任务旅程」使详情收起，结果的 DOM 数量为 0。见 `tasks-nexttodo/spec.md:42`、`plugins/tasks/src/ui/TasksModule.tsx:295` 和 `TaskDetail.tsx:414`。沿用 Lead 的详情打开检查，保留结果消息身份、唯一性与正文，补查可见性。两次种子创建改走 `tasks.agent.create`（规格 S6 与 `plugins/tasks/src/engine/index.ts:568,1189`）。候选的受信桌面调用仍能用 `tasks.create` 创建 Agent（同文件 1168–1186 行），实测轨迹已通过创建步骤。人工完成、模板派遣、发生时间与真实回执断言均保留。 |
| W8.1 Vault 数据包恢复 | **用例过期。** 空 Space 的首个终端走标签栏「新终端」；`workspace-pane-launch` 属于已有空分栏。见 #19 归档 `spec.md` §4 的主区与空态、`plugins/homecli/src/ui/HomecliModule.tsx:1319,1519`、`WorkspaceCanvas.tsx:381`。恢复后校验两个未绑定分栏、源布局及不同 Vault 身份、外部目录重绑定提示、禁用「新终端」、无会话及 Core idle，补查真实 socket 不存在。 |
| W8.2/W8.3 跨 Space、ACK 与历史 | **用例过期。** 两个空 Space 都改用「新终端」，向上、左分栏及会话审查从分栏「更多操作」进入，新建 Space 从居中对话框提交。见 `plugins/homecli/src/ui/WorkspaceCanvas.tsx:385,471`、`HomecliModule.tsx:1588` 与 `workbench-interaction-motion/spec.md:51`。#19 归档规格 §5 规定受控 Task 保留绑定、观察者只可收起视图。终端桥保持受控会话为观察态（`plugins/homecli/src/engine/terminal-bridge.ts:160`），只有手动控制者能用「放入当前标签」改变 Core 的 keep（`HomecliModule.tsx:1409`、`workspace-layout.ts:358`）。先核对原会话预览是观察态且入口禁用，再用真实的版本化布局保存能力放置同一会话的观察分栏。继续检查四向分栏、原标签、原叶子与跨 Space 布局。关闭时核对居中确认保留运行并收起分栏，确认会话仍运行后显式结束它，再验证已关闭目标的派遣受阻。保留原会话重连、ACK 重交、单结果、人工完成与 Pi 原历史断言。 |
| G7.2 Web 观察、接管与刷新 | **用例过期。** 首个终端改走「新终端」。切换工作台会保留后台终端连接，关闭 homecli 功能标签才释放。见 `packages/workbench/src/shell/AppShell.tsx:67,273,435` 与 `packages/ui/src/components/TerminalView.tsx:405`。先核对切回工作台后桌面终端隐藏，再关闭功能标签，继续核对服务端 `observe` / `control-free`、观察端输入及 resize 隔离、Web 接管和刷新后原 shell PID 与 Core PID。 |
| 普通 Agent 环境 | **用例过期，另有间歇的指针编辑打开失败待复验。** 首跑已完成编辑，随后等不到 `.agent-add-cli`；复跑较早失败，编辑对话框未打开且滑动行的操作已展开。轨迹记录了 edit click，指针打开失败的具体原因仍待验证。该用例改用同一编辑按钮的 Enter 路径，继续断言原值、保存、预览脱敏及真实 PTY。见 `plugins/homecli/src/ui/AgentEnvironmentSettings.tsx:94,243` 和 `packages/ui/src/components/SwipeActionRow.tsx:149`。预览改走「新终端」菜单里的「使用启动环境…」（`LaunchMenu.tsx:157`）。 |
| 受保护 Agent Safe 三态 | **用例过期。** 同样等待旧定位器 `.agent-add-cli`，改用同一现行菜单。保留 Safe 三态、真实 PTY、键盘、resize、脱敏、回到原 shell、后代消失和替换可执行文件后版本冲突。 |
| Linux 桌面批准 sh 后经 CLI / MCP 运行 | **夹具过期。** 两次运行、去重、撤权、启动记录和 `homecli.runtime.coreStatus=connected` 都在失败之前得到验证。失败点为 `confirmCore` 对旧 `runtime/huhu-<Vault>-<machine>.sock` 的 lstat。现行 HomeCLI 默认采用宿主全局 Core（`plugins/homecli/src/engine/workspace-package.ts:21–26`、`packages/herdr-client/src/herdr-core.ts:90–125`），隔离环境实际地址为 `$XDG_RUNTIME_DIR/herdr-core/default.sock`。本机为 `hc 0.1.22`，历史进程列表可见临时运行目录内的 `default.holder.<id>.sock`。共享夹具复用生产地址解析器，并检查隔离目录、socket 所有者、官方二进制、Core ID/PID、holder 与退出回执。规则用例的业务断言维持原样。 |

T7.2、W8.2/W8.3 与 native 的独立启动也曾使用旧 Core 清理路径或只删除配置树。三处现使用官方 HC 和隔离的 HOME/XDG，桌面退出后向已经核对身份的夹具 Core 发送停止 RPC，核对 Core、holder 和 socket 后才删除配置树。先前跑次遗留的进程样本为规则夹具 holder PID 83250、125359 及任务夹具 Core PID 74016、113747，归原验收跑次处置。另一个 worker 负责的 `tests/e2e/helpers/external-agent-desktop.ts:144` 也有旧地址计算。

## Lead 复跑

使用同一候选包和 SHA。正式脚本形式为 `bash scripts/accept-linux-candidate.sh <mode> <AppImage> <SHA256> <Git SHA> <Codex ELF> [LINUX_PROBE]`。正式脚本核对干净工作树与提交，复跑旧包配新用例可沿用 Lead 的 `runs/rerun1/accept-dev.sh` 隔离入口。表中 `-g` 供定位，完整模式验收按原用例数执行。

| 模式 | 用例与 `-g` 片段 |
| --- | --- |
| `tasks` | T7.2 候选安装包：后台到期、原生问题同会话继续、一次结果与人工完成 · `T7\.2 候选安装包` |
| `workspace` | W8.1 候选安装包：Vault 数据包恢复分栏与未绑定终端，保持零隐式启动 · `W8\.1 候选安装包`；W8.2/W8.3 候选安装包：跨 Space 分栏、原生会话重连、消费 ACK 重交与历史恢复 · `W8\.2/W8\.3 候选安装包` |
| `web-terminal` | G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话 · `G7\.2 同包 Web Agent` |
| `native` | Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core · `Linux 普通 Agent 环境可编辑`；Linux 受保护 Agent 在 Safe 三态使用真实 PTY、键盘和 resize，并回收后代 · `Linux 受保护 Agent 在 Safe 三态` |
| `rule` | Linux 桌面批准 sh，CLI 和 MCP 配置及运行沿用原请求 · `Linux 桌面批准 sh` |

## 验证

- 四个改动文件的 `pnpm exec oxfmt`、`pnpm exec oxlint -c oxlint.json` 与限定路径的 `git diff --check` 均通过。
- **未运行。** 定向单测、Playwright E2E、打包验收、构建、全仓类型检查及 knip。本次只修改验收用例和夹具，Lead 验证作业占用本机验证时段。七例的运行结果、真实夹具回收和普通启动环境编辑交互待同包复跑。

## 阻碍与接续

工作范围内的改动已交回，候选运行待 Lead 验收。本轮没有新建终端、后台任务或 worktree。

## Lead 验收

2026-12-04 Lead：本回执交回的验收用例与夹具改动已并入候选 6 修复（`3b6f4811`），对应模式在阶段一候选 7（`9b593014`）与阶段二候选 `7ce75818` 的包内验收中通过（`rule` 复跑 3/3）。清单改为 `done`，worker 已回收。[阶段二汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand-s2b/summary.txt)
