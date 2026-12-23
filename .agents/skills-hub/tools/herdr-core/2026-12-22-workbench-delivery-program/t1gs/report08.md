# REQUEST_CHANGES

A10 B1 顾问方案落地终审。**report07 的三条原反例均已封住，五文件授权与删除清单通过。** 尚不能确认完整落地和零回退。恢复时没有先证明父目录仍是登记的目录，就可能把暂存判为缺席。普通写在正常关闭时也可能留下无人接管的暂存，硬链接发布后还会使已成功创建的文件被导出跳过。以下为目标提交的静态调用链推演，本轮未执行故障注入。

## 需要处理的发现

### 1. 高 · 父目录被整体移走后，恢复可能误报已回滚或已清理

`packages/vault/src/operations.ts:722–750,762–776` 的 locate 在第 731 行发现原路径没有末项就直接返回。父目录身份检查到第 749、765、775 行才执行，均以末项存在为前提。这与顾问定案中“按预定父目录核对缺项、证据不全须保留并报告”的条件有差距。

- 沿用 `packages/vault/test/operations.test.ts:708–751` 的 parent 用例。A 在关柄后失效，正式 prepared 日志已有 child 下的精确暂存路径、父目录和文件身份，暂存已有 data。将 child 改名为 elsewhere，原位创建空 child。**省去第 744 行把暂存搬回新 child 的动作。** 原暂存完整留在 elsewhere，原登记路径下没有文件。
- B 恢复时第 690 行跳过尚未发布的正文，708 行核对暂存。locate 判缺席，得不到任何诊断，714 行写入 rolled_back。716、802–816 行的清理同样看不到遗留内容。随后 401 行的同 opId 重交检查、819–831 行的 purgeRetained 和 845–850 行的过期检查也无法凭旧路径发现未清证据。此例无需在核验和系统调用之间插入竞态。
- 现测将文件放回新父目录，才会命中父目录身份不符。建议对尚待结算的已登记路径，按目录移动映射找到预期父目录，先核验其身份，再认可末项缺席。父目录缺失或不符且无法证明已清时保留记录和路径原因，未提交的报 needs_attention，已结算的维持结论并阻止虚报清除、覆盖和过期。无需全库搜索或删除被移走的文件。补测父目录被移走后原位为空及未重建两种情况，重复恢复不动现场，另保留同事务合法目录迁移的正例。

### 2. 高 · 正常关闭取消普通写的清理后，已发布文件可能被后续导出遗漏

`packages/vault/src/write.ts:448–458,480–500,505–531` 与 `vault.ts:313–317`。普通写没有事务日志。关闭取消尚未触发的清理定时器并解除内存登记，等待已发出的删除，但没有给仍负有清理责任的普通写留下可供下一持锁者核对的记录。

1. **发布成功后首次删除暂时失败。** `vault.test.ts:354–396` 的 seal 用例已经构造这一结果。硬链接发布成功，首次 rm 失败，重试前正常 close。第 387–390 行要求暂存仍在、登记已解除、目标可读。此时目标和暂存是同一文件的两个名字。该分支在 Windows 由测试模拟，在支持硬链接的非 Windows 卷上是实际发布路径，见 `rename.ts:11–15`。
2. **用户可见后果。** `packages/vault/src/package/package.ts:57–68` 先跳过暂存名，再跳过链接数大于 1 的业务文件。重开后导出会漏掉已经返回成功的目标。`plugins/notes/src/engine/vault-path.ts:15–24` 也只认可仍由本实例登记的同身份暂存链接。现有 `operations.test.ts:192–228` 只断言包中无暂存名，没有断言业务文件仍入包。普通写没有正式操作记录，`apps/engine/src/boot.ts:285–288` 的 recover 无从接手。
3. **未发布也可能残留。** `vault.test.ts:737–801` 中普通覆盖、条件覆盖和独占创建在真实 fsync 后正常 close。恢复执行时发布被拒，`write.ts:485` 又因 draining 跳过首次清理，完整待写字节留在随机暂存中。这里甚至不需要注入 rm 失败。现测只比对目标和后继写者，没有检查目录余项。

