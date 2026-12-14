# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report01.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

- `hc/controls` 提交 `d291636de5e5d0b4ee44372332bb52c9dc3bd9d0`（`fix(e2e): 回收临时 Vault 和候选资料目录的私有 Core`），提交后工作区干净。
- Linux 临时 Vault 按专属状态目录、配置目录和 socket 识别实际 Core，使用其可执行文件与启动环境执行 `hc server stop --json`。等待 serve 与 holder 的 socket 消失，再处理带精确 Vault 标记的残余进程。候选桌面使用其隔离运行目录中的端点，`hc-a.*` 验收包装器在 EXIT 时回收该 profile 的 Core。产品退出仍保留持久会话。
- 沿用 Huhu 的 Core 环境定义及官方 CLI 停止流程。固定来源为 [hc 0.1.22 停止命令](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/cli/server.rs#L56-L71) 和 [systemd 单元启动逻辑](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/platform/systemd.rs#L54-L91)。

### 改动文件

- 收尾实现与调用 — `tests/e2e/helpers/{core-cleanup,launch,candidate-desktop,external-agent-desktop,task-codex}.ts`
- E2E 夹具 — `tests/e2e/{shell,perf,visual-audit,visual-stage1}.spec.ts`、`tests/e2e/workflows/{task-journey,ux-matrix,workbench-baseline}.spec.ts`、`tests/e2e/packaged/packaged.spec.ts`
- 候选验收包装器 — `scripts/accept-linux-candidate.sh`

### 已运行

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run packages/herdr-client/test/herdr-core.test.ts` — 1 个文件，5 个用例通过。
- 对 `tests/e2e/helpers/core-cleanup.ts` 执行加锁的严格 TypeScript 检查，涉及的 13 个 TypeScript 文件通过 `oxfmt --check` 和 `oxlint`。验收脚本通过 `bash -n`，提交差异通过 `git diff --check`。
- 实机 hc 0.1.22。对隔离 Core 的 serve 发送 SIGTERM 后，PID 从 2327303 变为 2328140。另一次探针确认 `hc server status` 可启动已停止的 Core，因此使用 `ss`、`/proc` 与 `systemctl --user list-units` 验证退出。
- 连续调用新收尾两次后，目标 serve、holder、残余进程及套接字均退出，等待两秒未见重启。默认 Core 保持 PID 10124，另一个带相同 Vault 标记但状态目录独立的 Core 与 holder 保持原 PID。独立运行脚本的 `cleanup_acceptance` 也成功停止 `hc-a.*` 下的 Core 与 holder 后删除 profile。
- 官方停止命令会留下无进程的 `hc-shutdown-*` 排序单元。本票的自动回收范围为 serve、holder 与测试残余进程。已按确切单元身份回收本次探针创建的六个排序单元。
- [运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task01/) 包含复现脚本、`reproduce-before.log`、`verify-after.log`、`verify-wrapper.log`、`vitest.log`、类型与静态检查日志，以及探针收尾后的 `final-units.log`。本次探针无残留进程。

### 需 Lead 运行的 E2E

- 优先跑 `tests/e2e/agents/homecli-terminal-canvas.spec.ts` 的「mo10 HomeCLI 四个终端标签切回时保持原实例与会话」。运行前后比较 `systemctl --user list-units 'hc-serve-*' 'hc-hold-*'`，并核对默认 Core PID。
- `tests/e2e/shell.spec.ts` —「ACC-AG-08：有运行中的会话，退出 HUHU 再打开同一 Vault，会话仍在运行并可重新连接」与「自动化运行：Agent 规则经 Tasks 派遣，运行页显示已完成和结果并可定位原会话」。
- `tests/e2e/workflows/workbench-baseline.spec.ts` —「普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确」。
- 候选验收使用脚本的 `external-agent` 模式，覆盖 `tests/e2e/workflows/external-agent-desktop.spec.ts` 中「CLI-only 同包外部 Agent 任务派遣与原会话问答，桌面定位唯一结果」及「HTTP MCP-only 同包外部 Agent 任务派遣与原会话问答，桌面定位唯一结果」。`tasks` 模式覆盖 `tests/e2e/workflows/task-journey.spec.ts` 的「T7.2 候选安装包：后台到期、原生问题同会话继续、一次结果与人工完成」。

### 未运行

- Playwright E2E、全量单测、构建、打包、安装包验收、全仓类型检查与 lint、`pnpm knip`、视觉截图。
- macOS 和 Windows 实机收尾。

## 阻碍与接续

无。

## Lead 验收

2026-12-03 Lead：验收通过。在 `hc/controls` `d291636d` 上构建后运行 `homecli-terminal-canvas.spec.ts` 与 `workbench-baseline.spec.ts`，17 通过；运行前后 `hc-serve-*`/`hc-hold-*` 单元均为 2（仅默认 Core），默认 Core PID 10124 不变。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bn-01/summary.txt)。下一项 task02（hc06）。
