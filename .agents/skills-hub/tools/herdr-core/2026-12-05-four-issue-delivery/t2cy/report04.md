# #21 / 03 Web 短期会话服务回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cy`
- task — `task04.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/task04.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report04.md`
- 业务验收报告 — [03-access-keys-and-browser-sessions.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/03-access-keys-and-browser-sessions.md)，由 Lead 维护
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

主检出 `/home/wta/projects/huhu`，派发起点 `5126fdeb`。改动交由 Lead 提交。

- `packages/kernel/src/server/web-sessions.ts` 实现 Vault 级会话服务。每个绑定的监听代次获得自己的 `login/authenticate/logout/close`。32 字节随机 session token 只随首次签发返回，索引存 SHA-256。会话主体包含 `caller = web:<sessionId>`、`subject = webKeyId` 和用于中止在途操作的信号。同 Key 重登保持稳定主体，成功后才退出该代次旧 cookie 指向的会话。旧 cookie 缺失、过期或已撤销均可重登。全局满额拒绝新签发，并保留原有会话。在仍有 Vault 名额时，每 Key 达上限先回收同 Key 最早的会话。
- 时限、每 Key 及全局会话数上限、两档失败窗口与阈值都是必需的 `WebSessionPolicy` 入参。定时器到期主动取消。Key 信号撤销触及该 Key 的全部监听代次。监听关闭只结束该代次。跨监听共用滚动失败计数，限流失败返回秒数 `retryAfter`，取两个限额解除时间中的较晚者。
- `packages/kernel/test/web-sessions.test.ts` 用可控时钟和实际 AbortSignal 验证两个 Key 三个会话的独立到期、退出、跨代次撤销、同 Key 重登、另一 Key 替换、容量和双重限流。

从仓根运行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/web-sessions.test.ts`，**6 例通过，退出码 0**。资源门槛通过。[最终运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_web-sessions.test.ts.1796475989649263514.log)

## 阻碍与接续

分项无阻碍。正式接线时从 Kernel 包入口导出 `WebSessions`，以每 Vault 一份的 `new WebSessions({ vaultId, vaultInstance, policy, authenticateKey })` 构造。用户确认的 D02 生产参数由调用方传入。认证回调由唯一的新版 `GatewayTokens` 根据当前 Bearer 返回 `{ id, purpose, signal }` 或 `null`。撤销持久化成功后由 `GatewayTokens` 中止该 Key 的信号，`WebSessions` 随即清理关联会话。

- 实际切换入口是 `packages/kernel/src/server/web-share.ts` 的监听绑定及关闭回调，以及 `web-session-http.ts` 的会话路由。绑定成功调用 `openGeneration(generation)`，关闭先调用该句柄的 `close()`。Engine 退出调用服务的 `close()`。
- `POST /api/v1/session` 在同源校验后用 Bearer、旧 cookie 与 `req.socket.remoteAddress` 调 `login`。仅成功时覆写 D02 的短期 cookie。有 `retryAfter` 的 429 写入 HTTP `Retry-After`。`DELETE /api/v1/session` 调同代次 `logout` 并清 cookie。Bootstrap、业务 HTTP、WS 和传输入口从同代次 `authenticate` 取得认证主体及信号。业务双凭据拒绝与 cookie 属性归公开路由。
- 正式切换时退出 `WebInvitations` 的 `invitations` 明文邀请表、`invitationIds` 哈希索引和旧 `sessions` 表，同批移除 `WebShareService.currentInvitations`、旧 cookie 与 `web.invitations.*` 能力和调用点。持久 Key 仍归 `GatewayTokens`，其格式 2 切换与旧格式拒绝按 D02 同批完成。

未运行类型检查、Lint、全量套件、构建、打包或 E2E。公开路由、真实 Key 落盘、浏览器和 Dispatcher 接线由对应后续票验证。

## Lead 验收

提交为 `bd7d0f965febdcf9f85c05a4cf3a4edf4f8c05ae`。已核对全局满额和单 Key 最旧会话的处理顺序、失败窗口的有界保存以及监听代次隔离。独立检出复跑 6 项通过，Kernel 包级类型检查通过。
