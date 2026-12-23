# A07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿验收报告

- **原票**：[07-tasks-visual-conflict-and-host-drafts.md](../tasks/07-tasks-visual-conflict-and-host-drafts.md)
- **分支与提交链**：
  - 实施分支 `feat/a07-tasks-conflict-drafts`（父分支 `feat/workbench-delivery-integration` 基线 `de53933bdad7d6d2394f44dac42ee35c5ba1a96a`）：`7704b669c7ecf388aa3f693b7c601d77b4c375bb`（首版交付）→ `21c49f05fb474118fa5536ec263998c89bd4ea90`（首审 7 项返修）→ `ee445098e13e5046cd779270769f3da09393e3ae`（二轮 R1–R4 修复）→ 终提交 `72f390f90c3a1347f1be2d8adcc8219ee18a8320`（按只读顾问甲方案彻底关闭 R1）
  - 整合双亲合并提交：`3c7e6e2ea7ac5c87c78fac087924073331384324`（`parents = 14b4effb6 72f390f90`，验证树 `b1c164d5a303b503dd430a1ba7eaee48c5678f56`）
- **实施、独立审查与顾问升级回执**：
  - 实施（`t1gn` / `gpt-6.3-astra` `xhigh`）：[report06.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report06.md) · [report07.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report07.md) · [report08.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report08.md) · [report09.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report09.md)
  - 独立审查（`t1gq` / `gpt-6.3-astra` `high`）：首审 [report04.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gq/report04.md)（`REQUEST_CHANGES`：B1/B2 Blocker + M1–M4 Major + N1 Minor）→ 二审 [report05.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gq/report05.md)（`REQUEST_CHANGES`：原 7 项修复，新检出 R1–R4）→ 三审 [report06.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gq/report06.md)（`REQUEST_CHANGES`：R2/R3/R4 关闭，R1 仍留 1 项 Major → 触发规范失败升级）→ 终审 [report07.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gq/report07.md)（**`APPROVE`**，R1–R4 全闭环，0 新问题）
  - 只读顾问升级（`t1gr` / `codex-advisor-1` / `gpt-6.3-astra` `xhigh`）：[report01.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gr/report01.md)（定位面板挂载期根因并给出甲方案，Lead 采纳并追加授权 `workbench.tsx` 与 `workbench-plugin-filter.test.tsx`，落地一次通过终审）
- **平台与环境**：Windows 11 x64，Node `v24.21.0`，pnpm `12.10.1`，Vitest `3.2.7`，空闲 RAM `33.0–34.1 GiB`。

## 交付与实测结果

1. **B8 可视化字段级冲突对比与无损抢救**：
   - `plugins/tasks/src/ui/TaskEditor.tsx` 与 `task-fields.ts` 接入 `@huhu/ui` 的 `<ConflictResolver>` 与 `<KeyValueGrid>`，零裸露原始 `JSON.stringify` 或 `<textarea>`，保留三方合并、取消离开、基于最新版重提与撤回原值保护。
   - 桌面剪贴板 100,000 字符上限防护：按含字段名完整序列化文本实时判定，超限时跳过静默返回的 `huhu:copyText` 给出明确未复制提示，提供基于 `host().saveTextFile` 的动态最新全文无截断另存入口，编辑/采用新版/放弃时同步失效旧提示与过时回执。
2. **新建 vs 已有保存分域与 K06 原意图回查**：
   - 新建任务：失焦、切换、离开与表单字段内按 Enter（含空标签框/加标签后）均不触发 `tasks.create`，仅留草稿，须主动激活确认按钮建单；独立恢复的详情草稿 A 绝不删除无关快速草稿 B；建单含未来提醒且响应丢失时，经原键查回任务 ID 后分页核查已有提醒，仅续办缺失提醒或经 `<ConfirmDialog>` 明确确认放弃已删除任务的本地续办记录，绝不重发建单。
   - 已有任务：完整保留失焦/切换/离开受控写回与撤权拒写，不破坏既有 `alignment-workbench.spec.ts` 契约。
   - K06 回查：断线未决写入在原身份重连后先按原 `intentKey` 经 `EngineClient.readOperation` 查询 `/api/v1/operations`，再 `tasks.read` 对照最新版，绝不换键重发；快速栏按挂载与资源令牌隔离晚到回执。
