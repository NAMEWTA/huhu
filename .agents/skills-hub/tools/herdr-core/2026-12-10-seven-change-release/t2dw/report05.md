# UX06 / UI03 Tasks 交付回执

任务 05，执行者 `t2dw`。生产候选 `e54071a4c13463c3f9b0e30edee8848f3063ff12`，分支 `batch/seven-task-list-motion`。业务提交 `9e7856d0`，关系图测试 `e54071a4`，工作树干净。

## 修改

- `f89b5130` 合入 `e300012e` 菜单交接。合并测试保留 #24 的能力夹具与真实计划提交 Hook。任务分类悬停使用固定操作槽，键盘和菜单回焦沿已交契约。此分支沿用稳定 ID 与动作接口。
- `657bcbfb` 按任务投影稳定的行参数，固定鼠标和键盘动作的引用并读取最新的提交态。删除收行的即时回调获得当前行状态。依赖链、批选、筛选、列表节点和焦点契约延续原路径。
- `4570cd04` 让宽屏中栏填满余宽，详情列显隐在相同的宽度 token 下决定是否占位。已实测无额外收益的整行 CSS 实验 `594eda57` 由 `08d8c54f` 撤回。详情初始化少一次重复渲染，空依赖页不构建千项查找表。评论编辑器迟加载的 `314974b4` 经实测回退，由 `db7777aa` 撤回迟加载部分。
- 发表评论并完成走原有五秒撤销流程，评论使用确认后的任务修订。空评论禁用提交，完成成功与权威列表到齐后保留原行直到收行结束。批量冲突可重新读取原选中身份，核对约定后手动再次确认。动态全选、逐项移除筛选、等待原因、简化信息和未检测到 Agent CLI 的折叠一并落地。
- 快捷归属使用就地浮层，日期属性复用共享日期控件的同一日历。共享提交 `fabcb3b6`、`a30de9c7` 已回告 Lead 与 UI02 作者。任务编辑器继续持有原草稿、版本、时区和 DST 路径。依赖选择使用按分类路径排序与检索的共享 Combobox，路径保留在选项标签；共享 Combobox 当前为平铺列表语义。
- 窄屏导航接入 SlideDrawer。补共享动效令牌、单 Chevron 状态、短分组连续展开、骨架、完成弹现、宽屏详情、图与月历反馈，以及粗指针 44px 命中区。Modern Web Guidance 用于核对离屏键盘路径、动效与就地弹层。
- 根级反馈的 C05 作者为 `t2dv`。Lead 整合时保留 C05 的全局反馈调用与唯一宿主，保留本票的完成回执 Hook、共享抽屉与动效令牌。该组合仍需最终集成验证。

## 定向验证

- `plugins/tasks/test/tasks-module.test.tsx` 71/71，含合并后的分类菜单、原位日期与回焦、批选冲突核对、无 CLI 展开、评论完成可撤销、收行与权威列表到齐。
- `plugins/tasks/test/task-quick-add.test.tsx` 12/12，含就地归属、标题与焦点、IME、失败重试和防重复提交。
- `plugins/tasks/test/task-rows.test.tsx` 的 memo 切片 13/13，含重渲染后使用最新动作、长组尾部原生焦点。
- `packages/ui/test/date-fields.test.tsx` 17/17，含原入口、外部日期和时刻锚点、Esc 返焦及 DST；已有缺口表单用例仍输出 act 警告。
- `plugins/tasks/test/task-graph-view.test.tsx` 28/28，含详情面板过渡及控制项。
- `plugins/tasks/test/task-status-changes.test.tsx` 15/15，含离页后常驻根反馈可见及恢复状态。
- 逐文件均通过指定 `/tmp/huhu-seven-run 12` 锁排队。生产提交及窗口化实验的 `git diff --check` 通过。

## Lead 的实际性能与功能证据

相同千条夹具、Apple 浅色和深色与原采样口径。下表为前三行各自的实际输入到 Chromium 呈现 P95，单位 ms，每个动作和主题各 20 个 click。候选后的浅深实测前台节拍约 59.88Hz，120Hz 未采。

