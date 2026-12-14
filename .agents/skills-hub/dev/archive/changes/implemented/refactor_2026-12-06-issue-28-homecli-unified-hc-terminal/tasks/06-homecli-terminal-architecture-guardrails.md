# 06 HomeCLI 终端架构回归护栏（oxlint + 交付链检查 + 反证测试）

规格：[spec.md](../spec.md)（[S10](../spec.md#s10-限定范围的架构回归护栏d12)；承担 Issue #28 实施范围 #4 的架构回归检查要求与 A6） · 决策：[D10, D12](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [design.md §6](../design.md#6-防回归护栏详细规格dev-guardrails) · [research.md §6](../research.md#6-误报与严格保留边界清单严禁误删)
交付：建立限定于 HomeCLI 实现与交付链的两层自动化架构回归护栏——`oxlint` 规则（含规则删除反证）与独立交付链检查脚本 `scripts/check-homecli-terminal-boundary.mjs`（配 `node --test` 单测夹具）——并接入根 `package.json` 的 `lint` 与 `test` 脚本，确保未来任何提交重新引入 PTY 分配库、重建 helper 或将其作为 HC 启动目标时立即被拦截，同时对 `plugins/ssh`、`packages/vault`（`koffi`）、`codex-dispatch-helper.cjs` 与历史归档零误报。
直接依赖：
- #24 07 交出根 lint 脚本；本票合入后将文件交 UI08。
- [01 合约、内核与 HomeCLI 统一 HC 引擎](01-contracts-kernel-and-homecli-unified-hc-engine.md)：必需产物为已清理 `native/agent-pty/` 与 HomeCLI 引擎遗留代码的仓库基线。
- [04 交付链清理](04-delivery-chain-packaging-ci-and-notices-cleanup.md)：必需产物为已清理的桌面/Server 打包配置、启动器、`knip.json` 与 CI 工作流。
边界：
- **唯一写入责任**：`oxlint.json`、`package.json`（仅 `scripts.lint` 与 `scripts.test` 行）、`scripts/lint-homecli-terminal.mjs`（拟新增）、`scripts/check-lint-rules.mjs`、`scripts/check-homecli-terminal-boundary.mjs`（拟新增）、`scripts/check-homecli-terminal-boundary.test.mjs`（拟新增）。
- **不得修改**：`plugins/**`、`apps/**`、`packages/**`、`tests/e2e/**`、`.agents/dev/archive/**`。
- **误报红线**：严禁全仓无差别扫描 `.agents/`、`temp/`、`plugins/ssh/`、`packages/vault/` 或 `packages/editor/src/vendor/`；严禁把 `koffi`、`ssh2`、`codex-dispatch-helper.cjs` 或 `ELECTRON_RUN_AS_NODE` 列为全局禁用。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`，实施前复核最新代码）：
- **已有入口**：
  - `oxlint.json`（已有 `jsPlugins` 与 path-scoped `overrides` + `no-restricted-imports` 模式）
  - `scripts/lint-scheduling.mjs`、`scripts/check-lint-rules.mjs`（已有临时沙箱正向/负向与规则删除反证范式）
  - `scripts/check-ok-class-collisions.test.mjs`（已有 `node --test` 独立脚本单测范式）
  - `package.json:8,10`（`lint` 与 `test` 入口）
- **拟新增文件**：
  - `scripts/lint-homecli-terminal.mjs`
  - `scripts/check-homecli-terminal-boundary.mjs`
  - `scripts/check-homecli-terminal-boundary.test.mjs`

## 实施要点

1. **Part A：`oxlint.json` + `scripts/lint-homecli-terminal.mjs` + `scripts/check-lint-rules.mjs`**：
   - 在 `oxlint.json` 新增 `overrides` 覆盖 `["plugins/homecli/src/**"]`，通过 `no-restricted-imports` 禁用 PTY 分配库（`node-pty`、`@lydell/node-pty`、`@homebridge/node-pty-prebuilt-multiarch`、`node-pty-prebuilt-multiarch`、`pty.js`、`ptyw.js`、`conpty`、`node-conpty`、`rust-pty`、`koffi`、`ffi-napi`）与遗留内部路径（`*native-pty*`、`*protected-launch*`）；
   - 新增精简 JS 插件 `scripts/lint-homecli-terminal.mjs`，限定检查 `plugins/homecli/src/engine/**`：
     - 禁止读取 `process.env.HUHU_AGENT_PTY_HOST` / `process.env["HUHU_AGENT_PTY_HOST"]` 与 `HUHU_PROTECTED_LAUNCH_HELPER`；
     - 禁止在 `client.call("terminal.run", { argv: [...] })` 中以包含 `agent-pty`、`huhu-agent-pty` 或 `protected-launch-helper` 的字面量作为 `argv[0]`（放行 `codex-dispatch-helper.cjs` 与普通变量）；
   - 在 `scripts/check-lint-rules.mjs` 新增正向夹具（合法 `codex-dispatch` 与普通 `terminal.run`）、负向夹具（导入 `node-pty`、读 `HUHU_AGENT_PTY_HOST`、`argv[0]` 为 `huhu-agent-pty`）及**规则删除反证**。
2. **Part B：`scripts/check-homecli-terminal-boundary.mjs` + `.test.mjs`**：
   - 导出可参数化根目录的 `checkHomecliTerminalBoundary(rootDir)` 函数（默认 `process.cwd()`），方便单测直接对临时目录夹具运行；
   - 按 [design.md §6.2](../design.md#62-精确扫描边界表) 实现三项精确检查：
     1. 禁止 `native/agent-pty` 目录及 `native/`、`plugins/homecli/` 下存在 `huhu-agent-pty`、`protected-launch-helper.cjs`、`native-pty.*`、`protected-launch.*`；
     2. 检查根 `package.json` 及 `plugins/homecli`、`packages/herdr-client`、`apps/{engine,desktop,server,cli}` 的 `package.json`（`dependencies`/`optionalDependencies`/`devDependencies`）不含匹配 `/^(?:@[^/]+\/)?(?:node-pty|pty\.js|ptyw\.js|conpty|node-conpty|rust-pty)(?:-|$)/` 的依赖（明确允许 `koffi` 与 `ssh2`）；
     3. 对精确白名单交付链文件（`apps/desktop/{electron-builder.yml,scripts/before-pack.cjs,scripts/after-pack.cjs,src/main/engine-supervisor.ts,resources/bin/huhu,resources/bin/huhu.cmd}`、`apps/server/{scripts/package.mjs,bin/huhu}`、`.github/workflows/*.yml`、`knip.json`、`plugins/homecli/src/**`）扫描禁用标记（`HUHU_AGENT_PTY_HOST`、`HUHU_PROTECTED_LAUNCH_HELPER`、`huhu-agent-pty`、`native/agent-pty`、`agent-pty/`、`protected-launch-helper`、`protected-launch/helper`、`NativePtyBroker`、`CreatePseudoConsole`、`creack/pty`、`pty.Open(`）。
   - 接入根 `package.json`：`lint` 追加 `&& node scripts/check-homecli-terminal-boundary.mjs`；`test` 追加 `scripts/check-homecli-terminal-boundary.test.mjs` 至 `node --test`。
3. **验证纪律**：
   - 本票实施者只跑新建与修改的定向规则检查脚本（`node scripts/check-homecli-terminal-boundary.mjs`、`node --test scripts/check-homecli-terminal-boundary.test.mjs`、`node scripts/check-lint-rules.mjs`），全仓 `pnpm lint` 由 Lead 在 `08` 串行运行。

## 验收

- [ ] 对当前已清理的仓库运行 `node scripts/check-homecli-terminal-boundary.mjs` 返回退出码 0，且对 `packages/vault`（`koffi`）、`plugins/ssh`（`ssh2`）、`codex-dispatch-helper.cjs`、`.agents/dev/archive/` 零误报 → 命令输出确认。
- [ ] `node --test scripts/check-homecli-terminal-boundary.test.mjs` 全部通过，逐项证明临时夹具中注入 `native/agent-pty/`、HomeCLI 依赖 `node-pty`、打包配置 `HUHU_AGENT_PTY_HOST` / `protected-launch-helper`、源码 `NativePtyBroker`/`CreatePseudoConsole` 均被拦截，而注入 `koffi`（桌面/Vault）与 `ssh2`（SSH）仍通过 → `node --test` 输出确认。
- [ ] `node scripts/check-lint-rules.mjs` 全部通过，证明新增 `oxlint` 规则拦截 HomeCLI 导入 `node-pty`、读 `HUHU_AGENT_PTY_HOST` 及 `terminal.run` 传 helper `argv[0]`，且规则删除反证成立 → 脚本输出确认。

## 验证入口

运行位置：本票 worktree 仓库根（启动前核对 `MemAvailable ≥ 12 GiB`）：
- `node --test scripts/check-homecli-terminal-boundary.test.mjs`
- `node scripts/check-homecli-terminal-boundary.mjs`
- `node scripts/check-lint-rules.mjs`