建议区分正常持锁排空与真实失锁。封口仍取消后台定时器，已受理的普通写应在释放租约前凭真实持锁状态、父目录和条目身份证据完成安全收尾，无法完成的保留可核实的交接证据。不得让 A 在失锁后继续删，也不要放宽导出对外部硬链接的限制。复验 seal 后重开，检查目标链接数、业务文件入包及解包字节，并核对三类 fsync 后正常关闭的暂存余项。保留换主、替代项和在途删除排空的原断言。

## 顾问方案与 report07 逐项核对

- **预约和失效。** `write.ts:88–115,194–283` 把正式日志绝对路径与业务路径共用 reserve 和同步冲突检查，事务写受成员限制，退出回调即注销作用域。`commit-queue.ts:12–65` 按真实路径和祖先关系冲突。公共 rollback、recover、purgeRetained、releaseCommitProof 走同步检查。首次探针失败用实例 loss 保留首因，事务错误工厂返回 WRITE_PARTIAL、原 opId 和 cause。封口或只读拒绝普通新写仍为 READ_ONLY_VAULT。
- **持锁排空。** `vault.ts:195–232,254–271,286–318,430–447` 显式覆写 draining、verifyHeld。心跳和主动核验失效均传入 invalidate，停止续租。正常关闭封口并等待 pending，已受理事务的 compensate 仍核实真实持有。释放独立检查锁、标记和 PID，保留可重试关闭。普通写清理的遗留问题见发现 2。
- **report07 第 1、2 条已关闭。** `operations.ts:346–384,405–443` 为所有写步骤生成 creationStage。共享生成器 `write.ts:333–429` 在 wx 前把实际相对路径与父目录身份保存到正式日志，用句柄 stat/fstat 比对普通文件、单链接、完整身份和路径，保存身份后才写字节。事务不进入普通写的 finally 删除分支。父目录仍可核实的原反例中，缺身份有文件时保留并报 needs_attention，身份匹配且内容符合时才可回收。发现 1 是父目录本身不再对应的另一情况。
- **report07 第 3 条已关闭。** `operations.ts:164–177,451–463` 的 afterPublish 前后均走作用域。首次失败后先检查失效标记，不会再试一次探针或进入业务回滚。关柄错误也不能替代已记录的首因。
- **日志与补偿。** `operations.ts:199–264` 使用候选副本及同目录唯一 wx 临时稿，取得句柄身份、写入、刷新、关柄、比对身份和内容后改名。改名报错核对正式落点，结果未明时停止。正式发布才更新内存版本，临时稿只报告不重放。483–559 行先登记保留或中转目录再创建并记录身份，移动经 Journal.move。609–718 行依落点逆序补偿，每步先记 undone，已提交清理在回滚 catch 外。保留显式 rollback，邮件子集调用仍见 `plugins/mail/src/engine/subset-data.ts:363–377,510–521`。
- **零兼容清理。** WriteOptions 只保留 expectedVersion 和 beforeCommit。已移除 creationStage 公开选项、publishReplacement、retainStage、pendingReplacement、retained.replacement、重复的 OperationLog.replace、两套 createExclusive、rollingBack、运行时方法探测、ownsEntry 两段身份回退和旧 backups 递归删除。日志中的 creationStage / creationStageIdentity 仍有正式用途。未发现新增兼容读取分支。

## 六组必验清单

