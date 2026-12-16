# task03.md 实施票 09：统一多提供者受控派发契约、修复 Codex 生产端到端派发与 Home CLI 唯一标签投影

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g3`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g3`（`codex-impl-c`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report03.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/09-codex.md`（并为紧接的票 10 Claude / 票 11 Pi / 票 12 AGY 铺设统一的多提供者受控驱动接口）
- Lead 回告方式 — 外部 Lead，发布 `report03.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 06（Q1 任务临时目录 `space-task-<32hex>` 与 `execution-targets.ts`）、票 07（任务执行卡与健康中心十项容量）与票 08（Home CLI 唯一标签放置、代际关闭与导航）均已验收通过！

## 目标与输入

彻底修复 S08「Agent CLI 派发失败、无法正确到达 Home CLI 插件模块」的六段断裂，落地票 09 的共用契约与 Codex 生产路径，同时暴露清晰的多提供者受控驱动接口供票 10/11/12 接入：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/09-codex.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（§S08 的失败链 1–6）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§D1–D4、§C、§A）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D05、D07、Q1–Q3、Q6）
   - `t1g4/report02.md`（Q1 `space-task-<32hex>` 临时目录授权与 `execution-targets.ts` 交接说明）
   - `AGENTS.md`（零兼容、安全边界、不得触碰用户 `~/.codex` 或全局 `CODEX_HOME`）
2. 核心交付内容：
   - **修复断裂 1（发现与受理统一口径）**：
     - 在 `plugins/homecli/src/engine/dispatch-store.ts` 将 `provider` 枚举扩展为 `z.enum(["claude", "codex", "pi", "agy"])`（注意：不要修改 `packages/contracts/src/native-history.ts`，保持原生历史枚举不凭空扩展！）。
     - 在 `plugins/tasks/src/ui/execution-targets.ts`、`plugins/tasks/src/ui/TaskEditor.tsx`、`plugins/tasks/src/engine/agent-dispatch-executor.ts` 与 `plugins/tasks/src/engine/dispatch.ts` 中，确保所有四个提供者（`codex`/`claude`/`pi`/`agy`）的本机/远端候选均统一以 `tasks.dispatch.targets` 的实际受理能力与原因作为单一事实源：
       - 将拒绝码明确区分并映射为面向用户的可读原因（如未安装、缺少受控配置/协议桥接、版本或能力不支持、仅支持手动启动、会话忙、远端离线、目录未授权、只读资料库），不再全部折叠成一句「此 Agent 或会话目标不支持受控派遣」。
       - 保留未冻结/已冻结重试边界：不把 `busy`、`unknown`（首写后回执未知）与 `not_sent`（明确未发）合并重试；写后未知不自动重发。
   - **修复断裂 2 & 3 & 4（Codex 生产自发现 + 协议核验替代死板单版本白名单 + 多提供者受控驱动接口）**：
     - 核查 `apps/desktop/src/main/engine-supervisor.ts` 与 `plugins/homecli/src/engine/index.ts`：
       - **无需改动 `apps/engine/src/boot.ts`（正在由 `t1g1` 清理 inbox）**：`homecli/src/engine/index.ts` 在 `opts.codexDispatch` 已传入（或从 `api.vault.stateDir` 推导出受控根）时，当未显式指定环境变量 `HUHU_CODEX_DISPATCH_HELPER` / `HUHU_CODEX_DISPATCH_BIN` / `HUHU_CODEX_DISPATCH_HOME` 时，自动落回：
         - `helper`：模块内置的 `path.join(import.meta.dirname, "codex-dispatch-helper.cjs")`（`engine-supervisor.ts` 继续向打包桌面端传递打包后的 helper 路径）；
         - `binary`：从 `detector.locate("codex", settingsStore.get())?.path` 动态解析；
         - `home`：在 `opts.codexDispatch.root` 下创建并维护隔离的私有运行目录（如 `path.join(opts.codexDispatch.root, "codex-home")`），绝不与 `~/.codex` 或 `process.env.CODEX_HOME` 重叠，且保持原有权限/安全检查！
       - 若环境变量显式配置了 `HUHU_CODEX_DISPATCH_*`（含现有测试与夹具），优先沿用原配置，零破坏既有安全约束与测试！
       - 在 `plugins/homecli/src/engine/codex-dispatch.ts` 中：
         - **保留**原有的 SHA-256 哈希核对（`WindowsNativeChoiceSha256` / `LinuxNativeChoiceSha256`）用于标记已认证的 `nativeChoiceBridge` 证明与 `workspace-write` / 原生恢复高权限边界；
         - 对于普通受控 `read-only` 新建（`mode: "new"`）及本机/跨平台生产运行：不再因为 `codex --version` 不是字面量 `codex-cli 0.171.0`（例如本机实际是 `codex-cli 0.178.0`！）就无条件拒绝！改为解析 `codex-cli <major>.<minor>.<patch>`（要求 `>= 0.170.0`）并探测 `app-server` 能力（或实测协议握手），在三平台（Windows/macOS/Linux）均可建立真实 `codex-app-server-v1` 受控会话，同时不降级高风险权限（如 `workspace-write` 仍严格受审批与沙箱核验保护，且哈希变化/桥接不匹配/版本过旧时给出明确具体原因码而非含糊拒绝）。
     - **抽象统一的多提供者受控驱动接口（供下一波票 10 Claude / 票 11 Pi / 票 12 AGY 直接插入）**：
       - 解除 `plugins/homecli/src/engine/dispatch-store.ts:91`、`dispatch.ts`、`sessions.ts`、`index.ts` 中 `transport === "native"` 写死 `provider === "codex"` 的限制！
       - 在 `plugins/homecli/src/engine/` 新增清晰的 `controlled-provider.ts` 接口（定义 `ControlledProviderDriver`：`provider`、`adapterId`、`modes`、`prepare(...)`、`start(...)`、`submit(...)`、`answer(...)`、`stop(...)`、`reconcile(...)`、`readPendingReports(...)`、`checkCapabilities(...)` 等统一契约），让 `CodexDispatch` 作为首个完整实现的 driver 接入统一调度器与回执轮询器，并允许 `index.ts` 通过 `Map<AgentId, ControlledProviderDriver>` 同时登记 `codex`、`claude`、`pi`、`agy`！
   - **修复断裂 6（受控派发后在 Home CLI 建立唯一可见放置标签 + 定向导航 + Q1 临时目录关联）**：
     - 当 `AgentDispatch` 经 `launchNew` 启动受控会话并完成创建时，在 `plugins/homecli/src/engine/sessions.ts` / `dispatch.ts` / `workspace-layout.ts` 中，**确保为该受控会话在目标 Space 的工作区布局中幂等放置一个唯一可见标签**（利用 `placeSession` / `requestId` 幂等，不产生重复标签，不抢夺用户当前前台焦点！）；对于 Q1 的任务临时目录（`space-task-<32hex>`），正确关联并允许从任务详情「定位原会话」进入该受控会话视图，同时不把临时目录并入常用 Space 列表。
     - 当用户在 Home CLI 关闭该标签（×）或从任务详情点击停止时，通过同一 `generation` / `runId` / `stopId` 只结算一次，不重复发送停止，也不自动勾选完成待办。
   - **同步测试与命名 E2E 用例（只写不跑）**：
     - 更新并扩展定向单测：`plugins/tasks/test/agent-dispatch-executor.test.ts`、`plugins/homecli/test/remote-task-dispatch.test.ts`、`plugins/homecli/test/launch-reconcile.test.ts`（覆盖自动发现、>=0.170 版本校验、错误码细分、唯一标签放置、写后未知不重发、× 与任务停止只结算一次、多提供者驱动注册）。
     - 在 `tests/e2e/workflows/p7-sessions.spec.ts` 新增命名用例 `Codex 受理后定位与任务返回同一会话`（只写不跑）。

