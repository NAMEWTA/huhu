# UX12 收件箱与模块切换独立实验

交付为冻结 trace 的离线对照实验。11 次 Electron 长任务都在实际切换点击中执行了同步文档布局，其中进入收件箱占 4 次。1280 px 的慢帧与 390 px 的单次长任务呈现不同的时序。实验定位到浏览器阶段和事件回调，尚缺组件内调用栈，因此本轮没有改动产品或生成产品提交。

- 当前检出 `batch/seven-inbox-route-budget`，HEAD 为 `9621a62ff6a2294be8b6cf434f95109352e63bfe`。
- 被测制品为 `ccb57c2cbac41c29e41dbaa386468dbf2969d40a`，对照制品为 `d4d2ee4ae2d71299cd6fafd535b785831a600795`。
- 输入取自主检出 `temp/dev/2026-12-10-seven-release` 下两个 `frozen-<完整 SHA>/motion-metrics` 及 `diagnose-ccb57c2cb/reference-budget.tsv`。同一场景、主题和动作配对，读取正式 trace，排除预热 filmstrip。每个三模块切换或跨断点场景每主题 20 轮，窄屏每主题 20 轮 × 6 个动作。
- 保留两份原始制品、采样脚本、阈值和前一票报告。本次实验没有启动应用，未改变打开模块数量、虚拟列表、焦点行为。

## Electron 三模块切换

真实路径先访问任务、收件箱、账本和工作台，随后每轮从工作台连续点击任务、收件箱、账本。以输入和 settled 标记划窗，在同一 CrRendererMain 上按实际 click 顺序分组。对每次 click，统计完全嵌套在该事件内的 Layout 耗时总和。下表为浅色 20 轮中位数。对象数来自每次点击内耗时最长的 Layout 的 totalObjects，两版各 20 轮均一致。

| 点击目的地 | 对照布局耗时 ms | 候选布局耗时 ms | 布局树对象数 | 候选 >50 ms 任务 |
| --- | ---: | ---: | ---: | ---: |
| 任务 | 6.42 | 11.50 | 491 | 3 |
| 收件箱 | 7.08 | 15.68 | 1567 | 4 |
| 账本 | 5.27 | 10.45 | 1668 | 4 |

11 次任务为 50.6–81.7 ms；每次最重的单个 Layout 都嵌套在 React 调度微任务中，耗时 17.1–38.8 ms。用候选 app.asar 内 `out/renderer/assets/index-AY5YkRyz.js` 核对 trace 的第 94992 行，落在 `scheduleImmediateRootScheduleTask` 安排的回调。例：标记 `958080ff-9dfa-429e-a8a1-bedda3e5daf5` 的第一击用了 81.7 ms，线程 CPU 81.5 ms，包含 36.0 ms 的整文档布局；同轮第二击用了 61.5 ms，包含 31.0 ms 布局。预热并保留模块后仍出现该成本。对象数相同，无法据此支持“这版收件箱又挂载了一千行”的解释。

浅色反馈 P95 从 15.6 升到 78.4 ms，慢帧从 0% 升到 15.51%；深色从 15.4 到 19.5 ms、0.45% 到 1.34%，两版深色都没有长任务。三条点击路径均受影响。源码中 `CrossfadeSwitch` 会在布局 effect 中读取被中断面板的 computed style 和 zoom 容器的位置。trace 的函数边界停在 React 调度回调，无法指定其中某条读取为长布局的起因。

## 独立 Web，1280 px 收件箱跨断点

每轮先在 split 中选中第二条，再于约 100 ms 后缩窄为 stack。以浏览器实际分派 resize 的时刻划分前后段。下表为每轮同类事件耗时总和的中位数，顺序为对照 → 候选。resize 事件可能在浏览器完成部分视口布局后才分派，“前”仅表示时间顺序。

| 主题 | 慢帧比例 | resize 事件前 Layout，ms | resize 事件后 UpdateLayoutTree，ms |
| --- | --- | --- | --- |
| 浅色 | 0% → 8.56% | 11.47 → 16.59 | 9.32 → 13.12 |
| 深色 | 0.56% → 12.69% | 11.61 → 18.19 | 8.61 → 13.39 |

