# REQUEST_CHANGES

A10 第 1 轮独立差异审查。K09 的换主清理仍有单写者风险，S4 有实际调用方未切换和三处旧断言，S6 缺少独立的目录资源上限。建议返修后再验收。以下均为目标提交的静态推断，未把推断的失败计为实测结果。

## 审查对象与方法

- Windows PowerShell，工树 `temp/skills-hub/worktree/wt-slot-2`，分支 `feat/a10-engine-vault-hardening`。区间 `83c8832e432aff0ca6c101c7c446ea95808c3f34..8772ce38a7d67c76c18dca303a57ecd4f53fd770` 仅一笔，终点树 `e0e2f1042cd55eae7c217c41d414c204ddbd8a56`。工作区干净。
- 对照 `task04.md`、A10 票据、性能手册 3.1 与 S1–S8、`../t1gp/task14.md` 和 `../t1gp/report14.md`。用 `git status --short --branch`、`git rev-parse`、`git log`、`git diff --stat/--name-only/--check`、`git show`、`git grep` 核对提交、实现、实际接线和测试。行号均指终点，锁依赖另注明。
- 逐路径核对 57 个文件，34 个源码、23 个测试，新增 1792 行、删除 451 行，授权清单外 0 个，差异空白检查退出 0。包含补授权的 `packages/kernel/src/context.ts` 与 `packages/kernel/src/capabilities/package.ts`。未改 `plugins/**`、`packages/workbench-app/**`、`packages/kernel/src/permissions.ts`、外部插件隔离实现或锁文件。K12 的外部授权仍经 `apps/engine/src/boot.ts:813–819` 取实际插件权限。K10 的 `plugins/automations/src/engine/plan-database.ts:196` 保留可写 DELETE 模式。

## Blocker

### B1 · K09 换主后仍可能错误解锁，或留下旧锁的后台续期

`packages/vault/src/vault.ts:97–124,235–257,263–266`。正常路径符合顺序。独占临时文件写 PID，关闭时检查锁实例、PID 文件实例与内容，持锁删除并在 finally 解锁。重复 close 共用 Promise，普通发布失败会释放锁，PID 删除抛错仍会解锁。问题出在失去所有权的路径。

- `publishOwner` 在第 109 行已判断锁被更换并抛错。第 251 行的赋值未完成，第 253 行仍调用原始 release。工树安装的 `packages/vault/node_modules/proper-lockfile/lib/lockfile.js:243–261,268–292` 按路径查表并移除当前锁目录，不核对本次打开的文件实例。A 发布前失去锁、B 已接管时，A 的失败回滚可能移除 B 的锁，第三个写者可以进入。第 115 行若核验锁本身抛错，初始值 `owned = true` 也会令 finally 按路径解锁。
- 关闭时若第 115 行正常得到不匹配，A 会跳过删除和解锁，保护了 B 当下的 PID，但也没有注销 A 的续期和退出清理。依赖第 109–139、185–213、333–335 行仍可能触发默认的锁失效异常或在进程退出时按路径清锁。依赖第 56–80 行本身有超时接管路径，不能假设换主只发生在 A 已完整关闭之后。
- `packages/vault/test/vault.test.ts:83–128` 的 B 在 A 完成首次 close 后才打开，另测的是同值 PID 文件替换。均未覆盖锁目录在发布或首次关闭前换主。应让丢失所有权的实例只注销自身续期和退出清理，绝不对新锁执行路径删除。以分进程换主、核验异常和旧进程退出为边界，验证 B 的锁与 PID 均保留、C 仍被拒绝，A 不再续期。保留现有持锁删 PID 顺序。

## Major

### M1 · K09 轮询与重订阅补扫仍会漏掉元数据完全相同的改写

`packages/vault/src/watch/snapshot.ts:28–35,42–62` 和 `watcher.ts:83–96,130–175,238–242`。有文件身份时默认快照不取哈希。原生事件已到达且旧哈希为空时会保守报告更新，这一分支正确。无原生事件时，若前后 size、identity、mtimeNs 与 ctimeNs 都相同且旧哈希为空，第 168 行不算新哈希，第 172 行两个 null 相等，路径不会进入 pending。时间精度不足的卷、轮询降级和重订阅空窗不能靠这些字段证明内容未变。即使首建后立即 poll 也会漏，索引可长期保留旧正文。

`packages/vault/test/watcher.test.ts:255–323` 的原生用例显式发送 update，轮询用例等待 20 ms 后只恢复 mtime，未固定 ctime。应覆盖所有修订字段相同且无事件的现有小文件，在缺乏连续事件证据时建立可比较的内容基线或保守重读，验证最终搜索正文。保留健康原生路径的单次枚举。

