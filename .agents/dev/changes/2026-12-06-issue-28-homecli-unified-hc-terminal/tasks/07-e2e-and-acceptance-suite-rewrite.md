# 07 E2E 规格与候选验收脚本全面改写（零 Go 探针 + 负向包检查）

规格：[spec.md](../spec.md)（[S01–S09](../spec.md#场景与行为契约)；承担 A1–A6 的全部 Playwright E2E 规格、辅助模块与候选验收脚本编写） · 决策：[D01, D02, D03, D04, D08, D09, D13](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [research.md §7.2](../research.md#72-e2e-规格与辅助12-个文件) · [发布陷阱](../../../notes/errors/release-and-acceptance-pitfalls.md)
交付：更新全部受影响的 Playwright E2E 规格、辅助模块与 `scripts/accept-linux-candidate.sh`：将包内 helper 存在断言反转为**不存在**断言（保持 `packaged.spec.ts` 精确 6 用例数），以零 Go 依赖的 Node/POSIX 探针重写 `linux-environment.spec.ts` 以覆盖无嵌套 `argv`、交互 TTY/resize/关回显/重连、明文输出一致性、Engine 重启可重读与工具开/关边界，并同步改写 Windows 桌面、自动化、机器与 SSH 独立性规格。
直接依赖：
- #24 08 的计划/批准界面与 UX11 的最终启动菜单；夹具按需要显式启用 homecli、safe、mcp，保留 #25 07 的既有断言。
- [02 Automations 直连 HC 环境变量交付与审批简化](02-automations-direct-hc-env-and-approval-simplification.md)：必需产物为移除 `executable`/`unavailableReason` 与 `***` 遮蔽后的自动化行为与 API。
- [03 HomeCLI 工作台 UI 收拢](03-homecli-workbench-ui-convergence.md)：必需产物为移除 `ProtectedLaunchDialog` 后 `LaunchMenu.tsx` 的实际内联启动环境控件定位器。
- [04 交付链清理](04-delivery-chain-packaging-ci-and-notices-cleanup.md)：必需产物为移除 `agent-pty`/`protected-launch` 后的桌面包与 Server 包最终目录布局。
边界：
- **唯一写入责任**：`tests/e2e/helpers/{launch.ts, candidate-package.ts}`、`tests/e2e/packaged/packaged.spec.ts`、`tests/e2e/workflows/{linux-server-package.spec.ts, automation-linux-environment.spec.ts, automation-linux-approval-revoke.spec.ts, acceptance.spec.ts}`、`tests/e2e/agents/{linux-environment.spec.ts, homecli-machines.spec.ts}`（及同目录拟新增轻量 Node/POSIX 探针脚本，如 `tests/e2e/helpers/interactive-terminal-probe.mjs`）、`tests/e2e/shell.spec.ts`（仅 L2501-2617）、`tests/e2e/ssh/independent-runtime.spec.ts`（仅 L29）、`scripts/accept-linux-candidate.sh`。
- **不得修改**：任何生产源码（`plugins/**`、`packages/**`、`apps/**`）、`.github/workflows/**`（注意保持 `packaged.spec.ts` 精确 6 条用例以匹配 `preview-platforms.yml:135` 的 `[5, 1, 0, 0]`）。
- **实施者验证边界（[AGENTS.md](../../../../../AGENTS.md)）**：本票实施者**只编写 E2E 规格与脚本，不运行 Playwright E2E**；交付报告中列出需由 Lead 在 `08` 串行执行的全部 spec 路径与用例名，并把未运行的 E2E 单列为“待 Lead 在 08 运行”。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`，实施前复核最新代码）：
- **修改文件**：
  - `tests/e2e/helpers/launch.ts:52-60`（删 `linuxProtectedPtyEnvironment`）
  - `tests/e2e/helpers/candidate-package.ts:57-68`（反转 `agent-pty` / `protected-launch` 存在断言为不存在断言；保留 `codex-dispatch/helper.cjs`）
  - `tests/e2e/packaged/packaged.spec.ts:64-65`（在 `start()` 追加 `agent-pty`、`protected-launch` 与 `resources/bin/huhu` 负向断言，不新增 `test(...)` 保持 6 用例数）
  - `tests/e2e/workflows/linux-server-package.spec.ts:90-94`（从 ELF 列表移出 `lib/huhu-agent-pty`；追加 `lib/huhu-agent-pty`、`lib/protected-launch-helper.cjs`、`licenses/agent-pty` 不存在及 `bin/huhu` 不含旧环境变量的断言）
  - `tests/e2e/agents/linux-environment.spec.ts:1-293`（重写，替换 Go 探针）
  - `tests/e2e/shell.spec.ts:2501-2617`（Windows 带环境启动改写为直连 HC + 明文 + Engine 重启可重读）
  - `tests/e2e/workflows/automation-linux-environment.spec.ts:11,30,133-156`（删 `linuxProtectedPtyEnvironment()`，校验 HC `/bin/sh -c` `argv`、明文运行正文、幂等与轮换，保留 CLI `save` 响应与令牌不含该值）
  - `tests/e2e/workflows/automation-linux-approval-revoke.spec.ts:1-60`（去掉 `linuxProtectedPtyEnvironment()` 与已移除的 `/bin/sh` ELF 失败模拟，改为验证桌面批准、目标/变量变化或正常状态下的撤销批准完整交互）
  - `tests/e2e/workflows/acceptance.spec.ts:1708-1782`（L1762-1764 改为明文 `synthetic` 断言，去掉 `***`）
  - `tests/e2e/agents/homecli-machines.spec.ts:1166-1211`（L1174-1197 适配 `LaunchMenu` 内联启动环境选择并取消不产生 `terminal.run`）
  - `tests/e2e/ssh/independent-runtime.spec.ts:29`（去掉 `HUHU_AGENT_PTY_HOST`）
  - `scripts/accept-linux-candidate.sh:4,15,17-21,66,85-86`（移除 `[LINUX_PROBE]` 与 `HUHU_AGENT_LINUX_PROBE`，同步 `native` 模式的 `expected_tests`）
- **拟新增文件**：
  - `tests/e2e/helpers/interactive-terminal-probe.mjs`（轻量 Node/POSIX 终端交互探针，支持校验 `process.stdout.isTTY`、无换行提示、键盘输入/粘贴回显、`stty -echo` 关回显提示、`SIGWINCH` resize 尺寸上报、读取环境变量合成标记、正常/非零退出，供 `linux-environment.spec.ts` 在零 Go 环境下运行）

## 实施要点

1. **证明“无嵌套”的真实断言标准（Issue #28 A1）**：
   - 在 `linux-environment.spec.ts`、`shell.spec.ts` 与 `automation-linux-environment.spec.ts` 中，**不能只断言 `terminal.run` 调用次数为 1**；必须直接检查 HC `terminal.list`/`terminal.get`（或拦截到的 `terminal.run` 请求）中的实际 `argv` 及目标进程命令行，明确断言其为目标探针/Agent 或 `/bin/sh -c ...`/`powershell.exe ...`，且绝不含 `huhu-agent-pty`、`protected-launch-helper`。
2. **`linux-environment.spec.ts` 完整覆盖 A1/A2/A3/A5**：
   - 保持 2 条核心测试（或同步 `scripts/accept-linux-candidate.sh` `expected_tests`）覆盖：
     - 用例 1：普通环境与无环境交互会话（本地 Shell + 交互探针，验证无换行提示、键入、粘贴、原生关回显、分栏 resize、中断、退出、后台继续运行及重新附着，及 HC 实际 `argv`）；
     - 用例 2：带本机加密变量的启动环境在 Safe 未初始化/锁定/停用三态下经 `LaunchMenu` 内联「启动选项 → 启动环境」直连 HC 启动，验证无敏感合成标记在**直接 HC**、**HomeCLI 终端**、**已授权 CLI/MCP `homecli.sessions.output`** 三处明文一致，验证工具**未开放时返回 `CAPABILITY_NOT_EXPOSED`**、**外部传入 `environment` 返回 `PERMISSION_DENIED`**，并保持原 Core 与会话存活、**重启 Engine 后重连**再次读回同一段明文输出！
3. **`scripts/accept-linux-candidate.sh` 一致性**：
   - 去除位置参数 `${6}`（`[LINUX_PROBE]`）与 `HUHU_AGENT_LINUX_PROBE`；
   - `bash -n scripts/accept-linux-candidate.sh` 语法无错，且 `native`、`rule`、`package` 的 `expected_tests` 与对应 spec 文件实际用例数精确相等。
4. **E2E 文件语法与类型自检**：
   - 不运行 Playwright；可用 `bash -n scripts/accept-linux-candidate.sh` 及 `node --check tests/e2e/helpers/interactive-terminal-probe.mjs` 核对脚本无语法错误，并在交付报告中逐条列出需由 Lead 在 `08` 执行的 `pnpm e2e <spec> -g '<用例名>'` 清单。

## 验收

- [ ] `tests/e2e/helpers/launch.ts` 已删除 `linuxProtectedPtyEnvironment`；`tests/e2e/helpers/candidate-package.ts`、`tests/e2e/packaged/packaged.spec.ts` 与 `tests/e2e/workflows/linux-server-package.spec.ts` 均已将 helper 存在断言反转为**不存在**断言，且 `packaged.spec.ts` 保持精确 6 条 `test(...)`（与 `preview-platforms.yml:135` `[5, 1, 0, 0]` 和 `accept-linux-candidate.sh:25` `expected_tests=6` 对齐） → 代码核对确认。
- [ ] `tests/e2e/agents/linux-environment.spec.ts`、`tests/e2e/shell.spec.ts`、`tests/e2e/workflows/automation-linux-environment.spec.ts`、`tests/e2e/workflows/automation-linux-approval-revoke.spec.ts`、`tests/e2e/workflows/acceptance.spec.ts`、`tests/e2e/agents/homecli-machines.spec.ts`、`tests/e2e/ssh/independent-runtime.spec.ts` 全量清除 `HUHU_AGENT_PTY_HOST`、`ProtectedLaunchDialog`、`launchProtected`、Go 探针依赖与旧 `***`/拒读断言，全面覆盖 A1–A6（含 HC 实际 `argv`、明文三端一致、Engine 重启重读、工具开/关边界） → 代码核对确认。
- [ ] `scripts/accept-linux-candidate.sh` 通过 `bash -n` 语法检查且不再要求 `[LINUX_PROBE]` Go 二进制；`tests/e2e/helpers/interactive-terminal-probe.mjs` 通过 `node --check` → 命令输出确认。
- [ ] 本票交付报告单列全部未运行的 Playwright E2E spec 与用例名清单（交由 `08` 执行），不将未运行项记为通过。

## 验证入口

运行位置：本票 worktree 仓库根（仅轻语法核对，**本票不跑 Playwright E2E**）：
- `bash -n scripts/accept-linux-candidate.sh`
- `node --check tests/e2e/helpers/interactive-terminal-probe.mjs`
- `rg -n "linuxProtectedPtyEnvironment|HUHU_AGENT_PTY_HOST|HUHU_PROTECTED_LAUNCH_HELPER|launchProtected|homecli-protected-launch" tests/e2e/ scripts/accept-linux-candidate.sh`（期望 0 命中，除负向断言中的包路径/脚本内容字符串外）
- 实际 Playwright E2E 运行交由 Lead 在 `08` 串行执行。
