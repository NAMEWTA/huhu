# 03 · 让同一位助理跨端续办

用户发出第一条消息，关页后重新打开原会话，能确认是否已被受理。

**直接依赖**　[01](01-bot-home-and-identity.md) 身份与作用域；[02](02-pi-launch-and-rpc.md) 可运行的宿主与 Pi。

**实现边界**　负责会话、操作日志、订阅、代次、活动引用、恢复和停止。先交付不带业务工具的私聊。给后续票提供运行关联和可订阅的交互接口。

[产品规格](../spec.md) P03、P06–P08、P11、P19、P30 · [会话](../harness.md) · [并发和恢复](../design.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 真实 Pi 先后处理两轮，同意图重试不重复、不同 ID 的相同文本独立。重启恢复精确原生历史，另一 Bot 的文件被拒绝。
- [ ] 区分 started、queued、handled 和实际收束。中断前后对账，不推断已完成。不允许迟到事件干扰新代次。
- [ ] H5 断线补快照，原问题抢答只有一次，主人显式接续主聊不覆盖旧历史；停用撤销在途入口，无悬挂活动。

**验证**　[验收矩阵](../validation.md) T02、T03、T07、T08、T10、T25。拟增定向用例 `plugins/bots/test/session-recovery.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-sessions.spec.ts` 核验「断线后只续接原会话」。

[返回 #29 实施计划](../plan.md)
