# A10 B1 定案 · 先记路径，凭身份回收，首次租约核验失败即停写

只读顾问 t1gt · task01 · Windows PowerShell · `wt-slot-2` / `feat/a10-engine-vault-hardening` / `ea841396682e87f2cbcfab6b7383afa1c51430af`（工作区干净）。已完整核对 t1gs/report05–07、t1gp/report16–17 和指定五份源码。以下是静态推演与实施方案，B1 仍待实施和复验。

**三处根因。** `write.ts:280–328,342–386` 把成功打开过的路径当成可删凭据。`operations.ts:215–242,342–369` 到首次 stat 之后才让覆盖暂存进入日志。`operations.ts:136–145,246,303,310,320–323` 对同一探针的异常有两种解释。真实入口 `plugins/notes/src/engine/service.ts:404–415` 先建副本再写 identities。上轮 8 组停在第二步 fsync，已越过身份登记。

**裁决。** OperationLog 在创建事务暂存之前就取得唯一清理权。路径回答“去哪查”，打开的文件句柄提供身份，当前租约决定“谁能动”。三者不能互相替代。只有路径时，A 刚建的空文件与第三方换入的空文件能产生完全相同的日志和路径观测。B 必须能定位该路径。这两种情况均保留并报 `needs_attention`。把这两例验收成“自动清空”会重新引入误删。

## 统一状态机与租约契约

```text
可写 ──close 同步封口──→ 排空 ──已预约工作全结束──→ 释放
  └──换主、探针抛错、心跳失效──→ 永久停写 ←──排空中也可失锁
prepared(全路径) → wx → prepared(句柄身份) → 写、刷新、关柄
  → accepted(可判定发布结果) → 发布 → confirmed(done) → 下一步 → committed
  ├─持锁业务失败或封口 → 逆序补偿 → rolled_back 或 needs_attention
  └─失锁 → A 停在最后正式日志 → B 持锁 recover，按证据补偿或仅清理
```

- 在 `write.ts` 的 VaultFiles 上定义受类型约束的预约作用域，含 `forward()`、`compensate()` 和受限写函数。内部 `withOperation(opId, logPath, paths, work)` 共用现有 reserve、路径成员检查及 pending。作用域只在该预约回调内有效，退出即作废。普通 `write/withCommit` 的调用签名不变。公共 rollback、recover、purgeRetained、releaseCommitProof 先按新请求准入，仍受同步路径互斥约束。内部补偿复用原预约，不能再与自身抢路径。把正式日志的绝对路径也交给底层预约和同步检查，避免同 opId 不同目标并发覆盖。
- `vault.ts:195–269,282–299,413–426` 保留真实锁校验、关闭复用和可重试释放。基类定义 `protected get draining()`，默认 false，`protected verifyHeld()` 默认调 `this.assertWritable()`。WriterFiles 覆写为 sealed 与原 writer 的持有探针。forward 在封口时发出排空信号，其余调用 assertWritable。compensate 仅供有效预约，调用 verifyHeld，排空时仍核实真实所有权。封口是独立状态，禁止新工作、出队执行和继续发布。已受理事务可在复核持有后回滚、存回滚日志及清理。先等在途 I/O 与补偿结束再放锁。
- 每次核验先读实例的永久失效标记。不能从异常文本或 READ_ONLY_VAULT 猜测封口。异常转换只包住探针本身，第一次否定或抛错就在 **VaultFiles 实例** 上永久记录首因，心跳失效也传入此状态。由事务入口提供错误工厂，避免 write.ts 反向依赖 operations.ts，统一抛 `OperationLeaseLost(WRITE_PARTIAL, details.opId, cause)`。每个 catch（包括单步冲突和尽力清理）、finally、重试都先看失效标记，不能以再次成功消除首次失败。同时换主和 close 时，补偿首检阻止任何落盘。只读或封口拒绝普通新写仍为 READ_ONLY_VAULT。业务钩子、路径冲突与普通文件 I/O 错误单独处理。
- 失锁后 A 只关已取得的句柄、结清在途调用、释放内存登记和预约。关柄失败不得掩盖首因。不得补写临时或正式日志、移动正文、删除暂存或安排延迟删除。close 独立复核自身锁目录、随机标记、PID 后仅可清退自身锁，不能恢复写权限。

## 中断表

**逐次执行规则。** 表中每个逗号或箭头之间均可中断。预约内每个 await 发起前、兑现或拒绝后，及每个同步钩子前后（含抛错），先过相应作用域检查再做下一项。打开成功先纳入必关的 try/finally。每次写盘系统调用各自紧邻复核，前面若有路径读取、版本计算或回调，要在它们之后再验。只读计算中断沿用上一份正式日志。普通失败由仍持锁的 A 按右栏处理，失锁或进程退出则只由 B 读正式日志执行右栏。调用结果不明时核对实际落点，禁止换键重发。

