# Task 01 — 受控派遣原因码分类（包内 E2E #5）、`task-dispatch.live.test.ts` 与 `tasks-module.test.tsx:1401`

## 身份与路径
- **共享根**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes`
- **终端地址**：`t1g8`（`codex-fix-dispatch-targets`）
- **代码工作目录**：`D:\Document\code\huhu`
- **回执报告路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1g8\report01.md`
- **基线提交**：`ae4487b8f66fe8e6bdb9b00fe936742b9646987a`

## 背景与真实 CI 失败证据
先阅读 `.agents/skills-hub/dev/notes/errors/release-and-acceptance-pitfalls.md#dispatch-checks` 与 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/retrospective.md`、`spec.md`、`tasks/06-target.md`。

本次需要修复以下 3 处失败：

### 1. Windows & macOS 打包后 E2E 第 5 项失败（`tests/e2e/packaged/packaged.spec.ts:362`）
- 失败断言：
  - 夹具把 `codex` 配置为 `{ command: process.execPath, args: ["--help"] }`（`packaged.spec.ts:324`），运行 `tasks.dispatch.scan` 后轮询 `tasks.dispatch.list`。
  - 期望：`[{ dispatchId: /^scan-/, state: "blocked", reason: "target_unsupported" }]`
  - 实际：`[{ dispatchId: "scan-...", state: "blocked", reason: "target_unavailable" }]`
- **严格约束（见 `retrospective.md`）**：不得削弱 `packaged.spec.ts` 去把 `blocked` 当成通过！必须沿着 `homecli.workspaces.targets` (`plugins/homecli/src/engine/dispatch.ts`) → `sessions.freezeLaunch` (`plugins/homecli/src/engine/sessions.ts`) → `plugins/tasks/src/engine/agent-dispatch-executor.ts` (`Unsupported` 集合与 `targetReadiness`) → `plugins/tasks/src/engine/dispatch.ts` 追查清楚：
  1. 当 `codex` 带自定义参数 `{ command: process.execPath, args: ["--help"] }` 时，`homecli.workspaces.targets` 实际返回的 `reason` 是什么（例如 `controlled_configuration_unavailable`、`HEADLESS_UNSUPPORTED`、`custom_args` 等）？
  2. 为什么之前（v0.0.7）返回 `target_unsupported`，而现在变成 `target_unavailable`？
  3. 核对 `agent-dispatch-executor.ts` 的 `Unsupported` 集合是否遗漏了受控配置/协议不支持的原因码（如 `controlled_configuration_unavailable`、`HEADLESS_UNSUPPORTED`、`claude_bidirectional_stream_required`、`pi_rpc_protocol_unsupported`、`pi_extension_disabled`、`pi_tool_inactive`、`provider_binary_unsafe`、`controlled_home_unsafe` 等，逐一判断每个原因码应归为 `unsupported`（`target_unsupported`，永久不支持受控）还是 `unavailable`（`target_unavailable`，暂时不可用/未安装/会话结束）！）。
  4. 同时确认 `packaged.spec.ts:362` 之后直到 394 行的其余断言（`tasks.automation.receipt`、运行抽屉提示文案等）是否与最新 UI/契约一致。
  5. 在 `plugins/tasks/test/agent-dispatch-executor.test.ts` 或 `apps/engine/test/task-dispatch.live.test.ts` 补一条定向回归测试，精确复现 `{ command: process.execPath, args: ["--help"] }` 经过真实目标查询与派遣执行器产出 `{ state: "blocked", reason: "target_unsupported" }`！

### 2. `apps/engine/test/task-dispatch.live.test.ts:80` 失败（三平台全失败）
- 失败用例：`Tasks production dispatch keeps providers without acceptance evidence unsupported`
- 失败原因：
  - 第 70 行 `vi.spyOn(AgentDetector.prototype, "detect").mockResolvedValue([])` 模拟零已安装 CLI。
  - 第 90 行仍断言 `homecli.workspaces.targets` 包含 `{ mode: "new", available: false, reason: "provider_acceptance_unavailable" }`。
  - 现在 `codex`/`claude`/`pi`/`agy` 四家均已注册驱动，`detect()` 返回空数组时四家诚实返回 `reason: "provider_not_installed"`（同时请核查第 99–101 行创建 `provider: "claude"` 任务在未安装时的 `tasks.dispatch` 结果：应返回 `target_unavailable` 还是 `target_unsupported`？而对于像 `agy` 已检测到但无受控受理通道的情况则应返回 `manual_launch_only` → `target_unsupported`！）。
- 请阅读完整 `task-dispatch.live.test.ts` 第 80–128 行与 `plugins/homecli/src/engine/dispatch.ts` 第 83–106 行，按产品契约修正该测试用例（例如既验证未安装返回 `provider_not_installed`，又验证已检测到无受控通道的 `agy` 返回 `manual_launch_only` 且 `tasks.dispatch` 阻塞为 `target_unsupported` 且不产生幽灵会话与磁盘记录，保持原有权限与安全断言完整不缩水！）。

### 3. `plugins/tasks/test/tasks-module.test.tsx:1401` 失败（三平台全失败）
- 失败用例：`未检测到 CLI 时，Agent 执行字段默认折叠且仍可展开`
- 失败断言：第 1407 行 `expect(fields.hidden).toBe(true)` 实际得到 `false`。
- 请对照 `spec.md` 与 `tasks/06-target.md` 以及 `git diff 93ad02760..0ab3f4b05 -- plugins/tasks/src/ui/TaskEditor.tsx` 查明原因：
  - 是 `TaskEditor.tsx` 在票 06 重构时意外丢失了无 CLI 时的折叠（`Disclosure`），还是票 04/06 明确设计为切换至 Agent 执行方式后直接展示紧凑双栏字段？
  - 以规格和用户已确认原型为准，统一修正 `TaskEditor.tsx` 与 `tasks-module.test.tsx:1401`（若涉及 CSS/HTML，注意先守住 UI 规范，不引入原生 `<details>` 或硬编码颜色）。

## 严格写入边界（不得越界修改）
- 允许修改：
  - `plugins/tasks/src/engine/agent-dispatch-executor.ts`
  - `plugins/tasks/test/agent-dispatch-executor.test.ts`
  - `plugins/tasks/src/ui/TaskEditor.tsx`（仅当规格需要时）
  - `plugins/tasks/test/tasks-module.test.tsx`
  - `plugins/homecli/src/engine/dispatch.ts`（仅当目标原因码分类确需修正时）
  - `plugins/homecli/src/engine/sessions.ts`（仅当 `freezeLaunch` 原因码确需修正时）
  - `plugins/homecli/src/shared/catalog.ts`（仅当原因码文案确需补充时）
  - `apps/engine/test/task-dispatch.live.test.ts`
  - `tests/e2e/packaged/packaged.spec.ts`（仅当下游 UI 断言与新界面不符时；不得弱化 `target_unsupported`！）
- **禁止修改**：`plugins/homecli/src/engine/{claude,pi,agy}-dispatch.*`、`knip.json`、`plugins/automations/**`、`plugins/ssh/**`、`plugins/mail/**`、`apps/engine/test/engine.test.ts`。
- **禁止** `git commit`、**禁止**运行全量 `pnpm test`、`pnpm e2e`、`pnpm build`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`。

## 验证要求（每次仅运行一个单测文件）
串行逐个执行以下定向单测并记录实际通过/跳过数：
1. `pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts`
2. `pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx`
3. `pnpm exec vitest run apps/engine/test/task-dispatch.live.test.ts`
（如 `plugins/homecli/src/engine/{dispatch,sessions}.ts` 有改，再单跑 `pnpm exec vitest run plugins/homecli/test/launch-reconcile.test.ts` 与 `plugins/homecli/test/execution-receipts.test.ts`。）
（若 PowerShell 直接调用 `pnpm` 找不到，可临时将 `D:\.pnpm-store\v11\links\@\pnpm\12.10.1\552f2f898709db023ca2b64c6f13799915484ef190c708ff3cd97b2d81eddc7d\node_modules\@pnpm\exe.win32-x64` 加入 `$env:PATH`。）

## 交付与回执
完成后写入完整报告到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1g8\report01.md`，详细说明 3 项根因、修改清单、定向单测实际结果，以及需 Lead 在打包或 CI 验证的 `packaged.spec.ts` 用例名。
