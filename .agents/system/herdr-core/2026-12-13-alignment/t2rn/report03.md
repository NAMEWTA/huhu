# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rn
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rn/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rn/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/03-home.md
- 执行结果 — done

## 成果与运行指针

按用户最新指示，在周额度剩余 1% 时收束并交回最小版本。完整 U03 仍有下列缺口，不能按原票全项验收。

工作目录为 /home/wta/projects/huhu/.agents/dev/worktree/alignment-ui，分支 alignment/ui。原始基线 429675fd3，U02 已合入 3aea5f3a6。接单时 HEAD 为 d70c7535599efd233a990d7d2e7754c5f5ff3e26，交回时共享 HEAD 为 ee0d219e17f0c8b120e2564f5f807793d39ffa19。以下六个修改和两个新文件均在工作目录，未暂存、提交或推送。其他并行变动不属于本票。

- packages/workbench/src/home/HomeModule.tsx 和 dashboard.css 调整标题、欢迎卡、概览、任务和笔记行、卡尾、编辑工具和目录。沿用六列 RGL、620px 单列、原草稿与持久化逻辑。卡内按实际宽度回流。
- 新增 packages/workbench/src/home/HomeQuickActions.tsx，消费 U02 的 useQuickActions 和底栏 data-quick-dock。按可用动作渲染，编辑、专注、离开首页和无动作时隐藏。支持方向键、Home、End、Esc、Tab、外点和归焦。复用原捕获实例。标题栏新建仍进入知识库。
- packages/workbench/src/home/FocusCard.tsx 和 HabitsCard.tsx 增加引擎剩余时间进度条、习惯防重复新增和保留提交期间新输入。
- plugins/tasks/src/ui/HomeWidget.tsx 和 plugins/notes/src/ui/HomeWidget.tsx 接任务新建命令、只读条件、依赖提示及最近四篇笔记的路径和摘要。未动非卡片模块文件。
- 新增 tests/e2e/workflows/u03-home.spec.ts，覆盖快捷菜单键盘操作、捕获取消后通过快捷键重开同一草稿及编辑互斥。

观察由终端和本回执交回。已用 hostname、HC_TERMINAL_ID、hc server status、hc get t2rn 核对身份，读取 topic、manifest、原票、J03/J04、设计与动效、P7 对应源码、现有实现及断言。已按 Modern Web Guidance 在 /tmp 做 pnpx modern-web-guidance@latest search、retrieve 并读取指南。用 rg、sed、git diff、git status --short 和 git rev-parse HEAD 阅读差异与版本。未运行附件，未改 P7。

## 阻碍与接续

用户要求节省额度立即交回，剩余工作按以下顺序接续。

1. 先核对窄屏插槽。workbench 未直接声明 react-dom，当前在布局效应中把独立容器移至 U02 底栏，清理时归还父节点。请重点复测 1280→390→820→821、切模块、关闭页签、失焦和短屏滚动。若需更换挂载方式，由外壳所有者提供 React 插槽或统一声明 portal 依赖。U04 需登记 notes.new 对接 NewNoteDialog，未登记时此项隐藏。与 U05、06、07、17 验证各表单取消返回、成功单写和权限撤回。
2. 加号仅实现 CSS 分层与延迟展开。按 prototype/js/core/motion.js 的 animateQuick 补实测共同圆心、逐项抛升、超调和按当前进度逆放。M02 工作台和目录相邻边光未做，参考 clearLight 和 pointermove，限制为单帧合并，滚动、拖放、失焦及减少动效时清除。
3. 任务卡仍按原路径即时完成，未接完成描勾和撤销。与任务负责人核对 useTaskStatusChanges 的五秒预览、跨卡计数和引擎提交时点，同步 acceptance.spec.ts 的 ACC-WB-05 和 web-terminal-widgets.spec.ts 中立即读回断言。避免通过直接重开任务触发新的调度。复查自定义标题与默认任务标题重复、窄卡元信息截断、控件禁用解释及目录编辑后的归焦。
4. 尚未补新单测及完整交互矩阵。需在 1440×900 量五条任务、四篇笔记、页脚及欢迎区，在 300、320、390、768、820 和 821px 测窄窗、触摸 44px、末卡、四主题明暗、大字号和减少动效。保留原编辑、备份、冲突、只读和损坏恢复回归。尺寸与交互均未经实测。

### 未运行的验证

按派发单由 Lead 独占验证。未运行任何单测、E2E、类型检查、构建、安装、项目检查、服务器或截图。建议 Lead 按资源约束逐条串行执行以下命令。

    pnpm exec vitest run packages/workbench/test/dashboard-catalog.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-draft.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-grid-sort.test.tsx
    pnpm exec vitest run packages/workbench/test/dashboard-layout.test.ts
    pnpm e2e tests/e2e/workflows/u03-home.spec.ts -g 'U03 快捷操作'
    pnpm e2e tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04'
    pnpm e2e tests/e2e/workflows/dashboard-appearance-package.spec.ts
    pnpm e2e tests/e2e/workflows/workbench-pages.spec.ts
    pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'ACC-WB-05|最近笔记'
    pnpm e2e tests/e2e/workflows/web-terminal-widgets.spec.ts -g '浏览器卡片'
    pnpm e2e tests/e2e/workflows/plugin-cold-start.spec.ts

## Lead 验收

已接收本轮差异并核对[原票报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/03-home.md)。收束由 Lead 根据本机会话额度安排，业务票仍需修正及验收。