| 中断位置（按顺序） | 最后可信证据与下一动作 |
| --- | --- |
| 规范路径、复制输入、计算中间版本 → 等待 queueCommit 前驱 → 出队 → beforeCommit、查旧 op、复核首步 | 保持入队时的版本前提。未发布初始日志前不建业务暂存、不动目标。拒绝覆盖待恢复、待核实或仍需保留的证据。 |
| 每次 save，包括初次 prepared、登记身份、接受、确认、补偿、终态 | 核验后建日志目录，独占打开同目录唯一临时稿，取句柄身份，writeFileSync、fsyncSync、closeSync，核对临时稿身份及内容，再验租约并 renameSync 为正式日志。用候选副本保存，rename 成功才更新内存中的最后正式版本，失败不能拿预改的 phase/state 回滚。首次改名前无业务副作用。临时稿不参与重放，不截断既存同名文件。A 在仍持锁且有句柄身份证据时可清理本次临时稿。B 不采信未发布稿，遗留稿在日志目录保留并单独报告。改名结果不明只读核对本轮正式记录与预期字节，无法判定则停写待核。 |
| 初始 prepared 生效 → afterPrepare → 逐步复核版本、实际目标、父目录 → mkdir → wx 前 | 初始日志的每个 write 都有唯一、库内、目标同卷的暂存相对路径，含覆盖。按实际目标父目录生成，保留符号链接指向和 Windows 真名语义。首次使用前复核前步移动后的落点，在 prepared 中保存最终路径和父目录身份，未保存不创建。业务父目录不作为暂存递归删除。目标未受理，不回滚该步正文。 |
| open/openSync(wx) 发出、成功未返回、返回至 stat/fstat 前、stat 抛错 | 正式日志已有路径。确认无在途创建后，条目不存在即无物可清。若存在但无身份，按下节保留。EEXIST 从未取得所有权。仍持锁的 A 可在关柄前从同一 fd 取证，与路径一致才可登记用于补偿，不能用路径 stat 补造身份。 |
| 句柄 stat 返回 → 计算 publicationIdentity → 与路径 lstat 对照 → 登记身份的 save 各间隙 | 身份来自句柄，核对普通文件、稳定 dev/ino/birthtimeNs、父目录及单链接。保存成功前 B 只知路径，A 不写字节。成功后仍为 prepared，已有可清理的身份，尚无正文副作用。 |
| writeFile/writeFileSync → 条件 chown → chmod → sync/fsyncSync → close/closeSync | 每项单独守卫，保留原 mode 及 chown 仅忽略 EPERM/EINVAL。无论失败点均须关柄。尚未发布时只处理暂存，已知身份的空文件或完整预期内容可回收，异常字节保留待核。 |
| 发布钩子、版本与真实路径复核 → accepted 正式落盘 → 最终复核 | 带钩子的创建从打开文件前授权到发布保持全同步，覆盖在刷新后调钩子。发布前核对暂存身份、类型、链接数、字节及目标条件，登记回执，再验租约。accepted 表示可能已发布，不能按 done=false 跳过。 |
| 创建独占移动，或 linkSync 及不支持时的 renameNoReplace | 每次尝试单独核验，不覆盖。目标缺席只查暂存和回滚落点。同身份且版本相符的目标可独占移到预定的 `-rollback`，移动后再验。硬链接成功可同时有两个本方名称。确证未发布的同名冲突跳过本步撤回。无已完成前步且完整回滚时透传 NAME_CONFLICT 或 VERSION_CONFLICT，其余事务中断报 WRITE_PARTIAL 和 opId。 |
| 覆盖、删除的 accepted 细化为预记保留目录 → mkdir → 记录目录身份并保存 accepted → 原件移至 original → 验原件 → 有新件再移至目标 | 移动前必须已存真实目标、原件身份及前版本、目录和身份，覆盖还须有新件路径及身份。每跳重验来源与目的空缺。原件还在目标则核对后跳过。原件在 original 且目标空，删除可还原，覆盖须另证新件仍在暂存或 discarded。目标是本次新件则先移至 discarded、复验，再独占还原原件。任一跳中断均按上述落点续办，保留 NTFS 出生时间隧道校验。 |
| rename 含大小写两跳、冲突补救及其逆向每一跳 | 先记源身份及中转计划，目录建成登记身份后才用。逐跳核对实际拼写、目录与条目身份、适用版本及目的空缺。按源、中转、目的的位置逆推，无法判定保留双方。 |
| 发布成功至 await 返回 → afterPublish → 核验 → confirmed、done=true 落盘 → afterStep → 下一步 | 正式确认前按 accepted 核对实物，之后按 confirmed 逆序处理。afterPublish 后第一探针失败直接停写。确认单步不等于提交整个事务。 |
| beforeFinalize → 核验 → committed 的 save → 清理各项 | 正式 committed 改名成功即提交。清理移出回滚 catch。此前失败按 prepared 处理。此后失锁或清理失败仍返回成功，B 仅续清，不撤销提交。 |
| 逆序补偿的两次移动间、每步结束、终态 save 前后、每次清理和过期删除前后 | 每步还原后先在 prepared 中保存 `undone=true` 再处理更早一步，重启跳过该步正文，防同路径多写在重启后重撤。标志未落盘按落点复核。冲突阻断相关路径，独立前步照常还原。先核对暂存，再存 rolled_back 或 needs_attention。后者保全现场，前者才自动清理。清理中断不重放已结算正文。 |

