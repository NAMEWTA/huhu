# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task11.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task11.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report11.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\08-automation.md（留给 Lead 维护）
- 执行结果 — done（W08 第 6、8 项引擎、契约和测试交回，待主线接入 UI 及 Lead 验收）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8。已核对 topic.md、manifest.tsv 活动行及 task11.md。检出 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。派发基准 071ea643832305f2b89ca905b87751f582b9ae9b。共享分支期间加入 W07 提交 48a08dd6ef7ce7f6dcfbc58945074d6e4f8d4544，与本票文件不重叠。该提交是本票提交 d56aab4c472b8bf244feec2f284248ee95258e81 的直接父节点。按指定 TEMP、TMP、NPM_CONFIG_CACHE 和 git -c core.symlinks=false 操作。仅提交下列 7 个路径，工作区和暂存区的定向 diff --check、父节点到本提交的定向 diff --check 均通过。提交后 status 未列出改动。

| 路径 | 本票改动 |
| --- | --- |
| packages/contracts/src/automation-plan-model.ts | 为动作回执提供可选批次摘要，定义来源插件查询自身发生时的筛选参数。 |
| packages/contracts/src/knowledge-capabilities.ts | 将原有 knowledge.jobs.plan 纳入共享契约。任务列表和单条读取支持 planId，返回真实计划修订、发生、触发和完成信息。 |
| packages/contracts/test/knowledge.test.ts | 更新契约发现数量，核对计划筛选及调用者不得在运行请求中指定触发、批次或成功时间。 |
| plugins/automations/src/engine/plan-service.ts | 第 887 行起，在资料库实例、来源插件、动作权限范围内先按计划、发生或操作引用过滤，再限制条数。最近完整批次按同计划发生序列查已确认效果，避开历史列表上限和时钟回拨的影响。 |
| plugins/notes/src/engine/knowledge/jobs.ts | 第 97、445、556 行核对发布证明、构造回执和恢复。第 588、596、643–675 行投影最近完整成功及计划筛选，列表先分页再按页复用快照。 |
| plugins/notes/test/knowledge-archive-schedule.engine.test.ts | 当前共 10 个参数展开后的场景。第 329 行分别模拟提交、无变化、失败落盘后丢回执，第 374 行模拟仅领取即中断，第 397 行检查局部消费。另核对双计划隔离、错误计划拒读、跨日同批次、空轮询不更新成功时间。移除上一票超出契约上限 20 的 limit=50。 |
| tests/e2e/knowledge/memory-maintenance.spec.ts | 3 个桌面流程核对计划修订、触发、归档时钟、本次及上次完整成功。按主树 zh-modern-web-guidance 完成 search、retrieve，使用语义时间元素的 datetime 核对原始时刻。 |

### 第 6 项 · 回执恢复

沿用 AutomationCheckpoints 和调度器原有 inspect / acknowledge。若内核已有回执，沿用其结果。若回执未落盘，按 operationRef 精确读取当前来源动作的发生，要求唯一匹配、目标属于知识阶段、已派发且状态为 running 或 unknown。手动引用不靠截取字符串猜发生号。以该发生 ID 读取 KnowledgeWriter 已核验的发布快照及领域结果。正常执行和恢复使用同一映射，保留 completed、no-change、failed、cancelled 的差别。恢复不调用模型、不重做操作、不补写知识发布。缺少业务证明时保留未确认状态，知识侧用 SOURCE_PENDING_RECONCILIATION 提示待核实。Wiki 构建沿用原检查点路径。

### 第 8 项 · 接口与时间语义

- knowledge.jobs.plan({stage:"consolidate"}) 返回内置计划的 planId、revision、intent、availability、nextAt、lastSuccessfulAt 等。nextAt 是下次检查时间。计划可用性复用自动化契约，受阻时可读 availability.reason。
- knowledge.jobs.list({stage:"consolidate",planId}) 只列该计划。knowledge.jobs.read({jobId:occurrenceId,planId}) 校验归属，错配返回 NOT_FOUND。任务带 planId、planRevision、occurrenceId、trigger、scheduledFor、actualAt、batchId、completedAt、lastSuccessfulAt。操作数取 maintenance.changes.length，请求数取 maintenance.usage.calls，重试信息取 maintenance.reason、attempt、retryAt。自动化效果可选 batch 仅含 id、completedAt、operations、modelCalls，不带正文、原句或模型回包。
- completedAt 只认本次成功结果、已完成工作及同一发布中的范围时钟。已核验且消费输入的无变化批次可以有完成时间。局部处理、等待、空轮询、失败和取消不能推进整范围成功时间。lastSuccessfulAt 按所属计划独立返回，跨修订保留。updatedAt 是任务状态更新时间。

## 阻碍与接续

1. 按派发约定未改 UI 检出。Lead 合入 U04/U11 后，在 plugins/notes/src/ui/KnowledgeJobs.tsx 第 48–71 行用内置 planId 筛选最新发生，显示等待原因、触发、下次检查、最近完整成功和重试信息。plugins/automations/src/ui/KnowledgeReceipt.tsx 第 60、66–91 行请传入并校验 planId、occurrenceId，区分本次成功和最近成功。当前第 60 行用 job.updatedAt，可能与归档时钟相差数毫秒。桌面用例已按 completedAt 断言。plugins/automations/test/motion-adoption.test.tsx 第 561 行的手写 Job 夹具须补齐上列新增必填字段，分别测试计划错配、局部提交和有完整消费的无变化回执。该夹具位于 UI 检出，当前 wiki 检出未包含这项 U11 改动。
2. 当前 W07 的 MaintenanceResult 以发生号存储，未直接保存批次键和完成时刻。本票用已验证清单内同一发布代次的工作记录与 clock.json 核对，两者不按时间近似匹配。已确认的摘要随效果保留。若丢回执后到对账前另一批已覆盖对应工作或时钟，原业务状态仍可从发生结果找回，但无法证明的批次或时间留空。建议 Lead 在 maintenance-work.ts 的 settle / writeResult 与 maintenance.ts 最终写入处，将 lease.work.key 和本次 archive.finish 实际写出的 completed 同事务放入结果，可用 maintenance.batchId 与 maintenance.completedAt。届时同步调整契约并以这些字段直接替换 jobs.ts 的同代次关联，避免依赖清单内部路径。本票未改上述受限文件。
3. 本票未运行任何运行时验证，未签收 W08。无附件，未编辑业务报告。未派发、合并、推送或清理。

## 未运行的验证

Lead 独占验证额度，未运行单测、E2E、类型检查、lint、安装、构建、打包及截图。建议 Lead 依项目资源门槛逐项串行执行，UI 相关命令在完成上述主线接入后执行。

~~~powershell
pnpm exec vitest run packages/contracts/test/knowledge.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-archive-schedule.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-maintenance.engine.test.ts
pnpm exec vitest run plugins/notes/test/domain-exposure.engine.test.ts
pnpm exec vitest run plugins/automations/test/plan-journal-recovery.test.ts
pnpm exec vitest run plugins/automations/test/motion-adoption.test.tsx -t '整理回执'
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'W08 暂停时从两个入口立即整理'
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'W08 自动归档达到双门槛后只发布一次'
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'W08 第二批预算不足时保留页面'
pnpm typecheck
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/08-automation.md)。
