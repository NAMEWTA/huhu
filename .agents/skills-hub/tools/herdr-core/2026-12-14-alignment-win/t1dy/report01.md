# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dy（Windows 本机默认 Core，外部 Lead 通过终端及回执收取）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dy\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dy\report01.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\03-home.md（仅 Lead 更新）
- 执行结果 — done（实施交回，待 Lead 验收）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui
- 分支 — alignment/ui
- 基准 — 6b6cd936e7f9597d117e3b74cd8f9045a65c103d
- 提交 — 526089c621104b1fcb6ce3ba5ef46fba468d32c5
- 诊断输入 — D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214\win-f1-authors\run.log
- 交回方式 — 本机终端和本回执，无附件。未合并、推送、清理或修改业务报告。

按 U03 的 J03、J04、M02–M04 和 P7 设计处理输入日志中 Home 的 32 条诊断。原记录为 dashboard.css 29 条、HomeModule.tsx 1 条和 quick-motion.ts 2 条。没有修改检查脚本、规则或例外。

- FloatingActionMenu 复用 Button 和核心动效策略，负责菜单语义、键盘循环、焦点、禁用命中、短屏滚动、反馈避让和可中途反向的色滴动画。Home 保留授权动作、跨断点移位、表单跟随和命令调用。
- MetricButton 复用 ContentButton，保留数值变化时的局部动效、容器窄版与触摸下限，焦点环收进可滚动区域。记录卡样式通过 hu-panel-frame 的 records 布局复用标题链接、页脚和完成图标反馈。
- useEdgeLight 供看板和目录共用，按同一指针坐标绘制相邻卡边光。减少动效、强制颜色、触摸或缺少遮罩合成支持时保留普通卡片。目录直接使用 Dialog 的 wide 和 compact。
- 单测增加键盘循环、隐藏语义、关闭后防误触和外部聚焦。U03 Playwright 用例同步两层动画的定位，保留原时序与中途折返断言，增加动画层数和相邻边光可见且不拦截指针的检查。
- 按主树 Modern Web Guidance 完成 search 与 retrieve，沿用原生按钮、焦点、减少动效和布局回退约定。按现有 U03 交互，点击或触摸展开后仍聚焦首项。

### 提交文件

Git 将 useCardLight.ts 到 useEdgeLight.ts 计为一次改名，合计 17 个文件。下列清单列出改名前后两个路径。

- packages/ui/src/components/FloatingActionMenu.tsx
- packages/ui/src/components/MetricButton.tsx
- packages/ui/src/components/useEdgeLight.ts（改名并提炼）
- packages/ui/src/index.ts
- packages/ui/src/styles/components/edge-light.css
- packages/ui/src/styles/components/floating-actions.css
- packages/ui/src/styles/components/metric-button.css
- packages/ui/src/styles/components/record-card.css
- packages/ui/src/styles/index.css
- packages/workbench/src/home/Dashboard.tsx
- packages/workbench/src/home/DashboardCatalog.tsx
- packages/workbench/src/home/HomeModule.tsx
- packages/workbench/src/home/HomeQuickActions.tsx
- packages/workbench/src/home/dashboard.css
- packages/workbench/src/home/quick-motion.ts（删除，动效随菜单进入核心）
- packages/workbench/src/home/useCardLight.ts（原路径）
- packages/workbench/test/dashboard-quick.test.tsx
- tests/e2e/workflows/u03-home.spec.ts

## 阻碍与接续

无实施阻碍。合入其他切片时请保留 packages/ui/src/index.ts 与 packages/ui/src/styles/index.css 的追加项。目录宽度仍以 780px 为上限，窄屏沿用核心宽对话框的视口总留白 32px，原局部规则为 28px。请重点核对小屏列数与滚动、浅暗主题下勾选和撤销、概览数字、四项快速操作、短屏提示避让、系统和应用减少动效、跨断点归焦与强制颜色。实际通过情况待 Lead 实测。

### 未运行的验证

按 task01.md 由 Lead 独占验证额度。本终端未执行作者检查、其他静态检查、单测、E2E、视觉取证、安装、开发服务器、构建或打包。没有零诊断或测试通过结论。

### 待 Lead 验证命令

在整合版本按主树资源限制逐项串行运行。定向单测一次一个文件，E2E 固定一个 worker。

    $env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    node scripts/check-ui-authors.mjs
    node scripts/check-css-layers.mjs
    node scripts/check-css-classes.mjs
    node scripts/check-css-ownership.mjs
    node scripts/check-css-duplicates.mjs
    pnpm --dir packages/ui typecheck
    pnpm --dir packages/workbench typecheck
    pnpm exec vitest run packages/workbench/test/dashboard-quick.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-catalog.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-draft.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-grid-sort.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-layout.test.ts
    pnpm exec vitest run plugins/tasks/test/home-widget.test.tsx
    pnpm e2e tests/e2e/workflows/u03-home.spec.ts -g 'U03' --workers=1
    pnpm e2e tests/e2e/workflows/p7-shell.spec.ts -g 'P7 U03|减少动效下的紧凑与触摸密度' --workers=1
    pnpm e2e tests/e2e/workflows/ux-shell-workbench.spec.ts -g '触屏底行加号保持命中|看板卡片两面点击' --workers=1
    pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'ACC-WB-05|最近笔记' --workers=1

U03 专项对应五个用例

- U03 快捷操作归焦、捕获草稿及编辑模式互斥
- U03 新库经快捷操作打开任务表单，取消归焦、保存一次，标题新建仍进知识库
- U03 快捷操作逐项展开、中途逆放和记账取消
- U03 触屏跨断点保留选项，短屏滚动与底栏挂载销毁
- U03 看板与目录的相邻边光响应离开、编辑和减少动效

## Lead 验收

Lead 已核实交回范围、提交 526089c621104b1fcb6ce3ba5ef46fba468d32c5 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第二十九轮起的记录及组合 04。