## 读写范围与产物

- 可写业务范围（与并行中的 `t1g1` 票 02B 严格 100% 互斥）：
  - `apps/desktop/src/main/engine-supervisor.ts`
  - `plugins/homecli/src/engine/**`（可新增 `controlled-provider.ts`）
  - `plugins/homecli/src/shared/catalog.ts`
  - `plugins/homecli/src/ui/HomecliModule.tsx`（仅限 Q1 临时目录会话导航/定位所需最小改动，勿破坏票 08 布局与关闭逻辑！）
  - `plugins/homecli/test/**`
  - `plugins/tasks/src/engine/agent-dispatch-executor.ts`、`plugins/tasks/src/engine/dispatch.ts`
  - `plugins/tasks/src/ui/TaskEditor.tsx`、`plugins/tasks/src/ui/execution-targets.ts`
  - `plugins/tasks/test/agent-dispatch-executor.test.ts`
  - `tests/e2e/workflows/p7-sessions.spec.ts`（只写不跑）
- 禁止改动：
  - **严禁触碰** `apps/engine/src/boot.ts`、`packages/contracts/**`、`packages/kernel/**`、`packages/vault/**`、`packages/ui/**`、`packages/workbench/**`、`packages/workbench-app/**`、`plugins/inbox/**`、`plugins/notes/**`、`plugins/automations/**`、`plugins/tasks/src/engine/index.ts`、`plugins/tasks/src/ui/TaskDetail.tsx`（以上均由 `t1g1` 负责票 02B）。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g3`，完成后发布 `report03.md`（清晰说明 `controlled-provider.ts` 的接口签名以便下一波 `t1g4`/`t1g5`/`t1g2` 直接并行实现 Claude/Pi/AGY 适配器！）并在终端回告绝对路径与摘要后等待。
