# 复用与上游对照台账（Issue #28）

遵循项目“强制执行复用优先原则”（[AGENTS.md](../../../../../../../AGENTS.md)）：`① Huhu 现有实现 → ② temp/sources 成熟实现 → ③ 成熟开源依赖 → ④ GitHub 开源项目 → ⑤ 小范围适配 → ⑥ 自行开发`。本单核心是**做减法并回归单一现成后端**，不引入任何新第三方运行时依赖。

## 复用决策清单

| 能力领域 | 选定层级 | 复用对象与固定定位 | 本单适配方式 | 明确淘汰的旧方案 |
| --- | --- | --- | --- | --- |
| 终端进程创建、环境变量合并与 PTY 托管 | ① Huhu 现有实现 + ② 上游参照 | `@huhu/herdr-client` (`packages/herdr-client/src/client.ts:225-395`) + 宿主官方 `herdr-core`；上游参照：`herdr-app@a5b0c750` `src/hc.rs#L359-L377`、`herdr-core@f3add5ce` `crates/herdr-core/src/api/run.rs#L185-L201`（本地 `temp/sources/herdr-app-latest@f1669660`、`temp/sources/herdr-core-latest@779b8639`） | 本机、远端、带启动环境与自动化 Shell 全部复用现有 `client.call("terminal.run", { argv, cwd, env, labels, name })`、`attachTerminal` 与 `terminal.read` | 删除 `native/agent-pty/`（`creack/pty` + `CreatePseudoConsole`）与 `protected-launch-helper.cjs` |
| 启动请求幂等、代次绑定与 Engine 重启对账 | ① Huhu 现有实现 | `plugins/homecli/src/engine/sessions.ts` (`launch-requests/*.json`、`findLaunch`、`reconcile`) 与 `launch-binding.ts` (`launchLabels`、`processBinding`、`sessionGeneration`) | 去除 `nativeStatus` / `nativeCleanup` / `nativeCancelledBeforeStart` 分支，保留原有 HC 对账不变量 | 删除原生宿主 `ISSUED_ONCE`/`RUNNING`/`START_UNKNOWN` 二次状态机 |
| 启动环境与规则环境静态加密存储 | ① Huhu 现有实现 | `packages/kernel/src/credentials/` (`ModuleCredentials`) + `apps/engine/src/module-credential-host.ts` (`@napi-rs/keyring`) | `launch-environment.ts` 与 `automations/src/engine/terminal-environment.ts` 继续用 `ModuleCredentials.use(...)` 解密后直接组装 `env` 传给 HC；去除 `nativeAvailable` 与 `approvedShell` | 不另建新凭据库，也不回退到 `plugins/safe` |
| 工作台启动环境选择控件 | ① Huhu 现有实现 | `plugins/homecli/src/ui/LaunchMenu.tsx` 既有 `<details className="hu-form-advanced">` 与 `.homecli-launch-field` `<select>` 结构（同 L177/L224/L246） + `AgentEnvironmentSettings.tsx` | 复用既有表单控件结构，移除独立 `ProtectedLaunchDialog.tsx` 与 `"使用启动环境…"` 按钮 | 不新增自定义弹窗或新 CSS 规则 |
| 自动化终端运行幂等与外部审批 | ① Huhu 现有实现 | `plugins/automations/src/engine/service.ts` (`autorun-${runId}`、`terminalLaunch`、`reconcileTerminals`) + `external-intents.ts` (`OperationReceipts`) | 去掉 `approved-linux-shell.ts`、`terminalReleasePending` 与 `homecli.sessions.release`，统一通过 HomeCLI 内部直连服务提交 HC | 删除平台分叉（Linux `launchApprovedShell` vs Windows `ProtectedLaunch`） |
| 架构回归护栏机制 | ① Huhu 现有实现 | `oxlint.json` `overrides` + `scripts/lint-*.mjs` + `scripts/check-lint-rules.mjs`（含规则删除反证）+ `scripts/check-ok-class-collisions.test.mjs` (`node --test`) + `apps/desktop/scripts/after-pack.cjs` | 新增 `oxlint` `plugins/homecli/src/**` 规则、`scripts/lint-homecli-terminal.mjs`、`scripts/check-homecli-terminal-boundary.mjs` + `.test.mjs` 及 `after-pack.cjs` 负向检查 | 不引入重型外部架构扫描框架 |
| Linux 交互与环境 E2E 探针 | ⑤ 小范围适配（Node / POSIX） | 仓库已有 Node 24/26 运行时与 `/bin/sh`（与 `tests/e2e/workflows/automation-linux-environment.spec.ts` 一致） | `tests/e2e/agents/linux-environment.spec.ts` 改用轻量 Node/POSIX 探针脚本测试 TTY、resize、关回显/回显、信号退出与合成明文，零 Go 编译依赖 | 删除 `native/agent-pty/tests/linux-fixture/main.go` 与 `HUHU_AGENT_LINUX_PROBE` 参数 |
| 领域不变量检查 | ① Huhu 现有实现 | `.agents/skills/dev-formal-verify-huhu-domains/check.mjs` | 删除 `huhu-plugin.json` 中 2 项旧能力后串行复跑核对能力清单与自动化不变量 | — |

## 依赖净变化

- **新增运行时依赖**：`0`
- **新增开发依赖**：`0`
- **移除工具链与第三方依赖**：整套 Go 1.26 构建链、`github.com/creack/pty v1.1.24`、`golang.org/x/sys v0.50.0`、`golang.org/x/term v0.46.0`（同步从 `docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md` 与所有 GitHub Actions 工作流移除）。
