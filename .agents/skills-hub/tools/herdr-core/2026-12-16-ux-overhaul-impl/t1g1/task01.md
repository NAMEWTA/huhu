# task01.md 实施票 01：共享字阶、统一 Vault 时间、抽屉窗控安全区与可访问披露

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g1`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g1`（`codex-impl-a`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report01.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/01-surface.md`
- Lead 回告方式 — 外部 Lead，发布 `report01.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 首次派发（基线 `93ad02760`）

## 目标与输入

完整实施票据 `tasks/01-surface.md`：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/01-surface.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§V）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§01、§02、§05）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`
   - `.agents/skills-hub/dev/notes/context/design-system.md`
   - `AGENTS.md`（未发布阶段零兼容直接替换、样式层/类名/颜色/作者守护约束）
2. 核心交付内容：
   - **Orca 克制共享字阶（`packages/ui/src/styles/tokens.css` 与 `packages/ui/src/styles/`）**：
     - 在默认 `--font-size: 14px` 下，将共享字阶直接更新为：`--fs-page: calc(var(--font-size) * 15 / 14)`（下限 14px）、`--fs-page-title: calc(var(--font-size) * 13 / 14)`、`--fs-section: calc(var(--font-size) * 12 / 14)`、`--fs-body: calc(var(--font-size) * 13 / 14)`、`--fs-list: max(12px, calc(var(--font-size) * 12 / 14))`、`--fs-meta: max(11px, calc(var(--font-size) * 11 / 14))`、`--fs-mono: calc(var(--font-size) * 12 / 14)`，保留 `--fs-editor` 独立阅读字阶不变。
     - 检查 `packages/ui/src/styles/` 中 h1/h2/strong/dialog/drawer/settings/card 等重复放大规则并收敛，保持 4 套主题（Claude/Apple/Notion/Vercel）浅深与 12/14/18 字号、compact/touch 密度全部自洽且遵守 CSS 守护规则（`@layer`、前缀 `hu-`、无裸颜色字面量、不增加 `scripts/css-duplicates-baseline.json` 违例）。
   - **统一 Vault 时刻格式化公共工具（`@huhu/ui` 导出，如 `formatVaultInstant` / `formatVaultDate` 等，并改造 `ScheduleSummary.tsx`、`DateFields.tsx`、`PlanPreviewSave.tsx`、`WorkbenchTimeZone.tsx`）**：
     - 消费有效 Vault 时区，固定 `zh-CN` 与 `h23`（24 小时制，绝不出现英文 AM/PM、绝不在日常 UI 拼 `Asia/Taipei`/`GMT+8`/`UTC`！）。
     - 同年列表展示 `M月D日 HH:mm`，跨年或编辑态带年份 `YYYY年M月D日 HH:mm`；未安排写 `未设置`，不可确定写 `时间暂不可用`。
     - 保留纯日期（`DateFields`、`MonthCalendar`）不跨区折算，以及 `WorkbenchTimeZone` 全局设置页自身的时区名展示。
   - **共享 `SlideDrawer` 桌面窗控安全区（`packages/ui/src/components/SlideDrawer.tsx` & `packages/ui/src/styles/components/overlays.css`）**：
     - 桌面端抽屉内容顶界避开实际桌面标题栏高度（默认 `40px` / 读取真实标题栏 CSS 变量如 `--shell-titlebar-h`），贴右底边优雅滑出，确保关闭按钮 `×` 与首项内容绝不与 Windows/macOS 窗控重叠；Web 端无额外桌面偏移；焦点与 `Esc` 回焦保持可靠。
   - **统一可访问按钮披露组件 `Disclosure`（导出自 `@huhu/ui` 供后续全仓替换 53 处 `<details>`！）并替换 `packages/ui/src/components/Dialog.tsx:322`**：
     - 提供简洁统一的 `<Disclosure label="..." defaultOpen={...} open={...} onOpenChange={...} count={...} ...>` 组件（按钮 + Lucide ChevronRight 旋转指示 + `aria-expanded` + `aria-controls` + 清晰 `:focus-visible` + 减少动效降级），符合 `hu-` 样式规范和 UI 作者策略（`scripts/ui-author-policy.mjs`）！
     - 替换 `packages/ui/src/components/Dialog.tsx` 中的 `<details className="hu-form-advanced">` 为新的 `Disclosure`（保留校验失败自动展开聚焦语义），同时暂保留旧 `DisclosureSummary` 直到后续票完成最后一个消费者迁移（或确认只影响当前范围不破坏其他包编译）。
     - 同时更新 `packages/ui/src/controls.ts` / `packages/ui/src/index.ts` 导出及 `packages/ui/test/` 受影响单测（如 `slide-drawer.test.tsx`、`theme.test.ts`、`schedule-summary` 等）。

## 读写范围与产物

- 可写业务范围（严格限定，勿越界以免与并行 worker 冲突）：
  - `packages/ui/**`
  - `packages/workbench/src/settings/WorkbenchTimeZone.tsx`
  - `packages/workbench/src/PlanPreviewSave.tsx`
  - `packages/workbench/test/appearance-density.test.tsx`（若受字阶断言影响）
  - `scripts/css-duplicates-baseline.json` / `scripts/css-class-exceptions.json`（仅在删减旧条目时清理，**禁止新增例外**）
- 禁止改动：
  - **严禁触碰** `plugins/homecli/**`（由并行 worker `t1g2` 独占）、`plugins/inbox/**`、`packages/contracts/**`、`apps/**`、`packages/workbench/src/shell/**`、`packages/workbench/src/home/**`。
  - **不要执行 `git commit`**，由 Lead 统一提交。
  - **不要运行 `vitest` / `pnpm test` / `pnpm typecheck` / `pnpm lint` / `pnpm build`**（本波次存在并行 worker，遵循根 `AGENTS.md` 单验证名额约定，由 Lead 在波次收束后串行统一执行！你可只用静态阅读仔细核对 TypeScript 类型、导入路径、CSS 层/类/颜色规则）。

## worker 执行约定

按 `tools-herdr-core` 文件协作约定核对 `topic.md`、`manifest.tsv` 与自身 `HC_TERMINAL_ID=t1g1`，完成后按标准格式发布 `report01.md`（说明改动文件、新增导出 API 签名供下游票据复用、已知注意点，以及验证由 Lead 串行执行），并在终端回告 `report01.md` 绝对路径后等待。
