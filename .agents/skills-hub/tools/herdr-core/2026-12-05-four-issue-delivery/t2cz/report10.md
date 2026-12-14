# #21 03/08 Mail 会话结束时释放附件句柄

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- 任务与回执 — [task10.md](task10.md) · `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report10.md`
- 原票 — [03 访问 Key 与浏览器会话](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md) · [08 浏览器文件传输与预览](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md) · [D02](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/decisions.md#d02)
- 执行结果 — `done`。定向验证时共享检出 HEAD 为 `d937c947c91ca8e90ecc6eb20debea63338af5c6`，本票的 Mail 改动由 Lead 提交并装配生产 Boot。

## 实现

- 附件登记与取消使用经 Dispatcher 认证的 caller 和 Key subject，从当前公开监听代次查回实际 Web principal。句柄订阅该 principal 的会话期 signal。到期、监听换代、注销或 Key 撤销时立即释放未领取的句柄，取消在途读取或提交，并在现有清理路径完成后释放在途占用。收尾移除监听和原有定时器。配额保持每会话两份、每 Vault 八份，90 秒时限仍生效。[Web 附件登记](../../../../../../plugins/mail/src/engine/web-attachments.ts)
- Mail `apply` 第七参新增 `MailOptions.webPrincipal`。配置查找函数的 Mail 实例才提供公开附件能力与服务。桌面的附件服务独立注册，沿用现有受管对象、大小校验、SHA-256、草稿 CAS 及孤儿清理。[Mail 启动参数](../../../../../../plugins/mail/src/engine/registration.ts) · [草稿附件服务](../../../../../../plugins/mail/src/engine/drafts.ts)

## 定向验证

通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行执行。修复前同一公开 Host 回归复现四个会话注销后第五个会话收到 `INVALID_INPUT`。修复后以下 13 项通过，`git diff --check` 通过。[原真实浏览器失败](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/mail-ended-sessions-before.log) · [定向回归修复前日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_mail_test_web-draft-attachments.engine.test.ts.1796480693045463986.log)

| 文件 | 通过 | 范围 |
| --- | ---: | --- |
| [web-draft-attachments.engine.test.ts](../../../../../../plugins/mail/test/web-draft-attachments.engine.test.ts) | 5 | 真实公开 Host + GatewayTokens + WebSessions + Dispatcher + Mail。连续注销、到期、撤销、监听换代、活会话及全局上限、在途注销后回收已发布但未引用的对象，以及附件字节数、摘要、访问边界与超时。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_mail_test_web-draft-attachments.engine.test.ts.1796480895095325926.log) |
| [draft-attachments-engine.test.ts](../../../../../../plugins/mail/test/draft-attachments-engine.test.ts) | 8 | 桌面 Engine 附件、CAS、读档和整库包快照。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_mail_test_draft-attachments-engine.test.ts.1796480847846186127.log) |

## Lead 装配与验收

1. 生产 Boot 传给 `mail.apply` 的第七参增加 `webPrincipal: (caller, subject) => activeGeneration?.principal(caller, subject) ?? null`，保留 `aiCatalogDeclared: true`。闭包每次读取与公开 Web Session HTTP 相同的当前监听代次。监听退场时沿用既有的 generation 关闭顺序。
2. 公开 `createPublicCapabilityHttpHandler` 的 `uploadMailAttachment` 通过 `getService<mail.MailWebAttachmentUpload>(mail.MAIL_WEB_ATTACHMENTS_SERVICE)` 取得当前 Mail 实例的服务。保持既有路由和服务签名，并沿用已存在的 Mail 活跃及写权限检查。定向用例从 `POST /api/v1/session` 登录，经 `POST /api/v1/call` 登记、`POST /api/v1/mail/attachments/:handle` 上传、`DELETE /api/v1/session` 注销。
3. 既有真实浏览器复现脚本的 Mail 启动也须传第 1 项 lookup，接现有 `generation`。在带实际 Web 构建产物的验收树重跑该脚本，核对第五个会话的 `newSessionMayUpload: true`，并对生产 Boot 重走第 2 项路径。共享检出现有 Mail Web E2E 用例仍以旧邀请能力启动，对统一 Host 的回归采用此脚本。[真实浏览器复现脚本](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/mail-session-lifetime.mjs)

## 未运行

生产 Boot 装配复验、真实浏览器复跑、包类型检查、全量套件、构建或 E2E。
