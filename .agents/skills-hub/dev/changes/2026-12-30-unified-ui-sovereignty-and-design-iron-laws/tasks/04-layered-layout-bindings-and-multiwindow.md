# 04 建设 `packages/ui/src/layout/` 五层单责布局与 `packages/ui/src/bindings/` 三寿命绑定层

- **规格**：[spec.md](../spec.md) S3、S4、S5、S8、S9（AC03、AC04、AC05、AC07、AC08、AC14、AC15）；[decisions.md](../decisions.md) D03、D06、D08；[architecture.md](../architecture.md) §3、§4
- **交付**：
  1. 在 `packages/ui/src/layout/` 建成全仓唯一宽度档位决策与五层布局层（`LayoutTier`、`WorkspaceShell`、`InspectorHost`、`RoutePreset`、`MasterDetailPane`、`PageLayout`、`Stack`/`Inline`/`Grid`、`AdjustableSeparator`，供给 `foundation/PaneContext` Provider 值，**绝不回写 `primitives/`**）；
  2. 在 `packages/ui/src/bindings/` 建成 `shell/` 与 `features/` 共同可读的中间绑定层：单一 `@tanstack/react-query` Provider/代次/WS 重连、DOM/焦点令牌/下载/剪贴板/可见性/Toast 适配器、最小 DOM `AppearanceController` + `useResolvedMode` + 字体注册桥（明示字体大小与侧栏宽度写者/范围/单位）、`HostCapabilitiesProvider`、**三寿命 `SessionBridgeRegistry`**（`VaultScope` 跨断线存活 / `SessionScope` / `WritableGenerationScope` + 1 桌面独占注入槽）与 `CrossDomainViewSlots`。
- **直接依赖**：
  - [01](01-client-runtime-foundation.md)：`@huhu/client-runtime/{ports,engine-client,navigation,lifecycle,host,capabilities}`
  - [03](03-ui-primitives-sovereignty-and-slots.md)：`packages/ui/src/{foundation,primitives,themes,fonts}/`
- **边界**：
  - 唯一写入范围：`packages/ui/src/layout/**`、`packages/ui/src/bindings/**`、`packages/ui/test/{layout,bindings}/**`（承接原 `theme.test.ts` 的 `AppearanceController` 断言）；Lead 串行向 `packages/ui/package.json` 添加本票真实消费的 `@tanstack/react-query@5.101.2`（与 `packages/client-runtime` / `packages/editor` 同版本）并刷新 `pnpm-lock.yaml`。
  - `layout/` 仅导入 `themes/`、`foundation/`、`primitives/`、`@huhu/client-runtime/{navigation,host,ports}`；严禁导入 `bindings/`、`surfaces/`、`shell/`、`features/` 或 `@radix-ui/*`。
  - `bindings/` 仅导入 `themes/`、`fonts/`、`foundation/`、`primitives/`、`layout/`、`@huhu/client-runtime/*`、`@huhu/contracts` 纯子路径、`@tanstack/react-query`；严禁反向导入 `surfaces/`、`shell/`、`features/` 或 `app/`。
  - 全部文件满足 `.tsx <= 450 LF`、`.ts <= 500 LF`、`.css <= 400 LF`。
- **当前代码指针**（观察于 `baee3560`）：
  - `packages/ui/src/components/{PageLayout,MasterDetailPane,AdjustableSeparator}.tsx`、`drawer-bounds.ts`、`host-ui.ts`、`packages/ui/src/{theme.ts,appearance-rules.ts,fonts/workbench-fonts.ts}`
  - `packages/workbench/src/engine-client/{react.tsx,query.ts,query-refresh.ts,transfers.ts}`、`packages/workbench/src/task-automation-views.ts`、`packages/workbench-app/src/{workbench.tsx:105–118,WorkbenchSessionBindings.tsx}`

## 实施要点

