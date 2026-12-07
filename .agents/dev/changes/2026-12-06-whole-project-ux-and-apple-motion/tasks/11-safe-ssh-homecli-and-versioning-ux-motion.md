# 11 保险箱（Safe）、SSH、HomeCLI 与版本历史（Versioning）UX 与动效深修

规格：[spec.md](../spec.md#s10--保险箱safesshhomecli-与版本历史versioning)、[design.md](../design.md)、[decisions.md](../decisions.md)（D02、D04、D07、D08、D11、D12）
共享上下文：[research.md](../research.md)（Safe / SSH / HomeCLI / Versioning 审计清单）、[guide.md](../guide.md)
交付：一次性解决保险箱、SSH、HomeCLI、Versioning 四大高密度工具模块的 P0 体验缺陷（解锁冷却卡死、保存丢筛选、SSH 误杀终端与抽屉反向、HomeCLI 忽略默认智能体、Versioning 窄屏挤爆与核弹减少动效），补全细腻一致的 Apple 级状态过渡。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md)、[03 唯一 Toast / 浮层原语](03-overlays-popovers-and-interruptible-primitives.md)。 同时接 UI02 公开接口与#28 03 → #21 09 的启动环境及移动终端，Versioning 另与 UI05 同写；与 UI06 按目录共用同一写者、提交和证据。
边界：独占写入 `plugins/safe/src/ui/**`、`plugins/safe/test/**`、`plugins/ssh/src/ui/**`、`plugins/ssh/test/**`、`plugins/homecli/src/ui/**`、`plugins/homecli/test/**`、`plugins/versioning/src/ui/**`、`plugins/versioning/test/**`。
当前代码指针（`main@b2b1352b`）：
- Safe：`plugins/safe/src/ui/{SafeModule.tsx,PersonalWorkspace.tsx,EntryEditor.tsx,SafeSettingsPage.tsx,SafeTags.tsx,i18n.ts,safe.css}`
- SSH：`plugins/ssh/src/ui/{SshModule.tsx,ConnectionWorkspace.tsx,HostEditorDialog.tsx,QuickConnectionDialog.tsx,AuthenticationDialog.tsx,FileTable.tsx,TransferCenter.tsx,MonitorSidebar.tsx,menus.css,workbench.css,files.css,ssh.css}`
- HomeCLI：`plugins/homecli/src/ui/{HomecliModule.tsx,LaunchMenu.tsx,HomecliSettingsPage.tsx,WorkspaceCanvas.tsx,WorkspaceCloseDialog.tsx,WorkbenchSpaces.tsx,homecli.css,workbench-tools.css}`
- Versioning：`plugins/versioning/src/ui/{VersioningModule.tsx,i18n.ts,versioning.css,sync/SyncPage.tsx,sync/SyncSettingsPage.tsx,sync/sync-page.css,conflicts/ConflictView.tsx}`

## 实施要点
1. **Safe（保险箱）**：
   - `UnlockScreen` 加 `autoFocus`、`unlocking` 加载态、真实客户端 1 秒冷却倒计时（归零自动刷新状态）与错误输入轻微水平微颤（减少动效下无抖动）；
   - `PersonalWorkspace.finishSave` 就地刷新目录不设 `catalog = null` 且保留 `query`/`tagFilter`；为用户名、URL、邮箱、电话全补 `CopyFeedbackButton`；复制密码后显示 30 秒实时自动清除倒计时胶囊（`tabular-nums`）；
   - `EntryEditor` URL 自动补全 `https://`，以「留空保持原密码 + 清空开关」取代三态密码下拉，移除底栏易误丢草稿的锁库按钮；`SafeSettingsPage:96` 图标改 `Lock` 并补「前往解锁」直达；清除 `keyring.json`/原始 `itemId` 暴露；修复 `.safe-entry-create-dialog` 移动端 `min(560px, calc(100vw - 24px))` 与 `.safe-grid` 弹性撑满；补齐锁/解锁交叉、密码显隐与行悬停过渡。