两版两主题均为零个 >50 ms 任务。候选浅、深色反馈 P95 分别是 20.1 和 28.6 ms。这里失败的是 5% 慢帧预算，两个时段都出现渲染成本增长。

## 390 px 触摸收件箱

唯一长任务出现在候选深色 `inbox-open-1`，标记 `215946df-875c-47f0-883f-6afcd08df4ed`。它在输入后 28.91 ms 开始，持续 53.4 ms，线程 CPU 53.2 ms。任务内 click 占 27.9 ms；点击返回后依次出现 12.5 ms 的 UpdateLayoutTree、3.9 ms 的 Layout。这里的布局发生在点击回调之后。此动作反馈 P95 为 50.1 → 68.5 ms，慢帧 0% → 0.55%。候选浅色所有收件箱动作和两版的返回动作均无长任务。同一窄屏 trace 之外的账本弹窗不计入这些数字。

## 复算方法

以下只读片段可在主检出运行。将目标正式 trace 的路径作为第一个参数逐一传给 Python。它输出动作标记、点击序号、每次点击内布局耗时和重叠长任务的时长，以便定位原事件。筛选的场景为 electron-module-interruption、web-1280 的 inbox-width-interruption 和 web-h5-390 的 h5-inbox-detail。复核 renderer 事件时使用 Modern Web Guidance 对长任务、脚本和渲染阶段的分解方法。

```python
import json
import sys
from bisect import bisect_left
from pathlib import Path

trace = json.loads(Path(sys.argv[1]).read_bytes())["traceEvents"]
main = next(e for e in trace if e["name"] == "thread_name" and e["args"].get("name") == "CrRendererMain")
events = sorted((e for e in trace if (e["pid"], e["tid"]) == (main["pid"], main["tid"])), key=lambda e: e["ts"])
times = [e["ts"] for e in events]
marks = {e["name"]: e["ts"] for e in events if e["name"].startswith("mo11:")}
long_tasks = [e for e in events if e["name"] == "RunTask" and e.get("dur", 0) > 50_000]
for mark, start in marks.items():
    if not mark.endswith(":input"):
        continue
    end = marks[mark.removesuffix("input") + "settled"]
    window = events[bisect_left(times, start):bisect_left(times, end)]
    clicks = [e for e in window if e["name"] == "EventDispatch" and e["args"].get("data", {}).get("type") == "click"]
    for index, click in enumerate(clicks, 1):
        stop = click["ts"] + click["dur"]
        layouts = [e for e in window if e["name"] == "Layout" and click["ts"] <= e["ts"] and e["ts"] + e["dur"] <= stop]
        print(mark, index, "layout-ms", sum(e["dur"] for e in layouts) / 1000)
    for task in long_tasks:
        if task["ts"] < end and task["ts"] + task["dur"] > start:
            print(mark, "long-task-ms", task["dur"] / 1000)
```

参数为单个 trace 的绝对路径。例如 `frozen-<SHA>/motion-metrics/electron-module-interruption-*/light-module-crossfade-interruption.trace.json`，由 shell 展开星号。

## 已执行与验证缺口

已完成两个冻结候选、三个场景、两种主题共 12 份正式 trace 的逐窗复算，并核对候选 bundle 中的 React 调度函数。没有产品改动，因此没有运行定向单测。未运行新候选的 E2E、性能采样、构建、全仓检查或视觉验证。本报告不能作为预算通过证据。

若 Lead 需要把同步布局进一步定位到源码调用点，可在独立诊断轮为 Electron 的这三个点击采集 Chromium forced-reflow 调用栈，同时记录布局根和开销，对照上列三组对象数，再决定修改哪个布局读取。常规验收继续使用原 `ux-motion-extra.spec.ts` 的三模块连续切换和 `ux-motion-budget.spec.ts` 的 Web 1280、H5 390。
