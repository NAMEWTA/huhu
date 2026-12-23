REQUEST_CHANGES

# A05 返修独立只读复审

审查者 `t1gq`（`codex-review-2`），任务 `t1gq/task02.md`。已核对 `topic.md`、`manifest.tsv`、首审 `t1gq/report01.md`、返修任务及回执 `t1gn/task04.md`、`t1gn/report04.md`。按 A05 / K03、B3 / B4 及根 AGENTS.md 复审。

比较 `89dd994a5b01b3be080db8205587f365b3b37e27..9327d60c97191208b232e97d261d99f5340505e5`。基准是直接父提交及合并基点，差异为 16 文件、+553 / −109。下列行号均指目标提交，范围外代码仅用于追踪影响。

| 首审项 | 结论 | 依据 |
| --- | --- | --- |
| S1 | 未关闭，Blocker | 同一临时目录内的租约有效。独立进程的临时目录不同时仍会漏掉在途导出。 |
| S2 | 已关闭 | 同一进程已确认损坏的清单字节被加载、包快照及本地 Git 快照共同拒绝。 |
| S3 | 原 A/B 误清已修复，清零要求未关闭，Major | 已进入组件状态的摘要会清零。写入待决时锁定或拒权，未交给组件的摘要没有清零。 |
| S4 | 原快返卡住已修复，调用方切换未完成，Major | 业务回执与离场屏障已修正。有一条外壳 E2E 仍读取旧回执。 |
| N1 | 已关闭 | 独立文件服务不再共用串行队列，Mail 原用例未改。 |
| N2 | 已关闭 | 外壳只删除 4 行失效规则，产品及测试无旧选择器引用。 |

## 规格

### Blocker · S1　读写进程临时目录不同，写者仍可能删除在途快照对象

`plugins/safe/src/engine/export-lease.ts:10-15,33-39,53-60`、`plugins/safe/src/engine/store.ts:186-187,489-515`、`plugins/safe/test/safe.test.ts:534-566`。

租约目录取当前进程的 tmpdir() 加真实库根路径摘要。若写者使用系统默认临时目录，只读引擎使用另一现有库外临时目录，读者完成登记并选定 v1 后暂停。写者发布 v2，其进程内计数为空，自己的租约目录不存在，第 59 行直接返回 false。在无 Git、无同步配置且普通单链接的测试库中，GC 随即可以删除读者已选定的 v1。读者恢复后在 `plugins/safe/test/export-reader.ts:17-21` 读取旧路径会失败。

**只读探针**从目标提交提取 leaseDirectory，在 Windows 对相同真实根分别使用默认 TEMP/TMP 和已有的库外重定向目录，得到 `sameRootHash=true`、`sameLeaseDir=false`。临时目录等于根时确实拒绝。只计算路径，未实际创建租约或删除密文。实际删除结果由上述控制流推导。`apps/desktop/src/main/engine-supervisor.ts:181-186` 继承启动环境，`plugins/safe/README.md:14` 仅提示各进程共用目录，代码没有确保这一前提。

同目录下的子进程测试有效。它启动独立 Node 进程，等 selected，核对租约 PID，在发布后释放子进程，子进程重读 v1 并核对摘要，随后父进程检查下一次发布回收。但 spawn 继承了父进程的临时目录，未覆盖上述反例。建议在现有用例中让子进程使用不同的库外 TEMP/TMP/TMPDIR。应保证同库导出共享可发现的占用信息，无法证明读者可见时保留对象。继续满足只读库零写入、独立写者不被阻塞两项要求。

### Major · S3　复制未完成时撤销操作，待处理摘要没有清零

`plugins/safe/src/ui/PersonalWorkspace.tsx:816-823,840-847,908-929,936-949`、`plugins/safe/src/ui/clipboard-proof.ts:20-28`、`packages/ui/src/components/clipboard.tsx:24-40`。

读取密码后立即创建 pendingProof，浏览器写入成功并通过两次中止检查后才调用 setProof。若摘要已生成而浏览器仍在等待写入确认，此时锁定会中止操作，布局清理只能访问此前已提交的 proof。迟到写入返回后会在第 925 行退出，写入被拒则在第 924 行退出。两条路径的 finally 都未擦除 pendingProof。若摘要比中止更晚返回，第 928 行也会丢弃未清零的结果。

**内存探针**提取目标提交第 864–950 行 act 函数，用非零的 16 + 32 字节合成数组替代摘要，模拟写入待决时中止后返回成功，以及写入被拒。两次 setProof 调用数均为 0，所观察数组各有 48 字节未清零。该证据仅说明缺少显式擦除，未发现密码明文落存或锁后界面复现。建议为尚未交给组件的摘要补齐中止、失败和迟到完成时的清理，并断言这三种场景下缓冲区归零。

原误清反例已解决。`clipboard-proof.ts:7-37` 采用 16 字节随机盐、SHA-256 和遍历全部 32 字节的无提前退出比较。`PersonalWorkspace.tsx:682-688,890-905,925-930` 用 safe.entries.get 复核会话及账号，不再次 reveal。已提交的 proof 在替换和卸载时擦除。缺少 Web Crypto 时禁用清空。`plugins/safe/test/personal-workspace.test.tsx:876-960` 涵盖改密后剪贴板仍为 A 或已为 B、拒权、降级和清空中锁定。浏览器读写之间仍无系统级原子保证。

