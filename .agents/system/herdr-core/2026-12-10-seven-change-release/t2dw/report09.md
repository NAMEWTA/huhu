# UI07 自动化、首页、外观与启动入口回执

执行者 `t2dw`，任务 [task09.md](task09.md)。指定检出 `seven-ux-perf`，基线 `13079afe`，分支 `batch/seven-ui07-author`。

| 提交 | 内容 |
| --- | --- |
| `8835e54ce797f7605398b2c4e55503052d6bb052` | 共用仅 transform 的 Smooth 过渡，尊重减少动效；RGL 拖动及调整尺寸期间保留供应商的无插值直操。 |
| `49b0efaa97dcfade5368406db2ed44af17f629c0` | 自动化导航、首页入口和运行标题复用公共按钮，状态与表单入口共用淡入。计划、触发记录、审批以及运行回执继续走原业务能力。 |
| `46cb770a673a9658a1bea194b999dc79051d852e` | 首页、外观、存储与启动页迁移公共控件，首页翻卡使用原生 label 与单个参数按钮。 |
| `0fa255f6353db697f59641a31b797cff70ae6679` | 整理预览按钮正文语义，存储当前文件用 `aria-current`。 |

- 首页目录正反面各保留原展示与惰性状态。点任一可见面由原生 label 激活同一参数按钮。选中文字时取消 label 激活。键盘焦点留在旋转区之外，添加与恢复保持独立。快速反向沿当前 transform 继续，缩减动效立即切面。看板同一过渡只插值定位，尺寸按当前网格同步。
- 外观保留每张主题卡的局部明暗变量及选择勾，当前选择在预览容器描边。存储文件仍按原路径读取及过滤。最近库、重新选择、只读打开与导览圆点分页使用现有公共控件，测试 ID 及导览候选／已结算页语义保留。
- 工作台壳层由 Lead 串行收口。已交接 `shell.css` 在 `13079afe` 的最近库按钮 152–192、错误恢复动作 219–221、存储文件按钮外观 358–375、习惯行外观 1418–1446／2919／2934／3084、主题卡按钮 2182–2212、导览圆点 3333–3359。最近库正文与路径几何已归入 `launch.css`。目录卡、编辑和自动化行为延用原生产入口。
- Modern Web Guidance 用于原生操作语义、可见面焦点与减少动效、局部明暗预览。

## 定向验证

| 定向文件 | 结果 |
| --- | --- |
| `packages/workbench/test/dashboard-catalog.test.tsx` | 9/9 |
| `packages/workbench/test/dashboard-grid-sort.test.tsx` | 5/5 |
| `packages/workbench/test/workbench-tour-dialog.test.tsx` | 20/20 |
| `packages/workbench/test/appearance-density.test.tsx` | 8/8 |
| `plugins/automations/test/motion-adoption.test.tsx` | 12/12 |
| `plugins/automations/test/runs-panel.test.tsx` | 4/4 |
| `plugins/automations/test/home-summary-widget.test.tsx` | 1/1 |

逐文件按 `/tmp/huhu-seven-run 12 pnpm exec vitest run <file>` 运行。`git diff --check 13079afe..HEAD` 通过。

## 整合验证

Lead 已将本切片整合为 `678df524`，并在 `e2932a7b` 集中移除旧壳层外观。

- `tests/e2e/workflows/dashboard-appearance-package.spec.ts` 两条候选用例覆盖四主题、明暗、缩放、键盘移动、卡体与按钮翻面、窄屏排序和保存恢复。
- `tests/e2e/workflows/automations-ux09.spec.ts` 两宿主用例覆盖原运行回执、自动化导航、结果与历史。W-A 仍使用原能力及持久身份。
- `tests/e2e/shell.spec.ts` 既有数据与存储文件浏览用例、最近库与工作台导览用例，以及 `tests/e2e/states.spec.ts` 既有只读打开用例用于复核宿主功能。
- 产品构建、Electron／Web、目视、系统读屏、全仓及生产作者审计由 Lead 验收。本 worker 仅运行定向单测。
