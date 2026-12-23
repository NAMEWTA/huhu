# REQUEST_CHANGES

A10 第 2 轮独立复审。B1 已消除旧锁库按路径误解锁的问题，但旧实例已排队的写入仍可在退场后发布。另有滞留锁、暂存清理、邮件上传结果和导出筛选问题。M1、M2 原清单、M5、N1、N2 可关闭。M3、M4 部分通过。**proper-lockfile 仍有两个生产调用点，不属于本次替换导致的未用依赖。**

## 复审范围

- Windows PowerShell，工树 `temp/skills-hub/worktree/wt-slot-2`，分支 `feat/a10-engine-vault-hardening`，工作区干净。目标 `167d85e53b78907238fa09b90d186a185f28cdb1`，树 `6e3f5249287ad2246dc1d151da5186b012f7a361`，直接父提交 `8772ce38a7d67c76c18dca303a57ecd4f53fd770`。整支起点 `83c8832e432aff0ca6c101c7c446ea95808c3f34`。
- 对照 `task05.md`、`report04.md` 及 Lead 验收意见、`../t1gp/task15.md` 和 `../t1gp/report15.md`。以下行号均指目标提交。判断来自源码、实际调用链和测试断言的只读检查，未把静态反例记作实测失败。
- 增量 1 笔，35 个文件，17 个源码、18 个测试，新增 1033 行、删除 189 行。整支 2 笔，74 个文件，新增 2745 行、删除 560 行。逐路径比对授权清单无越界。另核对受限文件的实际差异，任务插件只改原 2841 行处的拒绝请求与断言，两份 E2E 各改一处断言，CLI 公开入口只改模拟拒绝响应。

## Blocker

### B1 · K09 旧写者退场没有阻止已排队或正在暂存的写入发布

`packages/vault/src/vault.ts:154–181,210–237,352–359` 将所有权检查接到 WriterFiles.assertWritable，close 直接执行 release。它既不等待该实例的在途写，也没有把失效状态传到最终发布点。

1. `packages/vault/src/write.ts:127–144` 只在 write 和 withCommit 入队前核验。后者交给事务的写函数直接调用 writeChecked。`commit-queue.ts:41–57` 在执行 work 前一定会 await，已有同路径事务时可等待很久。
2. A 在仍持锁时排入第二笔同路径写，随后 A 关闭或因核验失败退场，B 获锁。前序工作结束后，A 的旧回调仍会进入 `write.ts:162–185`。无 expectedVersion 的写可直接替换，带修订的写只要原文件版本未变也会通过。即使工作已出队，`write.ts:209–242,254–289` 在异步写暂存、刷新或重试后发布前也没有必经的所有权复验。可选 beforeCommit 不能覆盖普通调用。
3. 这是实际业务路径。`packages/vault/src/semantic/repository.ts:123,163` 通过上述写入口创建、更新，`operations.ts:188–230` 通过 withCommit 发布多步事务。`packages/vault/test/vault.test.ts:136–182` 覆盖的是退场后再次调用 assertWritable，未挂起已受理写。

应先封住新写入，并在放锁前排空或安全取消本实例尚未发布的工作。队列恢复、异步暂存和重试后，实际发布前均须检查本次租约。复验要让 A 的写停在队列中及发布前两处，分别触发正常关闭、换主和核验失败，确认 B 获取所有权后 A 无法再改变任何目标正文，C 仍不能进入。

## Major

### R1 · B1 核验失败会留下当前进程自己无法释放的锁，PID 复用也会阻止回收

`packages/vault/src/vault.ts:75–85,110–125,154–171,189–215`。若实际锁未换主，一次 lstat 抛错或心跳 utimes 失败就会 detach，清掉定时器和退出钩子并永久置 retired。其后 close 在第 170 行直接返回，锁目录和 PID 都还在。后续打开看到 PID 仍活着，在第 118 行立即拒绝，等待超过 15 秒也无效。即使只是同进程短暂的文件占用，也无法在占用解除后正常关闭重开。现有 verify 测试先把锁移走再注入异常，漏掉了这个分支。

