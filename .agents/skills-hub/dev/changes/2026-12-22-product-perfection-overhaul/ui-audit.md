# 全站 UI/UX 深度审计报告（UI Audit）

> 本审计遵循 `dev-ui-design` 的 `ui-audit.md` 规范，核对范围：`v0.0.23`（产品提交 `81ed9dc1d`），口径 S（Git 跟踪 `apps|packages|plugins` 下 `src/**` `.ts/.tsx/.css`，排除 `vendor`、`ok-globals.css`、`themes.generated.css`）。
> **截图证据边界说明（F45）**：引用的 9 张仓库截图（`docs/screenshots/`）原始 PNG 尺寸分别为：`workbench.png` / `navigation.png` / `ledger.png` `1430×930`，`vault-launch.png` `1280×800`，`plugins.png` `1320×1050`，`plan.png` `420×560`，`safe-account.png` `540×452`，`spaces.png` `270×166`，`notification-island-dark.png` `432×358`；且采自 `v0.0.12–v0.0.23` 不同批次（`workbench.png` 为 `v0.0.19`）。它们仅作为视觉线索，**精确几何增益、帧率与交互状态须在同视口/同数据的原型与实机上测量**。

---

## 一、整屏判断与信息层级审计

| 核心屏 | 用户此刻的核心决定 | 争抢注意力或制造阻力的可见问题（已核源码/实图） | 代码定位 |
| --- | --- | --- | --- |
| **启动页与导览** | 打开已有资料库、新建库，或快速体验示例库 | ① 首次无最近库时右半区空置；② 文案暴露底层子目录实现细节；③ 示例入口位于顶栏右上且须先经 OS 目录选择器（D-26 边界下最近列表限本次运行内存）；④ 导览直接暴露内部按键字面量 **`Mod+Shift+N`**，三张视觉插图仅为单色底配大图标 | `packages/workbench/src/launch/LaunchPage.tsx:53-62,105-120`；`packages/workbench/src/launch/WorkbenchTourDialog.tsx:11-15`；`launch.css:8` |
| **工作台首页** | 快速判断待推进任务、最近笔记与专注节奏并一步进入 | ① 页面主标题与下方欢迎提示语义重复；② KPI 数值使用 `--fs-page: 15px` 且在 `@container (max-width: 620px)` 下缩小至 `12px`，层次偏弱；③ 默认四卡排布下右下存在明显留白；④ 横向 padding（`clamp(54px,4vw,64px)`）与 `scrollbar-gutter: stable both-edges` 叠加，与其余页面 `--page-gutter` 节奏不一（注：须保留用户自定义看板与插件贡献卡片能力，不能写死 2×2） | `packages/workbench/src/home/HomeModule.tsx:94-136,165-176`；`dashboard.css:5-8,319-321`；`metric-button.css:38,108` |
| **工作台壳层与知识库** | 专注阅读/写作当前文档，快速切换文件、标签与视图 | ① 宽屏下窗口标题栏、工作台 `TabStrip`、面包屑栏（单行紧凑态以外）与笔记文档标签/工具栏多层叠放；② 桌面非覆层态可同时挂载两处 `AppMenuButton`；③ 实图 `workbench.png` 中文件树选中行右侧 `...` 操作按钮紧压/越过选中边框；④ 笔记属性 `tags` 输入框横向占满整行抢占正文首行视线；⑤ 同一界面混用多种圆角与胶囊激活样式 | `packages/workbench/src/shell/{AppShell,WindowTitleBar,ModuleRail}.tsx`；`plugins/notes/src/ui/{NotesModule,NoteDocument}.tsx` |
| **账本总览** | 核对资产余额、当月收支趋势与快速记一笔 | ① 模块顶栏与月份子头双层叠放；② 金额展示币种、整数与小数基线字重协调不足；③ 无数据时预算、固定收支与贷款各自占据独立空卡片 | `plugins/ledger/src/ui/index.tsx`；`ledger.css`；`overview.css` |
| **插件中心与计划详情** | 管理插件启停/依赖与诊断受阻计划 | ① 插件中心标签名、左栏头与右侧主标题三处重复；② 同卡片内“权限与运行”与“声明的能力”两套列对齐轴断裂；③ `plan.png` 中“来源”行值存在视觉缩进偏移 | `packages/workbench/src/plugins/PluginCenterModule.tsx`；`plugins/automations/src/ui/PlanDirectory.tsx` |

