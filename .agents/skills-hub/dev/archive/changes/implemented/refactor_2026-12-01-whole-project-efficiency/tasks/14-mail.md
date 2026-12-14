# 14 邮件首读、复读与同步

在相同邮箱身份、正文、附件与页大小下减少 MIME 重解码、重复读取和 idle 唤醒。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R5、R6；M1。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 使用现有 IMAP 夹具，比对首次、复读、移动文件夹、更新邮件、来源停用和换账号。缓存写出失效键、上限及清理时机。 |
| 验收判据 | 同显示名不同账号互不可见，返回正文、附件散列、收件顺序及发送结果相同。自动同步经 Automations，手动操作仍可用。 |

现有代码与验证入口包括 [sync-schedule.ts](../../../../../../../../plugins/mail/src/engine/sync-schedule.ts)、[messages-engine.test.ts](../../../../../../../../plugins/mail/test/messages-engine.test.ts)、[outbox-engine.test.ts](../../../../../../../../plugins/mail/test/outbox-engine.test.ts)、[mail.spec.ts](../../../../../../../../tests/e2e/workflows/mail.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/14-mail.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