### M2 · S4 浏览器包上传仍按字符串取错，三处断言与新响应确定不匹配

`packages/workbench/src/settings/BrowserPackages.tsx:41,69–83` 直接 PUT 到传输接口，绕过 EngineClient。第 81 行仍声明 `error?: string`，第 82 行将整个对象传给 Error。遇到 `packages/kernel/src/server/transfer-http.ts:133–143,163–167` 的 400、404、413 等响应，用户会看到 `[object Object]`，非 JSON 还会直接显示解析异常。应复用结构化解码，保留会话冻结和操作结果语义。以下清单的三个断言也必须同批切换，不能为其补回字符串兼容。

#### 全仓旧 HTTP 错误清单

按路由、旧文案、JSON 字面量、错误类型与 schema、字符串判断、Error 构造、响应断言和模拟服务交叉检索目标提交。区分直接消费、旧夹具及独立协议如下。

| 路径与行号 | 性质与核验结果 |
| --- | --- |
| `packages/workbench/src/settings/BrowserPackages.tsx:81–82` | 实际回退，见 M2。 |
| `apps/cli/src/commands/call.ts:55–60,63–84` | call、operations、capabilities 共用 requestError。先解析 CapabilityResult，正常新响应可用，但仍显式兼容字符串 error。应移除旧分支并保留非 JSON 状态回退，429 的头部等待值也应保留。 |
| `plugins/tasks/test/persistence-http.test.ts:138–145,2841` | 旧断言一。助手直接返回 JSON，仍全等于单字段“未授权”。`http-app.ts:116–120` 返回 401、ok=false、PERMISSION_DENIED。应同时保留 HTTP 状态证据。 |
| `tests/e2e/workflows/public-host-routing.spec.ts:64–66` | 旧断言二。400 仍对，错误应为 INVALID_INPUT，message 为 ambiguous-credentials。见 `public-host-http.ts:53–55,113`。 |
| `tests/e2e/workflows/plugin-cold-start.spec.ts:195–199` | 新发现的旧断言三。关闭的 /mcp 仍为 404，预期应为 NOT_FOUND 与“该服务未启用”的实际文案 `MCP 服务未启用`。见 `public-host-http.ts:90–93`、`http-app.ts:63–69`。 |
| `apps/cli/test/public-engine.test.ts:303–308` | 私有隧道模拟服务器拒绝分支仍生成字符串“未授权”。这是旧夹具，非第四个已证实失败的断言。第 292 行已断言结构化结果。 |
| `packages/vault/src/engine-endpoint.ts:65–95` ↔ `apps/engine/src/local-control.ts:79–86` | 独立的 Unix socket HTTP 管理协议，400/409 仍由两端配套写读字符串，未被本次 API 改动打断。若按全 HTTP 信封交付，需两端一并切换并补授权。 |
| `packages/kernel/src/server/mcp-http.ts:235–247,319–329` | 恢复状态保存失败的 503 仍单独生成字符串 error。已进入 MCP 的常规错误是 JSON-RPC，429 仅发数字码和消息，缺 Retry-After。应明确协议边界，保留 JSON-RPC 契约，补齐 HTTP 重试提示并统一该异常分支。 |

未将上游 OAuth 错误、子进程 IPC、独立插件状态、纯文本健康探针或普通 JSON-RPC error 对象算作旧能力 API 断言。`plugins/mail/src/ui/MailComposer.tsx:299` 已按对象读错误，`scripts/github-task-connector.mjs:71–72` 已取 code。以上范围外文件需 Lead 协调授权，本轮均未改动。

### M3 · S4 拒绝与写入结果未知仍有混淆

- `packages/kernel/src/server/capability-http.ts:35–44,91–102` 区分受理前 401 的 rejected 和调度后撤权的 unknown，但 `packages/workbench/src/engine-client/client.ts:86–91` 在读信封前把所有写请求的 401 一律改为 unknown。应立即冻结会话，同时保留已有的明确拒绝证据，无法解码时再保守处理。
- 反方向的问题见 `packages/kernel/src/server/transfer-http.ts:107–111,159–167`。上传 complete 已返回、异步清理尚未完成时撤权，随后会把 403 统一标为 rejected。此时 `packages/kernel/src/capabilities/package.ts:373–377` 可能已经发布新库。`mail-attachment-http.ts:19–23` 同样把完成后撤权写为 401 rejected。应按是否已进入提交阶段决定结果，保留原业务标识供核对，不能暗示可以重发。另有 `transfer-http.ts:119` 的 VERSION_CONFLICT 经 409 进入通用映射后变成 INVALID_INPUT，应保留冲突语义。