## 回收判据与闭环证明

1. B 持锁后从正式日志逐条检查（`apps/engine/src/boot.ts:285–289`，Vault.open 本身不恢复），`phase=prepared` 只跳过正文逆操作，**不能跳过暂存核对**。覆盖原件目录、大小写中转目录也先记名后创建。按已完成的目录移动映射实际落点。仅接受规范相对路径、预定父目录身份与精确条目名，禁止按前缀扫描删除。逐次 lstat，不跟随末段链接。比对完整身份、类型、预期链接关系和相应版本，删除前再核验租约。只删单项，目录核对身份且为空才 rmdir。
2. 缺项只在预期可缺时跳过。无身份、有同名替代、越界、意外硬链接、读失败或证据不全时保留，日志保留具体相对路径和原因。未提交事务继续撤回可证的独立步骤，最终 `needs_attention`，attention 列业务路径，重复 recover 不再移动。已提交或已结算后才发现清理异常时保留原结论、日志和诊断，按 opId 与步骤报告，不将成功改成失败。未清妥禁过期、禁被下一次 run 覆盖，purgeRetained 不得虚报已清。仅清妥且无 retainCommitProof 才适用原 30 天规则。
3. 证明按首次副作用归纳。首次业务 wx 前必有正式路径，首次写字节前必有正式身份，首次变动正文前必有可判定两侧的 accepted，下一步前必有本步确认。任一保存中断只可能回到表中前后两行。回滚自身也逐跳保有证据。把暂停点再往前移，只会减少已发生的副作用。最早的日志临时稿不能授权任何业务动作。首次核验失败后，异常处理和定时器也不能再写。
4. **保证边界。** 以上覆盖现有协作租约、进程中断、每次核验可观测的换主。正常接管依靠 `vault.ts:149–164` 拒抢活锁及 shutdown 排空。已发给系统的 I/O 无法撤销。同进程 B 提前 recover 遇原预约必须拒绝或等其结束再判缺项。强制换主测试须区分“真实 I/O 已完成、回调挂起”和“仍在途”。跨进程强拆活锁时，若不能排除旧请求仍会落地，应保留证据，不结算。独立的核验和路径系统调用之间仍可被不协作进程插入换名，同步 JS 也不能消除此竞态。若要求对该间隙绝对互斥，须让接管与实际 I/O 共用跨进程互斥，并具备按身份条件操作的存储原语。现有接口不能证明这一更强保证，也不据文件 flush 宣称断电持久。

## 最小授权与删除项

仅需后续授权 `packages/vault/src/{vault,write,operations}.ts` 和 `packages/vault/test/{vault,operations}.test.ts`。

