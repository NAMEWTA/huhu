# 04 外壳、手机左侧抽屉与命令面板

**写者与检出** · C / W3，`wave-t3-shell`，`t3/shell`。直接依赖 [01](01-shared-controls.md) 的工具、焦点与动效尺寸。可按 [接口约定](../plan.md#接口约定) 先实现，联验使用 01 实物。基线 `28868215`。

**交付** · ≤819px 的工作台功能导航、设置分类与模块导航使用同一全视口左侧模态抽屉。桌面标题栏、功能栏和功能标签保持布局和含义。命令面板对齐图槽、名称与快捷键，关闭可回焦。承接 D3、D4 的静态欢迎、外壳 [A01](../spec.md#a01)、[A02](../spec.md#a02)、[A03](../spec.md#a03)、[A04](../spec.md#a04)、[A05](../spec.md#a05)、[A06](../spec.md#a06)、[A07](../spec.md#a07)、[A08](../spec.md#a08)。homecli、SSH 实际内容与触发由 05 接入。

## 写入与清理

- `packages/workbench/src/shell/**`、`src/command-palette/**`、`packages/ui/src/components/SlideDrawer.tsx` 及抽屉专用新文件、相关测试。沿既有 SlideDrawer 公共入口交付给 05 的 API、宽度判断、当前项定位、归焦和可控开关时序。设置导航复用 Shell 消费的贡献数组，不改 02 的注册页与密度来源。
- `shell.css` 的插件中心局部值 `3–64` 及实际重复规则按[研究](../research.md#局部值处理)处理。来源标签采用 Segmented 时与 06 的插件中心调用配合。按 [所有权](../plan.md#文件归属与交接) 接收 02 已清理的设置和密度 CSS，再完成自己布局段。
- 同批删除本票替换的窄屏设置浮侧栏、过时外壳断点、重复导航弹层和命令结果行几何覆盖。保留桌面折叠宽度、原生拖动区域、功能杆图标与注册顺序、命令目的地、搜索权限及原有宿主接口。不改 homecli/SSH 内部布局或插件业务。

## 原型与代码起点

[用户确认的 task05](../prototype-review.md#用户确认结论)。[index.html](../prototype/index.html) 的 `#workbench`、`#rail`。[app.js](../prototype/app.js) 的 `openNavigationDrawer`、`selectNavigationItem`、`openPalette`。[scenes.css](../prototype/scenes.css) 的 `#navigation-layer`、`.palette`。[workbench.css](../prototype/workbench.css) 的 `.titlebar`、`@container workbench`。原型遮罩限于设备框，产品遮罩覆盖视口。

- [AppShell](../../../../../../../../packages/workbench/src/shell/AppShell.tsx#L110) 及 [现有导航抽屉](../../../../../../../../packages/workbench/src/shell/AppShell.tsx#L333)、[模块分类与标签](../../../../../../../../packages/workbench/src/shell/AppShell.tsx#L425)。[WindowTitleBar](../../../../../../../../packages/workbench/src/shell/WindowTitleBar.tsx#L6)、[BrandMark](../../../../../../../../packages/workbench/src/shell/BrandMark.tsx#L1)、[shell.css 分类](../../../../../../../../packages/workbench/src/shell/shell.css#L799)、[抽屉专用样式](../../../../../../../../packages/workbench/src/shell/shell.css#L994)。
- [SlideDrawer](../../../../../../../../packages/ui/src/components/SlideDrawer.tsx#L54) 已支持左右方向、initialFocusRef、returnFocusRef、onClosed 和减少动态。复用真实模态行为，替换冲突的局部抽屉管理。[CommandPalette](../../../../../../../../packages/workbench/src/command-palette/CommandPalette.tsx#L52) 已接宿主搜索并按结果种类激活，保持非模态搜索与快捷键交接。

## 验收

- [ ] 工作台和设置在 320／390／819px 由左侧打开，初始焦点在可见当前项。Tab、Shift+Tab 循环，背景鼠标与键盘均不可操作。点击遮罩、Esc、关闭钮或选择条目后回到触发按钮，并维持新选择。减少动态立即显隐。820px 回到桌面结构，跨断点和快速重开不会留遮罩、焦点或旧计时。
- [ ] 页边距按容器 24／20／12px 档位，标题栏、顶部窗控与功能栏共边。桌面功能栏槽 56px、次序和图形按现有注册表。窗口可拖、最小化和最大化，触摸命中不侵入拖动区。欢迎区仅用已确认的静态 mark。
- [ ] 命令搜索同排图槽、名称、快捷键可测对齐，长中文缩短但仍可读。方向键移动、Enter 激活、空结果可读，Esc 返回触发点，IME 未确认时不触发。切模块、快速开关和取消仍保留当前页草稿。
- [ ] 插件来源分段、说明卡和插件详情页标题对齐共享规则，来源选中状态与真实配置一致。与 05 联验四路抽屉共用宽度和关闭契约。

## 验证入口与风险

- 实施者逐个加锁跑 `pnpm exec vitest run packages/ui/test/slide-drawer.test.tsx`、`packages/workbench/test/app-shell-motion.test.tsx`、`packages/workbench/test/command-palette-search.test.tsx`。Lead 跑拟新增 `tests/e2e/workflows/t3-ui-04-shell.spec.ts`，用例「T3 工作台及设置左抽屉 819／820、归焦与减少动态」「T3 命令面板图槽、输入法与焦点恢复」。回归 [workbench-baseline.spec.ts](../../../../../../../../tests/e2e/workflows/workbench-baseline.spec.ts#L782) 的「F22 顶栏搜索支持非模态键盘导航、输入法保护与焦点恢复」。
- 产品原生窗口、模态跨大小变化及背景实际 inert 由 Lead 通过 Electron 实包与共享 Web 验证。保留保密区域与角色限定的命令权限，避免抽屉关闭时既有 onClosed 抢焦。[验证职责](../plan.md#验证与发布)
