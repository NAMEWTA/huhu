# 06 收回工作台外壳与系统视图至 `packages/ui/src/{shell,app}/`

- **规格**：[spec.md](../spec.md) S1、S2、S3、S4、S5、S7、S8、S9（AC01、AC03、AC04、AC05、AC07、AC08、AC10、AC11、AC14、AC15、AC16）；[decisions.md](../decisions.md) D01、D03、D06、D13、D14、D16、D17；[architecture.md](../architecture.md) §3、§4、§5
- **交付**：将 `packages/workbench/src/`（外壳、首页看板、设置、插件中心、健康中心、能力网关、通知岛、启动页、命令面板）与 `packages/workbench-app/src/`（`WorkbenchApp`、`DesktopWorkbenchApp`、`system-views`、`WorkbenchCommandPalette`、`WorkbenchSessionBindings`、`use-mail-unread`）及 `apps/web/src/session-screen.{tsx,css}` 完整收回至 `packages/ui/src/shell/` 与 `packages/ui/src/app/{desktop,web}.tsx`；Lead 在本票串行接入 `react-grid-layout@2.3.0`；承接 `VaultScope` 跨断线草稿域、4 共享桥 + 1 桌面独占注入句柄与并发 CSS 失败重试加载器；拆解 **4 个**超限外壳文件；迁入原 44+18 前端测试（按真实用例对账，不把辅助文件计入用例数）并同步 10 个外壳 E2E spec。
- **直接依赖**：
  - [04](04-layered-layout-bindings-and-multiwindow.md)：`packages/ui/src/{layout,bindings}/`（可与票 05 并行；测试装配不读取未来真实注册表，Pierre/编辑器外壳由消费域装配）
- **边界**：
  - 唯一写入范围：`packages/ui/src/shell/**`、`packages/ui/src/app/**`、`packages/ui/test/shell/**`、外壳对应 10 个 E2E spec：`tests/e2e/workflows/{notification-island,t3-ui-01-controls,t3-ui-02-appearance,t3-ui-04-shell,a14-deferred-skin,home-route-style-first-use,system-page-style-first-use,alignment-workbench,keepalive-lru-settle,noto-font-registration}.spec.ts`；**Lead 串行依赖锁**（解决 R3 B2）：由 Lead 串行向 `packages/ui/package.json` 登记本票真实消费的 `react-grid-layout@2.3.0` 并刷新根 `pnpm-lock.yaml`（不在票 03 提前预锁）。
  - 注：`AutomationPlanFields.tsx`（638 LF）归票 08 `features/automations/`；`packages/ui/src/shell/builtin-registry.ts` 的 11 域最终静态表由票 12 集中写入，本票只交付接口与可注入测试装配。
  - 桌面独占代码（`LaunchPage`、`VaultMenu`、`VaultSwitchDialog`、`save-demo`、`DesktopStartup`、`DesktopWorkbenchApp`）严格隔离在 `packages/ui/src/shell/desktop/`；**共享 `shell/` 绝不通过任何条件分支动态导入 `features/ssh/desktop-windows/`**，仅接受来自 `app/desktop.tsx` 注入的桌面桥句柄。
  - 全部文件满足 `.tsx <= 450 LF`、`.ts <= 500 LF`、`.css <= 400 LF`。
- **当前代码指针**（观察于 `baee3560`，含 **4** 个超限文件）：
  - 超限 4 件：`W/{shell/AppShell.tsx (743), health/HealthModule.tsx (622), home/Dashboard.tsx (564), settings/StoragePage.tsx (535)}`
  - 裸观察器 4 处：`W/{home/Dashboard.tsx:97, launch/WorkbenchTourDialog.tsx:145, shell/AppShell.tsx:371, shell/ModuleRail.tsx:137}`
  - 关键原逻辑：`WA/{workbench.tsx:105–118, WorkbenchSessionBindings.tsx:98–126, use-mail-unread.ts:4–23}`、`apps/web/src/session-screen.{tsx,css}`、原 44 `workbench`（`test/` 43 + `W/gateway/SshHostGrants.test.tsx`）+ 18 `workbench-app/test/`

