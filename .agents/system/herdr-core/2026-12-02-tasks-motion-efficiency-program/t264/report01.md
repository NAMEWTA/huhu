# mo10 执行回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 执行身份 — `t264 / codex-mo10 / task01.md`
- 派发单 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t264/task01.md`
- 回执 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t264/report01.md`
- 工作树 — `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`
- 分支与版本 — `feat/wave-motion`，基线 `7d525c2f`，交付提交 `825cd5eb9d08b047e283057e827a021991746632`
- 业务验收 — `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/10-ssh-homecli-system.md`
- 执行结果 — **blocked**。白名单内的实现已提交，外壳生命周期与通知旧 CSS 清理有范围冲突。

## 成果与运行指针

| 模块 | 规则与代码位置 |
| --- | --- |
| SSH | 01/15 在 `SshModule.tsx` 用 `MasterDetailPane` 连接分组管理和 `HostOverview`，窄侧返回恢复原行焦点及目录滚动。03 在 `ConnectionWorkspace.tsx` 只淡化右侧工具内容，终端 DOM 在该区域之外。05 主机编辑走 `HostEditorDialog.tsx` 的 `FormDialog`，转发配置走 `ForwardingPanel.tsx` 的 `Dialog`。06 左侧主机抽屉改用 `SlideDrawer`。07/13 密钥、已知主机、转发、快捷文本、高亮规则由对应面板的行尾入口或滑动进入确认，持久写入回执成功后收行。高亮规则确认只更新设备设置草稿，显式保存才写入。09 `TransferCenter.tsx` 绑定传输状态分类。11 `HostImportDialog.tsx` 保留文件与已预览的选择，在 `StepFlow` 两步之间返回。14 `HostDirectory.tsx`、`WorkspaceLibrary.tsx`、`MonitorDashboard.tsx`、`ShortcutPanel.tsx`、`TerminalHighlightSettings.tsx` 共用排序手柄、方向键和上下移。主机手动排序按同组及置顶状态划分，采用单列手柄拖动。 |
| HomeCLI | 05 Space、机器和环境表单继续走共享 `Dialog`。07 在 `HcMachinesDialog.tsx` 单独确认移除机器，并补齐 Space 删除、审查意见删除的安全焦点。09 `history/HistoryFilters.tsx` 接入提供方分类。13 `AgentEnvironmentSettings.tsx` 用带名称的滑动行，环境移除成功回执后收起。 `HomecliModule.tsx` 和 `TargetWorkspaceCanvas.tsx` 让当前布局内已访问分栏保留同一终端实例，普通标签选择及抽屉操作绕开 `CrossfadeSwitch`。 |
| Versioning | 03 `VersioningModule.tsx` 保留已访问的历史、Git、同步与冲突节点，历史输入和同一冲突会话的手工编辑可回读。07 `ConflictView.tsx` 对包含删除的冲突方案做确认，`sync/GitAuthPanel.tsx` 确认清除认证。 |
| 插件中心 | 01/15 `DiscoverPanel.tsx` 连接现有发现列表和扩展详情，保留原安装权限确认。03/09 `PluginCenterModule.tsx` 接入分区渐变和状态筛选。07 卸载弹窗显式聚焦「取消」。 |
| 网关 | 03 `GatewayModule.tsx` 淡化主分类，`McpSourcesPanel.tsx` 淡化 MCP 目录类型并保留来源面板。05 MCP 导入沿用 `McpSourceDialogs.tsx`，`WebSharePanel.tsx` 在创建邀请前打开居中确认，`ToolPolicyCatalog.tsx` 在居中过滤弹窗点「应用」后才更改条件。07 撤销令牌、清空审计和移除 MCP 认证经确认。13 `SshHostGrants.tsx` 的管理授权支持滑动、行尾以及直接入口，失败或取消保留对象，成功才收行。 |
| 设置、健康与通知 | 03 `SettingsModule.tsx` 让已访问设置页随当前模块保留挂载，页间返回能恢复草稿。07 `StoragePage.tsx` 补齐搜索索引清除确认。06 `NotificationBell.tsx` 使用右侧 `SlideDrawer`，与工作台导航、SSH 左侧抽屉共用互斥。通知可跳到健康中心。清已读直接按结果刷新，再平滑移除列表内容。 |