此外，lease 文件内容为空，仅按独立的 writer.pid 做 kill(pid, 0) 探测。旧写者已死而 PID 被无关长寿进程复用时，也会一直判断为 alive。反过来，PID 缺失或不可解析时，仍有一个持有原目录及标记的写者也可能在心跳滞后 15 秒后被回收。应将停止写入与安全清理分开，允许在重新确认原目录、租约和 PID 实例后仅清理自己的残留。补充进程身份或可验证的存活证据，不能只按心跳超时抢活锁。需补同目录瞬态异常后重开、PID 复用和跨进程强制退出验证。

### R2 · B1 / M4 暂存身份不匹配时仍按路径递归清理

`packages/vault/src/package/publish-directory.ts:8–18` 在等待后发现暂存已更换会拒绝继续移动，但上层 `packages/vault/src/vault.ts:134–149` 的 catch 和 `packages/vault/src/package/package.ts:279–295` 的 finally 都无条件对原暂存路径递归删除。若等待期间原暂存被移走、同路径出现另一个目录，身份保护阻止了发布，却会在回滚时删除替代目录及其内容。恢复等待期间取消还会从 `package.ts:201–208` 直接抛回生成器，跳过下一轮身份复验。

应在取得暂存时记录身份，所有异常和取消清理都要验证归属。无法确认时保留并报告，不能删除替代目录。当前 `vault.test.ts:93–115`、`package.test.ts:364–389` 仅覆盖重试成功、取消或目标出现。需增加暂存自身更换、其中已有文件、正常失败与取消均保全替代目录的断言。

### R3 · M3 邮件附件 401 的 unknown 与原句柄在实际界面丢失

`packages/kernel/src/server/mail-attachment-http.ts:14–28` 已区分入口拒绝和委托后撤权，后者返回 401、unknown、handle、retryable=false。真实调用方 `plugins/mail/src/ui/MailComposer.tsx:286–304` 直接 fetch，第 297 行遇 401 就返回 failed/unavailable，未读取响应。第 33、263–269 行显示“当前工作台或 Vault 无法导入附件。”并丢弃原句柄。finally 还会按未完成请求调用取消。此时草稿可能已附加成功，用户无法从提示判断需要先回读；没有证据表明客户端自动重发。

`plugins/mail/src/engine/web-attachments.ts:97–137` 在 finally 退还句柄，`drafts.ts:260–268` 区分读完附件和提交。应让实际客户端读取并保留信封，立即冻结失效会话，结果未知时按原草稿及附件信息核对，避免当成明确失败。还应区分服务端仅在收取正文阶段就被撤权的情况，目前整个委托期一律 unknown。现有 `packages/kernel/test/public-host-http.test.ts:241–278` 只断言服务器响应。邮件生产代码不在本轮授权内，需 Lead 协调，并补界面端提交前后撤权验证。

### R4 · M4 导出先校验未入选路径，改变筛选语义

`packages/vault/src/package/package.ts:89–114` 在第 109 行先执行 packageKey(relative)，之后才调用 includes。一个本应被 includeFile 排除、在源卷合法却不符合可移植路径规则的文件，会在筛选前中断整个导出。例如 Linux 上未入选的带冒号文件名会在 `paths.ts:50–59` 被拒绝。`stream-zip.ts:22–30` 的错误还包含该相对路径。外部导出在 `packages/kernel/src/capabilities/package.ts:128–136` 才执行保护目录与知识可见性筛选，因此未入选名称还可能进入错误消息。第 100–107 行也提前把未入选计算条目计入预算。

应先按原筛选和覆盖规则确定最终条目，再对入选项执行规范校验、去重和预算计数。补充未入选文件名不合法、未入选计算条目超过预算、同一文件改为入选时正确拒绝三组验证，确保错误不暴露未授权路径。

## Minor

### R5 · Windows 重试条件宽于错误 5