| 组别 | 目标提交中的断言与边界 |
| --- | --- |
| 1 · 事务创建 | `vault.test.ts:442–525` 覆盖同步与异步、换主与单次探针异常、wx / stat / 身份临时稿三个位置，共 12 组，比对日志和暂存树。`operations.test.ts:481–570` 另测 stat 失败、取证前后空文件或同文替换、关柄同时失败。 |
| 2 · 第二步覆盖 | `vault.test.ts:527–636` 两类首步各覆盖 open 前、已打开、stat 尚未交回、身份草稿、已正式登记。核对 wx 路径、同机原预约冲突、B 还原首步、无关同前缀文件及链接和目录、再次恢复。`operations.test.ts:708–751` 六类异常的父目录案例未覆盖发现 1。 |
| 3 · 首次失效 | `operations.test.ts:452–479,861–924` 核对一次探针、首因和原 opId、accepted 且 done=false、正式日志不变、同实例禁写和新实例恢复。另保留逆向移动、日志、清理中断注入。 |
| 4 · 原 8 组 | `vault.test.ts:638–735` 首步创建或覆盖，真实 fsync 后分别换主、换主并关闭、核验异常、正常关闭。前三类对比递归名称、身份和字节，由 B 恢复。正常关闭由 A 回滚。均核对原文、目录、再次恢复和 C 被拒。 |
| 5 · 跨边界 | `operations.test.ts:234–264,331–450,572–706` 实际拦截 linkSync 并断言两次调用，覆盖同 opId 互斥、提交证明、目录迁移、写入、chmod、刷新、关柄、覆盖和大小写改名四跳、同路径逆序和终态改名前后。`vault.test.ts:354–441,737–801` 保留排队及单写 12 组和异步改名回调排空。普通写关闭后的业务可用性见发现 2。 |
| 6 · 邮件与 Engine | `write.ts:438–475` 无条件无钩子普通写等待异步 fs.rename 回调，条件覆盖同步 renameSync。仅 Windows 普通替换 EPERM 最多再试 7 次，重新核对授权、版本、目标与暂存，事务和 EIO 不重试。未改邮件原测 526–549 行，依次核对对象写失败、原摘要、草稿快照失败及孤立对象回收。`apps/engine/test/write-boundaries.test.ts:107–113` 依赖的 committed、done、creationStageIdentity 与读回结果仍保留。 |

## 范围与验收边界

- Windows PowerShell，`temp/skills-hub/worktree/wt-slot-2`，`feat/a10-engine-vault-hardening`，工树干净。父提交 `ea841396682e87f2cbcfab6b7383afa1c51430af`，目标 `519fe93a81602ec526df7c2b62eff423b1ea3ea3`，树 `dd47b91fd8b8e6d8943051e9390b5f1e9b4f1539`。核对 task08、t1gt/report01、report07 及 Lead 验收、t1gp/task18 与 report18。
- 增量 1 笔，新增 1695 行、删除 646 行。双向清单差集为空，仅 `packages/vault/src/{vault,write,operations}.ts` 与 `packages/vault/test/{vault,operations}.test.ts`。自 `83c8832e432aff0ca6c101c7c446ea95808c3f34` 起整支 5 笔、82 文件，新增 5352 行、删除 1130 行。
- R1 锁和进程身份保留。R2 目录清理、R3 邮件门控、R4 路径筛选、R5 目录重试、M1–M5、N1–N2、S1–S8 与 K10/K12 的其他既有实现未见直接撤销。发现 2 影响导出实际结果，不能据文件未改认定零回退。未改队列、回执登记器、邮件、Engine、依赖或锁文件。
- 本轮只读执行 git status、log、rev-parse、rev-list、diff、show、grep 及清单比对，增量与整支 git diff --check 均退出 0。未运行单测、E2E、构建、类型检查、lint 或 knip，无本轮实测失败、跳过或在跑项。未修改源码、测试或文档，未提交、合并或派发子 Agent。
- 实施回执记录 Windows / NTFS 串行定向 Vitest。vault 75 通过、1 跳过，operations 90 通过，repository 20 通过、1 跳过，邮件原测 8/8，Engine 写入边界 2/2、启动回滚 9/9，共 204 通过、0 失败、2 跳过、0 在跑。跳过数字 UID 和区分大小写占位文件。operations 首跑 50 通过、2 失败，修正延迟删除传参后通过。首次 lint 报 no-useless-spread，修正后定向格式和 lint 通过。以上均为实施者回执，未据此宣称其他平台、非协作进程竞态或断电持久性通过。

## Lead 验收

- 2026-12-23：确认 `report07` 三条原反例、五文件授权与零兼容清理全部关闭。认可本轮新检出的两项精准边界（恢复判缺席前先核验父目录身份；普通写正常持锁关闭时区分持锁排空与真失锁，避免未发布暂存与硬链接暂存残留导致导出遗漏）。已通过 `t1gp/task19.md` 派发两项精准收口后复审。
