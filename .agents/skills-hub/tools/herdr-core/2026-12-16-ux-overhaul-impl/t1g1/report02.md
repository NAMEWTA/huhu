# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g1
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report02.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul\tasks\08-sessions.md（Lead 登记）
- 执行结果 — done（派发写入范围内已交付，待 Lead 串行验证与业务验收）

## 成果与运行指针

工作目录为 D:\Document\code\huhu，交回时 HEAD 为 93ad02760。改动留在共享工作区，未提交。请一并纳入新文件 plugins/homecli/src/ui/workspace-close.ts。票 13 的机器管理改动保留，未修改 codex-dispatch.ts、dispatch.ts、dispatch-store.ts。

- plugins/homecli/src/ui 下的 HomecliModule、WorkspaceCanvas、TargetWorkspaceCanvas、WorkspaceTabs 与两份样式实现 36px Space 栏和 34px 标签栏。单窗格操作移入标签栏，主区目录保留一处。文件、变更、历史共用工具栏宽度，默认 310px，可在 220–560px 范围内随可用空间调节，支持键盘、窄屏覆盖和退出。接入删除机器后的本机 Space 回退。
- 删除 WorkspaceCloseDialog.tsx、ParkedWorkspaceNotice.tsx 和独立会话预览入口。显式打开时复用已有分栏，未放置时可从空布局创建首个标签。统一处理关闭前的导航失效、相邻焦点、最后一项空态与重新核实。
- plugins/homecli/src/engine 下的 workspace-layout、target-workspaces、sessions、terminal-bridge 及能力描述符按布局版本、进程代次、控制权和子进程核对范围。普通终端请求 Core 终止，按核实结果逐叶提交，布局冲突只重读并重试提交。任务归属由 index 和 remote-task-dispatch 查询，界面调用 tasks.dispatch.stop 与 stop.read，不完成待办。外部进程默认只读，可返回。显式接管入口只对已归入当前已保存 Space 的合格根进程提供，登记于 huhu-plugin.json，接管前后重新核对。
- HcRuntimeStatus 保留脱敏错误复制。HistoryDetail、LaunchMenu、WorkbenchSpaces 使用 Disclosure。HomecliSettingsPage、WorkbenchSpaces、HistoryPanel、HistoryDetail 使用 Vault 时区和 formatVaultInstant。
- 定向单测及指定两份 Playwright spec 已修改。已做源码静态核对、定向 oxfmt 格式化、插件清单 JSON 读取和所辖路径 git diff --check。差异空白检查无报错，未生成运行日志或截图。

### 未运行的验证

按 task02.md 的 worker 限制，以下均待 Lead 安排，未记为通过。

- 定向 Vitest 每次一份。plugins/homecli/test 下的 workspace-lifecycle.test.ts、workspace-canvas.test.tsx、target-workspaces.test.ts、workbench-motion.test.tsx、hc-machines.test.ts、tool-exposure.test.ts。覆盖终止、部分退出、版本冲突、丢回执重查、外部观察及接管、相邻焦点、关闭后迟到数据和任务停止。
- 隔离桌面 E2E。tests/e2e/workflows/p7-sessions.spec.ts 的「关闭最后一个会话不被迟到导航选回」及受影响的 P7 U09 用例。tests/e2e/agents/homecli-machines.spec.ts 的「删除已登记的测试机器并保护本机」「P04 外部终端交互、租约和代次重连」及双机工作区、搜索、断线重连用例。需核对真实 Core 和持久布局。
- 未跑类型检查、lint、样式与作者策略守护、scripts/check-homecli-terminal-boundary.mjs、构建、打包、全量套件、截图或视觉验收。需核对 Claude 浅色 1366×850 终端外框至少 680px、路径一次、390×844 覆盖层、深色、键盘和减少动画。

## 阻碍与接续

- 关闭意图按设备本地的 Vault、机器、Space 保存，不保存控制租约。存储不可用时仅保存在内存，进程重启后无法恢复该内存意图。重入只检查原对象，不重发终止或停止。请实测超时、断网、重启、更换进程代次及并发改布局。任务链未能证实终态时保留原标签，需与后续受控派发票联合验收。外部接管的 Core 标记写入与本地登记分步完成，需覆盖标记写入后断线。
- task02.md 限定写范围，未改领域说明 .agents/skills-hub/dev/notes/context/agent-launch.md 与导航、业务票或证据。请 Lead 同批补齐。范围外 apps/engine/test/agent-workspace.test.ts 约 530、532、568 行仍传旧 terminate 参数，tests/e2e/agents/homecli-terminal-canvas.spec.ts 约 95、223、324 行仍使用仅收起或放入新标签。请 Lead 协调更新，同时复查 tests/e2e/shell.spec.ts 约 2774、2885 行的关闭流程。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- Lead 修复与验证：删除 `HomecliModule.tsx:473` 遗留的未定义调用 `setDetailWidth(600)`，更新 `workbench-motion.test.tsx:280` 断言为 `aria-label="等待输入"`。
- 定向单测验证：`workspace-canvas.test.tsx`（18/18）、`workspace-lifecycle.test.ts`（8/8）、`workbench-motion.test.tsx`（70/70）、`target-workspaces.test.ts`（22/22）全部通过。
- 接续登记：`apps/engine/test/agent-workspace.test.ts`、范围外 E2E 规格与 `notes/context/agent-launch.md` 纳入收口批次统一更新。
