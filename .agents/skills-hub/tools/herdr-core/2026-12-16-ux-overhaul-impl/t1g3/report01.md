# 票 14 SSH 执行回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g3（Windows 全局 herdr-core，codex-impl-c）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report01.md
- 业务票据 — D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\tasks\14-ssh.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\evidences\14-ssh.md（待 Lead 登记）
- 执行结果 — done，待 Lead 验收

## 成果与运行指针

- 工作目录 D:\Document\code\huhu，基线 93ad02760b728577cff26bc57c62679968165d89。修改留在共享工作树，未提交。业务改动仅在 plugins/ssh 与 tests/e2e/workflows/ssh-workspaces.spec.ts，共 28 个文件。
- ConnectionWorkspace、SshModule、HostSidebar 与 workbench.css 实施 36px 控制栏和 34px Shell 行。连接标签与引擎状态移入主机目录。连接信息可复制地址，操作菜单提供分栏。文件区按实际宽度切换，默认 350px，分隔条步长 16px，Home 取 220px，End 取 560px 与可用宽减 320px 中的较小值。低于 600px 用抽屉，全宽 SFTP 隐藏终端。保留原文件与终端挂载，断开前提示文件传输风险。
- 四处 details 已移除。连接日志仅列时间、跳序与阶段，故障默认展开。外部连接和终端不展示原始编号。快捷文本与广播改用 AnchoredPopover，关闭时撤销预览并支持回焦。
- 实际时间点使用 formatVaultInstant 和工作台有效时区。管理授权仍回传原截止日，按权限契约显示次日零时对应的本库失效时间。FilesPanel 原审计行是字节数，按中文数字格式保留。已按 Modern Web Guidance 核对响应式布局、键盘与焦点处理。
- 本轮仅核对源码与差异。git diff --check -- plugins/ssh tests/e2e/workflows/ssh-workspaces.spec.ts 通过。使用 TypeScript createSourceFile 和 PostCSS parse 读取 28 个改动文件，未见语法错误。检索 plugins/ssh/src/ui 无原生 details、DisclosureSummary 或 toLocale 系列调用。观察由终端交回，无运行附件。

## 未运行的验证

- 依 task01.md 未运行 Vitest、E2E、typecheck、lint、build 或截图。实际像素、明暗和缩放、触摸、减少动画、独立 Web、真实主机指纹变化、仅 SFTP、失败重连、传输中断开与取消待 Lead 验证。
- 定向单测入口在 plugins/ssh/test 下，涉及 workspace-device-layout.test.ts、workbench-motion.test.tsx、connection-drawer.test.tsx、ssh-panels.test.tsx、files-panel.test.tsx、host-sidebar.test.tsx、professional-tracks.test.tsx、file-batch-pointer.test.tsx。
- Lead 隔离执行入口为 pnpm e2e tests/e2e/workflows/ssh-workspaces.spec.ts -g '一个连接切换三种视图保持目录与输入'。

## 阻碍与接续

- 无实施阻碍。共享终端没有本地清屏接口，图标通过当前有输入控制权的终端发送 Ctrl+L，效果取决于远端前台程序，不重开 Shell 或删除回滚记录。
- 严格写范围未包含领域说明及导航，请 Lead 同步 .agents/skills-hub/dev/notes/context/ssh.md 及导航。范围外 tests/e2e/ssh/u10-remote.spec.ts、prototype-workbench.spec.ts 仍引用旧视图、按钮或宽度。shortcuts.spec.ts 和 remaining.spec.ts 的快捷文本浮层定位也需复核。未改清单或业务验收文件。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 定向单测验证：`workspace-device-layout.test.ts`（12/12）、`ssh-panels.test.tsx`（9/9）、`connection-drawer.test.tsx`（15/15）全部通过。
- 接续登记：范围外 E2E 选择器（`u10-remote.spec.ts`、`prototype-workbench.spec.ts`、`shortcuts.spec.ts`、`remaining.spec.ts`）与 `notes/context/ssh.md` 纳入收口批次统一更新。

