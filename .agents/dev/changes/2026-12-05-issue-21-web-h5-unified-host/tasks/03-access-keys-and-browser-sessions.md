# 03 用访问 Key 进入工作台并找回草稿与回执

**交付**　Web Key 可由链接或输入换会话，登出/到期/撤销会释放相应连接。原有效 Key 重新登录后可查原意图、显式恢复草稿。Tool Key 仅代表开放工具身份。[规格](../spec.md#identity) · [D02](../decisions.md#d02) · [D03](../decisions.md#d03)

## 直接依赖

- [01 共享契约](01-shared-principal-and-contracts.md) 提供 `stablePrincipal`、用途与 bootstrap 契约。
- [02 独立 Web](02-standalone-web-assembly.md) 提供唯一 BrowserRoot 与产物路径。后端可以在 01 到位后先工作。
- `dispatcher.ts` 的 Web 持久主体写入接 [#24 02](../../2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) 的内部动作授权与上下文复查。Key/会话服务可先行。
- **跨 Change 共享 E2E 交接**：本票对 `tests/e2e/workflows/web-share.spec.ts` 改名为 `web-host.spec.ts` 的操作，须在 [#25 07](../../2026-12-05-issue-25-plugin-default-enabled/tasks/07-fixtures-and-e2e-regression.md) 合入其 P40 用例之后执行（由 Lead 交付交接提交 SHA），确保原样保全 `#25` 断言。

**体验前置**　登录/限流/撤销/到期、草稿冻结/冲突与注销选择属 P1。由 Lead 指派前端/原型实施者在 `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/prototype/` 按 `dev-prototype` 交付 P1 可交互原型并在 `prototype-review.md` 取得用户对固定内容指纹、上述状态及交互的确认，再改对应界面。服务、存储、回执和非 UI 单测可先行。客户端开工先执行 `zh-modern-web-guidance` search/retrieve。限额默认值按 D02 对应实施前确认项办理。[D09](../decisions.md#d09)

## 改动边界

- `packages/kernel/src/gateway-tokens.ts` 为唯一 Key 真源。严格格式 2、必填 `purpose`、SHA-256、原子换名及 `0600`。解析/权限错误拒绝读写，保留原件。新记录落盘成功才更新内存与撤销信号。删 `StoredMcp.transport` 和 `"legacy"` generation。将 `gateway.tokens.*`、`web.invitations.*` 的能力/客户端/夹具/文案一起替换。管理者用 `access.keys.{list,create,revoke}`，三项全部为 `exposable: false`，Tool（`http`）身份调用任一项均拒绝。04 持有新的 Host/Key 设置面板。
- `web-invitations.ts` 改为唯一 `WebSessions` 服务，维护 Web Key/hash 与短期 session、TTL/代次、按 Key 索引和取消句柄。持续时间、每 Key/全局上限、失败计数与 429 按 D02。到点主动 abort。`POST /api/v1/session` 仅校验同源与 Web Key Bearer，忽略失效/过期/已撤销 cookie 并在签发新会话成功时吊销被替换的活跃旧会话、覆写 cookie（不触发业务端点的双凭据 400）；`/api/v1/{call,capabilities,operations}` 严格执行 cookie + Bearer 双凭据返回 400 `ambiguous-credentials`。bootstrap 给出版本、能力、实例、session 与草稿作用域。
- `Dispatcher.operationOwner/readOperation`、普通幂等、HTTP 与事件知识过滤传规范主体。session lifetime 继续拥有 WS/journal、上传和连接。#24 是计划/发生摘要的唯一写者。`browser-drafts.ts` 按 Host/Vault/Key 冻结旧 scope。保存服务端基准版本，用户确认后才恢复或解冲突。主动登出可保留/导出/清除。换 Key 隔离，不展示他人正文。确认失效与瞬时断网分别处理。交给 09 的工作台在卸载前可同步冻结最新的模块草稿、基线和在途操作 ID。先关闭业务写入口再读取本地差量，重登原作用域后查询原回执；冻结本身不发送保存请求。
- 本票唯一改名 `tests/e2e/workflows/web-share.spec.ts` 为 `tests/e2e/workflows/web-host.spec.ts`。保留 #19 Homecli、看板保存重开和刷新前保护断言，并原样接续 #25 的首屏可见性用例。替换内核旧邀请单测及 Engine fixture，后续票另建各自 spec。

## 验收与验证

- 链接和输入都可登录，失败也清 fragment，日志/浏览器持久存储不见长期 Key。异用途凭据拒绝；Tool 身份调用 `access.keys.{list,create,revoke}` 均被拒。覆盖四类凭据回归：持有效旧 cookie 登录替换旧会话、重启/撤销后带失效 cookie 重登成功、通过另一 Key `#key=` 链接切换成功（且旧草稿冻结不串 Key）、业务端点同时带 cookie 与 Bearer 返回 400 `ambiguous-credentials`。以可控时钟检查绝对到期、限流及上限。两个 Key 三个会话，单独退出/到期与按 Key 撤销能分别中断真实在途连接。损坏/旧格式/权限过宽文件保持原字节。（B01–B03、B08–B09）
- 写结果丢失、重启、同 Key 重登能查原回执，另一 Key 查不到。发信/SSH 结果未知仅提示核对。两会话独立，HTTP 与 WS 对同一知识内容同准入。草稿原版本未变与已变均需显式操作。登出不删除 Host 后台作业。（B04–B07、D05/D06、E03 的会话部分）
- 实施者每次仅跑一份定向单测，如拟新增 `packages/kernel/test/web-sessions.test.ts` 或现有 `packages/workbench/test/browser-drafts.test.ts`，命令 `pnpm exec vitest run <文件>`。E2E 只写，交 Lead 执行新 `web-host.spec.ts`「两把 Key 与三个会话」「重登查询原意图并恢复草稿」。完整公开 MCP、发布包重启在 04/10 联验。
