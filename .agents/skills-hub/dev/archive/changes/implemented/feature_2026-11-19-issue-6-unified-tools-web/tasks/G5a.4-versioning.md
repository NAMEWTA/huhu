# G5a.4 外部提交、同步和恢复版本

[验收报告](../evidences/G5a.4-versioning.md)

上级交付 **G5a 通用业务**。本片承接[规格 · 各业务归属与端到端样例](../spec.md#各业务归属与端到端样例)与[原 Issue D08、D10](../source.md)。[本组架构及对象归属](../design.md)

**可见结果与边界**　Versioning 管理历史、恢复、冲突、同步与 HTTPS 认证；SSH remote 的系统认证保持各自归属。

**前置产物**　[G3.1 CLI 与外部 API 发现并调用同一能力](G3.1-cli-api.md)；[#9 的新格式和模块独立认证合同；按本片实际消费的存储或 Safe 业务部分接入](../../feature_2026-11-19-issue-9-safe-accounts/spec.md)

**已有代码入口**　[plugins/versioning/src/engine/index.ts](../../../../../../../../plugins/versioning/src/engine/index.ts)。

## 验收

使用独立测试 Vault。记录所用入口、身份、操作前后版本或状态以及失败实得。

1. 用临时仓库测试提交、查看历史、同步与恢复，普通读回显示版本和结果；Safe 锁定时仍可使用模块配置。
2. 制造同步冲突、缺少凭据两种状态，各自给出恢复入口；不返回认证材料，不覆盖对方内容。

## 原型对照与确认范围

打开[本地原型](../prototype/index.html)，从[侧栏导航](../prototype/prototype.js)的「工具目录」对照「浏览器工作台／版本结果」。Git 操作由临时测试仓库验证。本片验证领域或接口结果，该场景用于对照结果在工作台的解释。可见效果的确认以[原型确认记录](../prototype-review.md)为准；后端合同可独立验证。