### M4 · S6 目录资源无独立上限，ZIP64 一致性检查不全

- `packages/vault/src/package/stream-zip.ts:35–58,85–116,128–153` 的 `count * 46 <= bytes` 只证明目录足够长。没有条目数、目录累计名称或元数据预算，ZIP64 计数还可超过普通目录范围。所有名字、规范化键、条目和区间会分别常驻 Map、Set 和数组并排序。大量短小或空条目不受正文 4 GiB 限制，甚至在验证清单存在前就已占用内存。`package.ts:262–273` 还会整块分配、解码并解析最高 200 MiB 的清单。应在入表前限制条目数和元数据总量，限制清单解析规模，明确导出和导入可共同支持的边界。
- `stream-zip.ts:44–55,61–80,119–127` 未核对 ZIP64 locator 的磁盘号、总盘数、尾记录声明长度与 locator 的相邻关系。非描述符条目的本地长度为 0xffffffff 时直接跳过比较，也没有解析本地 ZIP64 extra 核对中央值。因此不能认定两套长度都已验证。应补合法 ZIP64、矛盾本地附加字段、尾记录边界和超条目数的拒绝测试。`packages/vault/test/package.test.ts:44–51` 的 entries 限制测的是另一个入口 readBoundedZip，不能替代 importPackage 的验证。

### M5 · S5 启动主错可被 watcher 自身清理异常覆盖

`packages/vault/src/watch/watcher.ts:97–100,295–311` 在 start 的 catch 中先 await close 再抛原错。若首建失败且 unsubscribe 抛出非豁免异常，原错就被覆盖。dispose 在等待前已清空 subscription，外层 `apps/engine/src/boot.ts:196–202,302–304` 只能收到清理错，再次关闭也无法找回主错。应保留首错为 cause 并汇总清理错，注入双失败后验证原始原因、索引关库和写锁可重开。现有 `apps/engine/test/boot-rollback.test.ts:29–85` 只分别注入单阶段错误。

## Minor

### N1 · S5 订阅错误日志中的序号仍从可变事件读取

`packages/kernel/src/context.ts:23–35,164–175` 能隔离同步抛错和异步拒绝，正常日志未拼接 payload 或原始异常。但失败回调从已交给监听器的 event.id 取值，`packages/contracts/src/events.ts:62–68` 中该字段可写，异步拒绝前也可能被改动。为满足日志绝不带入路径或凭据的要求，应在分发前捕获本地生成的序号，仅记录经过限定的事件类型。补测监听器改写事件后拒绝的情况。

### N2 · S8 长耗时摘要仍不响应取消

`packages/kernel/src/capabilities/package.ts:44–51,142,228–233` 的 sha256File 未向读取流传 signal。外部导入在整包摘要阶段被取消时，调用方可以退出等待，但流仍会读到末尾才进入 restoreTo 的取消检查。导出发布后的摘要也存在同一资源问题。应中止可取消的读取，区分未发布与已发布状态，不能撤销已生效写入或换键重试。

## 其余逐项复核

