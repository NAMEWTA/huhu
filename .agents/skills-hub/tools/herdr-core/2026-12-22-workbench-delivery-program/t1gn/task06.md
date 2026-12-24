# task06.md A07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task06.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task06.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report06.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\07-tasks-visual-conflict-and-host-drafts.md`（验收报告由 Lead 维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a07-tasks-conflict-drafts`，直接父分支 `feat/workbench-delivery-integration`，已合入 A03 共享原语 `<ConflictResolver>` 与 `<KeyValueGrid>`）
- 接续依据 — 新票 A07（A05 已合入整合分支，`wt-slot-1` 回收复用至新分支）。

## 目标与输入

按 A07 原票（`07-tasks-visual-conflict-and-host-drafts.md`）、`spec.md`、`plugin-experience-blueprint.md`（B8 与第二节第 3 条）、`adversarial-review-codex-r3.md`（M05）与离线原型 `32a9bf4d`（`views-business.js` `renderTasksView`、`app.js` `tasks-*` / `focusout`）完整交付：

1. **前置现代 Web 规范核查**：涉及表单、对话框、焦点、失焦保存与本地存储前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 `search` 与 `retrieve`。
2. **B8 可视化字段级冲突对比（零兼容替换裸露 `JSON.stringify` / `<textarea>`）**：
   - 在 `plugins/tasks/src/ui/TaskEditor.tsx` 接入来自 `@huhu/ui` 的 `<ConflictResolver>`（及按需使用 `<KeyValueGrid>`），以字段级可视化差异表彻底替代裸露原始 `JSON.stringify` 与 `<textarea>`。
   - 保留完整三大恢复路径：复制完整本地草稿抢救（经宿主剪贴板并反馈成败）、取消离开留在原页、基于服务端最新版本重新提交。
3. **严格区分“新建任务”与“已有任务”的保存分域**：
   - **新任务**：编辑态失焦或切换时不自动调用创建接口，仅保存草稿并等待用户主动点击确认创建才建单；
   - **已有任务**：完整保留既有失焦/切换/离开受控写回与撤权拒写行为，**严禁破坏既有 `tests/e2e/workflows/alignment-workbench.spec.ts:137-144,177-195`**。
4. **双宿主严格分域的离线草稿与 K06 原 `intentKey` 回查**：
   - **Web 端**：直接复用 `packages/workbench/src/state/browser-drafts.ts` 的 `browserDraftStorage(endpoint, resource)`（已按 `(endpoint.vaultId, endpoint.host.draftScopeId)` 严格隔离身份并在登出/切换身份时屏蔽旧身份草稿），确保切换登录身份后旧身份草稿绝不可见。
   - **桌面端**：草稿暂存至 `.huhu/local/task-drafts/`（位于 `.huhu/local/` 内，天然排除在 Git 同步与备份包之外；若需在 `plugins/tasks/src/engine/` 或 `window.huhuHost` 侧落地，先核查现有 `window.huhuHost` / `plugins/tasks/src/engine/` 能力，若新增任务本地草稿能力须同步更新描述符、处理器、`huhu-plugin.json`（`exposable: false`）、权限与单测；若需改动 `plugins/tasks/**` 以外的宿主接口文件，请先向 Lead 申请明确授权）。
   - **未决写入原意图回查（K06）**：断线期间产生未决写入（含桌面/Web 离线草稿记录原 `intentKey` 或业务标识）的，在原身份恢复连接后须先按原 `intentKey` 查询 `/api/v1/operations`（复用现有引擎操作查询能力）确认是否已落盘，再对照服务端最新版本决定是已落盘清理草稿还是进入 `<ConflictResolver>` 可视化冲突对比，**绝不换键重发**。
5. **体验与渲染缺陷修复**：
   - 移除 `TaskDispatchPanel.tsx` 空态占位；
   - 修复 `TaskGraphView.tsx` 首帧 `clientWidth=0` 渲染缺陷；
   - **暂不拆解 `TaskEditor.tsx` 巨石与列表虚拟化（归 A19）**。
6. **单测与 E2E spec**：
   - 补全 `plugins/tasks/test/**` 回归单测（字段级可视化冲突对比无 `JSON.stringify`、新建失焦不建单 vs 已有失焦保存与撤权拒写、桌面 `.huhu/local/task-drafts/` 与 Web `(vaultId, principal)` 身份隔离、断线留稿→切身份不可见→切回原身份重连按原 `intentKey` 查 `/api/v1/operations` 再对照最新版、`TaskDispatchPanel`、`TaskGraphView` 首帧宽度）；
   - 编写/扩展对应 Playwright E2E spec（如 `tests/e2e/workflows/tasks-conflict-drafts.spec.ts` 或扩展现有 spec，**不破坏 `alignment-workbench.spec.ts`**；E2E 只写不跑，回执中列名交 Lead 串行执行）。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-1` 内的 `plugins/tasks/**` 与新增/更新的 `tests/e2e/workflows/` 对应 Tasks E2E spec（核查但不削弱 `alignment-workbench.spec.ts`）；如发现确需改动 `packages/workbench/src/state/browser-drafts.ts` 或桌面 preload，须先停下向 Lead 申请追加授权。
- 禁止改动 —
  - 暂不拆解 `TaskEditor.tsx` 巨石（归 A19）；
  - 严禁修改 `packages/ui/**`、`packages/editor/**`、`plugins/notes/**`、`pnpm-lock.yaml`、`.agents/skills-hub/dev/changes/**`；
  - 严禁运行 `pnpm build`/`typecheck`/`lint`/`knip`/`e2e` 或多文件全量 `vitest`、严禁派发子 Agent。
- 预期产物 — 在 `feat/a07-tasks-conflict-drafts` 分支形成干净提交（`git status --short` 为空），原子发布 `t1gn/report06.md`（留空 `## Lead 验收`），列出需由 Lead 执行的 E2E spec 与用例名。

## 验收与验证

- 所有定向单测经互斥锁逐文件串行执行（`TEMP`/`TMP` 指向 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'`）：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/tasks/test/<单个文件>`
- 对本次改动的 TS/TSX 文件跑定向 Oxlint；如改动 CSS 类名，同时跑 `check-css-classes.mjs` 与 `check-css-duplicates.mjs`。
