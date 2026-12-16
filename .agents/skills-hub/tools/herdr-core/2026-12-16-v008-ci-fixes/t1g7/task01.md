# Task 01 — Home CLI 受控驱动跨平台修复（Linux/macOS/Windows）与 `knip.json` 助手入口

## 身份与路径
- **共享根**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes`
- **终端地址**：`t1g7`（`codex-fix-homecli-drivers`）
- **代码工作目录**：`D:\Document\code\huhu`
- **回执报告路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1g7\report01.md`
- **基线提交**：`ae4487b8f66fe8e6bdb9b00fe936742b9646987a`

## 背景与真实 CI 失败证据
1. **Ubuntu 普通 CI (`49776420520`) `pnpm knip` 失败**：
   ```
   Unused files (3)
   plugins/homecli/src/engine/agy-dispatch-helper.cjs
   plugins/homecli/src/engine/claude-dispatch-helper.cjs
   plugins/homecli/src/engine/pi-dispatch-helper.cjs
   ```
   三份助手脚本已被桌面 `apps/desktop/electron-builder.yml`、运行时 `apps/desktop/src/main/engine-supervisor.ts` 与服务端 `apps/server/scripts/package.mjs` 按路径分发，但 `knip.json` 的 `workspaces["plugins/homecli"].entry` 目前只登记了 `src/engine/codex-dispatch-helper.cjs`。
2. **Ubuntu 发行工作流 (`49776432636`) `pnpm test` 中 3 份驱动测试在 Linux 大面积失败**：
   - `plugins/homecli/test/claude-dispatch.test.ts`：在 `stamp()` (`src/engine/claude-dispatch.ts:128`) 抛 `provider_binary_unsafe`（`s.mode & 0o022n !== 0n`）。
   - `plugins/homecli/test/pi-dispatch.test.ts`：在 `stamp()` (`src/engine/pi-dispatch.ts:128`) 抛 `provider_binary_changed`（`info.mode & 0o022n !== 0n`）。
   - `plugins/homecli/test/agy-dispatch.test.ts`：在 `stamp()` (`src/engine/agy-dispatch.ts:127`) 抛 `controlled_configuration_unavailable`（`s.mode & 0o022n !== 0n`）。
   - **直接根因**：Linux（Ubuntu 默认 `umask 0002`）下新建或包管理器安装的正常文件权限为 `0664` / `0775`，包含 group-write 位 `0o020`。`0o022n` 连 group-write 一并拒绝，导致 Ubuntu 运行器和大量真实 Linux 安装在协议探测前直接失败（而 Windows 跳过该分支、macOS 默认 `umask 0022` 未触发）。

## 任务要求
1. **更新 `knip.json`**：在 `workspaces["plugins/homecli"].entry` 中补充登记：
   - `"src/engine/claude-dispatch-helper.cjs"`
   - `"src/engine/pi-dispatch-helper.cjs"`
   - `"src/engine/agy-dispatch-helper.cjs"`
2. **全面审计并修复 3 套受控驱动（Claude / Pi / AGY）与 3 份 helper 的跨平台实现**（对照 `plugins/homecli/src/engine/codex-dispatch.ts` 与 `codex-dispatch-helper.cjs`）：
   - 修复 `stamp()` 在非 Windows 平台对普通 `0664`/`0775`（`umask 0002`）文件的误杀：改为拒绝 world-writable（`(mode & 0o002n) !== 0n`），保留普通文件（非符号链接/非常规文件）与元数据指纹校验；核对是否还需校验 symlink（`lstatSync` vs `statSync`）以防实机中 `/usr/local/bin/claude`、`nvm`/`homebrew`/npm shim 是指向目标二进制的符号链接！（**重点核查**：如果真实 Linux/macOS 上 `claude`/`pi`/`agy` 是 symlink，`stamp()` 应对 `realpathSync(file)` 做常规文件校验，不要误杀合法 symlink，但要记录真实目标与路径并拒绝 world-writable！）
   - 核查 `pipe()` / 控制 IPC 在 Linux 与 macOS 上的实现：对照 `codex-dispatch.ts` 与 `codex-dispatch-helper.cjs`，确认 `claude-dispatch.{ts,cjs}`、`pi-dispatch.{ts,cjs}`、`agy-dispatch.{ts,cjs}` 在非 Windows 平台是合法的 Unix Domain Socket 路径（且不超 104/108 字节限制、位于隔离控制目录内、权限受控），而不是误把 `\\.\pipe\...` 直接用在 Linux/macOS 上！
   - 核查 `privateDirectory()` / `isolatedDirectories()` 在 Linux（含 `/tmp`、`umask 0002`、macOS `/var -> /private/var`）下的路径规范化、权限检查与跨提供者全局目录重叠保护（保留 `overlapsGlobalAgentConfig` 安全不变量，保留 AGY Q6 生产安装诚实返回 `manual_launch_only`）。
   - 核查测试夹具（`claude-dispatch.test.ts`、`pi-dispatch.test.ts`、`agy-dispatch.test.ts`）是否存在 Windows 假设，必要时补齐跨平台权限/POSIX 模式边界断言。

## 严格写入边界（不得越界修改）
- 允许修改：
  - `knip.json`
  - `plugins/homecli/src/engine/claude-dispatch.ts`
  - `plugins/homecli/src/engine/claude-dispatch-helper.cjs`
  - `plugins/homecli/src/engine/pi-dispatch.ts`
  - `plugins/homecli/src/engine/pi-dispatch-helper.cjs`
  - `plugins/homecli/src/engine/agy-dispatch.ts`
  - `plugins/homecli/src/engine/agy-dispatch-helper.cjs`
  - `plugins/homecli/test/claude-dispatch.test.ts`
  - `plugins/homecli/test/pi-dispatch.test.ts`
  - `plugins/homecli/test/agy-dispatch.test.ts`
- **禁止修改**其他任何文件（`dispatch.ts`、`sessions.ts`、`codex-dispatch.*`、`plugins/tasks/**` 等由其他 worker 负责）。
- **禁止** `git commit`、**禁止**运行全量 `pnpm test`、`pnpm e2e`、`pnpm build`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`。

## 验证要求（每次仅运行一个单测文件）
串行逐个执行以下 3 个定向单测并记录实际通过/跳过数：
1. `pnpm exec vitest run plugins/homecli/test/claude-dispatch.test.ts`
2. `pnpm exec vitest run plugins/homecli/test/pi-dispatch.test.ts`
3. `pnpm exec vitest run plugins/homecli/test/agy-dispatch.test.ts`
（若本机 PowerShell 直接调用 `pnpm` 找不到，可临时将 `D:\.pnpm-store\v11\links\@\pnpm\12.10.1\552f2f898709db023ca2b64c6f13799915484ef190c708ff3cd97b2d81eddc7d\node_modules\@pnpm\exe.win32-x64` 加入 `$env:PATH`。）

## 交付与回执
完成后写入完整报告到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1g7\report01.md`，注明：
- 修改的文件清单与逐项跨平台审计发现（`stamp`、symlink、Unix socket、`privateDirectory`、`knip.json`）；
- 3 个定向单测的实际命令与精确结果；
- 未运行项（Lead 统一跑 `knip`/`lint`/`typecheck`/全量测试与 Linux CI）。
