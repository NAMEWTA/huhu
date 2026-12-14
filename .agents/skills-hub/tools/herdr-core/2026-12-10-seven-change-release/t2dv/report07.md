# task07 · UX12 千行任务分批布局候选

- 执行者 `t2dv`，分支 `batch/seven-ux12-task-groups`。
- 基线 `6658fd8d80c5ce0824aefef58a32d747d0b9b641`，独立候选 `a74be033730e3f91954ff6f5797d4c50fef913f1`。候选用于 Lead 同条件两轮对照，去留待实测。

## 基线证据

沿用 1,000 条真实任务、一个预热往返后的六组输入。按 `actions.json` 的首次业务反馈时长截取 `trace.json` 同一 renderer 线程中对应的输入窗口，得到以下均值，单位为 ms。`(program)` 和 React 数据来自同轴 CPU profile。

| 操作 | 输入到反馈 | CPU `(program)` | React 同步 | `UpdateLayoutTree` | `Layout` |
| --- | ---: | ---: | ---: | ---: | ---: |
| 打开 | 78.9 | 43.9 | 23.2 | 25.4 | 6.1 |
| 关闭 | 51.4 | 39.6 | 12.0 | 1.5 | 28.3 |

每次打开主要的一次 `UpdateLayoutTree` 记录约 4,349 个元素。每次关闭后段的布局耗时 26.4–28.1 ms，布局根为文档，轨迹记录 18 个 dirty objects 和约 3,514 个 total objects。首轮候选缩小浏览器处理远离视口的行子树时所需穿过的布局边界，并分开比较打开和关闭。原始摘要、profile、轨迹和操作时间在 [detail-cpu-aligned](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/detail-cpu-aligned)。

## 候选实现

- 「接下来」按原顺序将连续任务行分批，目标 24 行，上限 32 行。首批正常布局，后续各批使用 `content-visibility: auto`。初次跳过布局时按既有最小行高和分隔线估算，浏览器测量后记住实际高度。屏幕外的标题、按钮和行内交互仍保留原有节点和语义。分类、完成和搜索沿用原来的布局入口。
- 常规前段增删沿用后续批次的存留边界。跨批重排或达到批次上限时，换父节点的行可能重建。此次单测覆盖前段插入与边界删除时后续节点的身份，真实滚动和动态高度由浏览器验证。
- 三密度长列表 E2E 加入跨真实分批边界的双向原生 Tab 与 Chromium AX 按钮名称。原有末尾滚动、详情返回焦点、选中项位置和分类批选仍在该旅程。采样代码、夹具、预算与 `useReferenceIndex.ts` 保持原样。

## 已运行

- 在候选 SHA 上持共享验证锁运行 `pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx`，72/72 通过。新增用例检查真实标题顺序、前段增删后节点身份、选中状态及焦点。
- `git diff --check 6658fd8d..a74be033` 通过，指定检出干净。

## 待 Lead 验证

- `tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron baseline · 1,000 tasks open and close detail'`。同条件两轮分别核对打开和关闭的反馈 P95、慢帧、非 GC 长任务和呈现匹配率。必要时沿用同轴采样对照打开的样式更新和关闭的文档布局。当前性能结果未判定。
- `tests/e2e/workflows/tasks-long-list.spec.ts -g 'UX06 千条任务在三种密度下可滚动、顺序键盘导航和批选'`，并结合 `tasks-motion-combo.spec.ts` 核对实际手势、动态行高和折叠交互。测试文件已更新，当前尚无候选的真实 Electron、独立 Web、屏读器或构建结果。
