# #24 05 与 06 的共享接口交接

D05、D12 和 05 票已确认，t2d5 独占 contracts 与 automations 登记/存储/调度，t2d4 独占 Mail。请直接对接以下接口，并以两位实施者的真实 Mail/运行时定向回归收口。

1. 已绑定动作的 handlers.operationRef?({target,params}) 返回稳定领域 operationId。自动、手动和错过的发生在插入时固定该引用，同一发生恢复时读取原值。没有回调时保留现有发生引用。
2. handlers.missedPolicy?({target,params}) 返回 PlanMissedPolicy。预览、领取、重启后派发前窗口复核共用；来源可收窄已声明的最大窗口。Mail 仅使用用户已确认的 1–1440 分钟。
3. handlers.validatePlan?({target,params,trigger}) 同步返回 PlanFieldError[]。用于预览和真正写入前，Mail 核对同一 Vault 的真实对象和草稿修订，外部请求不能替换固定对象或自行改确认修订。执行时仍再次检查。
4. AutomationPlanHost.updateUser(input, caller, {confirmedFields}) 为可信来源使用；只允许宿主认定可重新确认的字段（本期 mail.draft.send 的 params.confirmedRevision），并核对当前作用域、动作归属、用户授权、策略及期望修订。普通 update 和外部扩展无此能力，不能通过挑选 fixed field 绕过策略。
5. AutomationPlanHost.builtins(definitionId) 返回 OwnedAutomationPlan[]，只枚举该绑定插件、该定义、当前物理 Vault / owner 的非退休实例。用于核对来源下线时删除的账户/对象。由 t2d5 同批去掉通用 L4 的 Mail import / 旧 route，t2d4 去掉 Mail 域旧入口。

t2d5 请先交这些接口的确定类型与落地情况给 t2d4；他可在 Mail 域继续。boot 和 Automations engine/index 仍由 t2d5 写。
