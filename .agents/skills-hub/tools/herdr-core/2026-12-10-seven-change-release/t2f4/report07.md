# UX12 宽屏账本新建慢帧

t2f4/task07.md，工作分支 batch/seven-ledger-dialog-frame，基线 200e1f1a56cec30c4c6d9fef957afb3905ce1555。按 Lead 补充授权提供共享 Dialog 独立候选 dfad653dc49ead48e2966a4580c76755feca7898。原运行桌面制品标记 16da5788a，采样入口 200e1f1a5。记录来自 1,000 条账本数据，列表每页 25 行，Web Chromium 158。每组 20 次打开。

## 渲染时间轴

在每个 ledger-dialog-open 的 input 标记取相同 PID/TID，配对 AnimationFrame::Render 的 b 事件。按正式采样器检查输入前最后一帧到 settled 的相邻间隔；同时提取 EventDispatch(click) 内的 beforetoggle、UpdateLayoutTree、Layout 及 focus。下列时间除 P95 列外均为 20 次中位数，单位 ms。

| 视口/模式 | 慢帧数 / 间隔数 | 上帧距输入 | 输入到首帧 | 输入到 click | click 持续 | click 内最大规模样式更新（元素数 / 耗时） | click 内 Layout 合计 | 业务反馈 / 呈现 P95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1280 浅 | 20/280 | 2.08 | 34.46 | 2.33 | 30.98 | 948 / 6.93 | 1.61 | 50.5 / 48.42 |
| 1280 深 | 20/282 | 3.07 | 36.55 | 2.46 | 32.79 | 967 / 7.52 | 1.79 | 65.1 / 51.80 |
| 390 浅 | 0/293 | 1.65 | 13.90 | 18.07 | 22.04 | 759 / 4.19 | 1.63 | 65.7 / 52.20 |
| 390 深 | 0/296 | 1.68 | 13.49 | 17.63 | 21.89 | 766 / 4.66 | 1.60 | 65.9 / 51.40 |

宽屏全部 40 个慢帧均为跨输入的首个间隔，浅色 34.859–46.307 ms、深色 37.407–45.047 ms。宽屏 40/40 的首个后继 Render 出现在 click 派发之后；H5 40/40 在 click 之前已有一个 Render。宽屏首段在输入前只占约 2–3 ms；主要成本位于点击打开模态期间。H5 的帧间隔分布同时受触屏 click 时序影响，两端都没有非 GC 长任务。数字来自[宽屏指标](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-inbox-active-metrics/web-1280-1796921906255-1319104/metrics.json)与[H5 指标](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-inbox-active-metrics/web-h5-390-1796922110587-1323223/metrics.json)，对应目录内含 light/dark-ledger-dialog.trace.json。

宽屏浅色第 1 次，renderer 的 input 时间戳 98959028207 µs。相对 input，前帧 −2.08，click +2.18、持续 33.05，beforetoggle +9.85，+10.02 开始更新 948 个元素样式、耗时 7.09，随后 1.30 的 Layout 根为 #document。focus 事件分别在 +20.81 和 +29.40，后继 Render +36.38。该 trace 的 EventDispatch 没有目标节点和 JS 调用栈，不能从中分摊所有组件的 JS 自耗时；样式重算发生在两次 focus 之前，不能全计作多一次 focus 的收益。

## 共享组件与候选

Records 的“记一笔”设置 editor 并挂载 RecordEditor → FormDialog → Dialog。该调用未传 initialFocusRef，正文首个控件为 name=title 的事项输入。Dialog 的标题区关闭按钮在 DOM 中排在正文之前。原实现先 showModal，浏览器执行初始聚焦，再同步查询正文并显式 focus 事项输入；从源码与 DOM 顺序，首目标应为标题区关闭按钮，次目标为事项。这个推断与两次独立 focus/focusin 分派一致。显式 initialFocusRef 另由每次提交后的 effect 处理；当原生已经选中显式目标时，旧实现也会再次调用 focus 方法。

候选在 showModal 前仅为本次开窗的有效目标临时设置原生 autofocus（已带的属性保留），并在 finally 恢复。浏览器实际已选中目标时跳过后续 focus；需要重新打开或独立 step 指定新目标时仍校验实际活动元素。未改 Ledger、采样器或关闭逻辑。Modern Web Guidance 的 dialog 指南推荐用 autofocus 指定首字段或安全操作。新增两种定向回归，模拟原生 autofocus 选择并记录 focus 调用次数；浏览器性能收益以 Lead 原样实测为准。

## 已核对与待验

git diff --cached --check 通过。实施者未跑单测或 E2E。请串行运行 pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx，再用同一 Web 1280/H5 夹具与两个模式重采；重点对照宽屏首段 >33.4 ms 次数及 click 内的 focus 事件数。若后者降到一次但预算未过，仍需对 showModal 的整文档样式更新或 click 中的其他 JS 取样。本轮未证明 Ledger 自身某一行占据上述样式耗时。

前票 3/3 实测日志已补入 report06.md。
