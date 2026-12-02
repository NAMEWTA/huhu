# 07　等前置完成后再派发给 Agent 的验收报告

**未验证。** 本轮交付 Change 文档和模拟原型。本票尚无产品实施提交、候选测试结果或正式验收截图。

[实施票与判据](../tasks/07-dispatch-admission.md) · [行为规格](../spec.md) · [原型自检记录](../prototype-review.md)

实施后登记候选提交、Vault 与时区、实际入口、观察结果和副作用。重点核对「任务解锁至自动派发仅受理一次」。定向单测入口为 `plugins/automations/test/task-scan-occurrences.test.ts`。Lead 的 E2E、实际宿主与仍未运行的项目分开记录。