`packages/vault/src/package/publish-directory.ts:13–17` 对 Windows 的所有 HuhuError(INVALID_INPUT) 都重试。`packages/vault/src/rename.ts:38–51` 将底层接口不可用、不支持独占移动、跨卷及其他系统错误都映射为同一码。现有 25/50 ms 上限、目标不存在、暂存身份复核和不覆盖语义成立，无法确认“仅系统错误 5”。建议保留可判别的原生原因，只重试明确的瞬态拒绝；测试应同时验证非 5 错误只调用一次。

## 逐项通过证据与边界

- **B1 已修部分**　`vault.ts:93–105,128–145,154–223` 以随机租约文件构成非空目录，独占发布，复核目录和标记的文件身份。确认失主后清除本实例心跳与 exit 监听，不再调用 proper-lockfile 的路径解锁。正常释放核对 PID 文件身份和内容，持锁删 PID，finally 再核验并只删自身标记、非递归移除空目录。重复 close 共用 Promise。活 PID 在心跳滞后时仍被保护。剩余见 B1、R1、R2、R5。
- **依赖状态**　全仓检索发现 `packages/vault/src/device-dispatch-budget.ts:5,48` 仍用 lockSync，`packages/vault/src/host-maintenance.ts:3,13` 仍用异步 lock。`packages/vault/package.json:20,26` 保留运行依赖和类型声明，`pnpm-lock.yaml:1184,1197` 保留对应导入项。两轮均未修改依赖清单或锁文件。没有依据删除这两项，未运行 knip，不作全仓检查通过声明。
- **M1 已关闭**　`packages/vault/src/watch/watcher.ts:55–96,134–176,207–244` 原生健康路径先订阅缓冲，再使用一次 fallback 枚举与索引共享。轮询基线与重订阅后补扫走 verify，缺失旧摘要时保守刷新。快照更新后，第二次无变化的补扫不会重复通知。`snapshot.ts:30–57` 大于 1 MiB 的文件按 64 KiB 分块计算完整 SHA-256。`packages/vault/test/watcher.test.ts:335–368` 两组固定修订夹具核对两次 poll 仅一条 modified、旧词消失、新词命中。未把模拟补扫等同于 Linux 原生重订阅实跑。
- **M2 原清单已关闭**　`packages/workbench/src/settings/BrowserPackages.tsx:40–43,67–78` 调用 `engine-client/client.ts:171–200`，不再把错误对象直接传给 Error。`apps/cli/src/commands/call.ts:55–64` 只收标准信封，保留非 JSON 回退与 429 秒数或日期等待值，`apps/cli/test/public-engine.test.ts:307–309` 已换夹具。`apps/engine/src/local-control.ts:63–109` 与 `packages/vault/src/engine-endpoint.ts:65–76,104–107` 同步切换，旧字符串仅用于拒绝测试。`packages/kernel/src/server/mcp-http.ts:237–248,328–329` 保留 JSON-RPC 并加 Retry-After，恢复落盘失败走 503 信封。
- **全仓 HTTP 复查**　`plugins/tasks/test/persistence-http.test.ts:2841–2847` 保留真实 401 与 PERMISSION_DENIED，`tests/e2e/workflows/public-host-routing.spec.ts:64–66` 保留 400、INVALID_INPUT 与原消息，`tests/e2e/workflows/plugin-cold-start.spec.ts:195–199` 保留 404、NOT_FOUND 与原消息。按旧文案、类型、schema、字符串判断及 JSON 断言复搜，未发现本次接口仍依赖字符串 error 的生产分支或正向旧断言。R3 是跳过读取响应的问题。
- **M3 已修部分**　`packages/workbench/src/engine-client/client.ts:80–117` 在 401 时先解除当前请求的会话中止转发，再冻结会话并读取拒绝证据，无法解码的写入归为 unknown。`packages/kernel/src/server/capability-http.ts:35–48` 保留 409 VERSION_CONFLICT。`transfer-http.ts:107–111,157–175` 在 complete 前标记提交，提交后撤权或不确定失败保留原句柄且不可盲重试，明确冲突仍为 rejected。断言见 `packages/workbench/test/engine-client.test.ts:123–150` 和 `packages/kernel/test/transfer-http.test.ts:202–224`。
- **M4 原目录校验已修**　`packages/vault/src/package/stream-zip.ts:8–17,45–96,101–170` 在建表前执行含清单 65,535 项及中央目录 8 MiB 限制，检查 ZIP64 locator 盘号、总盘数、声明长度、相邻位置、普通目录非哨兵值一致性、非描述符本地 extra 与中央大小。清单在第 133 行及 `package.ts:298–309` 分配和 JSON 解析前受 16 MiB 限制。导出第 89–97、143–162 行执行对应预算，保留 200 MiB 单件和 4 GiB 正文上限。合法与异常 ZIP64 测试见 `packages/vault/test/package.test.ts:91–131`。取消和竞占目标保护成立，暂存归属与筛选顺序见 R2、R4。
- **M5 已关闭**　`watcher.ts:97–104` 双失败聚合并保留原错为 cause。`packages/vault/test/watcher.test.ts:370–391` 与 `apps/engine/test/boot-rollback.test.ts:56–70` 分别覆盖退订只一次、索引关闭及写锁重开。
- **N1、N2 已关闭**　`packages/kernel/src/context.ts:23–36` 分发前捕获本地序号和白名单类型，修改事件后拒绝也不读取可变字段，见 `packages/kernel/test/event-log.test.ts:53–69`。`packages/kernel/src/capabilities/package.ts:44–52,140–146,223–235` 摘要读取接收原 signal，导入在恢复前停止，导出不删除已发布原件。`packages/kernel/test/package-digest.test.ts:13–39` 断言首块取消、流已销毁、未读完整文件及目录仅余原包。