### S2、S4 的业务路径核对

- **S2**　`plugins/safe/src/engine/store.ts:90-106,245-258,339-359` 以真实库根和清单原始字节的完整 SHA-256 登记失败版本。加载和收集快照时都检查该指纹。`plugins/safe/test/safe.test.ts:278-305` 验证重算校验和后认证失败，导出回调未进入、无包、Git 捕获与修改被拒、原件不变，恢复正确字节后锁库备份正常。结论限于任务指定的进程内相同字节。
- **S4**　`plugins/safe/src/engine/index.ts:90,207-209`、`plugins/safe/src/engine/safe.ts:287-293` 统一返回 locked 和 generation。`plugins/safe/src/ui/useSafeStatus.ts:59-80,107-115,131-145` 仅允许离场请求、明确 false、同代且仍是当前 Promise 时撤销屏障，随后精确刷新状态。真实锁定、旧请求和旧缓存不能按该分支放行。`SafeModule.tsx:54-72` 仅由活动页登记离场请求。组件测试第 558–581 行及 `tests/e2e/workflows/safe-tags.spec.ts:602-685` 覆盖快返与策略变更。调用方遗漏见下。

## 规范

### Major · S4 新回归　外壳 E2E 仍断言旧业务回执

`tests/e2e/shell.spec.ts:23,877,1001` 的「保险箱：多账号创建、编辑、显隐与锁定清除」仍对 call(page, "safe.lock", {}) 断言 `{ ok: true }`。`tests/e2e/knowledge/session-slow-bridge.ts:83-96` 已检查外层 result.ok，直接返回 result.data。锁定成功时断言实际收到 `{ locked: true, generation }`，因此到达该行即不匹配，后续草稿清敏、错误解锁和回读断言也无法继续。

请 Lead 协调该授权范围外的 spec，改断言新业务回执，保留后续行为断言，不给引擎补旧字段。建议由 Lead 隔离桌面串行复验 `pnpm e2e tests/e2e/shell.spec.ts -g "多账号创建、编辑、显隐与锁定清除"` 和 `pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g "保险箱离场"`。

全仓检索还核对了桌面宿主及其余调用方。`apps/desktop/src/main/engine-supervisor.ts:299-309` 不消费业务返回值，`plugins/mail/test/accounts-engine.test.ts:29-36,53` 及 `plugins/safe/test/safe.engine.test.ts:57-61` 检查的是外层响应，未发现同类错误。全局命令测试 `plugins/safe/test/personal-workspace.test.tsx:43-44,162,984-1001` 默认返回 undefined 且只断言调用次数，建议补有效回执并检查成功反馈，避免异常被 catch 后用例仍通过。

### N1、N2、K03 及范围

- **N1**　`plugins/safe/src/engine/store.ts:171-187` 恢复以 SafeFiles 为键的 WeakMap。`export-lease.ts:17-50,53-80` 在选取快照前登记、回调 finally 释放，存活 PID、EPERM、异常文件及不确定状态保留，仅 ESRCH 清理过期租约。重叠读者、释放后重试及异常见 `plugins/safe/test/safe.test.ts:493-532,569-619`。Mail 第 52 行原用例及 `apps/engine/src/boot.ts` 与基准完全相同，独立写入不再排在只读导出之后。
- **N2**　`packages/workbench/src/shell/shell.css` 差异为 +0 / −4，仅删除原 1796–1799 行。无残留产品引用。
- **K03**　原始基准 `0169d534` 的 `plugins/safe/src/engine/index.ts:138-151` 与目标第 140–153 行逐行相同。reveal 前后复核、会话检查与摘要禁止外部开放均保留。GC 仍检查当前清单、对象归属、Git / 同步、硬链接及文件身份。S1 的跨进程占用缺口仍阻止通过。
- 本轮改动限于 Safe、对应工作流 E2E 和获准删除的外壳样式。未发现兼容别名、新增 any 类型或 TODO。expect.any(Number) 为测试匹配器。未拆解 PersonalWorkspace。

## 验证边界

Windows。执行 git status、merge-base、rev-parse、diff、show、grep、逐行比较及两个只读 Node 探针。git diff --check 通过。按 Modern Web Guidance 核对剪贴板权限与失败反馈。未修改源码、提交、创建检出或派发。实施者回执记录 108/108 定向用例通过，含原 Mail 文件 8/8。本轮没有重跑 Vitest、Playwright、类型检查、构建或真实系统剪贴板，未实跑异目录双进程 GC，未将静态推导列为实跑失败，无在执行验证。

规格轴 1 项 Blocker、1 项 Major。规范轴 1 项 Major。建议修复后按新提交复审。

## Lead 验收

- 清单决定：`done`（S2/N1/N2 已关闭；采纳 S1 环境变量无关跨进程租约、S3 待决摘要清零、S4 `tests/e2e/shell.spec.ts:1001` 旧回执断言更新三项，已派发 `t1gn/task05.md` 精准修复后复审）。
