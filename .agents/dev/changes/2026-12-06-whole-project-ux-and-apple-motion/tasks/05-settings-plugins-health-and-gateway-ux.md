# 05 系统设置、插件中心、健康中心与能力网关 UX 与动效统一

规格：[spec.md](../spec.md#s04--系统设置插件中心健康中心与能力网关一致性)、[design.md](../design.md#二全仓文案与术语净化词典)、[decisions.md](../decisions.md)（D01、D04、D07、D08）
共享上下文：[research.md](../research.md)（Settings / PluginCenter / Health / Gateway 发现）、[guide.md](../guide.md)
交付：统一系统设置、插件中心、健康中心与能力网关的控件选型、中文用户文案、异步乐观/加载/报错/撤销反馈、渐进显露表单与平滑状态过渡。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md)、[03 唯一 Toast / 浮层原语](03-overlays-popovers-and-interruptible-primitives.md)（以及复用票 `04` 抽离的共享通知列表与顶层唯一 Toaster 约定；若与 `04` 并行，健康页通知列表接口先按 `NotificationBell` 约定的 props 对齐）。 同时接 UI02 公开接口与#25 06 和 #21 的 Host/设置交付；与 UI07 按目录共用同一写者、提交和证据。
边界：独占写入 `packages/workbench/src/{settings,plugins,health,gateway}/**` 与对应测试；不触碰 `shell/`、`home/`、`notifications/`（归票 `04`）。
当前代码指针（`main@b2b1352b`）：
- `packages/workbench/src/settings/{SettingsModule.tsx,AppearancePage.tsx,HostAccessPage.tsx,StoragePage.tsx,VaultPage.tsx,ShortcutsPage.tsx,RangeField.tsx,appearance.css,host-access.css}`
- `packages/workbench/src/plugins/{PluginCenterModule.tsx,DiscoverPanel.tsx,plugin-center.css,discover.css}`
- `packages/workbench/src/health/HealthModule.tsx`
- `packages/workbench/src/gateway/{GatewayModule.tsx,McpSourcesPanel.tsx,SshHostGrants.tsx,ToolPolicyCatalog.tsx}`

## 实施要点
1. **设置页体验深修**：
   - 移除 `SettingsModule.tsx:124` 局部 `<WorkbenchToaster>`（复用壳层唯一实例）。
   - `AppearancePage`：界面密度由原生 radio 改为 `Segmented`；「恢复默认」与 `EditorPage` 恢复默认均加 5 秒撤销 Toast。
   - `RangeField` + `SettingsModule`：滑块拖动实时乐观更新 `appearanceController()` 预览、指针松手或防抖后再持久化，失败回滚并报 Toast。
   - `ShortcutsPage`：Web 端无 `host()` 时回退探测 `navigator.userAgentData?.platform` / `navigator.platform` 让 macOS 浏览器显示 `⌘`。
   - `HostAccessPage`：换用 `ChoiceSwitch` / `SearchBox` / `Select`；「允许浏览器访问」关闭时折叠监听地址/端口/Origin（开启时平滑展开，高级 Origin 折叠）；公开/私有 MCP 地址补 `CopyFeedbackButton`；应用成功弹 Toast；`created`/`revoking` 弹窗用 `useRetainedValue` 防退场闪空；按文案词典替换「公开 Host / Engine 模式 / Web Key / Tool Key / Bearer」。
   - `StoragePage` & `VaultPage`：「导出数据包」改为一步点击直唤保存框即刻导出；`VaultPage` 换用 `CopyFeedbackButton` 并补 `busy`/`loading`；Storage 子标签接入 `CrossfadeSwitch`；指标网格补 `tabular-nums`；清除内部存储规则黑话与 `DateTimePage` 规范说明废话。
2. **插件中心**：
   - 替换「期望开启/期望关闭」「硬依赖」「资源回收尚待确认，已停止接单」「等待首次获授权的能力调用」等工程黑话；停用插件给 5 秒撤销 Toast（复用顶层 Toaster，不再只依赖易被忽略的局部横幅）；补齐卸载/复核弹窗 `busy` 与 `useRetainedValue`；切换选中插件详情加轻柔交叉淡入。
3. **健康中心**：
   - 去除纯英文口号 `VISIBLE AND RECOVERABLE`、`Herdr Core` 漏出与空格缺失；修复所有 `call(a.capability).catch(() => undefined)` 静默吞错；导出诊断补 `loading` 与成功 Toast；巡检进行中给 `.shell-health-orb` 温柔呼吸脉动（减少动效下静态提示）；通知删除补 5 秒撤销，统一与 `NotificationBell` 文案/时区/删除退场；各分区切换接入 `CrossfadeSwitch`。
4. **能力网关**：
   - 去除 `ONE CAPABILITY, EVERYWHERE` 英文口号；将 JSON 能力测试台默认收进 `<details>`「开发者测试台」，精简桌面架构科普墙；统一所有裸 `<button>` 为 `<Button>`、MCP 端口弹窗补取消/主按钮变体；修复 `McpSourcesPanel`（5 处）与 `SshHostGrants`（1 处）条件挂载弹窗为 `open` + `useRetainedValue`；`ToolPolicyCatalog` 菜单接入 `AnchoredPopover`。

## 验收
- [ ] `HostAccessPage` 关闭浏览访问时网络输入折叠隐藏，开启时平滑展开；所有开关/搜索/下拉均使用 `@huhu/ui` 共享控件，无原生未包装控件残留。
- [ ] 拖动字体大小/侧栏宽度滑块实时无卡顿预览，松手后仅发 1 次保存请求；外观/编辑器「恢复默认」支持 5 秒撤销。
- [ ] `StoragePage` 点击「导出数据包」一次选定保存位置即自动导出；Web macOS 浏览器打开快捷键页正确显示 `⌘K`。
- [ ] `HealthModule` 触发模拟失败的恢复动作显示明确错误提示与重试；`McpSourcesPanel` / `SshHostGrants` / `HostAccessPage` 弹窗关闭均平滑退场无内容闪空。
- [ ] 定向单测逐文件通过，受影响 E2E spec 清单交付 Lead。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run packages/workbench/test/<设置/插件/健康/网关测试>`。
- Lead 后续整合验：设置/插件/健康/网关全路径操作 + `pnpm lint`。