- **vault.ts** 按上文显式接入封口状态和持有探针，失效单向传播。保留锁身份、心跳、PID 和重复关闭语义。
- **write.ts:25–34,130–413** 去掉公开 WriteOptions 的 creationStage、publishReplacement 和 retainStage 分支。内部预约提供一个真实使用的事务写入上下文，传预登记路径、登记身份与接受步骤的同步函数。普通与事务共用一条暂存流程，沿用项目 publishDirectory 的生成器方式表达顺序，同步和异步驱动仅做 I/O，失败通过 generator.throw 回到同一 finally。合并 createExclusive 和 createExclusiveSync，删 ownsStage/journaled 清理分叉。共用创建发布，事务覆盖交给下述 changeExisting。事务 finally 只关柄和解除内存登记。普通写自身清理、首次 rm 和每轮 retryStageCleanup 同样验租约与身份，封口取消后台重试并等已发出的删除结束，清理失败不推翻已发布结果。
- **operations.ts:16–40,96–112,132–162,195–490,512–645** 用 creationStage / creationStageIdentity 一对字段记录**所有写步骤新建的暂存**，创建目标判定改为 `action === "write" && beforeVersion === null`。保留 Engine 回归断言读取的字段（`apps/engine/test/write-boundaries.test.ts:110`）。删 pendingReplacement、retained.replacement 副本、整段 replace 及重复的权限和刷新逻辑。changeExisting 只管保留与独占移动，身份隧道和回滚改读唯一记录。删除 rollingBack WeakSet、运行时 assertHeld 探测和所有事务内裸 assertWritable。save、move、清理、过期删除无例外走作用域。移除 ownsEntry 的两段身份回退和旧 backups 路径递归删除，不增兼容读取器。显式业务 rollback 仍保留（邮件子集恢复在用），与启动自动恢复分开。
- **不改 receipts.ts 和 commit-queue.ts**。前者 11–18 行仅供监听过滤，按实际路径单次 track/untrack，发布前 record，明确发布失败 forget。后者 41–65 行已有路径预约与同步冲突检查。复用它们，不能用内存登记证明归属或持锁。
- **邮件不动。** `draft-attachments.ts:115` 无条件普通写（expectedVersion 为 undefined 且无钩子）继续在调用点 `await promisify(fs.rename)(stage, target)`，包括目标不存在时，锁与预约保持到回调，已成功的改名即使遇到 close 也返回成功。草稿快照条件写仍 renameSync。Windows 普通替换 EPERM 最多重试 7 次，每次等待后重验授权、租约、版本、目标和暂存，事务发布不重试，EIO 不重试。

## 必验清单

| 场景 | 必须观测到的结果 |
| --- | --- |
| report07 第 1 条，事务创建，无钩子异步与有钩子同步 | 真实 wx 后、stat/fstat 前后、身份 save 写完临时稿至改名前分别换主或使核验抛错，逐点比较 A 退场前后的日志、暂存身份与字节。另测 stat 自身失败、原路径换入等长空文件或同文异身份文件。失锁 A 零删除，仍持锁也只能删有证据的暂存。 |
| 第 2 条，首步创建或覆盖，第二步覆盖 | 把挂起点移至 open 前、真实 open 后未交还句柄、stat 未返回、身份未正式保存。断言 wx 发起时正式日志已含精确路径。B 还原首步，路径缺席可结算，缺身份有文件则保留并报告，身份已存且匹配则清净。夹入无关同前缀文件、链接与替代目录，两次恢复均不碰。 |
| 第 3 条，普通 VaultFiles | afterPublish 设置下一次 assertWritable 只抛一次，后续本会成功。断言首因 cause、WRITE_PARTIAL、原 opId，正式 accepted/done=false，不发生第二探针挽救、回滚、日志更新或删除。同实例再写拒绝，新实例可恢复。保留 rollback/journal/cleanup 三处注入，并测关柄同时失败。 |
| 原 8 组 `vault.test.ts:378–475` | 首步 create/replace × 第二步真实 fsync 后 takeover、takeover-close、verify、close。前三类比较停点至 A 退场的正文、正式与临时日志、暂存递归名称、身份、字节完全一致。前三类由 B 首次恢复为 rolled_back，正常 close 等待 A 持锁回滚，交接时已 rolled_back。再次恢复均为 []，目录清净，原文恢复，C 被拒。 |
| 跨边界 | 补写入、权限、刷新、关柄、每次移动、回滚两跳之间、同路径逆序两步和终态改名前后中断。保留原排队及单写 12 组、异步改名回调排空、同路径多写、大小写两跳、目录移动、崩溃恢复、回执和延迟清理。硬链接回退要拦实际 linkSync 并断言命中，现有 `operations.test.ts:225–249` 拦的是 fsPromises.link。 |
| 未改邮件原测 `plugins/mail/test/draft-attachments-engine.test.ts:526–549` | 整文件要求 8/8。先命中异步对象改名 EIO，得到 attachment-write-failed 和原 digest，原快照及对象不变。解除后命中同步快照 EIO，得到 draft-write-failed，草稿不变，未引用新对象可回收。 |

后续按资源规则逐文件串行复验上述 Vault 两个测试文件及邮件原测，并由 Lead 核对 Engine 写入边界。历史 8/8 来自 t1gp 回执。本次仅只读核对，未跑测试或构建，未改源码、测试、依赖或项目文档，未提交、合并或派发。

## Lead 验收

- 2026-12-23：全盘采纳顾问定案（先记路径、凭身份回收、首次租约核验失败即停写、统一 `vault.ts`/`write.ts`/`operations.ts` 内部预约作用域与零兼容删除 `publishReplacement`/`pendingReplacement`/`rollingBack`/旧 `backups` 递归删除，保留 `draft-attachments-engine.test.ts` 8/8 异步 rename 与 `write-boundaries.test.ts` 契约）。已通过 `t1gp/task18.md` 授权该 5 文件一次性闭环实施。顾问会话 `t1gt` 已完成交付，按资源规则回收。
