# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c4
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c4/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c4/report02.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/05-homecli-ssh-workspaces.md
- 执行结果 — done

## 成果与运行指针

- 分支 `t3/shell` 提交 `dbc4c49a3eab89bac1d2dc5436e8d2610399d9b3`，工作树干净。末行 `Refs: Issue #22 票 05`。
- Home CLI 改动在 `plugins/homecli/src/ui/` 的 `HomecliModule.tsx`、`WorkbenchSpaces.tsx`、`WorkspaceDirectory.tsx`、`WorkspaceCanvas.tsx`、`LiveWorkspaceTerminal.tsx`、`TargetWorkspaceCanvas.tsx`、`WorkbenchPalette.tsx`、`WorkspaceFilesPanel.tsx`、`WorkbenchChanges.tsx`、`ReviewPanel.tsx`、`SessionBrowser.tsx`、`SpaceActionsMenu.tsx`、`HcMachinesDialog.tsx`、`TargetHistory.tsx`、`history/HistoryPanel.tsx`、`homecli.css` 和 `workbench-tools.css`。SSH 改动在 `plugins/ssh/src/ui/` 的 `SshModule.tsx`、`HostSidebar.tsx`、`HostOverview.tsx`、`ConnectionWorkspace.tsx` 和 `workbench.css`。定向测试及专属 E2E 路径列在下方。
- 按已确认原型指纹 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877` 落位。生产沿用 Huhu 的普通工具尺寸、TabStrip、EmptyState、CopyFeedbackButton、工作区与连接能力。Modern Web Guidance 的 search 和 retrieve 覆盖导航归焦、工具尺寸、标签、剪贴板反馈与单行路径截断。产品目标为 Electron Chromium 152 和 Web Baseline Widely available。[T3 Code 固定提交](https://github.com/pingdotgg/t3code/commit/5c9b36d97d1b41777f054ab7707557b455fa5771) · [会话行槽位](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/sidebar/SidebarThreadRow.tsx#L1744-L1812) · [面板方向和缩放](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/chat/PanelLayoutControls.tsx#L112-L197) · [路径复制](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/DiffFilePathCopyButton.tsx#L18-L44)

### 验收条件对应位置

1. `WorkbenchSpaces.tsx:17` 与 `workbench-tools.css:240` 为会话对齐图形、可截短标题、时间和状态，长标题提供完整无障碍名称与可聚焦提示，工作树保留层级。实时会话只显示已取得的真实起始时间。`history/HistoryPanel.tsx:124` 与 `TargetHistory.tsx:125` 将已有固定能力接到本机、远端历史行尾的常驻列，桌面 hover 或 focus 显露图形，触屏保持可达。固定作用于原来的历史记录。
2. `HomecliModule.tsx:1655`、`WorkbenchPalette.tsx:141`、`workbench-tools.css:788` 统一正文边距和工作区工具，文件、Git、预览与审查共享外框并对齐组头，显示能力返回的完整根目录项数、Git 变更文件数和审查评论数。右面板持续显示按下状态。`WorkspaceCanvas.tsx:365` 沿用同一面板头和原终端树，实际分栏图形为 Rows2／Columns2，缩放为 Maximize2／Minimize2。真实 PTY 的边界和输入连续性由 Lead 跑下列 E2E。
3. `HomecliModule.tsx:1784`、`WorkspaceDirectory.tsx:4` 和 `workbench-tools.css:796` 让路径前缀收缩，390px 保留末段与同行按钮。完整路径经桌面宿主或浏览器剪贴板写入。成功后同槽显示 Check 约 1 秒，失败就近提示并可重试。回执绑定会话、目录、窗格与工具面板身份。
4. `HostOverview.tsx:149`、`HostSidebar.tsx` 和 `workbench.css:345` 统一连接、主机下拉、搜索与 SFTP 的控件高度，窄行折行。概览对应 Server、Globe、Clock，SFTP 走原有独立文件视图入口。`HomecliModule.tsx:1886` 与 `SshModule.tsx:884` 接入共享左抽屉。小于 820px 时聚焦当前项、退出后回到触发按钮，820px 恢复桌面。选中已有终端走现有窗格或连接页签，避免为导航重建终端。

### 已运行的验证

下列单测逐文件运行。类型检查、格式化与改动文件 lint 同样使用共享锁 `/home/wta/projects/huhu/temp/dev/verify.lock`。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx` | 9 个通过 |
| `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` | 40 个通过 |
| `pnpm exec vitest run plugins/ssh/test/host-sidebar.test.tsx` | 6 个通过 |
| `pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx` | 11 个通过 |
| `pnpm --filter @huhu/plugin-homecli typecheck` | 通过 |
| `pnpm --filter @huhu/plugin-ssh typecheck` | 通过 |
| `pnpm --filter @huhu/workbench typecheck` | 通过 |
| 改动文件的 `pnpm exec oxfmt`、`pnpm exec oxlint -c oxlint.json` 与 `git diff --check` | 通过 |

Vitest 报告了 workspace 配置弃用、jsdom 对 `<search>` 的提示及 SSH 既有排序测试的 `act` 警告，66 个用例均通过。

## 未运行的验证

| Lead 运行路径 | 用例 |
| --- | --- |
| `tests/e2e/workflows/t3-ui-05-workspaces.spec.ts` | 「T3 homecli 对齐、路径复制回执与真实终端保留」「T3 SSH 同排工具、主机概览和左右断点导航」 |
| `tests/e2e/ssh/prototype-workbench.spec.ts` | 「SSH 主机目录在 819px 左侧打开并可按 Escape 关闭，820px 恢复桌面」 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | 「UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见」 |
| `tests/e2e/ssh/file-properties.spec.ts` | 「A07 从未连接主机打开独立文件管理并单独释放原连接」 |
| `tests/e2e/workflows/acceptance.spec.ts` | 「homecli 历史固定：固定后置顶、重新进入后仍在；取消固定恢复时间顺序（落盘 homecli/pins.json）」 |
| `tests/e2e/agents/homecli-machines.spec.ts` | 「homecli 同名远端历史分别预览和固定，恢复时在所选主机启动」 |

真实 Electron／Web、触屏、视觉对照与 A08 性能轨迹待集成验收。构建、打包、全仓类型检查、全仓 lint、全量测试和截图取证未运行。

## 阻碍与接续

- 交由 Lead 集成与运行上述验收。05 直接使用已合入的 01 和 04。02 的外观密度保存继续由原票负责，05 消费共享 token。
- 清理了 SSH 主机目录独立的 900px 测量和旧布尔开关、`@container ssh-module (max-width: 900px)`、旧显隐组合选择器 `.ssh-workbench[data-narrow="true"] .ssh-sidebar-toggle`、`.ssh-tree-empty`。Home CLI 清理了 `.homecli-machine-empty`、`.homecli-live-terminal-heading > code`、`.homecli-tools-scroll:has(.homecli-history-section)`、旧会话行图标直接子项选择器和原先分散的工具间距。SSH 监控内部还有自己的叠排布局规则。

## Lead 验收

- 2026-12-05 Lead 审阅 `dbc4c49a` 通过，manifest 记 `done`。业务验收见 [evidences/05-homecli-ssh-workspaces.md](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/05-homecli-ssh-workspaces.md)。C 检出无后续票，回收 `t2c4`。
