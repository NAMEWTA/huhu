# 08 整合全量验证、实包启动取证、三平台 CI 核验与归档收尾

规格：[spec.md](../spec.md)（[S01–S10](../spec.md#场景与行为契约)；承担整体验收 A1–A7 全部实机/实包/CI 证据与收尾归档） · 决策：[D01–D14](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [environment.md](../../../../../context/environment.md) · [发布陷阱](../../../../../notes/errors/release-and-acceptance-pitfalls.md) · `dev-huhu-mode`
交付：由 Lead 在回收所有临时 worker/worktree 后的单一干净验收 worktree 上，串行完成全量静态/护栏/领域不变量/单测/E2E/桌面与 Server 实包构建与实启验证、核对 Windows/macOS/Linux 三平台 CI 产出制品、出具包含 Issue #28 四项必需证据的唯一根 `evidence.md`、更新长期知识（`.agents/dev/notes/` 与 `.agents/dev/context/environment.md`），并在合并推送 `origin/main` 后完成 `dev-archive` 归档与资源清理。
直接依赖：
- 随父批次 Wave 7 在同一冻结候选上验收。Release、归档和关闭 Issue 由父编排统一执行一次。
- [05 文档、huhu-guide 与 MCP 接入指南对齐](05-docs-huhu-guide-and-mcp-alignment.md)：必需产物为已更新的产品文档与 `skills/huhu-guide/`。
- [06 HomeCLI 终端架构回归护栏](06-homecli-terminal-architecture-guardrails.md)：必需产物为已接入根 `package.json` 的 `oxlint` 规则与 `check-homecli-terminal-boundary`。
- [07 E2E 规格与候选验收脚本全面改写](07-e2e-and-acceptance-suite-rewrite.md)：必需产物为已改写的全部 E2E 规格、辅助模块、Node/POSIX 探针与 `accept-linux-candidate.sh`。
边界：
- **唯一执行与写入责任（Lead 专属）**：合入 `01`–`07` 至整合分支后的全量验证与修复回归、`.agents/dev/changes/2026-12-06-issue-28-homecli-unified-hc-terminal/evidence.md`、长期知识更新（`.agents/dev/notes/{index.md, context/agent-launch.md, context/tasks-and-automations.md, context/mcp-gateway.md}`、`.agents/dev/context/environment.md`），以及合并后的 `dev-archive` 归档。
- **本机资源与串行硬限制（[AGENTS.md](../../../../../../../../AGENTS.md)）**：
  - 开工前先回收 `01`–`07` 所有不再复用的 worker 与额外 worktree（`git worktree list --porcelain`、`hc ls --all`、`ps` 确认零残留）；
  - 启动任何重负载（`pnpm lint`、逐包 `typecheck`、全量单测、全量 E2E、打包）前核对 `MemAvailable ≥ 20 GiB`、磁盘可用 `≥ 40 GiB` 且使用率 `≤ 85%`、inode `≤ 90%`；
  - 同机一次**只运行 1 项**重负载任务；根 `pnpm typecheck` 为并行脚本，必须由 Lead **逐包串行执行**；Vitest `maxWorkers ≤ 3`，Playwright `workers: 1`；
  - 验收运行应在**干净 detached worktree** 中进行，避免提交文档破坏 `accept-linux-candidate.sh` 的干净工作树校验（见 [发布陷阱](../../../../../notes/errors/release-and-acceptance-pitfalls.md)）。
- **不得误记未运行项为通过**：Windows/macOS 实机 Electron E2E 与 Windows 安装包不含 `huhu-agent-pty.exe` 的验证须由 GitHub Actions CI 实际产出日志与制品清单证实，未取得前明确标为“待 CI 核对”。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`）：
- 领域不变量脚本：`.agents/skills/dev-formal-verify-huhu-domains/check.mjs`
- 候选验收脚本：`scripts/accept-linux-candidate.sh`、`scripts/smoke-linux.sh`、`scripts/smoke-cli.sh`
- 待收尾同步的长期知识：`.agents/dev/notes/index.md:14`、`.agents/dev/notes/context/agent-launch.md:9,16,31`、`.agents/dev/notes/context/tasks-and-automations.md:26`、`.agents/dev/notes/context/mcp-gateway.md`、`.agents/dev/context/environment.md:60`

## 实施要点

按严格串行顺序推进，每步确认零残留进程与内存达标后再进入下一步：
1. **整合与回收前置**：将 `01`–`07` 全部合入整合分支，清理所有 wave worker 与临时 worktree，复测内存与磁盘。
2. **静态、护栏与领域不变量验收**：
   - `pnpm lint`（涵盖 `oxlint`、`check-lint-rules.mjs`、`check-homecli-terminal-boundary.mjs`、`stylelint` 与 CSS 检查）；
   - `pnpm knip`；
   - 逐包串行 `pnpm --filter <pkg> typecheck`；
   - `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`（确认删去 2 项能力后的 `huhu-plugin.json` 清单及自动化门控/发生日志不变量全绿）。
3. **全量单测（含无开发机 PATH 模拟 CI 复测）**：
   - 串行运行 `pnpm test`（含 `node --test scripts/check-homecli-terminal-boundary.test.mjs` 与 Vitest，`maxWorkers <= 3`）；
   - 补跑一次精简 PATH（无开发机 `codex`/`claude`/`go`）的关键单测以防 CI 运行器回归。
4. **开发版真实 E2E 验收（`workers: 1`，设 `HUHU_CODEX_DISPATCH_BIN` 与 `HUHU_HOMECLI_HC_BIN`）**：
   - 重点运行：`tests/e2e/agents/linux-environment.spec.ts`、`tests/e2e/workflows/automation-linux-environment.spec.ts`、`tests/e2e/workflows/automation-linux-approval-revoke.spec.ts`、`tests/e2e/agents/homecli-machines.spec.ts`、`tests/e2e/agents/homecli-candidate.spec.ts`、`tests/e2e/workflows/task-journey.spec.ts`、`tests/e2e/ssh/independent-runtime.spec.ts`，以及全量 E2E 套件（记录任何基线已知失败并按规范对照基线归因）。
   - 跑完后核对 `hc-serve-*`/`hc-hold-*` 单元与临时目录零残留。
5. **真实发行包构建、内容核对与实包启动（Linux 桌面包 + Linux Server 包）**：
   - 在完全未设置 `HUHU_AGENT_PTY_HOST` / `HUHU_PROTECTED_LAUNCH_HELPER` 且无 `native/agent-pty` 的环境下构建 Linux 桌面 AppImage/unpacked 与 Linux 独立 Server tarball；
   - 核对 `after-pack.cjs` 通过，逐项列举并断言桌面包与 Server 包内不含 `huhu-agent-pty`、`protected-launch-helper.cjs`、`agent-pty/`、`protected-launch/` 及旧环境变量；
   - 实包运行 `scripts/accept-linux-candidate.sh`（至少覆盖 `package`、`native`、`rule`、`homecli`、`tasks`）与 `tests/e2e/workflows/linux-server-package.spec.ts`（确保桌面包与 Server 包各自真实启动并验证通过）。
6. **跨平台 CI 制品核验与四项强制证据交付**：
   - 推送分支/合入 `main` 后跟踪 `.github/workflows/{ci.yml, preview-platforms.yml, release.yml}`，确认 Windows x64、macOS Apple Silicon、Linux x64 与 Linux Server 全部绿灯且无 Go 构建步骤；
   - 核对 Windows 与 Linux 发行包制品清单均不含 `huhu-agent-pty`、`huhu-agent-pty.exe`、`protected-launch-helper.cjs`；
   - 在本 Change 根写入唯一 `evidence.md`（引用 `evidences/01`–`07`），显式汇总 Issue #28 要求的四项实测证据：① Windows/Linux 包内容核对；② HC 实际启动目标（`argv` 与进程）；③ 一次真实交互会话结果；④ 一次真实无人值守运行结果（过程原件与日志保存于项目根 `temp/dev/2026-12-06-issue-28-homecli-unified-hc-terminal/`，不把大文件提交进 Git）。
7. **长期知识更新、归档与收尾**：
   - 更新 `.agents/dev/notes/{index.md, context/agent-launch.md, context/tasks-and-automations.md, context/mcp-gateway.md}` 与 `.agents/dev/context/environment.md`（移除 Go 1.27.1 行并刷新 HomeCLI / 自动化事实）；
   - 按 `dev-huhu-mode` 执行 `dev-archive` 归档，确认 `origin/main` 同步、清理已合入分支与临时 worktree，并用 `git worktree list --porcelain`、`hc ls --all`、`df -h`、`df -i` 复核收尾状态。

## 验收

- [ ] **A1**：Windows 与 Linux 实际发行包内容核对记录齐全，均不含 `huhu-agent-pty`、`huhu-agent-pty.exe`、`protected-launch-helper.cjs` 或旧环境变量注入；普通交互、带环境交互、无人值守 Shell 三条路径均有 HC 实际 `argv` 及目标进程证据 → `evidence.md` + CI/本地日志核实。
- [ ] **A2**：本机与远端 Shell 及交互式 Agent 启动、键入、粘贴、无换行提示、分栏 resize、中断、退出、后台运行、重新附着与原生回显/关回显均通过实测 → `linux-environment.spec.ts` + `homecli-machines.spec.ts` + `homecli-candidate.spec.ts` 结果核实。
- [ ] **A3**：手工输入与启动环境的合成字符串在直接 HC、HomeCLI 终端与已授权 CLI/MCP `sessions.output` 三端明文一致；保持 Core 与会话存活重启 Engine 后重读仍返回同一明文 → `linux-environment.spec.ts` + `sessions.test.ts` 结果核实。
- [ ] **A4**：固定命令按桌面批准的修订和工作区执行。同一意图只启动一次，撤销后仍可查原会话与回执。核对 `automation-center.spec.ts` 和 `fixed-terminal-plan.test.ts`。
- [ ] **A5**：外部 `hc` worker 发现、既有会话重附着、受控 Codex 任务派遣/问答/停止/回执（`#17`）及 MCP 工具开放/未开放双态与外部传入 `environment` 拒权全部通过 → `homecli-candidate.spec.ts` + `task-journey.spec.ts` + `tool-exposure.test.ts` + `linux-environment.spec.ts` 结果核实。
- [ ] **A6**：在无 `native/agent-pty`、无 Go 与无旧环境变量条件下，`pnpm lint`（含护栏与反证）、`pnpm knip`、逐包串行 `typecheck`、`dev-formal-verify-huhu-domains/check.mjs`、全量单测、桌面包与 Linux Server 包构建及实包启动均通过 → 全套命令退出码 0 核实。
- [ ] **A7**：根 `evidence.md` 已汇总四项必需证据，长期 `.agents/dev/notes/` 与 `environment.md` 已同步，三平台 CI 绿灯且资源/worktree/残留进程全部回收。

## 验证入口

运行位置：干净 detached 验收 worktree（启动前 `free -h` 确认 `MemAvailable ≥ 20 GiB`，`df -h` / `df -i` 确认卷余量达标）：
- 静态与护栏：`pnpm lint`、`pnpm knip`、逐包串行 `pnpm --filter <pkg> typecheck`、`node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`
- 全量单测：`pnpm test`
- 开发版与实包 E2E：`pnpm e2e ...`（`workers: 1`，带 `HUHU_CODEX_DISPATCH_BIN` 与 `HUHU_HOMECLI_HC_BIN`）、`scripts/accept-linux-candidate.sh`、`tests/e2e/workflows/linux-server-package.spec.ts`
- 三平台 CI：`gh run watch` / `gh run view` 核对 `ci.yml`、`preview-platforms.yml` / `release.yml` 的 Windows / macOS / Linux 制品与包内检验结果。