路径以工作树为根。SSH、HomeCLI、Versioning 的组件分别位于对应 `plugins/*/src/ui/`，系统组件位于 `packages/workbench/src/` 的对应目录。

### 删除的旧实现

- 移除 SSH 左侧抽屉的绝对定位、该抽屉独立遮罩、Esc 监听及数据属性开关。右侧工具区的窄屏布局遮罩仍由连接工作区使用。
- 移除通知的 Popover 触发器、Portal、弹层头尾和关闭逻辑。旧弹层选择器的归属见下面的阻碍。
- 移除 SSH 主机目录的 HTML 拖放和原上下移代码，替换工作区模板、监控顺序、快捷文本、高亮规则各自的移动函数。移除快捷文本的行内二次删除按钮。
- 移除 HomeCLI 历史筛选胶囊和旧样式，分页使用共享按钮。移除 HomeCLI 标签缓存的三标签及八分栏淘汰限制，缓存仍限定为当前布局中已访问的分栏。
- 移除 SSH 导入时在同一表单展开预览的分支和网关筛选 Popover 专用样式。

### 已运行验证

均使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock`。Vitest 每次仅运行一个文件。

| 文件 | 结果 |
| --- | --- |
| `plugins/ssh/test/workbench-motion.test.tsx` | 7 通过。五处排序的长按、Esc、拖动、方向键和下移一致，另含高亮确认零写入、导入分步往返。 |
| `plugins/ssh/test/host-sidebar.test.tsx` | 4 通过，含窄屏主机目录回焦及滚动保留。 |
| `plugins/ssh/test/connection-drawer.test.tsx` | 11 通过，含切右侧面板时终端输入节点、选区和活跃实例数量。 |
| `plugins/ssh/test/ssh-panels.test.tsx` | 6 通过，含传输分类及转发面板既有操作。 |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 6 通过，含标签切换保持同一终端节点、输入和选区。 |
| `plugins/versioning/test/workbench-motion.test.tsx` | 2 通过，含历史草稿、冲突手工编辑、减少动效与删除确认。 |
| `packages/workbench/test/system-motion.test.tsx` | 6 通过，含三种抽屉互斥、设置草稿、200ms 渐变与切换减少动效、插件发现进退、网关分类筛选和授权撤销。 |

改动文件的 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint` 均通过。五项静态检查 `check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates` 均通过。Workbench、SSH、HomeCLI、Versioning 的单包 `typecheck` 均通过。单包校验借用主检出中与当前 vendor 源一致的 Cordis 和 Cosmokit 声明文件，临时链接已回收。[串行验证日志](/home/wta/projects/huhu/temp/dev/mo10-t264/verification-final.log) · [发现页 CSS 最终复核](/home/wta/projects/huhu/temp/dev/mo10-t264/discover-css-final.log) · [收尾检查](/home/wta/projects/huhu/temp/dev/mo10-t264/cleanup.log)

### 未运行验证

四份 Playwright spec 已编写或更新，按派发约定由 Lead 运行。真实 PTY 尺寸、网络会话与物理触控仍需生产入口验收。

