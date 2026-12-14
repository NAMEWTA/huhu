# UX12 详情实际呈现的剩余布局与长任务

单差候选 `51e49166ad9a40f734ba9917d99700457bb4d871`，直接父提交 `ead3e4c0e01223e1db604d6328fe3c66b41edb86`，保留 `5d29291e`。正文编辑器发布操作端口时，任务表单少渲染一次。任务模块 73/73 通过。该候选的端到端收益与预算待 Lead 复验。

## 基线与剩余成本

- `ead3e4c0` 的 240/240 个窗口匹配到显式呈现。打开呈现 P95 为 66.321–73.396 ms，关闭为 45.581–50.868 ms。六组打开共 67 个非 GC 长任务，关闭为 0。正式慢帧比例打开 25.00–28.05%，关闭 26.83–35.00%。同制品三密度用例由 Lead 实跑通过。[指标](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/next-row-select-metrics/electron-baseline-1796909113364-735863/metrics.json)
- 按每次相同的输入、结束标记取同 renderer 主线程最长事件。浅、暗各 60 次打开，最长 `RunTask` 分别平均 51.22、51.11 ms，最长 click dispatch 平均 27.56、27.20 ms，最大样式更新平均 16.20、15.95 ms。67 个长任务都包含 click dispatch、脚本和样式更新。大多数最大样式更新处理 2,060–2,061 个元素，最大 Layout 平均 3.08、2.74 ms。关闭时最大样式更新约 1 ms，最大 Layout 平均 15.61、15.23 ms。最重 Layout 的根全部为 `#document`，trace 未提供具体样式失效节点或当前构建的调用栈。源码上展开详情与关闭后的列表确实改变分栏宽度，这与关闭时的布局开销相符，单凭该 trace 无法锁定哪一片列表子树最重。[浅色 trace](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/next-row-select-metrics/electron-baseline-1796909113364-735863/light-task-detail.trace.json) · [深色 trace](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/next-row-select-metrics/electron-baseline-1796909113364-735863/dark-task-detail.trace.json) · [查询脚本](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/worker-originals/seven-ux-motion/temp/dev/ux12-task11/trace-forensics.py) · [输出](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/worker-originals/seven-ux-motion/temp/dev/ux12-task11/trace-forensics.log)

## 单差候选与已运行验证

- 保留原正文编辑器、评论区、分栏样式与焦点路径。正文端口通过稳定回调存入 ref，保存与关闭按操作开始时取出的端口执行 flush 和取稿，草稿与输入法保护在调用时读取当前端口。端口就绪本身无需重绘表单。本轮选了单测可以独立证明的重复工作，分栏样式实验暂未实施。前端改动前已完成 Modern Web Guidance 的布局与交互性能检索。
- 共享锁逐次执行 `plugins/tasks/test/tasks-module.test.tsx`。新增单例在旧实现观察到两次正文组件渲染而失败，候选一次渲染并确认保存先 flush、再写入新正文。候选整文件 73/73，`git diff --check` 通过，已提交文件检出干净。[改前日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/worker-originals/seven-ux-motion/temp/dev/ux12-task11/tasks-module-before.log) · [改后日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/worker-originals/seven-ux-motion/temp/dev/ux12-task11/tasks-module-after.log)

## 关闭慢帧的同轴反事实

原指标取输入前最后一帧到首个输入后帧的完整间隔。用同一 trace、相同窗口、同一渲染线程和 33.4 ms 阈值重算，逐组复现正式计数。反事实只扣除跨输入间隔中输入前且没有 `RunTask` 覆盖的片段，分母与其他时间段沿用原值。

| 操作 | 正式慢帧 | 反事实 |
| --- | ---: | ---: |
| 浅色打开 | 62/241 | 62/241 |
| 深色打开 | 65/242 | 65/242 |
| 浅色关闭 | 35/121 | 15/121 |
| 深色关闭 | 39/122 | 11/122 |

浅色关闭 `mo11:task-detail-close-0:a5a0ab48-0932-4985-96d6-82513632fc4a` 的间隔为 34.731 ms，其中 1.697 ms 在输入前且无 renderer 主线程任务，扣除后为 33.034 ms。合计 48 个关闭间隔因此跨阈值，打开计数保持 127/483。该观察仅说明部分关闭样本对输入前时间敏感，不能把缺少 renderer 任务解释为整个系统空闲。采样器与正式门槛均沿用。[逐窗口数值](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/worker-originals/seven-ux-motion/temp/dev/ux12-task11/frame-counterfactual.json) · [重算脚本](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/worker-originals/seven-ux-motion/temp/dev/ux12-task11/frame-counterfactual.py)

## 待 Lead 验证

- 原测量 `tests/e2e/workflows/ux-motion-budget.spec.ts` 的「UX12 Electron baseline · 1,000 tasks open and close detail」及 `tests/e2e/workflows/tasks-long-list.spec.ts` 的「UX06 千条任务在三种密度下可滚动、顺序键盘导航和批选」。
- `tests/e2e/workflows/tasks-layout.spec.ts` 的「T2 详情正文草稿跨来源改期保留，进入中心先处理草稿」覆盖真实正文与离开保护。
- 候选构建、类型检查和 Electron E2E 本轮未运行。样式更新和关闭布局的端到端剩余成本不能由组件单测推断，预算没有放行。
