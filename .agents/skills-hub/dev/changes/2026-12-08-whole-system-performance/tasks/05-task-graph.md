# 05 选中任务后的依赖图高亮

待实施。让链形、星形和跨分类任务图在点击后显示正确关系，高度扇出的节点减少主线程重抄。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Tasks 图渲染拥有者负责临时邻接结构与交互验证，输入以当前显示场景边为准。

**接手资料**　[研究取舍](../breakthrough.md) · [12 月 12 日样本](../research/2026-12-12.md) · [行为规格](../spec.md) · [验收协议](../validation.md) · [交接表](../coordination.md)

**当前判断**　`lineage` 消费显示场景的 `scene.edges`。重抄成本取决于入度与出度分布。4,000 条星形边有 7,998,000 次显式重抄，同边数的链是 0。1,000.75× 仅是前一场景两种建表方法的逻辑槽位之比。

**实现与验证入口**　`plugins/tasks/src/ui/TaskGraphView.tsx`、`plugins/tasks/src/ui/graph-scene.ts` 的 `lineage` 与 `widest`、`plugins/tasks/src/shared/task-graph.ts`。对照 `plugins/tasks/test/task-graph-scene.test.ts`、`plugins/tasks/test/task-graph-view.test.tsx` 和 `tests/e2e/workflows/ux-motion-budget.spec.ts`。

## 可观察的交付与验收

- [ ] 先核对实际过滤、约简后的边数和度分布，记录每次选择的调用次数。比较复用 `widest` 按项追加的构表方式，完整保持可见边、遍历顺序和结果。布局、触摸手势、动效、节点呈现依旧按当前产品契约。
- [ ] 用链、星、菱形、环、孤点、不连通、跨分类与过滤后子图比对每个高亮 ID 及原顺序。移动端窄屏和桌面选中、快速切换再切 Vault，确保不残留上一个场景的边。
- [ ] 4,000 条星形边，独立计数显式重抄旧引用与必须新增条目，目标消除 7,998,000 次旧引用重抄，保留双向新增的 8,000 项。另开无计数的浏览器运行，分离布局、计算与真实呈现。记录点击至高亮入帧 P50/P95、长任务、堆峰值和关闭后释放，正常与减少动效分开。
- [ ] 按场景分别公布小图/长链/星形的 A/B，说明 V8 扩容与绘制的成本。若只有逻辑计数改善，保留该结论，用户操作的倍数标为未证实。

实际执行后的正式结论归 `evidences/05-task-graph.md`，逐次样本、追踪及故障夹具置于项目根 `temp/skills-hub/dev/2026-12-08-whole-system-performance/`。记录实测与未验证范围。
