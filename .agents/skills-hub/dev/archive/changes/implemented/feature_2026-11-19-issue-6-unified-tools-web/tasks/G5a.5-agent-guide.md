# G5a.5 外部调用指南检查和备份恢复

[验收报告](../evidences/G5a.5-agent-guide.md)

上级交付 **G5a 通用业务**。本片承接[规格 · 各业务归属与端到端样例](../spec.md#各业务归属与端到端样例)与[原 Issue A01、D08](../source.md)。[本组架构及对象归属](../design.md)

**可见结果与边界**　Agent Guide 拥有自定义/内置指南、检查、保留与新格式备份恢复。

**前置产物**　[G3.1 CLI 与外部 API 发现并调用同一能力](G3.1-cli-api.md)

**已有代码入口**　[plugins/agent-guide/src/engine/index.ts](../../../../../../../../plugins/agent-guide/src/engine/index.ts)。

## 验收

使用独立测试 Vault。记录所用入口、身份、操作前后版本或状态以及失败实得。

1. 在临时 Vault 改指南、选保留，检查后建立备份，再按 ID 恢复，核对实际文本与返回版本。
2. 不存在或损坏的测试备份返回失败，用户当前指南可读；关闭恢复项后原发现缓存不能执行它。

## 原型对照与确认范围

打开[本地原型](../prototype/index.html)，从[侧栏导航](../prototype/prototype.js)的「工具目录」对照「工具目录／指南能力」。指南和备份使用领域测试入口。本片验证领域或接口结果，该场景用于对照结果在工作台的解释。可见效果的确认以[原型确认记录](../prototype-review.md)为准；后端合同可独立验证。
