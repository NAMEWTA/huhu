# task01.md 实施票 18 与 19：网关、设置、保险箱、知识库与版本模块减噪、披露统一与时间对齐

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g5`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g5`（`codex-impl-e`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\report01.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/18-permissions.md` 与 `tasks/19-knowledge.md`
- Lead 回告方式 — 外部 Lead，发布 `report01.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 01 已交付 `@huhu/ui` 导出的 `Disclosure`、`formatVaultInstant` 与 Orca 共享字阶（并特别提示 `plugins/notes/src/ui/KnowledgeLifecycle.tsx` 的 `TimeQueryField` 需接入 `useWorkbenchTimeZone().zone`）

## 目标与输入

完整实施票据 `tasks/18-permissions.md` 与 `tasks/19-knowledge.md`：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/18-permissions.md` & `tasks/19-knowledge.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（全仓 53 处披露表及时间清单）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§V）
   - `AGENTS.md`（零兼容、CSS 层/类名/颜色/作者策略）
2. 核心交付内容：
   - **票 18：网关、主机访问、关于/存储设置与保险箱（5 处披露全清理 + 统一时间）**：
     - `packages/workbench/src/gateway/GatewayModule.tsx:162`（D：改用 `@huhu/ui` `Disclosure` 承载显式「开发者测试台」，保留权限与测试结果）
     - `packages/workbench/src/gateway/SshHostGrants.tsx:225`（R：去掉原生 `<details>`，直接清晰展示各主体实际权限、拒绝原因与精确的 Vault 投影到期边界，使用 `formatVaultInstant(..., { includeYear: true })`，绝不改变后端权限到期语义！）
     - `packages/workbench/src/settings/AboutPage.tsx:85`（D：改用 `Disclosure` 展示第三方声明，保留完整文本）
     - `packages/workbench/src/settings/HostAccessPage.tsx:123`（D：高级选项改用 `Disclosure`）与 `HostAccessPage.tsx:296`（X：不常显技术 Key ID，保留按需核对指纹）
     - 统一 `McpSourcesPanel.tsx`、`SshHostGrants.tsx`、`HostAccessPage.tsx`、`StoragePage.tsx`、`plugins/safe/src/ui/SafeModule.tsx` 中的用户可见时刻改用 `formatVaultInstant`，并收敛页面过大标题到共享字阶（注意不要改动 `StoragePage.tsx` 中涉及 Inbox 统计的行，或仅处理时间格式化，Inbox 整删由紧接着的票 02 专门收口！）。
   - **票 19：知识库 UI、查看器与版本冲突（4 处业务披露清理 + 2 处编辑器正文保留 + 统一时间）**：
     - `plugins/notes/src/ui/KnowledgeJobs.tsx:158`（X：移除技术详情折叠，保留当前步骤、清晰错误和重试）
     - `plugins/notes/src/ui/KnowledgeSearch.tsx:498`（X：移除技术详情折叠，保留匹配来源）
     - `plugins/notes/src/ui/KnowledgeWiki.tsx:246`（X：移除技术详情折叠，保留来源与更新时间）
     - `plugins/versioning/src/ui/conflicts/ConflictView.tsx:325`（D：三方比较基线改用 `Disclosure`，保留内容选择）
     - **保留不动（K 项）**：`packages/editor/src/vendor/open-knowledge/app/src/editor/components/{Accordion,Callout}.tsx` 属于用户文档 Markdown 正文折叠组件，**禁止修改**！
     - **接入 Vault 时区与时间投影**：
       - 修复 `plugins/notes/src/ui/KnowledgeLifecycle.tsx` 中 `TimeQueryField` 缺少 `timeZone` 的问题，接入 `useWorkbenchTimeZone().zone`！
       - 统一 `plugins/notes/src/ui/{HomeWidget,KnowledgeAgent,KnowledgeJobs,KnowledgeLifecycle,KnowledgeMemory,KnowledgeWiki}.tsx`、`viewers/{FileViewer,ImageAndUnknown}.tsx` 与 `plugins/versioning/src/ui/VersioningModule.tsx` 中的时刻显示改用 `formatVaultInstant`。
       - 保留知识库文档正文阅读字阶独立，仅收敛侧栏/面板/作业/检索中的突兀大标题。
   - **同步更新直接受影响的测试文件**（如 `plugins/notes/test/`、`plugins/versioning/test/conflicts.test.ts`、`packages/workbench/test/` 中断言旧 `<details>`/`<summary>` 的测试）。

## 读写范围与产物

- 可写业务范围（严格限定，与正在并行运行的 `t1g1`/`t1g2`/`t1g3`/`t1g4` 100% 互斥）：
  - `packages/workbench/src/gateway/**`
  - `packages/workbench/src/settings/{AboutPage,HostAccessPage,StoragePage}.tsx`
  - `plugins/safe/src/ui/**`、`plugins/safe/test/**`
  - `plugins/notes/src/ui/**`、`plugins/notes/test/**`（**禁止改动** `plugins/notes/src/shared/templates.ts` 与 `plugins/notes/src/engine/**`，留给票 02！）
  - `plugins/versioning/src/ui/**`、`plugins/versioning/test/conflicts.test.ts`（**禁止改动** `plugins/versioning/src/engine/**`！）
- 禁止改动：
  - **严禁触碰** `packages/ui/**`、`packages/editor/**`、`plugins/homecli/**`、`plugins/tasks/**`、`plugins/ssh/**`、`plugins/mail/**`、`plugins/ledger/**`、`plugins/inbox/**`、`apps/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g5`，完成后发布 `report01.md` 并在终端回告绝对路径与摘要后等待。
