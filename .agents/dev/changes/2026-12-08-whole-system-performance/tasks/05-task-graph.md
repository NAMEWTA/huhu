# 05 选中任务后的依赖图高亮

待实施。让链形、星形和跨分类任务图在点击后显示正确关系，高度扇出的节点减少主线程重抄。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Tasks 图渲染拥有者负责临时邻接结构与交互验证，输入以当前显示场景边为准。

**接手资料**　[行为规格](../spec.md) · [验证与计量](../validation.md) · [前次实验与边界](../source/assessment.md) · [全局变更协调](../coordination.md)

**实现与验证入口**　`plugins/tasks/src/ui/TaskGraphView.tsx`、`plugins/tasks/src/ui/graph-scene.ts` 的 `lineage`/`widest`、`plugins/tasks/src/shared/task-graph.ts`；`plugins/tasks/test/task-graph-scene.test.ts`、`plugins/tasks/test/task-graph-view.test.tsx`。 启动时核对实际分支上的名称、调用方和已有覆盖。功能改动须同时验证真实使用入口与持久化副作用。

## 可观察的交付与验收

- [ ] 复用现有按项追加的构表方式。完整保持可见边、遍历顺序和结果。布局、触摸手势、动效、节点呈现依旧按当前产品契约。
- [ ] 用链、星、菱形、环、孤点、不连通、跨分类与过滤后子图比对每个高亮 ID 及原顺序。移动端窄屏和桌面选中、快速切换再切 Vault，确保不残留上一个场景的边。
- [ ] 4,000 条星形边，独立计数显式重抄旧引用与必须新增条目，目标消除 7,998,000 个旧引用重抄。另开无计数的浏览器运行，记录点击至高亮画面 P50/P95、长任务、堆峰值和关闭后释放。
- [ ] 按场景分别公布小图/长链/星形的 A/B，说明 V8 扩容与绘制的成本。若只有逻辑计数改善，保留该结论，用户操作的倍数标为未证实。

实际执行后的正式结论归 `evidences/05-task-graph.md`，逐次样本、追踪及故障夹具置于项目根 `temp/dev/<本 Change 目录名>/`。记录实测与未验证范围。
