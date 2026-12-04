# 邮箱账户三步接入

对应请求 11。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/07-mail.md)

**交付行为**　账户信息、连接验证、文件夹确认沿既有接入会话推进。每步能返回，用非敏感字段恢复草稿。密码和 OAuth 的提交、失效与取消按现有实现。

**直接依赖**　无。

**代码入口与归属**　plugins/mail/src/ui/MailAccountDialog.tsx、MailOAuthControls.tsx、MailModule.tsx。plugins/mail/src/engine/account-setup.ts 的 setupId 生命周期。分步条与横向换页以 `packages/ui` 原语交付，供 Ledger 导入与 SSH 主机导入调用。

**界面依据**　[分步原型](../prototype/setup.js) 中 accountWizard / paint / showAccounts。可见行为以用户实际确认的候选版本为准。

**验收路径**　空邮箱、连接拒绝、重复提交、改邮箱导致旧响应晚到、取消后重开都不得产生幽灵账户。选文件夹保存后回到账户行。现有 provider 和修复路径分别回归，使用受控测试服务。

**生产验证入口**　tests/e2e/workflows/mail.spec.ts。真实 provider/OAuth 的外部凭据验证单列。
