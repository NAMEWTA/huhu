# 09 · 连接外部来源并回到原处

每个受权渠道按其实际角色收到请求、触发动作或调用工具，具备回复能力的渠道回到原线程。

**直接依赖**　[13](13-mcp-sources.md) 工具连接和来源身份；[16](16-event-occurrences.md) 事件去重与发生状态。

**实现边界**　来源服务拥有校验、凭据和投递；Bot 维护来源引用、准入和回报意图。按 channels.md 分连接逐项实施，先打通现有 GitHub 来源，再验证 Slack、Linear、Discord、Telegram、飞书、Google、Composio 与 Webhook。共享和主机归 19。

[产品规格](../spec.md) P15、P17、P30 · [逐渠道矩阵](../channels.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 每个来源分别登记可用方向、实际请求人、Bot 对外身份和目标，原频道同一事件只办理一次。
- [ ] 未批准申请、重放、过期、休眠重连、失效签名、来源撤销和外发丢 ACK 不泄露信息或重复外发。
- [ ] 真实授权测试线程或服务给出逐项回执；缺少账号和中继逐项待验，模拟器只证明接口。

**验证**　[验收矩阵](../validation.md) T16、T26。拟增定向用例 `plugins/bots/test/source-delivery.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-channels.spec.ts` 核验「来源重复投递只在原线程回报」。

[返回 #29 实施计划](../plan.md)
