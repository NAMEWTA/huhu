# 20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解

规格：[spec.md](../spec.md) 第一、三节（M2 5k SFTP ≤ 50ms）、[decisions.md](../decisions.md) D-05（HomeCLI 与 SSH 严格隔离）、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第二节第 5–6 条（M08/F30）、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第四节。
共享上下文：[plan.md](../plan.md) 共享上下文（`homecli` 与 `ssh` 绝不共享连接、凭据、书签或派遣状态；`dot-progress` 严格挂载真实字节传输）。
影响关系：彻底治理全仓最大的巨石组件 `HomecliModule.tsx`（3,019 LF）及 HomeCLI/SSH 合计 10 个 >950 LF 文件，落地 5,000 行 SFTP 虚拟化与断点续传体验；与 `19`/`21`/`22` 路径完全隔离，可按主机资源并行推进。
交付：
1. **HomeCLI 与共享终端（`plugins/homecli`）**：空 Space 态改用 `<EmptyState>` + 主 CTA + `<ShortcutKbd>`；精简 310px 右栏重复导航；重命名/历史确认弹窗补齐取消、Enter 提交与行内错误；`TerminalView` 搜索条换用 `@huhu/ui` 控件补 `1/N` 计数、断连遮罩补重连入口、观察模式徽标避让底行 TUI、`onTerminalInput` 迁入 `useRef`；关闭标签清理 `visitedTabs` 与 6 个 ref `Map`；消除 `HistoryPanel` 因无关 Space 变化整树重载；移除 `terminal-bridge.ts:13-92` 遗留压测代码并为 pre-attach 队列加有界背压；补齐 `workbench-tools.css` 顶行 `@layer` 声明；替换自造 `WorkbenchMenu.tsx`；收敛 4 套重复 Provider Dispatch；拆解 4 个 >950 LF 文件：`HomecliModule.tsx`(3,019)、`sessions.ts`(1,583)、`workbench-tools.css`(1,373)、`homecli/engine/index.ts`(1,176)。
2. **远程连接（`plugins/ssh`）**：保持与 HomeCLI 严格隔离；精简分栏顶栏次要按钮入 `ActionMenu`；废除畸变坐标的 CSS `zoom` 改真实 `fontSize + fit()` 且不再误发全局 `APPEARANCE_CHANGED`；左侧主机栏接 `AdjustableSeparator`；**SFTP 书签明确落盘为设备本地每 Vault 每主机范围（`.huhu/local/ssh-bookmarks.json`，换主机严格隔离、不随 Git 外发，M08）**；文件预览改独立抽屉不再塞长表最底；流量格式化为 KB/MB/GB；命令框支持忽略大小写与键盘导航；**5,000 行 SFTP `FileTable` 虚拟化 + 单一共享上下文菜单 + `useMemo` 排序**；接入 `dot-progress`/`matrix-check` 真实可控字节传输与断点续传（消费 `10` 偏移续传与 `18` 动效原语）；非可见 SSH 标签暂停 500ms 目录跟随与 1s 流量轮询；审计日志异步尾部读取、递归搜索受控并发；移除 `ConnectionWorkspace` `appendChild` DOM 搬移与 `FloatingMenu.tsx`；补齐 `ssh/workbench.css` 首行 `@layer`；拆解 6 个 >950 LF 文件：`manager.ts`(1,848)、`SshModule.tsx`(1,359)、`capabilities.ts`(1,317)、`ssh/engine/index.ts`(1,254)、`workbench.css`(1,112)、`FilesPanel.tsx`(1,037)。
直接依赖：[10](10-engine-vault-and-transport-hardening.md) 的 `HerdrClient` 信用合并与 SSH 续传偏移修正；[11](11-builtin-plugin-registry-and-format-baseline.md) 的 120 列格式化基线；[15](15-design-system-v2-themes-and-typography.md) 的 Design System v2 与 Q3-Mono-A；[18](18-command-palette-q2a-dynamic-island-and-motion.md) 的 `dot-progress`/`matrix-check` 与 `ActionMenu` 0ms 派发原语。**体验放行前提**：须待用户最终确认本 Change 与固定原型版本。
边界：唯一写入者覆盖 `plugins/homecli/**`、`plugins/ssh/**` 及共享 `TerminalView` 组件；严禁合并 `homecli` 与 `ssh` 状态存储或把 `.huhu/local/ssh-bookmarks.json` 暴露进 Git 同步。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——HomeCLI（`views-ops.js` `renderHomecliView`）与 SSH 5k 虚拟 SFTP + `dot-progress` 续传 + 弹出归位（`views-ops.js` `renderSshView`、`app.js` `ssh-*`），已验截图 `08`（见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`plugins/homecli/src/ui/{HomecliModule.tsx,WorkbenchMenu.tsx,workbench-tools.css}`、`plugins/homecli/src/engine/{sessions.ts,index.ts,terminal-bridge.ts:13-92}`、`TerminalView.tsx:295,554`、`plugins/ssh/src/engine/{manager.ts,capabilities.ts,index.ts}`、`plugins/ssh/src/ui/{SshModule.tsx,FilesPanel.tsx,FileTable.tsx,FloatingMenu.tsx,workbench.css}`。

## 实施要点
- 5,000 行 SFTP 虚拟化必须专门覆盖 **5,000 项下的键盘上下定位、滚动出视口后的菜单目标准确性、批选、右键共享菜单、换主机书签隔离、中断续传跳过已传偏移、以及弹出独立终端窗与归位返回**（M08）。
- 废除自造 `WorkbenchMenu.tsx` 与 `FloatingMenu.tsx`，统一换用 `@huhu/ui` 0ms 派发 `ActionMenu`；`workbench-tools.css` 与 `ssh/workbench.css` 首行补齐七层 `@layer`。

## 验收
- [ ] HomeCLI 空态、观察模式避让、标签关闭资源回收、有界 pre-attach 队列、移除压测代码与 4 套 Provider 收敛通过单测；HomeCLI 与 SSH 隔离验证无状态串扰。
- [ ] SSH 5,000 项 SFTP 首屏渲染目标 ≤ 50ms（对比 [01](01-perf-baselines-e1-e3.md) E2 基线），实测仅挂载可视窗口 DOM 行，键盘定位、滚出后菜单目标、每主机 `.huhu/local/ssh-bookmarks.json` 隔离、中断断点续传（`dot-progress`）、非可见标签停轮询与弹出窗归位全部通过单测及拟新增 E2E spec。
- [ ] 本票 10 个 >950 LF 文件全部按职责拆解完成，CSS 首行 `@layer` 与 `check-css-classes.mjs` 全绿。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/{homecli,ssh}/test/<文件>`；提交 E2E spec 名单交 Lead 串行执行。
- Lead 在隔离环境复测 5k SFTP 首屏耗时并与 E2 基线对照。
