# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report01.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\03-home.md（仅供 Lead 更新）
- 执行结果 — done（实施交回，等待 Lead 验收）

## 成果与运行指针

Windows 本机默认 Core。工作目录为 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。父提交 322fd662bca4ea78c0fdf8167bcf8eb9c6ccd0fc，本次提交 88a325f675b2e1e4b2792272fe112e66bbd129f6。仅按路径提交下列 14 个文件。并行的 HomeCLI 改动保持原样。未派发、合并、推送或清理，未改业务报告。观察通过终端交回，无附件。

- packages/workbench/src/home/Dashboard.tsx
- packages/workbench/src/home/DashboardCatalog.tsx
- packages/workbench/src/home/DashboardGrid.tsx
- packages/workbench/src/home/HomeModule.tsx
- packages/workbench/src/home/HomeQuickActions.tsx
- packages/workbench/src/home/dashboard.css
- packages/workbench/src/home/quick-motion.ts
- packages/workbench/src/home/useCardLight.ts
- packages/workbench/test/dashboard-quick.test.tsx
- plugins/tasks/src/ui/HomeWidget.tsx
- plugins/tasks/test/home-widget.test.tsx
- tests/e2e/workflows/acceptance.spec.ts
- tests/e2e/workflows/u03-home.spec.ts
- tests/e2e/workflows/web-terminal-widgets.spec.ts

读取主树 U03 原票、handoff、J03/J04、P7 确认记录与原型动效、上一主题 t2rn/report03.md。按 Modern Web Guidance 使用本机已缓存的 CLI 执行 search、retrieve，查阅菜单、焦点、动效、响应式布局、反馈与可访问性指南。

- 首页根据外壳实际授权与已登记命令绘制菜单。各项从实测按钮圆心按序展开，形状与图文分层，共用时间线，逆放时立即禁用命中。缩放、滚动、减少动效和卸载会结束过时的动画。跨 820px 断点保留同一个触发器和当前选项。
- 快速捕获沿用外壳的实例与草稿。任务和记账仍调用模块命令。首页跟踪目标模块首次聚焦的原生表单，关闭后通过离场守卫回首页加号，另行导航或关闭首页后放弃归焦。
- 看板和卡片目录合并每帧的指针移动，按共同坐标照亮相邻边。滚动、拖动、失焦、减少动效和销毁时释放。单列卡片用相对定位承载边线。
- 任务卡复用 useTaskStatusChanges 的五秒预览、撤销、提前完成确认、版本校验、重读及离场提交。卡间共用未筛选数，自己的筛选和标题独立。勾选反馈仅在操作卡短暂保留，概览只对改变的数值做反馈。桌面及 Web 的立即读回断言已经改为区分预览和最终写入。

## 阻碍与接续

本派发范围内无提交阻碍。以下依赖与风险待 Lead 联验。

1. 当前基准的笔记模块未登记 notes.new。快捷菜单按 U02 约定隐藏未登记项，保留标题「新建」进入知识库。已写注册后四项顺序及逐个停用的单测。U04 接入 NewNoteDialog 后还需在产品中验证第四项、取消与单写。未修改笔记模块、外壳或命令契约。
2. 任务与账本命令没有表单完成回调，当前归焦依赖目标面板及原生 dialog 的聚焦和 close 事件。重点复测新库、已访问任务页、草稿确认、已有账本与无账本、切换模块及关闭页签。未出现表单时保留目标页的初始化流程。底栏仍使用 U02 的 data-quick-dock 插槽，在同一 React 根内移动独立子树。请重点核对跨宽度事件、失焦及卸载无残留。
3. 真实 Windows、触屏、主题、字号、强制颜色、桌面五任务四笔记及页脚可见性、短屏反馈避让均待实测。任务卡改用与任务模块相同的全类别查询后在本地筛待办，建议留意大库成本。另需核对撤销窗口内离场、并发冲突和权限切换。

### 未运行的验证

按 task01.md，验证额度由 Lead 独占。本终端没有运行任何单测、E2E、类型检查、lint、项目检查、构建、安装、打包、开发服务器或截图。以下命令均为待执行项，没有通过结论。

### 待 Lead 串行执行

在交付版本按主树资源限制逐项运行。E2E 使用一个 worker。

    pnpm exec vitest run packages/workbench/test/dashboard-catalog.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-draft.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-grid-sort.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-layout.test.ts
    pnpm exec vitest run packages/workbench/test/dashboard-quick.test.tsx
    pnpm exec vitest run plugins/tasks/test/home-widget.test.tsx
    pnpm e2e tests/e2e/workflows/u03-home.spec.ts -g 'U03' --workers=1
    pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'ACC-WB-05|旧看板任务卡|最近笔记' --workers=1
    pnpm e2e tests/e2e/workflows/web-terminal-widgets.spec.ts -g '浏览器卡片' --workers=1
    pnpm e2e tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04' --workers=1
    pnpm e2e tests/e2e/workflows/dashboard-appearance-package.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/workbench-pages.spec.ts --workers=1
    pnpm e2e tests/e2e/workflows/plugin-cold-start.spec.ts --workers=1

u03-home.spec.ts 中五个用例为

- U03 快捷操作归焦、捕获草稿及编辑模式互斥
- U03 新库经快捷操作打开任务表单，取消归焦、保存一次，标题新建仍进知识库
- U03 快捷操作逐项展开、中途逆放和记账取消
- U03 触屏跨断点保留选项，短屏滚动与底栏挂载销毁
- U03 看板与目录的相邻边光响应离开、编辑和减少动效

## Lead 验收

已核对交回与提交，清单 done 只表示实施交回。见主树 2026-12-12-workbench-ui-ux/evidences/03-home.md。由 Lead 补测，后续复用 t1d7 推进 U05。
