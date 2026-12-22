# 17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室

规格：[spec.md](../spec.md) 第一、三节、[decisions.md](../decisions.md) Q1-A/Q4-A/Q5-A/Q6-A/Q7-A（2026-12-22 用户已选定推荐项）、[design-system-v2.md](../design-system-v2.md) 第四、五节（K07/K08/M07）、[motion-and-microinteractions.md](../motion-and-microinteractions.md) 第二节第 2/5/6 条。
共享上下文：[plan.md](../plan.md) 共享上下文与 `zh-modern-web-guidance`（无障碍焦点回返、容器查询、顶层安全区与跨宿主降级）。
影响关系：按用户选定的全部推荐方案落地整套工作台外壳、双宿主入口（Desktop 启动页 + 独立 Web 登录）、独立桌面无桥接崩溃恢复页与首页工作室；为 `18`（命令面板 Q2-A 与灵动岛手势）提供稳定的顶栏居中与壳层几何。
交付：
1. **壳层 Chrome（Q1-A / Q5-A / Q6-A / Q7-A，K07）**：三层合并顶栏（移除重复 `hu-breadcrumb-bar`，模块胶囊并入顶栏左中部并完整保留脏稿关闭检查与 `+` 新开标签）；唯一 `AppMenuButton` 保留编辑器选区不失焦；独立首页按钮与独立 Vault 胶囊（离场守卫+取消还焦）；分区导航移至模块首栏最左；**Q5-A 极低调工作室底栏**（就绪缩为绿点，异常按宿主分流——桌面停止给宿主重启、只读给只读提示、Web 断连给重连/重登；MCP 维持运行进管理/停用进插件中心分流，窄屏在抽屉与命令面板 100% 可达）；**Q6-A 悬浮覆层 `ModuleRail`**（纯 `transform: translateX()` 0 布局重排、材质服从 Q3-A 及回退、点外/Esc 关闭还焦、顶部“固定侧栏”图钉占位、≤820px/专注转抽屉、离开守卫拒绝保留原页与输入）；**Q7-A 1.5px 矢量日月明暗按钮**（保持 `theme` 与 `mode: system|light|dark` 单字段分离，完整走系统变更/手动切换/保存失败回滚/重开回读）；触控/粗指针密度全员命中 ≥ 44px（顶栏自适应 ≥ 48px）。
2. **启动页 Q4-A 与独立 Web 登录（M07/P1）**：Desktop `LaunchPage` 搭载右上 8 态主题预览、纯 SVG `BrandMark`、三大动作与 **Q4-A 一键受管示例完整生命周期**（显式展示受管路径、写入退出自动重开同副本、手动关库后再点提供“继续打开上次副本”或“递增新建绝不覆盖”、另存失败完整保留原副本、遵守 D-26 仅内存最近列表与空态 3 能力卡）；`WorkbenchTourDialog` 用 `<ShortcutKbd>` 清除 `Mod+Shift+N` 字面量；独立 **Web 登录页**（零桌面目录拾取，覆盖有稿退出 4 选项取消/保留/导出/清除、过期重登、换身份旧稿隔离与深链刷新恢复）。
3. **桌面无桥接恢复页（K08）**：独立于设置重启按钮，覆盖启动失败/渲染崩溃无 `window.huhuHost` 场景——提供“重新加载工作台”（成功回原目标、失败继续可试）与关窗三选项（“保留窗口”“重新加载工作台”“未确认保存，仍关闭”）。
4. **首页工作室（Home Studio，P2）**：合并重复欢迎条、24px `tabular-nums` KPI 条、SVG 环形专注计时仪（跨日/休眠校准）、尊重既有用户自定义卡片且支持按需添加习惯卡、自定义拖拽/键盘排序（取消保留排序/保存回读/修订冲突/任务插件停用占位找回/0 卡空态与超长库名截断）；极轻 120ms 合成切页（降动效直切）。
直接依赖：[13](13-ws-subscribe-first-and-safe-keepalive.md) 的细粒度订阅与 4 槽安全保活底座；[15](15-design-system-v2-themes-and-typography.md) 的 Design System v2 token；[16](16-css-architecture-cleanup-and-outer-scroll.md) 的模块化壳层样式。**体验放行前提**：须待用户最终确认本 Change 与固定原型版本。
边界：唯一写入者覆盖 `packages/workbench/src/shell/{WindowTitleBar,AppShell,ModuleRail,ShellBars,AppMenuButton,WorkbenchTourDialog}.tsx`、`packages/workbench/src/launch/**`、`packages/workbench/src/home/**`、`apps/desktop/src/main/{index,window-error-page,startup-vault}.ts`（恢复页与受管示例相关）、`apps/web/src/main.tsx`（Web 独立登录与退出草稿保护）；严禁破坏 Windows `titleBarOverlay` 安全区或 `tests/e2e/window-chrome.spec.ts` 三点 `HTCLIENT` + 两侧拖动区原生命中；不在此票改造命令面板与通知抽屉内部手势（归 `18`）。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——P1 桌面启动/Web 登录/导览（`views-core.js` `renderLaunchPage`/`renderWebLoginPage`/`renderRecoveryScreen`）、P2 首页工作室（`renderHomeView`）、P3 顶栏/底栏/Rail（`app.js` `renderTopChrome`/`renderStatusBar`/`renderRailItems`），已验截图 `01/02/09/10`（见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`packages/workbench/src/shell/{AppShell.tsx:244-261,483-589,603-736,WindowTitleBar.tsx:51-60,ShellBars.tsx:17-69,AppMenuButton.tsx:32-48,ModuleRail.tsx:147}`、`apps/desktop/src/main/{window-error-page.ts:31-36,index.ts:180-193,306-319,540-545,613-616,633,startup-vault.ts:17-44}`、`apps/web/src/main.tsx:102-195`、`tests/e2e/window-chrome.spec.ts:314-342`；实施前复核行号。