2. **SSH（远程连接）**：
   - `ConnectionWorkspace` 关终端分屏与「断开」复用活跃终端进程检查保护；窄屏右侧面板 `SlideDrawer` 改为 `side="right"` 与 `PanelRight` 图标方向一致；
   - 简化 `HostEditorDialog`（去掉只读 `xterm-256color` 与四选一重复清空，收纳次要提交按钮）与 `AuthenticationDialog`（收敛为主选「取消连接 / 提交回答」）；去掉单按钮「导入」设置页并隐藏不支持的 `GPU` 行；全面替换 `Engine`/UUID/原始 `B/s`/原始秒数运行时间；统一使用 `<Select>`/`<Button>`；
   - 菜单改用共享菜单的入退场与锚点方向，删除 `menus.css` 的局部时值；桌面右面板、主机组折角旋转、悬停播放/操作按钮、连接态呼吸点与 `MonitorSidebar` 柱条（改 `transform: scaleY()`）全面补齐过渡；补齐文件大小/时间/认证倒计时 `tabular-nums`。
3. **HomeCLI（多机与 Agent）**：
   - `LaunchMenu.tsx:77` 按 `settings.defaultAgent` 初始化与置顶排序；
   - 理清工作区工具栏：去掉重复的 `终端` 分段与双开关冲突，点击已打开的右侧工具再次点击可自然收回；
   - 新建 Space 把「工作目录」置顶，选择或粘贴路径均自动推导名称；删除有活跃会话的 Space 改为列出活跃会话并提供「查看 / 停止后删除」直达；删除参数/环境变量加 5 秒撤销 Toast；按文案词典清除 `HC`/`Effort`/`Fast`/`worktree` 生硬黑话；统一 `<Select>` 与骨架加载（弃用裸 `<p>…</p>`）；
   - **恢复 `.hu-segmented-indicator` 滑块**（删除 `workbench-tools.css:953` 的 `display: none`）；给同文件其余 3 颗遗漏折角补旋转过渡；补齐侧栏/辅助面板平滑显隐、历史操作悬停淡现、连接中/等待操作状态点柔和呼吸；删除 `homecli.css:680` 死选择器。
4. **Versioning（版本与同步）**：
   - 窄屏按共享 `useNarrowNavigation()`（G03 推荐 `< 820px`，以最终确认值为准）接入 `MasterDetailPane` / `SlideDrawer`，解决手机侧栏占半屏挤爆 diff；
   - `FileHistory`「编辑当前文件」调用 `requestOpenPath(file, true)` 直达目标文件；
   - `GitPage` 补全「全部暂存 / 全部取消暂存」、Tab 计数徽标、`useAct()` 每操作 `loading` 态与成功 Toast、提交历史搜索、修复 `.hu-version-v9-manual` 布局错配；`SyncPage` 为当前运行按钮标 `loading`，未配置远端改聚焦引导卡片；`SyncSettingsForm` 支持单步配远端与认证并统一分钟预设；
   - `ConflictView` 补文件完成度徽标、响应式双列/单列网格、`autoFocus` 手工编辑框与术语统一（`共同祖先`）；美化 `.hu-version-v9-stats` 与字节数；
   - **删除 `versioning.css:382-389` 核弹级 `.version-v9 * { transition: none !important }`**；补齐暂存/取消暂存 `CollapsibleRow` 收拢、导航/筛选/行过渡、骨架加载与全部 `tabular-nums`。

## 验收
- [ ] Safe 解锁页自动聚焦、冷却每秒倒计时、输错微颤、保存不丢搜索筛选、全字段可复制且密码显示 30 秒清除倒计时。
- [ ] SSH 关活跃终端分屏或断开时给出确认保护；窄屏点 `PanelRight` 从右侧滑出抽屉；监控柱条用 `scaleY()` 平滑更新。
- [ ] HomeCLI 设置默认 Agent 后新建菜单默认选中并置顶；分段滑块恢复丝滑滑动；全部 4 颗折角旋转过渡一致。
- [ ] Versioning 在 390px 手机端可全宽阅读 diff；「编辑当前文件」精确打开对应笔记；支持「全部暂存/取消暂存」与提交 Toast；减少动效不再被 `.version-v9 *` 误伤。
- [ ] 四个插件定向单测逐文件通过，受影响 E2E spec 清单交 Lead。

## 验证入口
- 实施者定向单测（每次 1 个文件）：`pnpm exec vitest run plugins/{safe,ssh,homecli,versioning}/test/<文件>`。
- Lead 后续整合验：四插件全路径 E2E、手机窄屏走查与 `pnpm lint`。