- **K09 / S5**　`apps/engine/src/boot.ts:164–202,220–303,393–415,822–858,898–958` 先停调度、计时、附件和新写，再逆序清理已登记资源，外层清理失败继续执行并保留 cause。端口绑定失败由 `packages/kernel/src/server/http-app.ts:151–156` 清理会话和流。首建共用 watcher 快照，`packages/vault/src/index/vault-index.ts:85–97,121–133,150–181,241–242,312–313` 在分片恢复及交换前检查取消，取消时关闭候选 SQLite，close 等待构建再关闭当前库，关库后增量入口拒绝写入。不能用这些正常路径排除 B1、M5。
- **监听与技能**　`packages/vault/src/watch/watcher.ts:55–128,185–285` 先订阅和缓冲、再枚举并补差，保留回执核验、立即还原、Linux 新目录子项补扫、重订阅及降级。`packages/vault/src/bundled-skills.ts:89–135` 仅复用当次开发态读取，发行清单仍验 SHA-256。`apps/engine/src/bundled-skills.ts:10–38` 对安装字节逐项 equals，只写清单差异，保留用户额外文件。`boot.ts:275–289,632,944` 与 `local-control.ts:97–103` 保留开库、重连和健康问题上报。
- **S4**　`packages/kernel/src/server/capability-http.ts:63–108` 对声明和实收超限均返回 413。Web 按 key 主体合桶，网关按实际 key，本机独立令牌按 credentialId，finally 释放。核对 `gateway-tokens.ts:128`、`server/tokens.ts:15–23`、`server/web-sessions.ts:181–191`。能力并发与公开登录 429 含 retryable、details.retryAfterMs 和 Retry-After。EngineClient 对目录、调用和回执共用解码，支持非 JSON 和头部等待值。例外见 M2、M3。
- **S1**　`packages/kernel/src/server/ws-workbench.ts:75–96,156–215,225–240` 按活跃组及其 clients 投递，末连接关闭 1 秒后清帧并推进水位，重连取消计时，撤权及停机清理。`ws-events.ts:34–75` 按序号取模，空队列、回绕、计数及字节淘汰、旧游标 resync 成立。单次入队可能淘汰多帧，均摊 O(1)，补发与返回帧数成正比。1000 帧、每组 4 MiB、单连接 1 MiB 与 `apps/engine/src/public-host.ts:57–59` 的 256 会话、24 小时寿命相互独立。1 GiB 是理论编码帧预算，不能当作实测 RSS。
- **S6 / K10**　`packages/vault/src/package/stream-zip.ts:99–153,156–185` 逐段读、校验文件名、区间、描述符、实际长度及 CRC32。`package.ts:38–50,164–260` 已淘汰整包 readFileSync + unzipSync，保留规范路径、NFC 与大小写去重、200 MiB 单件和 4 GiB 正文、逐件 SHA-256、清单双向核对、元数据和暂存回调。按 `packages/vault/src/paths.ts:10–16,50–60` 排除自动化主库及 journal、wal、shm。带 signal 的调用块间让出，失败走 finally，非空目标拒绝，发布用 `rename.ts:37–52` 的独占移动。无 signal 的桌面与邮件调用仍同步推进分块。无内存峰值结论。
- **S2 / S3**　`packages/kernel/src/idempotency.ts:7–34,163–177` 与 `operation-receipts.ts:24–36,54–71` 仅对 Windows 指定读或打开失败最多试三次，不重放 append、fsync、close，保留 damaged 停写、24h 幂等窗口与无短 TTL 的持久意图。`capabilities/home.ts:94–96,140,197,261`、`capabilities/system.ts:545–562,649–666` 共用随机独占临时文件、刷新与改名，保留原有修订检查。临时名唯一不提供跨进程版本互斥，仍依赖单写者。
- **S7**　`packages/herdr-client/src/client.ts:339–372` 背压时合并信用、关闭清计时，`frames.ts:36–62` 按头和载荷分片填充。`apps/cli/src/commands/ssh-files.ts:38–92` 校验整源摘要、原意图、偏移对齐、分块位置及最终回执。`packages/kernel/src/notifications.ts:31–62,93–106`、`gateway-audit.ts:38–80` 追加并隔离残尾，内存保留 1000/500，磁盘达到 1250/625 行后下次新增触发原子压缩。`server/transfer-handles.ts:46–85` 待领与在途合计 256，满额只清失效待领，领取后由 `transfer-http.ts:168–171` 退还名额。`server/task-mcp.ts:30–100` 共用计时器，校验主体时即时重查截止与撤权。`apps/desktop/src/main/engine-supervisor.ts:116–125,312–323,343–355` 停机和崩溃拒绝等待者。
- **S8**　`packages/kernel/src/dispatcher.ts:523–536,631–650,686–729` 共享激活只取消单个等待，移除监听，未受理请求不再进入处理器。已进入写处理器被中断时保留 unknown 和不可盲重试语义。摘要阶段另见 N2。

## 验证与交接

本轮严格只读，未执行测试、类型检查、构建、E2E、性能采样、提交、合并或子 Agent 派发。独立静态检查已完成，无在运行验证。实施者回执记载 Windows 定向 33 文件，407 通过、0 失败、11 跳过、49 未选、0 在跑。首次 watcher 立即还原误报和公开 Host 混合凭据旧格式失败已在其回执中保留并复验。该数字不覆盖上述三处旧断言，也未证明换主、双失败、无事件同修订或 ZIP64 边界。

建议 Lead 依次组织换主与异常关闭、监听降级、ZIP 资源限制与取消、HTTP 真实调用方及上述三个定向用例复验。Linux 原生重订阅、Unix 控制套接字和相同 ZIP 的 E2 峰值对比仍待验证。

## Lead 验收

- 2026-12-23：采纳全部审查意见（B1、M1–M5、N1–N2）及全仓旧 HTTP 错误消费方清单。已通过 `t1gp/task15.md` 追加授权 `BrowserPackages.tsx`、`engine-endpoint.ts`、`local-control.ts`、`mcp-http.ts`、`plugins/tasks/test/persistence-http.test.ts` 及两份 E2E spec 等必要文件，交 `t1gp` 在 `wt-slot-2` 一次性返修后提交 `t1gs` 复审。
