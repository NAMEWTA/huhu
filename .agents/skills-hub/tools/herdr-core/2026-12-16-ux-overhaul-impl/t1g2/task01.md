# task01.md 实施票 13：Home CLI 远端机器行直接删除并刷新闭环

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g2`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g2`（`codex-impl-b`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\report01.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/13-machines.md`
- Lead 回告方式 — 外部 Lead，发布 `report01.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 首次派发（基线 `93ad02760`）

## 目标与输入

完整实施票据 `tasks/13-machines.md`（对应截图 S17）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/13-machines.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§M）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（S17 与 `HcMachinesDialog.tsx:299,586`）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/js/terminal.js`（`machineList`、`removeMachine`）
   - `AGENTS.md`（零兼容、样式规范、`@huhu/ui/controls` 受限控件规范）
2. 核心交付内容：
   - **行级直接展示「删除机器」入口（`plugins/homecli/src/ui/HcMachinesDialog.tsx`）**：
     - 保护「本机」永不展示删除按钮（引擎侧继续拒绝删除本机请求）。
     - 可管理的远端机器行（包括像 `ubuntu26` 这样的连接失败行！）无需再展开隐藏的维护面板，直接在行末操作区展示清晰可见的「删除机器」按钮（含 Trash2 图标与语义文案/可访问名称）；只读或无桌面管理能力时明确说明限制原因。
     - 弹窗底部（管理弹窗）操作清晰简洁，二次确认对话框明确说明机器名、将解除本机连接与侧栏入口、远端终端与文件及 SSH 主机配置不受影响，且初始焦点落在安全按钮「取消」（`autofocus`），`Esc` 与取消零写入。
   - **替换 `HcMachinesDialog.tsx` 中 2 处原生 `<details>`（L299、L586）**：
     - L299：机器行改为清晰结构化行摘要 + 状态 + 行级删除按钮，次级维护动作（重连/检测更新等）用干净的 `ActionMenu` 或次级行操作承载，不再用原生 `<details>` 藏住删除入口。
     - L586：「近期终端」改用可访问按钮披露（`<button type="button" aria-expanded={...} aria-controls={...}>` + ChevronRight 图标 + 内容区，遵守 `homecli-` 类名前缀与 UI 作者策略，不直接依赖 `t1g1` 尚未提交的新导出）。
   - **移除与刷新闭环（`plugins/homecli/src/engine/hc-machines.ts` 及对应 UI 状态）**：
     - 复用已有 `homecli.machines.change` / `machine.rm` 与中继撤销，防止双击重入，移除前核对机器 id 与名称；中继/移除/清理失败按真实机器列表重查，仍在册时保留入口与重试，不静默吞错。
     - 当前选中机器被删除时自动回退到本机有效 Space，同步刷新弹窗列表、侧栏机器树与派遣候选列表。
   - **更新/补充单测**（`plugins/homecli/test/hc-machines*.test.*` 或相应测试文件）覆盖行级删除入口、本机不可删、取消不写入、确认移除与失败重查。

## 读写范围与产物

- 可写业务范围（严格限定）：
  - `plugins/homecli/src/ui/HcMachinesDialog.tsx`
  - `plugins/homecli/src/engine/hc-machines.ts`
  - `plugins/homecli/src/ui/homecli.css`（仅限机器管理行与披露相关样式，遵守 `@layer modules`、`homecli-` 前缀、无裸颜色字面量）
  - `plugins/homecli/test/` 中与机器管理直接相关的测试文件
- 禁止改动：
  - **严禁触碰** `packages/ui/**`、`packages/workbench/**`（由并行 worker `t1g1` 独占）、`plugins/homecli/src/ui/HomecliModule.tsx`（留给 Wave 2 票 08）、`plugins/ssh/**`。
  - **不要执行 `git commit`**，由 Lead 统一提交。
  - **不要运行 `vitest` / `pnpm test` / `pnpm typecheck` / `pnpm lint` / `pnpm build`**（本波次存在并行 worker，由 Lead 在波次收束后串行统一验证！请仔细静态检查类型、导入与 CSS 规范）。

## worker 执行约定

按 `tools-herdr-core` 文件协作约定核对 `topic.md`、`manifest.tsv` 与自身 `HC_TERMINAL_ID=t1g2`，完成后按标准格式发布 `report01.md`并在终端回告绝对路径与简要摘要后等待。