## 实施要点
- 严格对照 [design-system-v2.md](../design-system-v2.md) 第四节完整入口/命中映射表逐行核对，确保 100% 既有入口在宽屏、820px、375px、专注态、键盘与触摸 44px 下全部可达，净可写编辑区矩形面积实测不缩水。
- 严格保留 `WindowTitleBar` 左侧拖动区、中心绝对居中通知胶囊与右侧拖动区的 `HTCLIENT` / `-webkit-app-region` 几何隔离。
- `useEdgeLight` 仅限 `pointer: fine` 且未降动效时启用；如后续 `18` E3 实测绘制超预算则直接移除。

## 验收
- [ ] Q1-A 顶栏合并、唯一选区不失焦 `AppMenu`、独立首页/换库/导览/Web 退出、Q5-A 低调底栏（含三宿主异常恢复与 MCP 分流）、Q6-A 纯 `transform` 悬浮 Rail（含图钉固定、点外/Esc 还焦、变窄转抽屉）与 Q7-A 矢量日月切换（含系统变更与保存失败回滚）均通过定向单测与 `window-chrome.spec.ts`（Lead 执行，Windows 原生命中交隔离桌面/CI）。
- [ ] 启动页 Q4-A 完整生命周期（显示受管路径、写入退出重开同副本、关库重选继续或递增新建、另存失败留原副本、空态 3 卡与 D-26 内存最近列表）与独立 Web 登录（无桌面拾取、4 选项有稿退出、换身份旧稿隔离、深链刷新返回）全部通过单测及新增 E2E spec。
- [ ] 桌面无桥接恢复页（独立于设置重启按钮）通过重载失败再试、重载成功回原目标与三选项关窗（保留窗口 / 重新加载工作台 / 未确认保存，仍关闭）验收（对齐 `tests/e2e/window-chrome.spec.ts:314-342`）。
- [ ] 首页工作室完成 KPI 联动、环形专注仪、自定义排序取消/保存/回读、修订冲突、插件停用占位找回与 0 卡空态验收；`WorkbenchTourDialog` 无 `Mod+Shift+N` 字面量。

## 验证入口
- 实施者逐文件运行 `packages/workbench`、`apps/desktop`、`apps/web` 受影响单测，编写并提交 E2E spec 名单。
- Lead 串行执行 `pnpm e2e tests/e2e/window-chrome.spec.ts` 及新增壳层/启动/Web 登录/首页 E2E spec。
