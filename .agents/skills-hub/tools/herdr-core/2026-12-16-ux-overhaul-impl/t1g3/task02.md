# task02.md 实施票 02（A 部分）：全局右上角向下快捷新建 + 笔记「速记收集」模板 + Q5 快捷键重绑

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g3`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g3`（`codex-impl-c`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report02.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/02-create.md`（本轮完成全局 `+` 与速记模板；全仓 `plugins/inbox` 包/契约整删由下一波 B 部分独享收口）
- Lead 回告方式 — 外部 Lead，发布 `report02.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 01 与票 18/19 均已验收通过（注意勿回退 `shell.css` 刚清理的 `.shell-about-hero h1`）

## 目标与输入

完成票 02 的前半部分（S18 全局快捷新建 + S15 速记收集模板 + Q5 快捷键，严格保持现有 `plugins/inbox` 尚未删除时的编译完整，具体删包留给下一波 B 部分）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/02-create.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§G、§I 中关于全局新建、速记模板与快捷键的条款）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§02、§04、§05）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D10、D12、Q5）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/js/workbench.js` & `prototype/css/{pages,layers,shell}.css`
   - `AGENTS.md`（零兼容、样式层、无裸色、`@huhu/ui/controls`、先查 `zh-modern-web-guidance`）
2. 核心交付内容：
   - **全局右上角向下展开 `+` 快捷新建（S18、规格 G2）**：
     - 升级 `packages/ui/src/components/FloatingActionMenu.tsx`（及所需样式）支持 `direction="down"`（或统一为顶栏右上角锚定向下展开，保留清晰的 `320ms` 展开 + `55ms` 错峰交错动效，支持 `prefers-reduced-motion`、键盘方向键与 Esc 回焦触发按钮，视口溢出自动约束）。
     - 在 `packages/workbench/src/shell/AppShell.tsx` 第二排工具栏右侧（全屏与主题/通知按钮旁，原型 S18 位置）放置全局 `+` 快捷新建按钮（不影响模块标签栏的「打开模块 `+`」）：
       - 动作清单由当前已启用命令动态驱动：新建任务、新建笔记（含直接套用「速记收集」模板的「速记」入口，或按原型 S18/S15 展示任务 / 记账 / 笔记 / 速记直达项）、记一笔（记账）；只读 Vault 或对应模块停用时隐藏/禁用对应项，无可用项时隐藏或给出只读提示。
     - **移除顶栏旧的捕获笔按钮与旧 `QuickCapture` 捕获弹窗入口，删除首页右下角悬浮球（`HomeQuickActions.tsx` 中的右下浮球实例）与首页重复的快捷创建/收件箱统计卡片**（同时将 `HomeModule.tsx:313` 的时间格式化统一为 `formatVaultInstant`）。注意：若外部测试或 `packages/workbench/src/index.ts` 仍有导出引用，请同批清理 `packages/workbench/src/index.ts` 与 `packages/workbench/src/command-palette/**`，但先不要删 `plugins/inbox/**` 文件。
   - **笔记新增「速记收集」内置模板 + Q5 快捷键重绑**：
     - 在 `plugins/notes/src/shared/templates.ts` 与 `plugins/notes/src/engine/index.ts` 新增真正的内置模板 `quick-note`（「速记收集」），使用标准普通笔记创建路径（可自由命名、编辑、保存与重开，取消和重复名不留残件，不是特殊 kind！）。
     - 按已确认的 **Q5**：在 `packages/workbench/src/shortcuts.ts` 与命令面板中，将 `Mod+Shift+N` 从旧的快速捕获重绑到直接创建「速记收集」笔记（若笔记插件停用或只读则安全无副作用）。
   - 同步更新受影响的定向测试：`plugins/notes/test/service.test.ts`、`packages/workbench/test/command-palette-search.test.tsx`，并在 `tests/e2e/workflows/p7-shell.spec.ts` 新增/调整命名用例 `全局新建直达任务与速记`（只写不跑）。
   - 若发现 `packages/workbench-app/src/workbench.tsx` 存在直接引用被删导出导致编译冲突，请先记在 `report02.md` 交由 Lead 在 B 部分同步处理，**勿越权修改 `packages/workbench-app/**`**。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g4`/`t1g5` 100% 互斥）：
  - `packages/ui/src/components/FloatingActionMenu.tsx`、`packages/ui/src/styles/overlays.css`、`packages/ui/src/index.ts`
  - `packages/workbench/src/shell/{AppShell,QuickCapture}.tsx`、`packages/workbench/src/shell/shell.css`
  - `packages/workbench/src/home/{HomeQuickActions,HomeModule}.tsx`
  - `packages/workbench/src/shortcuts.ts`、`packages/workbench/src/i18n/zh-CN.ts`、`packages/workbench/src/index.ts`
  - `packages/workbench/src/command-palette/**`
  - `packages/workbench/test/command-palette-search.test.tsx`
  - `plugins/notes/src/shared/templates.ts`、`plugins/notes/src/engine/index.ts`、`plugins/notes/test/service.test.ts`
  - `tests/e2e/workflows/p7-shell.spec.ts`（只写不跑）
- 禁止改动：
  - **严禁触碰** `packages/workbench/src/health/**`（`t1g4`）、`plugins/tasks/**`（`t1g4`）、`plugins/homecli/**`（`t1g4`）、`plugins/automations/**`（`t1g5`）、`plugins/inbox/**`、`packages/contracts/**`、`apps/engine/**`、`packages/workbench-app/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g3`，完成后发布 `report02.md` 并在终端回告绝对路径与摘要后等待。
