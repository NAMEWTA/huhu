# 04 任务详情与分类列表

待实施。使用户在大任务库中打开详情或切换父子分类时更快看到完整可编辑结果。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Tasks 领域服务、本次请求的数据投影由本票负责；分类交互和详情保存遵循现行已签契约。

**接手资料**　[行为规格](../spec.md) · [验证与计量](../validation.md) · [前次实验与边界](../source/assessment.md) · [全局变更协调](../coordination.md)

**实现与验证入口**　`plugins/tasks/src/engine/service.ts` 的 `read`/`list`，`plugins/tasks/src/engine/task-dependencies.ts` 的 `snapshot`，`packages/vault/src/semantic/repository.ts` 的 `scanKind`；`plugins/tasks/test/task-lists.test.ts`、`tests/e2e/workflows/tasks-layout.spec.ts`。 启动时核对实际分支上的名称、调用方和已有覆盖。功能改动须同时验证真实使用入口与持久化副作用。

## 可观察的交付与验收

- [ ] 先在真实详情和列表入口拆分计时文件枚举、读正文、YAML/评论、依赖图、过滤和返回。仅对热点比较同请求复用、提前过滤或小范围投影。
- [ ] 对单条详情、叶分类/祖先分类、跨分类依赖、最新/无评论、缺失/重复 ID、坏文件、冲突、日期跨界与只读恢复逐项比较字段、数量、顺序、可编辑性和错误提示。
- [ ] 外部软件增删改任务、另一客户端评论或变更依赖后，桌面与 Web 重读并保存；核对最新对象与冲突结果，重启后读取持久化内容。
- [ ] 同时报告常见小库和千项库的点击至可操作、读文件/字节、分配和内存。消除全扫描须说明原有冲突识别和全局图语义如何保留；单请求复用有效时再判断是否值得扩大状态寿命。

实际执行后的正式结论归 `evidences/04-task-detail-and-lists.md`，逐次样本、追踪及故障夹具置于项目根 `temp/dev/<本 Change 目录名>/`。记录实测与未验证范围。