---

## 二、逐项证据审计矩阵

### 2.1 排版、字阶与四主题色彩

| 位置与触发 | 症状、证据与影响（严格按源码核实） | 依据、最小改法与代码位置 | 同条件复验要点 |
| --- | --- | --- | --- |
| **UI 字阶压缩**（默认 14px） | `tokens.css:14-21` 中主 UI 角色集中在 `11–15px`：`--fs-page: 15px`、`--fs-page-title: 13px`（与 `--fs-body: 13px` 同大）、`--fs-section: 12px`（小于正文）、弹窗标题 `13px`；编辑器正文 `16px` 为独立特例。`core.css:151-165` 固定 `font-weight: 600` 覆盖 `base.css` 的 `--title-weight` | 统一升级为 [design-system-v2.md](./design-system-v2.md) 定义的 **7 个 UI 角色 + 独立 Mono 表**（保留 `max(12px, ...)` 与 `max(11px, ...)` 下限，保证 12px 档字号不跌破可读线） | 在 12 / 14 / 18px 三档字号下对首页、笔记、设置与弹窗去色检验主次与下限 |
| **硬编码像素字号**（12–18px 缩放） | 正则 `font-size:\s*\d+(?:\.\d+)?px` 在 `packages/workbench/src/shell/shell.css` 命中 **71 处**，导致存储浏览、插件详情、能力网关等局部文字不随用户 `--font-size` 缩放 | 将 `shell.css` 全部 71 处硬编码字号替换为语义 `--fs-*` 变量（保留极少数有明确理由的固定图形标尺并逐条登记） | 调至 18px 遍历全部系统模块核对计算字号随动 |
| **代码/等宽排版** | `base.css:20-22`、`core.css:175-187,740`、`data.css:200`、`PlainTextEditor.tsx:43`、`ssh.css:206-222` 统一使用 `var(--font-ui)`（符合现行 `design-system.md:43-45`）；仅 `TerminalView.tsx:70-76,504` 单独读取 `--terminal-font` | 列入 [decisions.md](./decisions.md) **Q3-Mono** 交用户拍板：确认是否在代码、JSON/TXT、SSH 输出与表格 `mono` 列启用真等宽字体（`tabular-nums` 无争议直接启用） | 核对 JSON 文本、账本数字列、SSH `ls -la` 对齐与中英混排基线 |
| **四主题色温与 7 个无消费变量** | ① `packages/ui/src/themes/surfaces.ts:7,18,28,41` 共享暖中性 `mutedBg`/`hover`/`pressed`/`hairline`/`lineStrong`，导致 Apple 浅色冷雾蓝悬停偏黄、Vercel 暗色 `#090909` 上悬停 `#323331` 亮于浮层 `#202020`；② `themes/generate.ts:58,108-116,127-128` 生成的 **7 个变量**（`--press-transform`、`--focus-ring`、`--chrome-backdrop`、`--chrome-glass`、`--launch-backdrop`、`--label-transform`、`--label-tracking`）在自有样式中 0 `var()` 消费（注：Apple 与 Notion 的控制/卡片圆角已有差异，仅 `popover: 13px` 相同） | 按 Q3 分支在 `packages/ui/scripts/gen-themes.ts` 中为四主题派生独立色温中性阶（保证 Vercel 暗色 `bg < panel < hover < elevated < pressed` 单调递增），严格守住 `packages/ui/test/theme.test.ts:45-75` 全部对比度阈值（正文 ≥ 7、次要/按钮/链接/危险 ≥ 4.5、焦点 ≥ 3） | 4 主题 × 明暗 8 态全过 `theme.test.ts`、无模糊/强制色回退与实图目检 |
| **原生输入边框与图标语义** | ① `core.css:40-47` 裸 `<input>` 使用 `--line-strong` 较重边框，与相邻 `--line` 按钮不协；② `BrandMark.tsx:5-9` + `shell.css:606-618` 用 `<img>` + `translateX(-100%)` + `drop-shadow` 变色，高 DPI 易出现 1px 裁切风险；③ `SelectionCheckbox`（`controls.tsx:182-188`）未选态显示 `<Plus/>`；④ Toast `warning` 与 `error` 共用 `AlertCircle`（`feedback.tsx:139-144`）；⑤ `ThemeSwitch` 像素风与细线 Lucide 视觉语言差异（列 Q7） | 统一输入边框阶梯；`BrandMark` 改纯内联 SVG `currentColor`；`SelectionCheckbox` 改 `Square` / `SquareCheck`；`warning` 改 `AlertTriangle`；`ThemeSwitch` 按 Q7 提供原型对比 | Windows 100%/125%/150% DPI 核对 Logo 锐度与控件语义 |

