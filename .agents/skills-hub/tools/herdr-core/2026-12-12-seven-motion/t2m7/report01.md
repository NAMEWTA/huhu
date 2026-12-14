## t2m7 · task01 只读诊断回执

**已定位。反向滚轮 40/40 的首次业务反馈帧均有真实合成滚动呈现记录，但主线程呈现标识全部为 `(0,0)`。** 现有采样器正确拒绝零标识，同时尚未解析独立的滚动合成分支。

### 一、原件核对结果

冻结提交 `2b6133afc5ec57db1db59b99914203c7da32ec5d`，Electron 44.9.1，Chromium 152.0.7977.167，实测渲染节拍 60 Hz。

证据目录 [electron-image-header-1797062713225-3907088]( /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-2b6133afc5ec57db1db59b99914203c7da32ec5d/motion-metrics/electron-image-header-1797062713225-3907088 )。

逐次关联两份正式 trace，共 80 次动作，排除预热 filmstrip。

| 动作 | 主分支 | FORKED 滚动分支 | 图层激活 | 原门禁有效 |
|---|---|---|---:|---:|
| 收起 40 次 | `PRESENTED_ALL` | `PRESENTED_PARTIAL` | 40/40 | 40/40 |
| 恢复 40 次 | `NO_UPDATE_DESIRED` | `PRESENTED_ALL` | 0/40 | 0/40 |

反向 40 次全部满足以下事实。

- 反馈 rAF 所属 `AnimationFrame` 起始事件具有非零 `animation_frame_timing_info.begin_frame_id`。
- 同一进程、图层树、来源及序号存在唯一 `FORKED` 报告，状态为 `STATE_PRESENTED_ALL`，滚动状态为 `SCROLL_COMPOSITOR_THREAD`。
- 同一报告内 `SwapEndToPresentationCompositorFrame`、`SubmitCompositorFrameToPresentationCompositorFrame`、`PipelineReporter` 三者结束时间完全一致。
- 呈现晚于反馈标记 458–1120 µs，晚于 Render 结束 291–970 µs。全部位于对应 settled 标记之前。
- 目标 `ScrollLayer`、封面动画启动、可信 wheel 分发以及首次反馈 rAF 均可在同一帧核对。

按上述合成分支结束时间独立计算的**诊断值**如下，未回填正式指标。

| 恢复动作 | 原门禁 | 合成分支完整记录 | 输入至合成呈现 P95 |
|---|---:|---:|---:|
| 浅色 | 0/20 | 20/20 | 34.975 ms |
| 深色 | 0/20 | 20/20 | 34.385 ms |

### 二、精确可复核实例

[浅色正式 trace]( /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-2b6133afc5ec57db1db59b99914203c7da32ec5d/motion-metrics/electron-image-header-1797062713225-3907088/light-image-cover-wheel.trace.json )，第 1 次恢复，标记 `mo11:image-unfold:22284aa7-119e-419f-b528-bfaa2beacb00`。

渲染进程 `3907239`，主线程 `3907239`，合成线程 `3907245`，图层树 `2`，来源 `4294967296`，序号 `500`，反馈帧 ID `471f11e1cf019a00`。

| 原件事件 | 时间 µs | `traceEvents` 零基下标 |
|---|---:|---:|
| 输入标记 | 106198021200 | 742 |
| 合成 BeginFrame | 106198051908 | 789 |
| 目标 ScrollLayer，节点 39 | 106198053053 | 800 |
| FORKED 提交开始 | 106198053105 | 20563 |
| wheel 分发 | 106198053332–053521 | 813 |
| 首次反馈 rAF | 106198054097–054320 | 864 |
| 业务反馈标记 | 106198054287 | 867 |
| Render 结束 | 106198054480 | 20603 |
| 主线程零标识呈现 | 106198054619 | 20608 |
| 合成分支三重结束 | 106198055066 | 20625–20627 |

