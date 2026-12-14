# 05 按账户确保 Mail 同步，按确认版本定时发送

父项为 [Huhu #24 · 重构 Automations 通用定时插件](../source/issue-24.md)。[草稿定时发送](../spec.md#指定版本草稿定时发送) · [D12](../decisions.md#d12-mail-指定版本草稿的版本绑定)

**直接依赖**　[04](04-tasks-chain.md) 完成首个生产消费者的执行权交接，交付带稳定主体的真实 PlanService 能力与来源调用约定。

**交付**　启用 Mail 后每个真实账户有一条内置同步。用户可明确把一个已确认版本的草稿安排在有效窗口内发送，通过一次发生查询其 Outbox 状态。验证可以通过 Engine/测试传输完成，08 负责草稿页与中心的可见交互。

**写入边界**　负责 Mail 账户/草稿动作注册、版本确认、Outbox 适配、同步设置消费者与对应单测、E2E spec。当前 `registerMailSyncSchedule` 按 Vault 扫全部账户且读旧设置。`MailOutbox.submit/status/retry`、`operationIdFor`、草稿修订与领域资格是复用边界。[同步入口](../../../../../../../../plugins/mail/src/engine/sync-schedule.ts) · [草稿服务](../../../../../../../../plugins/mail/src/engine/drafts.ts) · [Outbox](../../../../../../../../plugins/mail/src/engine/outbox.ts) · [操作键](../../../../../../../../plugins/mail/src/engine/outbox-storage.ts)

## 实施要点

- `mail.account-sync → mail.sync.refresh` 按账户创建/退休。一个到期动作仅刷新该账户及其已选文件夹，保留凭据验证、取消与收信结果。1–1440 分钟按 1 分钟调整，可暂停/立即运行。两个账户有独立计划与覆盖。不把“暂停”写为 0 分钟。移除 L4 的 Mail `importSource/importReady` 调用和 L9 `readLegacy`，同时交出旧 provider 执行权。
- `mail.draft.send` 只允许 `once` 与用户明确的有效窗口。向通用动作目录提供草稿选择器与安全确认摘要，冻结 `{draftId, confirmedRevision, sendWindowMinutes}`。普通修改不能替换固定的版本/账户/收件人。用户显式重新确认才在 Mail 校验原对象/新版与计划预期修订后，经同一策略更新新修订。提交前再次核验草稿和账户，防止预览/执行间的变更。
- 先记录原 occurrence 及其对账引用，再 `submit({draftId, expectedRevision: confirmedRevision})`。Mail 自己计算领域 operationId，三态 `inspect(operationRef)` 经 Outbox `status` 区分 `accepted`、`confirmed-not-accepted` 与 `unknown`（临时不可查或状态不明返回 `unknown` 并保持“待核实”，零次重送）。保留逐收件人结果，只将确定未投递且尚有资格的收件人交给 `retry`。操作未知时不整封重送。
- 超窗记“错过·需处理”。草稿改动、已删、账户停用或不可用记“已跳过·需处理”。来源插件整体停用按 #25 保留计划/原因且不领取。Mail 域内确认与普通计划字段校验分别保留真实错误。

## 验收

- [ ] 从无账户到建立两账户，再停用/启用 Mail、删除其一，分别得到两条独立内置、原覆盖及余下同一实例。旧同步不会并行执行。从未启用的来源不会产生计划。
- [ ] 预览、草稿版本漂移、删除、停用账户、超窗均向测试传输发送零次。循环触发与伪造版本的变更被拒。新版本经用户重新确认后计划修订递增，旧时隙作废。
- [ ] 成功与部分成功从原 operationId 可查。模拟已登记但未确认、已受理后响应丢失、状态查询临时不可查（`inspect` 返回 `unknown`）、SMTP 未知及重启，两端均保持原 ID 且零次再次整封递交；精准重试仅触达确定未投递且合格的收件人。
- [ ] 每个后端动作交回计划/发生/效果/领域 ID 及安全摘要，外部投影不泄露草稿正文、地址全集、凭据。

**验证入口**　实施者分别运行 `pnpm exec vitest run plugins/mail/test/automation-schedule.test.ts`（拟新增）和 `pnpm exec vitest run plugins/mail/test/outbox-engine.test.ts`，一次一个文件。编写拟新增 `tests/e2e/workflows/automation-mail-chain.spec.ts` 中“草稿变更与过窗均未发送”“异步受理、部分成功与未知只核对原投递”“两账户各自同步”。Lead 用受控邮箱/测试传输串行执行。