1. **单一所有者宽度档位与五层布局（`layout/`）**：
   - `layout-tier.ts`：以工作区可用容器宽度（经 `foundation/observeResize`）计算 `Expanded (>= 1080 CSS px)` / `Medium (720–1079)` / `Compact (< 720)`，不向 `features/` 暴露原始像素宽度，在主窗、独立窗、分栏与缩放下实测 719/720/900/1079/1080/390/320 边界；
   - `WorkspaceShell` 与 `InspectorHost`：消费 `@huhu/client-runtime/navigation` 逻辑状态，跨档复用同一内容子树节点（零重建、草稿/选区/滚动/焦点连续），并注入 `PaneContextProvider` 与 `ChromeInsetProvider`；
   - `MasterDetailPane`、`AdjustableSeparator`、`PageLayout`、`Stack`/`Inline`/`Grid` 接管全部业务分栏宽度、拖拽尺寸与居中滚动槽（`scrollbar-gutter: stable both-edges`）。
2. **React/DOM/外观/字体/剪贴板绑定层（`bindings/`，解决 R2 RM03/RM04）**：
   - `query-provider.tsx`：单一 `@tanstack/react-query` `QueryClientProvider`、引擎代次与订阅先于首读的 WS 重连；
   - `dom-adapters.ts`：`fetch`/`WebSocket`/`AbortController` 传输、Storage 版本淘汰、History、DOM 下载、剪贴板读写与校验适配器（供 `surfaces/pierre/` 与 `features/safe/` 消费）、Page Visibility、Toast 与 `FocusReturnRegistryPort` DOM 节点绑定（删触发源回焦邻项）；
   - `appearance-controller.ts`：消费 `themes/appearance-rules.ts` 纯求值与 `fonts/workbench-fonts.ts` 执行运行期最小 DOM 应用（精确登记根字体大小与侧栏宽度写入的所有者、范围与单位）与 `useResolvedMode()`，并确保与票 12 首绘阻塞脚本计算同值。
3. **三寿命会话桥模型与跨域视图槽（解决 R2 RB05）**：
   - `session-bridges.tsx` 显式区分三个独立生命周期：
     1. **`VaultScope`（挂于 `EngineProvider` 之外，跨断线存活）**：承接 `bindTaskQuickDraftVault`，确保 A 库待写 → 断线 → provider 卸载 → 切 B 库时仍受保护不越界放行；
     2. **`SessionScope`（引擎连接期）**：承接 `DocumentSessionConnection`、`LedgerDeletionConnection`、`MailNotificationConnection`；
     3. **`WritableGenerationScope`（桌面+就绪+可写+活跃+代次匹配）**：承接 `TaskQuickDraftConnection`，并预留 **1 个桌面独占注入槽**（仅由 `app/desktop.tsx` 注入 `SshStartup` 句柄，共享层零直接引用）；
   - `cross-domain-slots.tsx`：定义 `PlanScheduleControls`、`TaskRunDetails`、`AutomationPlanFields` 按需注入契约与失败降级；`host-capabilities.tsx` 提供 `useHostCapabilities()`。

## 验收

- [ ] `packages/ui/src/{layout,bindings}/**` 通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>` 与 `check-css-governance.mjs <本票目标路径>`（0 错误）。
- [ ] `packages/ui/test/layout/` 定向 Vitest 全绿：719/720/900/1079/1080/390/320 跨档复用节点保草稿/选区/滚动/焦点、双模拟窗口 Portal/测量/焦点令牌隔离、`MasterDetailPane` 推栈与 `inert` 离屏。
- [ ] `packages/ui/test/bindings/` 定向 Vitest 全绿：QueryClient 代次取消、**`VaultScope` 跨断线保护序列（A 库待写→断线→provider 卸载→切 B 仍阻断→重连核对库/主体/代次/原键）**、`SessionScope` 与 `WritableGenerationScope` 生命周期、桌面注入槽在 Web 下缺省无副作用、`CrossDomainViewSlots` 懒加载恢复、外观控制器与字体三级回退（Noto 正常 / FontFace 失败退 CSS / 两路径均失败不阻塞系统字体）。
- [ ] 全部文件满足 `<= 450/500/400 LF`。