主报告下标 `20554`，轨道 `0x1`。FORKED 报告下标 `20555`，轨道 `0x1e`。两者共享 `surface_frame_trace_id=4626143439931389977`，后者具有 `display_trace_id=4626143439931389979`。

显式合成呈现延迟为 `(106198055066 − 106198021200) / 1000 = 33.866 ms`。主线程零标识时间不得使用。

**正向反例**为浅色第 1 次收起，帧 `471f11e1cf019bfa`，序号 493。FORKED 分支在 `106197938497 µs` 仅部分呈现，主分支在 `106197954686 µs` 完整呈现，与原有效 AnimationFrame 呈现完全一致。误用滚动分支将提前 16.189 ms。

### 三、建议实现

1. **保留业务采样。** [ux-motion-wheel.ts:26–56]( /home/wta/projects/huhu-qa7/tests/e2e/helpers/ux-motion-wheel.ts#L26 ) 的可信输入、方向、滚动位置、透明度首次变化及连续两帧终态检查全部保留。两主题均启用原生 CSS 滚动时间线，滚动范围 311 px。产品无需为取证强制造成主线程绘制。

2. **独立解析滚动合成证据。** 在 [ux-motion-trace.ts:211–231]( /home/wta/projects/huhu-qa7/tests/e2e/helpers/ux-motion-trace.ts#L211 ) 现有主线程索引之外，建立合成轨道索引。保留原始事件下标，按时间及原始顺序稳定排序，按 `(pid, tid, cat, id2.local)` 用嵌套栈配对 `b/e`。轨道 ID 会复用，禁止简单查找最近结束事件。

3. **严格认定同一逻辑帧。** 仅针对真实 wheel，保留 `feedbackPresentation` 的输入、分发、首次反馈、Render 包围及唯一帧 ID 检查。通过反馈帧起始事件取得非零来源和序号，再由 `SetLayerTreeId`、`Commit`、目标 `ScrollLayer` 和封面动画核对图层树及业务对象。要求同键主报告明确 `STATE_NO_UPDATE_DESIRED`、无对应激活，同时唯一 FORKED 报告为 `SCROLL_COMPOSITOR_THREAD + STATE_PRESENTED_ALL`，具备有效 surface、display 标识和完整呈现阶段。拒绝 partial、dropped、backfill、缺失、歧义及缺内容记录。

4. **从嵌套呈现阶段取时。** 要求三个结束时间一致，且不早于业务反馈及 Render 结束。计算起点仍取可信输入标记 `input.ts`。40 次合成提交均早于主线程 wheel 分发，不能要求提交晚于分发；必须核对实际呈现结束时间。输出独立证据类型，完整保留主线程零标识及两条报告的原始字段。

5. **避免 64 位 ID 精度损失。** 当前 `readUxMotionTrace` 使用普通 `JSON.parse`。两主题各 20 个不同的反向 `display_trace_id` 转为双精度后，每组仅剩 2 个不同值。上述浅色实例的 surface 与 display 也会被舍入为同一个数。应从原始 JSON 数字词法无损获取并按十进制字符串保存，禁止用已经舍入的 Number 建立关联。

### 四、验收边界

保留 [ux-motion-evidence.ts:118–139]( /home/wta/projects/huhu-qa7/tests/e2e/helpers/ux-motion-evidence.ts#L118 ) 全部门槛。每组仍须 20/20，输入至首次业务反馈呈现 P95 ≤ 100 ms。非滚轮动作继续使用原路径。禁止借用相邻帧、Event Timing、裸 DrawFrame、预热截图或延后反馈标记。

本次原件能够证明同一滚动帧的合成分支完成呈现。原件没有逐帧像素内容或独立 wheel 延迟流 ID，不能额外宣称已取得像素级因果证明。建议将上述精确实例及正向反例固化为解析器回归用例，由 Lead 复测后判定。

**执行状态**　只读定位完成。未修改文件、运行测试或构建、外发、再派发。未运行实施后的定向单测及 E2E。本回执不构成独立终审，原 UX12 失败结论保持不变。