# 04 工作台壳层减噪、首页、命令面板、通知与 Web/H5 手机体验

规格：[spec.md](../spec.md#s03--壳层减噪无闪切-vault搜索稳态与手机-h5-一等体验)、[design.md](../design.md#四多视口手机-h5-与深浅色成立标准)、[decisions.md](../decisions.md)（D01、D06、D08、D09、D10、D11、D13）
共享上下文：[research.md](../research.md)（Shell / Home / Launch / CommandPalette / Notifications / Desktop / Web 章节）、[guide.md](../guide.md)
交付：把工作台公共外壳、首页、启动页、快速捕获、命令面板、通知抽屉与桌面/Web H5 宿主入口全面打磨至无冗余噪声、无白屏重载、全反馈闭环与 320px/390px 手机一等体验。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md) 与 [03 唯一 Toast / 浮层 / 手势原语](03-overlays-popovers-and-interruptible-primitives.md) 已落地 `packages/ui`。 同时接 UI02 公开接口与#21 09 的深链、H5 与共享 WorkbenchApp；与 UI07 按目录共用同一写者、提交和证据。
边界：接手 `packages/workbench-app/src/workbench.tsx` 后负责宿主级反馈（含原桌面退出保存），同时写入 `packages/workbench/src/{shell,home,command-palette,notifications,launch}/**`、`packages/workbench/src/i18n/zh-CN.ts`（壳层/首页/通知词条）、`apps/web/**`、`apps/desktop/src/{main/index.ts,renderer/main.tsx}` 及对应测试；不触碰 `settings/`、`plugins/`、`health/`、`gateway/`（归票 `05`）。
当前代码指针（`main@b2b1352b`）：
- `packages/workbench/src/shell/{AppShell.tsx,ShellBars.tsx,QuickCapture.tsx,VaultMenu.tsx,VaultSwitchDialog.tsx,shell.css}`
- `packages/workbench/src/home/{HomeModule.tsx,Dashboard.tsx,FocusCard.tsx,HabitsCard.tsx,dashboard.css}`
- `packages/workbench/src/command-palette/CommandPalette.tsx`
- `packages/workbench/src/notifications/{NotificationBell.tsx,ReminderToasts.tsx}`
- `packages/workbench/src/launch/{LaunchPage.tsx,WorkbenchTourDialog.tsx}`
- `apps/web/{index.html,src/main.tsx,src/session-screen.tsx,src/session-screen.css}`
- `apps/desktop/src/{main/index.ts,renderer/main.tsx}`

## 实施要点
1. **顶层唯一 Toaster 与壳层减噪（D01、D06、D10）**：
   - 将唯一 `<WorkbenchToaster>` 提升至顶层外壳，移除 `ReminderToasts.tsx:39` 与 `apps/desktop/src/renderer/main.tsx:146` 的重复实例（`SettingsModule` 由票 `05` 同步移除）；`AppShell` `notice` 改走统一 Toast。
   - 移除 `shell.css:3117-3122` 隐藏提示的 `display: none` 黑名单，源头精简 JSX 无用副标题。
   - Web 端 `AppShell.tsx:458` 去掉不可点的 `<ChevronDown>` 与按钮外观；无侧栏页面隐藏侧栏切换按钮；移除顶栏常驻版本徽标（含 Web 长串）与底栏静态「Vault 文件读写」；健康状态仅异常/启动中显现。
   - 桌面 `BrowserWindow` 改 `show: false` + `ready-to-show` 消冷启闪屏，并按 `decisions.md`（D10）对齐桌面 `minWidth` 与窄屏抽屉断点。