- `tests/e2e/ssh/lifecycle.spec.ts` — 「mo10 SSH 窄窗目录返回恢复焦点，工具切换和通知抽屉保留原终端」。
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts` — 「mo10 HomeCLI 四个终端标签切回时保持原实例与会话」。
- `tests/e2e/workflows/write-and-restore.spec.ts` — 「写作与恢复：批注、版本、恢复，重开后一致」中的版本页草稿往返。
- `tests/e2e/shell.spec.ts` — 「mo10 设置换页保留草稿，工作台和通知抽屉互斥」及「保险箱：本机 Web 邀请加入后可初始化、锁定并解锁」中的邀请取消路径。

## 阻碍与接续

1. `packages/workbench/src/shell/AppShell.tsx` 在离场动画结束后卸载此前活动的 SSH 或 HomeCLI 模块。模块内设置、工具区和抽屉已保留终端 DOM。切到外壳「设置」模块再回来的 PTY DOM 生命周期仍需要外壳负责人修改。这条路径与派发单要求的跨设置保活存在差距，处于写入白名单之外。
2. `packages/workbench/src/shell/shell.css` 中的 `.shell-notification-popover` 与旧头尾规则还需外壳负责人清理。实现和测试已确认旧通知弹层没有挂载。这个 CSS 文件同样在写入白名单之外。
3. 白名单外的旧 E2E 还有旧交互假设。 `tests/e2e/ssh/shortcuts.spec.ts` 把快捷文本确认查在编辑表单内，`tests/e2e/agents/homecli-machines.spec.ts` 用按钮组查历史筛选，`tests/e2e/workflows/mcp-aggregation.spec.ts` 依赖勾选即时应用，一些 Web 邀请 spec 和 `tests/e2e/ssh/workbench.ts` 按创建后立即显示链接。需要随整合更新。

## Lead 验收

- 2026-12-02 17:14 Lead 核对：`825cd5eb` 已落在 `feat/wave-motion`，白名单内 7 组单测 42/42 通过、4 包 typecheck 与全部 CSS/lint 检查通过。派发新鲜 reviewer 独立审查 `7d525c2f..825cd5eb`；同时派发 `codex-mo08-shell-fix` 在 `wave-motion` 一并修复 `mo08` 3 项审查缺陷及本报告指出的 2 项外壳收尾（`AppShell.tsx` 保持已打开 SSH/HomeCLI 标签终端保活、`shell.css` 清理旧通知弹层样式）；白名单外旧 E2E 断言随 Stage 1 整合统一更新。回收 `t264`。

### Modern Web Guidance

已按技能运行 `search` 和 `retrieve`。按项目原型记录的 Electron 44.9.1 / Chromium 152 核对桌面能力，Web 使用共享原语内已有的检测和退化路径。

- **`move-dom-element-without-losing-state`** 我让终端继续渲染原 keyed DOM，避免移出再挂载丢失焦点和终端选区。指南指出普通移动会让元素先离开 DOM（“the browser implicitly removes the element”）。
- **`navigation-drawer`** 我复用原生模态抽屉来接管背景惰性、Esc 和回焦，保持宽屏 SSH 的正常侧栏（“use a `<dialog>` element opened with `showModal()`”）。
- **`dialog`** 我显式给危险确认的「取消」传入初始焦点引用，避免原生对话框先聚焦头部的关闭按钮（“put `autofocus` on the safe action”）。
- **`forms`** 我让导入向导保留原文件输入，返回时仍可继续核对；切换步骤后的焦点由 StepFlow 管理（“navigate backwards and forwards between pages without losing previously entered data”）。
- **`responsive-design`** 我用主从原语的容器宽度切换布局，保持窄屏返回时的滚动和触发行（“adapt to their parent container’s size”）。
- **`swipe-to-reveal`** 我使用共享行原语的滑动和可用键盘访问的行尾按钮，两种入口都打开确认（“Visible button elements are an accessible alternative”）。
- **`dynamic-sort`** 我让五处排序的拖动和键盘提交同一组业务 ID，保持键稳定和 DOM 顺序一致（“Reorder the existing DOM nodes”）。
- **`motion`** 我依赖共享原语对系统和 Vault 减少动效的处理，测试覆盖播放途中切换后立即落位（“Always respect reduced motion preferences”）。
