# UX12 千条任务详情渲染预算 · t2h4 交付

分支为 `batch/seven-render-budget`。可单独取用或撤回的提交为 `5e9415dcf9526f66b219fabe880ec6fb53f51126`，父提交为冻结候选 `ccb57c2cbac41c29e41dbaa386468dbf2969d40a`。交付状态为待 Lead 实测。

## 诊断

按 `actions.json` 的 18 个打开动作，在两份 `trace.json` 中定位各自的输入标记，再用 `whole.cpuprofile` 的采样时间差计算从输入到首次业务反馈的函数自身耗时。样式与布局取同窗口、同渲染主线程的轨迹事件。表内耗时单位为 ms。

| 独立 Web 构建 | 打开次数 | 反馈中位数 | 全路径索引均值 | 文件名索引均值 | 更新样式树均值 | 布局均值 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 冻结候选 ccb57c2cb | 18 | 71.15 | 5.83 | 5.18 | 9.77 | 2.89 |
| 参照 d4d2ee4ae | 18 | 74.45 | 5.73 | 5.58 | 9.76 | 3.17 |

两组各自的 18 次打开全部命中两个索引。产物中的 `qw` 和 `Jw` 对应 `buildPagesBySlugIndex` 和 `buildPagesByBasenameIndex`。这些数据定位到两版共有的工作。冻结候选的独立预算运行另见 `frozen-ccb57c2cbac41c29e41dbaa386468dbf2969d40a/ux12-observations.md` 和 `diagnose-ccb57c2cb/reference-budget.tsv`，其中 Web 浅色第三项打开 P95 为 147.5 ms，关闭慢帧占 25%。新提交的实际耗时尚待测量。

## 修改与覆盖

- 修改生产文件 `packages/editor/src/vendor/open-knowledge/app/src/components/PageListContext.tsx`。页面清单完成加载后发布快照。两个 Wiki 索引各自在快照中首次读取时调用原有构建函数，之后供该快照的 React 消费者和编辑器插件复用。页面集合变化产生新快照。有引用的文档仍可能在打开时立即需要索引。
- 本次沿用原异步清单请求、刷新事件、乐观新增页面与原有冲突排序。任务正文和评论继续挂载原可写编辑器，复用原生焦点、键盘与无障碍树。先前撤回的方案在紧凑编辑器渲染期间预建整份跨实例快照，本提交的构建发生在索引实际被读取时。
- 新增 `packages/editor/test/page-list-indexes.test.tsx`，通过真实 Provider 和宿主路由检查发布时零构建、按种类首次读取、两类消费者复用、重音文件名冲突，以及刷新删除目标后新旧快照各自的解析结果。同提交更新 OK 补丁说明、固定上游重放清单与逐文件来源目录。Modern Web Guidance 用于区分交互窗口内的脚本、样式和布局成本。
- 原始材料位于主检出 `temp/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/{web-profile,web-profile-old}/`。两份 `summary.txt`、原始轨迹和 CPU profile 均已核对。

## 已执行

- 读取既有采样并按动作窗口复算上表。完成指南的 search 与 retrieve。
- 生成本提交的 vendor 重放补丁、清单与来源目录。提交前 `git diff --cached --check` 通过，提交后指定检出工作树干净。

## 未运行与 Lead 复验命令

本票未收到单测时段。新增单测、原基线 E2E、60/120 Hz 性能取证、构建、类型检查与 vendor 重放验证均未运行。首次编辑、IME、键盘和 AX 交互，以及两个编辑器就绪后的慢帧和长任务，均待 Lead 验证。

在已整合该提交、已重建当前桌面与独立 Web 制品的验收检出根目录执行。依批次约定串行运行。独立证据目录避免覆盖原件。

```bash
pnpm --dir packages/editor exec vitest run test/page-list-indexes.test.tsx

ux_out="$(mktemp -d /tmp/huhu-ux12-render-budget.XXXXXXXX)"
/tmp/huhu-seven-keyring env HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$ux_out/60-metrics"   pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts   -g 'UX12 Electron baseline|UX12 Web 1280' --workers=1 --output="$ux_out/60-results"

HUHU_120_LOG="$ux_out/mutter120.log" HUHU_120_STATE="$ux_out/display120.txt"   /tmp/huhu-seven-virtual120 env HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$ux_out/120-metrics"   pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts   -g 'UX12 Electron baseline' --workers=1 --output="$ux_out/120-results"
```

每个任务场景按浅色和深色分别采样 20 轮，每轮逐一打开、关闭前三项，共 240 个任务动作。Web 1280 用例自身还会执行账本和收件箱旅程。按原阈值逐项报告反馈 P95 ≤100 ms、60 Hz 超过 33.4 ms 的慢帧占比 <5%、动效引发的超过 50 ms 长任务为零，120 Hz 另报。18 次 CPU 诊断供定位，预算结论取原用例完整样本。