| 制品 | 浅色开 | 浅色关 | 深色开 | 深色关 |
| --- | --- | --- | --- | --- |
| `a113f68f` | 561.132 / 651.750 / 879.419 | 467.477 / 500.699 / 415.580 | 204.594 / 196.721 / 199.576 | 145.935 / 151.884 / 148.575 |
| `ae21e4b3` | 120.419 / 126.958 / 123.413 | 95.826 / 88.974 / 93.137 | 117.609 / 124.384 / 142.376 | 88.652 / 85.226 / 82.166 |
| `a106b206` | 111.049 / 108.195 / 112.232 | 81.463 / 95.714 / 73.604 | 104.745 / 100.086 / 109.979 | 74.236 / 78.107 / 70.590 |
| `f3332c28` | 115.256 / 115.351 / 117.902 | 85.727 / 85.227 / 81.837 | 128.017 / 197.289 / 124.901 | 121.281 / 81.684 / 99.239 |
| `2cfe2d39` | 122.525 / 158.589 / 125.567 | 87.543 / 114.403 / 92.405 | 110.307 / 119.890 / 110.561 | 77.006 / 81.347 / 78.049 |

- `a113f68f` 的浅色 116/120、深色 120/120 click 有显式呈现，其余四个制品各 240/240。`ae21e4b3` 慢帧 50%–70%，`a106b206` 50%–57.5%，开详情每组 20 个非 GC 长任务，闭 2–8 个。`f3332c28` 50%–65%，`2cfe2d39` 48.78%–65%。UX12 的完整门槛仍未通过。[a113 原件](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-list-a113-metrics) · [行 memo 原件](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-rows-memo-metrics) · [宽度原件](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-width-metrics) · [行壳实验](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-row-shell-metrics) · [详情实验](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-detail-2cfe-metrics)
- `a113f68f` 有 240 个真实 click 命中打包文件中的 React 同步调度回调，浅／深色最长单次同步回调中位为打开 73.72／73.88 ms、关闭 63.48／59.51 ms。浅色开第 2 行标签的 P95 窗口中，最大 RunTask 耗时 767.92 ms，线程 CPU 731.75 ms，窗内已标记 GC 113.90 ms。浅色关第 1 行标签的对应窗口为 394.45 ms 和 392.04 ms，窗内无标记 GC。GC 与调度等待不能单独解释长尾。现有正常播放 trace 缺逐组件 CPU profile。
- `a106b206` 每主题、方向各 60 个 input→settled 窗口。浅／深最长打开 RunTask 中位 79.82／77.69 ms，其中 click 40.62／38.47 ms、样式树 26.52／25.89 ms、布局 5.99／5.93 ms。该窗最大样式元素数中位 4,360，最大布局对象中位 3,833／3,841。关闭最长 RunTask 中位 47.83／46.28 ms，布局 29.53／28.60 ms，布局对象 3,847／3,855。打开和关闭最长任务内 Paint 中位 0 ms，窗口内仍有后续绘制。
- Lead 用 `ae21e4b3` 实跑 `tasks-long-list.spec.ts` 1/1，36.7 秒。三密度滚轮、顺序 Tab、末项返焦和批选均通过。Chromium AX 角色、名称和勾选附件已生成，系统读屏器仍待实测。[长表日志](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-long-list.log)

Lead 在集成制品 `cb8be747` 实跑 Linux Electron `tasks-ux06.spec.ts` 1/1，分类、归属、日期与千条内查找依赖通过。

## 独立窗口化与待验

`004528d95f60edc91cad37a58b186fe43387f768`，`experiment/tasks-next-window`，基于 `a30de9c7`。仅 Next 超过 200 条的分组使用仓库锁定 TanStack 3.13.12，实际量行高、保留滚动视口缓冲、固定仍聚焦、已打开详情或离场的行。离屏保留原生标题和位置，聚焦时换成完整操作行。未实测离屏完整控件的默认读屏顺序及系统读屏器，该 SHA 独立保留，生产提交未纳入。用同一锁定依赖和夹具验证其真实性能、DOM 行数以及三密度滚轮、搜索、跨视口键盘、返焦和 AX，worker 未执行装依赖或浏览器测试。

生产候选合入 C05 后由 Lead 串行执行以下入口。最终制品性能、真实 IME 和 H5 粗指针、桌面与 Web 视觉及真实读屏均待验证。worker 未执行 E2E、构建、全仓检查或实体设备验证。

- `pnpm e2e tests/e2e/workflows/tasks-long-list.spec.ts`，原三密度长表用例。
- `pnpm e2e tests/e2e/knowledge/compact-submit.spec.ts -g H05`，评论初始为空、提交、五秒完成与空正文保护。
- `pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '前置解锁、有效截止与循环拒绝|CLI 创建到派发回执与人工完成'`，共享搜索控件的真实依赖写入。
- `HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron baseline'`，仍使用既有原始计数和 trace 口径。