### 2.2 布局、Chrome、交互与动效

| 位置与触发 | 症状、证据与影响（严格按源码核实） | 依据、最小改法与代码位置 | 同条件复验要点 |
| --- | --- | --- | --- |
| **多层 Chrome 与双 `AppMenuButton`** | 宽屏下 `WindowTitleBar.tsx:51-60` 与 `ModuleRail.tsx:147` 非覆层态同时可挂载两个 `AppMenuButton`；`AppShell.tsx:603-653` 叠放标签栏与面包屑栏；`AppShell.tsx:646-649,708,730-736` 呈现引擎状态，`ShellBars.tsx:47-69` 呈现插件数、MCP 分流与命令/快捷键入口（≤820px 由 `shell.css:975-1013` 隐藏底栏） | 按 [decisions.md](./decisions.md) **Q1 / Q5 / Q6**（支持正交交叉组合）与 [design-system-v2.md](./design-system-v2.md) 的**完整替代入口映射表**执行，确保不丢失首页、换库、导览、Web 退出、标签关闭影响、原生选区剪切复制、分区导航、MCP 分流与快捷键可达性 | 在 375/820/1280/1920px 与触摸密度下逐项验证所有原入口与 Windows `window-chrome.spec.ts` 原生命中 |
| **宽屏中置滚动条**（1920px 设置与健康中心） | `packages/workbench/src/settings/settings.css:5-12` 与 `packages/workbench/src/health/health.css:9-13` 将 `max-inline-size` 设在滚动容器 `.hu-view-content` 上，滚动条居中且屏幕边缘无法滚轮滚动 | 外层滚动容器撑满 `100%` 宽度，仅内层内容容器 `max-inline-size` + `margin-inline: auto` | 1920px 视口最右边缘滚轮滚动正常 |
| **`ActionMenu` 退场后再派发动作** | `packages/ui/src/components/ActionMenu.tsx:60-65,82-92` 选中后先关浮层，等 `AnchoredPopover.tsx:111-155` 退场动画结束（默认 140ms / 降动效 80ms / 无动画立即）才在 `onClosed` 中调用 `item.run()`（其初衷包含校验 `active`、还焦与 `resolveNextFocus` 防止二级弹层被旧回焦关闭） | 普通命令点击后**逻辑零等待立即派发**（不再等 140ms 退场）；仅当 `transfersFocus` / 打开二级弹层时保留 `resolveNextFocus` 防止旧弹层回焦抢夺新对话框焦点 | 测量普通动作派发 < 2ms；验证菜单项连续打开二级 Popover/Dialog 焦点不闪退 |
| **常驻 Rail 展开驱动网格列宽** | `packages/workbench/src/shell/shell.css:4,326-353,416-425` 通过 `@property --shell-rail-offset` 过渡驱动 `.hu-app` 网格列宽与标题偏移，存在展开期间全工作区重排风险（实际帧耗与掉帧待 E3 实测） | 按 **Q6** 提供 A（悬浮覆层 `transform: translateX()` + 可选图钉固定，表面材质服从 Q3：`Q3-B` 下不透明无毛玻璃）与 B（保留原位推挤但取消逐帧列宽过渡）两套原型对比 | E3 Performance Trace 核对展开期 Layout 耗时与编辑器换行稳定性 |
| **通知灵动岛顶抽屉横滑与固定裁切** | `packages/ui/src/components/SlideDrawer.tsx:176,298-316,363-378` 对 `side="top"` 走水平右滑分支（合格手势写 `translateX`），且裁切写死 `42px / 30px` 忽略触摸密度（注：已有 busy、嵌套对话框、日历横滚、降动效保护） | `side="top"` 禁用横向滑动，改为**仅从抽屉底部拖拽把手发起**垂直上滑收起（正文通知列表保留 100% 原生竖向滚动，绝不与首行上滑读下一屏冲突，始终保留显式关闭按钮），并按触发胶囊实时 `DOMRect` 计算 Morph 边界 | 触摸测试横滑不偏移、正文列表首行与中段正常滚动不误关、把手轻扫收起、取消手势与显式关闭按钮正常 |
| **浮层初值、关闭不对称与指针光斑** | `Dialog.tsx:147,260-266` 与 `overlays.css:376-388` 进场初值 `0.25 / 0.2`；`Dialog` 在 `pointerDown` 关闭遮罩而 `SlideDrawer` 在 `pointerUp` 关闭；`FloatingActionMenu.tsx:153-215` 含同步测量与非合成过渡且无对称退场；`useEdgeLight.ts:26-50` 合格指针移动合帧遍历 `[data-edge-light]` 读 `getBoundingClientRect()`；文字按钮 `btn.css:103-120` 已有 `:active` 背景反馈，可进一步细化按压色阶辨识度（不必强叠整钮缩放） | 统一 `opacity: 0` 起步 + `@starting-style`/`overlay`（附 Firefox/Safari 回退）；全部遮罩统一 `pointerStartedOutside + pointerUp`；`FloatingActionMenu` 改纯合成对称进出；`useEdgeLight` 仅在精细指针单卡命中时缓存边界或按 E3 预算裁剪 | 核对进出场、遮罩内按外放防误关、快速反向打断与降动效终态 |
| **命令面板局限** | `packages/workbench/src/shell/shell.css:1060-1062` 宽度上限 `330px`；`CommandPalette.tsx:29-38,190-233,423-440,454` 已有分组、平台键帽、单汉字例外、`LatestOnly`/取消及空/仅知识入口时的“搜索中…”与 `aria-busy`，但在已有其他候选时缺持续可视进度提示，文件结果共享 `FileText` 图标、缺命中高亮且窄宽截断路径；需妥善协调编辑器/邮件局部 `Mod+K` | 按 **Q2** 提供 A（640px 居中模态 Spotlight）与 B（480px 右上扩宽）对比，两案共享 `> @ # :` 前缀与字面转义，补齐实体图标、命中高亮、已有候选时的持续进度指示与局部快捷键让位 | 测试单字汉字、四前缀与字面转义、先慢后快竞态、IME 选词、375px 软键盘、失权旧命中过滤与 Esc 回焦 |
| **原生控件封装与 CSS 治理债** | ① 口径 S 下 TSX 匹配 `<input\b` 共 **360 处**（排除 `packages/ui` 为 **346 处**）；`@huhu/ui` 与 `@huhu/ui/controls` 分别被 **279 / 83 文件**引用（可重叠）；`Badge` 默认 `hu-badge-neutral`、`GatewayModule` `tester-invoke`/`code-block` 缺规则；`PageHead` `eyebrow` 被 `display: none` 隐藏；② PostCSS 实测 `css-duplicates-baseline.json` 88 条中 **27 仍重复、31 仅一次、30 未命中**；另有 55 类名豁免、33 跨包豁免、7 个 `*-etc.css`（**1,059 LF**）、`shell.css` 媒体查询含 **17 种 px 宽度**；静态疑似死类清单须经 AST + 渲染覆盖核实（防误删动态拼接类） | 按模块逐步引入 `<Input>`/`<Textarea>`/`<PasswordInput>`/`<KeyValueGrid>`/`<ConfirmDialog>`/`<ShortcutKbd>`（严保文件选择、原生日期、密码自动填充与 IME）；先清 61 条过时基线，27 条活重复与静态死类候选逐条按 AST + 视觉渲染回归核验后清理；同步更新 `check-ui-authors.mjs` 与 `ui-author-policy.mjs`，保留 `vendor-overrides.css` 无层白名单与 OK 作用域 | `pnpm lint` + `pnpm check:ok-css` + `pnpm visual:compare` 全矩阵核对 |