3. **双宿主离线草稿严格隔离与连接级自动补写（顾问甲方案）**：
   - Web 端：直接复用 `packages/workbench/src/state/browser-drafts.ts` 的 `browserDraftStorage(endpoint, resource)` 按 `(vaultId, draftScopeId)` 严格隔离，切身份后旧稿不可见。
   - 桌面端：`plugins/tasks/src/engine/local-drafts.ts` 新增 `tasks.drafts.read` / `tasks.drafts.write`（`desktopOnly: true`、`exposable: false`、`defaultExposed: false`，落盘 `.huhu/local/task-drafts/`，天然排除在 Git 与备份包外，拒绝链接与只读写入）；`WriteQueue` 零兼容迁至 `plugins/tasks/src/shared/write-queue.ts`。
   - `packages/workbench-app/src/workbench.tsx` 在 `useInsertionEffect` 与 `bindVaultExitScope` 成对装卸 `bindTaskQuickDraftVault(vaultId)`，并在 `PluginFilter` 按桌面 + `ready` + `tasks` `runtimeState === "active"` + `vault.info.readOnly === false` 挂载无界面 `<TaskQuickDraftConnection />`：A 掉线卸载任务页后 `vault`/`window` 均拦截保护；已在 B 时 B 不读写 A 且允许切回 A；回到 A 默认首页（无需打开任务页）立即自动补写最新修订并按原 `idempotencyKey` 核实未知回执，成功后自动放行。
4. **体验修复与验证结果**：
   - `TaskDispatchPanel.tsx` 移除空态占位；`TaskGraphView.tsx` 首帧 `clientWidth=0` 等待非零尺寸后布局；未拆解 `TaskEditor.tsx` 巨石（归 A19）。
   - 实施者定向单测累计：首版 5 文件 **152/152 通过**；一修 6 文件 **184/184 通过**；二修 3 文件 **145/145 通过**；顾问甲方案终修 5 文件 **153/153 通过**（含真实 `WorkbenchApp` + `EngineProvider` + `PluginFilter` + `checkExitParticipants` 的 `workbench-plugin-filter.test.tsx` 9/9 与 `tasks-module.test.tsx` 116/116），定向 Oxlint 0 诊断（0 失败，0 跳过）。
   - Lead 整合树 `wt-integration` @ `3c7e6e2ea` 实跑核验：`check-lint-rules.mjs`（91/91 + 规则删除反证）、`check-css-classes.mjs`（1,742 类 / 55 例外）与 `check-css-duplicates.mjs`（27/27）全部通过。
   - 待 Lead 在 Wave 1 组级门禁与 A24 隔离桌面串行执行的 E2E：
     - `tests/e2e/workflows/tasks-conflict-drafts.spec.ts`（新增 3 条：桌面新建留稿确认单次建单与 Enter 防误提、并发逐字段可视化冲突对比/复制/取消/重提、Web 断线留稿切身份不可见与原键回查）
     - `tests/e2e/workflows/alignment-workbench.spec.ts`（组合 02）、`tests/e2e/workflows/h5-navigation.spec.ts`（T2 / U16）、`tests/e2e/workflows/tasks-layout.spec.ts`（U05）

## 2026-12-23 补验

Windows 独立桌面，`a4a190e3e`，单 worker。原始制品在主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/w1-alignment-{01,02}/`，首跑全部 11 项 9 过 2 失败，复跑只选两项失败场景 2/2 通过。知识库和壳层部分见 [A06](06-notes-inline-find-plaintext-and-editor-fixes.md)。本票覆盖：

- `tests/e2e/workflows/alignment-workbench.spec.ts -g '组合 02'` 两项均过（窄屏跨端、断线回放及撤权拒写；自定义档案与原件读回）。`tasks-layout.spec.ts -g 'U05 中文长标题|U05 详细新建|T2 详情正文'` 3/3 通过，含失焦保存。
- `h5-navigation.spec.ts -g 'U16 网页任务|T2 会话失效'` U16 通过，T2 120 秒超时，失败快照已回到任务列表。既有任务关闭详情即受控保存，不能靠等待“继续编辑”制造未提交状态。`e4ea3132a` 改为核对编辑中且正文仍聚焦时由外部注销会话。T2 复跑通过，另一 Key 不见原稿、原 Key 未确认前是初始正文，显式恢复后屏幕正文更新，桌面读取仍是原版本和原正文。无产品改动，A13 合入后需核对会话处理变化。

## 原实施分支结论

A07 全部交付、顾问升级与四轮独立审查闭环（终审 `APPROVE`），已双亲合入 `feat/workbench-delivery-integration`（`3c7e6e2ea`），**验收通过**。