## 实施要点

1. **外壳迁移、`AppShell` 瘦身与标题栏拖动区铁律**：
   - 将 743 行 `AppShell.tsx` 基于 `WorkspaceShell` + `InspectorHost` + `useStableCallback` 拆为 `<= 450 LF` 模块；
   - `WindowTitleBar` 保持拖动矩形独立于 z-index、通知岛唯一居中、长库名/非对称窗控/未读数并存时铃铛与行尾控件不沦为拖动区；清零原暗色/Apple 选择器与原生 `title={vaultName}`；
   - 保留 `F6`/`Shift+F6` 跳过 `inert`/卸载目标、分层 `Esc`、IME 保护、`KeepAlive` LRU 与多阶段离场守卫协调。
2. **系统视图拆解与产品铁律落地**：
   - 拆解 `HealthModule`、`Dashboard`（保留 `react-grid-layout@2.3.0` 显式归层样式、不可用卡片及原因/已保存布局恢复入口，验证键盘/指针/Esc 回滚/保存失败/刷新回读）、`StoragePage` 均 `<= 450 LF`；
   - `PluginCenterModule` 清除 `matchMedia` 改走 `layout/`；`SettingsModule`「快捷键」页消费 `@huhu/client-runtime/shortcuts`（带 `handlerId` 同源绑定）；所有 `SettingsRow` 描述满足统一 160 权重口径；
   - `CommandPalette` 区分插件命令、系统/模块/状态命令与动态命令；`shell/web/` 迁入 `session-screen.{tsx,css}` 并将 `#root` 改写为受控状态类。
3. **三寿命作用域装配、桌面句柄注入与并发 CSS 失败重试（解决 R2 RB05）**：
   - `WorkbenchApp` 在 `EngineProvider` 外层挂载 `VaultScope`（使票 08 的 `bindTaskQuickDraftVault` 跨断线存活），内层挂载 `SessionScope` 与 `WritableGenerationScope`；`BuiltinModuleLoader` 接受 4 个共享会话桥与 1 个可选桌面桥句柄（`desktop.tsx` 注入 `SshStartup`，`web.tsx` 不传，零可达边至桌面代码）；
   - 基于 `foundation/lazy-chunk-loader` 保留并发共享 CSS 请求失败重试与取消后不抢焦点语义。
4. **S01 高风险断线切库演算 + 全部单测/E2E 迁移**：
   - 与票 13 共用**“断线时切换资料库并有旧通知晚到”演算表**（叠加 `use-mail-unread` 未授权/未知未读与 `mail-notification-command` 延迟打开失败）：断言旧结果不落新库、未知未读不显 `0`、未授权不发请求、A 库待写断线切 B 仍受保护；
   - 迁入原 44（`workbench/test/` 43 件 + `W/gateway/SshHostGrants.test.tsx`）+ 18（`workbench-app/test/`）中全部 UI/外壳测试至 `packages/ui/test/shell/`（按真实测试用例对账，不将测试辅助文件计入已运行用例；`theme.test.ts` 由票 03/04/05 承接）；同步更新 10 个外壳 E2E spec（含 `keepalive-lru-settle.spec.ts` 嵌入式入口与 `noto-font-registration.spec.ts`）。

## 验收

- [ ] `packages/ui/src/{shell,app}/**` 通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>`（验证 `app/web.tsx` 与 `shell/` 全可达边零触达 `shell/desktop/` 与 `features/ssh/desktop-windows/`）与 `check-css-governance.mjs <本票目标路径>`（0 错误、0 暗色/Apple 分支、0 裸 `ResizeObserver`）。
- [ ] `packages/ui/test/shell/` 定向 Vitest 全绿（AppShell、WindowTitleBar、CommandPalette、DashboardGrid、Settings 快捷键同源、并发 CSS 失败重试、VaultScope 跨断线保护与 S01 演算表）。
- [ ] 4 个超限文件均已拆解，全部文件满足 `<= 450/500/400 LF`。
