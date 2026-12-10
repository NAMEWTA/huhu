# UX12 收件箱宽度打断

基于 `200e1f1a56cec30c4c6d9fef957afb3905ce1555`，分支 `batch/ux12-inbox-interrupt`，提交 `b0f982f5619d046b0114206084a0b60372bb7806`。交付单一性能对照变量：将列表离屏渲染的边界从单行移到连续小组。候选尚无同条件复跑数字。

## 已观察到的基线

原件是 Linux、独立有头 Chromium 158.0.8127.18、构建标识 `16da5788a`、测量代码 `200e1f1a5` 的 1000 条记录场景。Web 宽窗物理点击第 2 条记录，已有详情正在切换时由 1280 缩至 390；每种主题 20 个窗口。H5 固定 390，3 条记录分别打开和返回，每个动作、每种主题 20 窗口。

| 基线 | 业务反馈 P95 | 超预算慢帧 | 非 GC 长任务 |
| --- | ---: | ---: | ---: |
| Web 跨宽度，浅色 | 68.0 ms | 83/263，31.56% | 25 |
| Web 跨宽度，深色 | 66.2 ms | 63/275，22.91% | 20 |
| H5 打开，浅深六组 | 66.7–67.2 ms | 各组 0.53–1.58% | 各组 0 |
| H5 返回，浅深六组 | 45.3–48.2 ms | 各组 0–0.26% | 各组 0 |

[Web 原始指标和 trace 目录](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux12-inbox-active-metrics/web-1280-1796921906255-1319104) · [H5 原始指标和 trace 目录](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux12-inbox-active-metrics/web-h5-390-1796922110587-1323223)

## 原始 trace 归因

取上述目录下 `{light,dark}-inbox-width-interruption.trace.json` 的有界正式窗口。按同一 mo11 标记配对 input 和 settled，在发标记的 CrRendererMain 上按事件起点筛选。以下均是 Chromium trace 事件的耗时合计，嵌套项不能直接相加。

| 20 个窗口内的事件 | 浅色 | 深色 |
| --- | ---: | ---: |
| Layout（两侧各 120 次，根均为 #document） | 1020 ms | 956 ms |
| UpdateLayoutTree | 773 ms | 790 ms |
| IntersectionObserverController::computeIntersections | 345 ms | 320 ms |
| Paint | 201 ms | 188 ms |
| click 分发 | 234 ms | 225 ms |

浅色第一个正式窗口 `8690a377-cd33-478c-b33d-44c72039cfa5`：点击分发约 10.7 ms；input 后约 271 ms 的 Layout 耗时 26.9 ms、2296/2296 个布局对象变脏，随后采样 rAF 的 `frame` 内又发生 16.6 ms Layout。约 349 ms 起的 React Scheduler `D` 回调内还有 19.2 ms 样式更新。最重的全脏 Layout 浅色 34.4 ms、深色 32.9 ms。构建中 `assets/index-BuvZ3sJs.js:65:165002` 是 React Scheduler 工作循环。trace 无组件级 CPU profile，不能将回调整段独占时间归给某个 React 组件。此次收件箱旅程的源码路径是 CaptureRows、SwipeActionRow 和 MasterDetailPane 的 ResizeObserver 布局切换。账本 Canvas 属于另一条旅程。

固定窄屏的 H5 也有列表渲染支出。例如在 60 个浅色打开窗口内，交集计算累计 1548 ms，但 Layout 累计 157 ms，未出现宽度打断中的全树重排峰值。故选取宽度打断优先验证。原 CSS 对第 13 行起逐行使用 content-visibility，千行冷启动分批挂载最终仍留下约 988 个离屏渲染边界。trace 的交集事件也可含其他观察者，精确的净收益需靠同条件复跑。

## 变更与复跑

- 每组目标 16 行，首组立即布局，深处的组使用原生 content-visibility 和随行数计算的估计高度，浏览器实测后可记住该组高度。首次顺序挂载 1000 条时共 63 组，最多 62 个延迟边界。折叠删除动画执行期间对应组正常布局。
- 保留全部记录、原顺序、原行组件与实际控件、原 96 行分批挂载、选中和详情身份、返回焦点与滑动操作。分组沿用已提交的记录归属，前面删除记录不应引起后面整组焦点节点重挂载。在原导航单测文件新增该边界用例。修改仅限 `plugins/inbox/src/ui/{InboxModule.tsx,inbox.css}` 与 `plugins/inbox/test/inbox-navigation.test.tsx`。
- Lead 串行运行定向单测 `pnpm exec vitest run plugins/inbox/test/inbox-navigation.test.tsx`。在包含补丁的桌面/Web 构建上沿用原显示环境与独占时段，指定新证据目录后运行下列入口。对照两主题的 20 个打断窗口、活跃动画与选中详情、慢帧比例、非 GC 长任务，以及固定 H5 的开关和返回行为。

```bash
HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$PWD/temp/dev/2026-12-10-seven-release/ux12-inbox-blocks-metrics" pnpm exec playwright test tests/e2e/workflows/ux-motion-budget.spec.ts --workers=1 -g 'Web 1280|H5 390'
```

已读取原 trace、两端 metrics，执行 Modern Web Guidance 的 search/retrieve 及 `git diff --check`。本票未获定向单测时段，未运行单测、构建或 E2E。没有修改共享壳、测量器、输入或预算。
