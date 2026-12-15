# 04 任务详情与分类列表

待实施。使大任务库里的列表选择、外部定位、分类切换与保存能更快交付正确内容。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Tasks 领域服务与本次请求的数据投影由本票负责。详情 UI 遵循原交接顺序，图高亮另归 05。

**接手资料**　[研究取舍](../breakthrough.md) · [12 月 12 日样本](../research/2026-12-12.md) · [行为规格](../spec.md) · [验收协议](../validation.md) · [交接表](../coordination.md)

**当前判断**　`TasksModule` 先找 `listedTask`。只有定位请求命中所选 ID 且列表没有该项时才补读 `tasks.read`。显式读和列表确会取依赖快照，不能把它们一律当成点击成本。LAN 样本只有一条任务，168.2 ms 只到 Web 行与详情更新。

**实现与验证入口**　`plugins/tasks/src/ui/TasksModule.tsx`、`plugins/tasks/src/ui/TaskDetail.tsx`、`plugins/tasks/src/engine/service.ts`、`plugins/tasks/src/engine/task-dependencies.ts`、`packages/vault/src/semantic/repository.ts`。对照 `plugins/tasks/test/task-lists.test.ts`、`tests/e2e/workflows/tasks-layout.spec.ts`、`tests/e2e/workflows/task-journey.spec.ts` 和 `tests/e2e/workflows/tasks-long-list.spec.ts`。

## 可观察的交付与验收

- [ ] 把详情关闭的布局及帧窗交[七项 01](../../process_2026-12-13-seven-integrated-verification/tasks/01-web.md)，可见交互按[工作台 05](../../feature_2026-12-12-workbench-ui-ux/tasks/05-tasks.md)整合。保留已合入的长列表分组身份、焦点与展开行为，服务提速和渲染成本分别对照。
- [ ] 分别追普通点击、外部定位先到、叶分类与祖先切换、保存至另一端重读。记录是否发出 read/list、数据命中、提醒和运行信息、渲染与失效重取。没有发出请求的旅程不计该请求的改善。
- [ ] 若主耗时确在服务端，拆文件枚举、正文、YAML、评论、全类依赖快照、过滤和返回。比较把安全的目录过滤提前到投影前，分别测叶分类与含全部后代的根目录。保留已实现的解析去重，不重复记账。
- [ ] 按字段、数量、顺序和可编辑性核对父子聚合、批选、筛选、标签、跨目录依赖、缺失或重复 ID、损坏文档、只读恢复、无评论和日期跨界。消除扫描前须能识别全库冲突。
- [ ] 穿插外部增删改、异端评论和依赖变更。验草稿、冲突提示、保存、持久读回与重启。分别报常见小库和千项库的点击到可操作、保存至异端可见、读取字节、分配及峰值。若仅改善定位补读，限定结论范围。

实际执行后的正式结论归 `evidences/04-task-detail-and-lists.md`，逐次样本、追踪及故障夹具置于项目根 `temp/skills-hub/dev/2026-12-08-whole-system-performance/`。记录实测与未验证范围。