## 整支回退与验收限制

- 对上一轮已审通过的实现执行增量路径比对。S1 的 WS 分组、环形队列、断连宽限，S2 的幂等与持久意图停写，S3 的设置和首页原子写，S7 的 SSH 偏移、Herdr 信用与分片、通知与审计、传输容量、任务定时器及桌面等待者，S8 的调度等待边界均无本轮源码差异。传输处理器仍在 finally 退还在途名额。除上述问题外，未见指定能力回退。
- K10 保留 `plugins/automations/src/engine/plan-database.ts:196` 的 DELETE 模式和 `packages/vault/src/package/package.ts:39–51,246–250` 的数据库与本地态排除，新增锁暂存排除。K12 未改外部插件隔离实现、permissions.ts、workbench-app 或插件生产代码。R4 的导出筛选仍需独立处理。
- 本轮只读执行 `git status --short --branch`、`git rev-parse`、`git log`、`git diff`、`git show`、`git grep`。增量和整支的 `git diff --check` 均退出 0。未运行测试、E2E、构建、类型检查或 knip，未改写被审文件、提交、合并或派发子 Agent。
- `../t1gp/report15.md` 记录 Windows x64、Node 24.21.0 下逐文件定向验证，42 文件，532 通过、0 失败、12 跳过、49 未选、0 在跑。首轮任务插件 18 项超时及一次 ECONNREFUSED、组件环境缺 ResizeObserver、两次 Windows 移动错误 5 均有记录；复跑通过不证明连接异常根因。上述数字来自实施者工作区回执。
- 建议优先复验退场中的在途写、瞬态异常重开、旧 PID 复用和暂存被替换。仍待 Lead 验证跨进程强杀、Linux 原生重订阅、Unix 控制套接字、两份定向 E2E 及固定 ZIP 的 E2 内存峰值。未作全平台或性能通过判断。

## Lead 验收

- 2026-12-23：采纳全部 6 项审查发现（B1、R1–R5）；确认 M1、M2 原清单、M5、N1、N2 已闭环，`proper-lockfile` 仍有 2 处生产引用非未用依赖。已通过 `t1gp/task16.md` 追加授权 `packages/vault/src/{write.ts,rename.ts}`、`plugins/mail/src/ui/MailComposer.tsx` 与 `plugins/mail/src/engine/web-attachments.ts` 及对应单测，交 `t1gp` 在 `wt-slot-2` 一次性精准收口。
