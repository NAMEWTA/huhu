# UX12 千条任务详情行更新实验

已交首个独立生产候选 `5d29291ec47e1d3ef213b723dd332eb2a444fab1`，分支 `batch/seven-ux12-task-row-updates`，直接父提交 `50f2a0abd6a3b1991594d08093937f4033b9e757`。定向单测共 86 项通过。呈现窗口、非 GC 长任务和慢帧的候选实测待 Lead，预算仍待验收。

## 基线与诊断

- 生产基线 `1d9732ce` 显式呈现 233/240。打开的 6 组每组有 16–20 个非 GC 长任务，关闭 6 组均为 0。打开主线程慢帧比例约 49–50%。[基线 metrics.json](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-return-snapshot-metrics/electron-baseline-1796907657375-685119/metrics.json)
- 以基线浅色 60 个打开输入标记为锚，统计同一 renderer 主线程随后 85 ms 内的事件。各次最长 `RunTask` 平均 53.0 ms，最长 click dispatch 平均 29.3 ms。最大的 `UpdateLayoutTree` 每次处理 2,057–2,058 个元素，前三次各耗时 16.3、16.4、17.1 ms。trace 缺少具体元素的样式失效事件，当前只能量化成本，无法归因到某条选择器或确认全部来自列表。[浅色 trace](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-return-snapshot-metrics/electron-baseline-1796907657375-685119/light-task-detail.trace.json)
- 更早的对齐 CPU profile 中，打开窗口同步 React 工作约 23.2 ms。核对当前代码，现有 memo 位于 `TaskRowFace`，详情选中变化时上游仍为每行创建 JSX，并重跑行级预览、等待状态、后续和组织权限等计算。此次独立验证隔离这些工作后的收益。[对齐 CPU 记录](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/detail-cpu-aligned/input-to-feedback.txt)

## 候选改动

- `TasksModule` 为接下来列表保留稳定的行数据和用户动作，业务数据更新时刷新。完成及删除退场回调继续使用当前 render 的退场记录。延续 `b63599dd` 的相邻任务快照与原节点回焦路径。
- `TaskPages` 在现有批容器放置 memo 边界，详情选中变化只更新原选中和新选中所在批次。`TaskRows` 的已展开后续链通过独立 Context 取得当前详情 ID，跨批后续仍能更新高亮。原有连续分组、尺寸、CSS 和真实行 DOM 沿用，行的原生焦点入口及完整详情、正文编辑路径照常呈现。基线与历史实验提交均保留。
- 新回归在 65 个真实行组件上确认打开、跨批切换、关闭分别执行 24、41、17 次行计算，并检查 `aria-current`、跨批后续高亮和原按钮节点身份。前端实现前完成 `zh-modern-web-guidance` 的 search 和 interactions in complex layouts / identify INP causes 检索。

## 已运行

- 经共享验证锁逐文件运行 `plugins/tasks/test/task-rows.test.tsx` 14/14、`plugins/tasks/test/tasks-module.test.tsx` 72/72。[行测试日志](/tmp/huhu-t2dv-ux12-row-rows.log) · [模块测试日志](/tmp/huhu-t2dv-ux12-row-module.log)
- `git diff --check` 通过，提交后检出干净。

## 待 Lead 验证

- 以此提交为单差候选，用原公开预算和采样跑 `tests/e2e/workflows/ux-motion-budget.spec.ts` 的「UX12 Electron baseline · 1,000 tasks open and close detail」，核对 240 个结果、分组的显式呈现比例、P95、非 GC 长任务与慢帧。
- `tests/e2e/workflows/tasks-long-list.spec.ts` 的「UX06 千条任务在三种密度下可滚动、顺序键盘导航和批选」覆盖原生行、顺序 Tab、滚动和批选。保留完整详情编辑、光标及回焦的正式验收。
- 本轮未运行构建、类型检查及 E2E。当前只交一个独立候选，待真实对照分离渲染与浏览器成本后再判断是否需要改变布局。
