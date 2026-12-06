# #24 05 交 08 的 Mail 来源接口

05 的 Mail 写者已确认以下生产签名。08 等 05/06 实际提交与证据后接手旧同步设置、草稿页和工作台。

- mail.sync.settings({}) 返回 {available,accounts:[{accountId,plan:PlanDetail,minutes:1..1440,phase:'idle'|'refreshing'|'ready'|'retrying',at:string|null}]}。使用 plan.planId 与 revision 调 automations.plans.update 的 patch {'trigger.every':minutes} 或 pause/resume/runNow。旧 mail.sync.setInterval 已撤销。
- mail.drafts.automationChoices({draftId?}) 返回 {drafts:[{draftId,revision,subject,sender,recipientCount,recipientSummary}]}。mail.draft.send 通过 automations.plans.preview/createUser，params 为 {draftId,confirmedRevision,sendWindowMinutes}。
- 用户看到原草稿与新版本并确认后，才可调用 mail.drafts.reconfirmSchedule({planId,expectedRevision,intentId,draftId,confirmedRevision,scheduledFor?})。Mail 自身核验目标、当前版本，通用编辑受固定字段策略约束。
