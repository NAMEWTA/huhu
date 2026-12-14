# 07　等前置完成后再派发给 Agent

从预览知道为何跳过。前置完成后，下一次符合原规则的扫描可以入队，收到执行器肯定凭据才显示已派发。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S3、S5、S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [03](03-task-dependencies.md) |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 首页 Agent 标记、详情执行区和演练回执。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有扫描预览/发生冻结、最后首发准入、派发摘要、运行与待核实路径。复用 Tasks/HomeCLI 的受理与对账。04 的行摘要从 Tasks 的批量投影获取。

### 可观察验收

1. 在预览、冻结、发送前各自引入重开、关闭、失效配置，验证实际没有投递并区分原因。空闲的已派发事项仍在未完成列表。
2. 人工与扫描争领同一输入只有一个占用。pending/sending/unknown 不冒充已送达。同 dispatchId 重交和重启核实不重复发送。
3. 结果、失败或等待回答都不改待办。已处理输入不被下次扫描重新领取。核对旧输入占用、新一轮和提前 availableAt 的边界。

### 接手位置与验证

[dispatch.ts](../../../../../../../../plugins/tasks/src/engine/dispatch.ts) · [receipt-inbox.ts](../../../../../../../../plugins/tasks/src/engine/receipt-inbox.ts) · [scan.ts](../../../../../../../../plugins/automations/src/engine/scan.ts) · [task-scan-occurrences.ts](../../../../../../../../plugins/automations/src/engine/task-scan-occurrences.ts)

实施者可从 `pnpm exec vitest run plugins/automations/test/task-scan-occurrences.test.ts` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [automation-center.spec.ts](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts)，场景「任务解锁至自动派发仅受理一次」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/07-dispatch-admission.md)。