2. **无闪切 Vault、快速捕获与启动页（D08、D09）**：
   - `VaultSwitchDialog` 先查 `collectDirtyDocs()` 与备份门禁，干净直切免弹窗；用 React 状态 + Query 缓存切换取代 `window.location.reload()`；补齐 `busy`/`loading`。
   - `QuickCapture` 按 Esc/取消保留草稿，提交传 `busy` + `loading`，成功弹「已收集到收件箱 · 查看」Toast，加操作提示 placeholder。
   - `LaunchPage.tsx:163` 错误关闭图标改为 `X`；新建/示例/导入支持在非空父目录自动建子目录；启动加载态改用专用柔光骨架/品牌加载器（弃用带收件箱图标的 `EmptyState`）。
3. **命令面板、首页与通知**：
   - `CommandPalette`：stale-while-revalidate 保留旧结果消除「没有找到结果」频闪；放开 1 字中文搜索；外部命令 `.catch()` 显式报错；输入展开与下拉面板补齐 `AnchoredPopover` 进出动画。
   - `HomeModule` / `Dashboard` / `FocusCard` / `HabitsCard`：欢迎卡可关闭且避免双 primary 按钮冲突；布局备份/恢复移入编辑态；`ActivityCard` 映射中文模块名；`Dashboard` 修复预览展示卡片标题而非 UUID、修复两处条件卸载 Dialog；`HabitsCard` 换 `IconButton(X)` + 删习惯 5s 撤销 + 补 `tabular-nums` + 勾选微动效；`FocusCard` 空闲隐藏 Reset、进行中 Reset 加确认/保护、按钮补 `loading` 与计时呼吸提示。
   - `NotificationBell` & `ReminderToasts`：统一 Vault 时区、`0` 未读/已读禁用或隐藏无用按钮、未读圆点微弹现、改「查看原发生」→「查看本次触发」、统一模块中文名（含 `homecli`）；抽离共享通知列表供票 `05` `HealthModule` 复用。
   - `AppShell` 侧栏拖宽补 `setPointerCapture`/`pointercancel`/拖拽态与双击重置默认宽；聚焦模式、侧栏折叠、横幅、VaultMenu 接入统一动效；`ThemeToggle` 乐观更新 + 失败回滚报错 + `Sun↔Moon` 微过渡；`WorkbenchTourDialog` 导航点扩至 44px 触控区。
4. **Web / H5 手机一等体验（D11）**：
   - `apps/web/index.html` 加 `viewport-fit=cover`；外壳/顶栏/底栏/抽屉/弹窗全面接入 `env(safe-area-inset-*)`；解除 `.hu-app { min-width: 360px }` 支持 320px 零溢出。
   - `WebLogin`：`#web-key` 加 `autoFocus`、内联眼睛切换图标、仅成功或 401 时清空输入、倒计时加 `tabular-nums` + `role="status"`、净化「Host 管理员 / Web Key」文案；`PreviousDrafts` / `WebLogout` 取消条件卸载以保留退场动画。

## 验收
- [ ] Web 端标题栏 Vault 名称无假下拉箭头；无侧栏页面不显示禁用侧栏按钮；切换干净 Vault 零弹窗且不触发页面白屏重载；`LaunchPage` 错误关闭图标为 `X`。
- [ ] `QuickCapture` 输入内容后按 Esc 重开草稿完好，提交时按钮显示 `loading` 且禁用 Esc 关闭，成功后弹出「已收集到收件箱」Toast。
- [ ] `CommandPalette` 逐字输入中文（含 1 字查询如「税」）不频闪「没有找到结果」，展开与收起均有平滑过渡。
- [ ] 320px 与 390px 移动 H5 仿真下：登录、首页、抽屉、通知、Toast 均正确避让 `safe-area-inset-*`，无横向滚动溢出，`WorkbenchTourDialog` 点击区 ≥ 44px。
- [ ] 定向单测逐文件通过；新增/更新壳层、快速捕获、命令面板与 Web 登录 Playwright spec 清单交 Lead。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run packages/workbench/test/<文件>`、`pnpm exec vitest run apps/web/test/<文件>`。
- Lead 后续整合验：桌面 + Web/H5（320/390/820/1280px）实机走查与 E2E。
