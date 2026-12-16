# task01.md 实施票 14：SSH 远程连接合一控制栏、可调文件抽屉与四处披露清理

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g3`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g3`（`codex-impl-c`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report01.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/14-ssh.md`
- Lead 回告方式 — 外部 Lead，发布 `report01.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 01 已交付 `@huhu/ui` 导出的 `Disclosure`、`formatVaultInstant` 与 Orca 共享字阶

## 目标与输入

完整实施票据 `tasks/14-ssh.md`（对应截图 S13）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/14-ssh.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§S）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§01、§02、§04）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（S13 与 4 处 SSH `<details>` 及时间调用点）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/js/terminal.js`（`sshPage`、`rightPanel`）与 `prototype/css/terminal.css`
   - `.agents/skills-hub/dev/notes/context/ssh.md` 与 `AGENTS.md`（SSH 与 Home CLI 严格独立、CSS 层/类名 `ssh-`/无裸色/UI 作者策略）
2. 核心交付内容：
   - **极简合一控制栏与最大化主操作区（S13）**：
     - 彻底压缩 `ConnectionWorkspace.tsx` + `workbench.css` 中占用过高的多行主机信息盒与独立模式栏：整合为一行 36px 紧凑控制栏（侧栏开关 + 状态点 + 主机名/用户端口 + `Shell / 并排 / SFTP` 分段切换 + 连接信息/详情触发器 + 断开/重连），路由/监控/隧道/传输/分栏等次级工具收纳在清晰的操作或右侧面板中。
     - Shell 标签条仅占 34px，清空输出采用非破坏性图标；SFTP 独占模式隐藏空终端占位；并排模式右侧文件栏默认 350px、范围 220–560px，复用 `AdjustableSeparator` 支持拖动与键盘方向键/Home/End；切视图/调宽/切目录不重连、不丢终端滚动与 SFTP 传输状态。
   - **治理 4 处 SSH 原生 `<details>` 披露**：
     - `ConnectionWorkspace.tsx:120`（D：改用 `@huhu/ui` `Disclosure` 展示连接日志，故障时直达并脱敏）
     - `SshModule.tsx:864,888`（X：移除裸技术详情，直接提炼用户可修复的原因）
     - `TerminalActions.tsx:64`（P：改用 `ActionMenu` / 锚定浮层，关闭回焦触发点）
   - **统一 Vault 时间格式化**：
     - 将 `plugins/ssh/src/ui/` 中审计表列出的时间格式化点（`AuthenticationDialog`、`Authorizations`、`ConnectionWorkspace`、`FilePropertiesDialog`、`FileTable`、`FilesPanel`、`HostOverview`、`MonitorSidebar`、`ReconnectSchedule`、`SshModule`、`SshSharedTools`、`TerminalRecordings`）统一迁移至 `@huhu/ui` 的 `formatVaultInstant`（消费 `useWorkbenchTimeZone().zone`），彻底消除英文 AM/PM 与分散时区文本。
   - **同步更新 `plugins/ssh/test/` 受影响单测与 `tests/e2e/workflows/ssh-workspaces.spec.ts` 对应断言**（只改不跑 E2E）。

## 读写范围与产物

- 可写业务范围（严格限定）：
  - `plugins/ssh/**`
  - `tests/e2e/workflows/ssh-workspaces.spec.ts`（只更新，不运行）
- 禁止改动：
  - **严禁触碰** `packages/**`、`plugins/homecli/**`、`plugins/tasks/**`、`plugins/mail/**`、`plugins/ledger/**`、`apps/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g3`，完成后发布 `report01.md` 并在终端回告绝对路径与摘要后等待。
