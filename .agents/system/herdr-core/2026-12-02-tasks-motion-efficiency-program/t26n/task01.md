# Task 01 · 复审 Tasks 打磨第一批（nx04 7 项 + nx05 10 项，`60b12154..afd5118b`）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26n`（`codex-review-tasks-p1`）
- 派发单：`t26n/task01.md`
- 回执：`t26n/report01.md`（完成后原子写入）

## 审查目标

严格基于 Git 固定提交对象（`git diff` / `git show`）只读复审 `feat/wave-tasks` 的修复提交：
`60b12154e999adccc95096dd57b568b477840c4d..afd5118b2d826fc74f64822aa300e9f2f274d72c`（交付回执见 `t26j/report01.md`）。

## 复核清单

1. **前置 `nx04` 审查第 1–7 项（`t261/report02.md`）**：
   - P1 #1 `TaskDetail` 行内标题固定打开时 `version`+`editHash`、冲突保草稿；
   - P1 #2 `TaskQuickAdd` 页面级草稿持有目标、`intentKey` 与错误、清空绑定提交文本；
   - P2 #3 `useTaskStatusChanges` 权威投影切换与冲突重读期防重提；
   - P2 #4 复用 `useCrossfadePaneActive` 离开 Tasks 立即 flush 挂起预览并反馈错误；
   - P2 #5 `TaskFilterDialog` / `TaskEditor` 受控离场 + 详细新建草稿恢复；
   - P2 #6 窄屏关导航交接焦点 & 详情关闭跳过折叠隐藏行；
   - P2 #7 删除事件先刷新列表时仍保留快照完成收缩与返焦；
   - E2E `P03 键盘完成与只读行` 更新与活跃层定位。
2. **前置 `nx05` 审查全部 10 项（`t261/report05.md`）**：
   - P1 #1 删边确认固定端点与 `expectedGraphVersion`；
   - P1 #2 `GraphKeys` 按节点和可见候选重置与重验；
   - P1 #3 ELK Worker 每布局独占 + AbortSignal 结算，双图交叉渐变不误终止新图 Worker；
   - P1 #4 Worker `error`/`messageerror`/超时接入 promise 并回退同线程；
   - P2 #5 资源/组件/布局三类错误恢复路径；
   - P2 #6 `graph-scene.ts` 迭代防环不栈溢出；
   - P2 #7 仅文件夹视图构建边索引且轨道/图节点读取权威 DTO `readiness`；
   - P2 #8 自环提示 + 仅活跃图捕获 Esc + 原生下拉优先；
   - P2 #9 文件夹页头与分段控件稳态不重建 + 宽态关详情返焦至图节点；
   - P2 #10 减少动效零时长平移与无过渡 + 删边确认受控离场；
   - E2E `分类轨道与关系图共用依赖` 活跃层、键盘与资源断言。

## 纪律

- 只读审查，不修改任何仓库文件，不运行单测/E2E/构建/lint，不派发子 Agent。
- 逐项给出「已闭环 / 仍存缺口」及行号证据；如有新发现按 P0/P1/P2 分级。
- 完成后原子写入 `t26n/report01.md`。
