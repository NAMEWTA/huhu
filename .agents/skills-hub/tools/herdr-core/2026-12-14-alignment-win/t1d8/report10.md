# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task10.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task10.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report10.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\08-automation.md（留给 Lead 维护）
- 执行结果 — done（W08 第二批测试代码已交回，业务缺口待 Lead 处理，未运行用例、未验收）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8。已核对 topic.md、manifest.tsv 的 active 记录和 task10.md。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。派发基准及提交父节点均为 f7aa7883b9cfab15f441a2b727e968b01eb9972b。本票提交 071ea643832305f2b89ca905b87751f582b9ae9b。已使用指定 TEMP、TMP 和 NPM_CONFIG_CACHE。对以下路径执行 git -c core.symlinks=false diff --check、diff --cached --check 和提交前后两版本的 diff --check，均通过。提交后这些路径无未提交改动。未碰同检出其他人的摄取改动，未写 UI 检出或业务报告。

| 提交文件 | 预期核对内容 |
| --- | --- |
| plugins/notes/test/fixtures/archive-schedule.ts | 复用 knowledgeFixture、原生历史消费夹具、Vault、KnowledgeIngestion 和本地 HTTP 模型。两台机器共享原生会话名，重送首条事件。以模型实际收到的证据引用区分提取与整理，读取已发布快照的页面哈希、范围时钟、消费键及暂存项。 |
| plugins/notes/test/knowledge-archive-schedule.engine.test.ts | 6 个场景。真实 boot、计划服务、调度器和桌面能力调用。仅控制 Date、调度心跳和指定场景的时区或故障点。第 146 行暂停 48 小时、两入口手动运行和同意图重放。第 180 行 23:59 等待、24:00 恰好五根、跨范围、时区、回拨、自建计划与重开。第 221 行四根与重复摄取不够，第五根完成且无新事实时零整理请求，空轮询不推进。第 247 行分两组检查 6+1 跨 UTC 日续做。第 300 行在业务提交后、自动化回执落盘前抛错，再按同一发生核对。 |
| tests/e2e/knowledge/memory-maintenance.spec.ts | 3 个桌面流程。第 42 行经知识库和中心分别运行一次，核对人工锁定项、两份导航、预算、计划修订和下次排期。第 163 行在打开知识库前自动发布一次，随后核对等待回执。第 217 行核对日预算中断、未发布和可重试时间。 |

桌面入口按主树 zh-modern-web-guidance 的 search / retrieve 结果和 U04、U11 实现采用知识库视图标签、整理记录对话框、规则详情及确认立即运行。自动场景用 KnowledgeArchive.arm 建立此前已起算的临时范围，以 5 秒检查间隔观察连续时槽。首次启用与精确时间边界由引擎用例检查。夹具不预写成功、消费结果、发生或提取回执。首轮输出空候选与实际发布目录的断言分别核对。M7b 的锁定核心项首次整理需要生成目录和核心导航，故检查已提交及两份文件，第二次检查无变化。

## 阻碍与接续

以下为基准静态证据，未实测。与同主题 t1d9/report01.md 第 3、6、8 项相对应。测试保留规格要求，未用跳过或预期失败掩盖缺口。

1. 预算等待中有晚到提取时，原批次可能被重新计算。plugins/notes/src/engine/knowledge/archive.ts 第 110–141 行取当前输入，maintenance.ts 第 123–154、227–229、319–329 行以当前输入及记忆行算键，再按键找暂存。maintenance-work.ts 第 17–25 行的工作记录没有可恢复的原清单。先对比 late extraction false 和 true。后者在重开后完成第 8 条提取，仍应只补原第 7 条，旧六条不重发，第 8 条不被本批消费。建议持久化范围、冻结引用和版本，先恢复原批次并复核授权，再选新材料。
2. 提交后自动化回执丢失时，packages/kernel/src/automation-checkpoints.ts 第 37–52 行会保留空回执。plugins/notes/src/engine/knowledge/jobs.ts 第 491–504 行仅查该检查点，而第 524–546 行仍能投影已发布的业务结果。plugins/automations/src/engine/plan-scheduler.ts 第 420–438 行对 unknown 延后再查。建议持久关联 operationRef、发生和批次，核验同一次业务提交证明后恢复原回执。证据不足时保留待核实，禁止重发模型请求。第 300 行用例要求重开后同一发生、同一领域引用、一次模型调用。
3. 知识库无法独立按计划完整核账。jobs.ts 第 524–547、565–583 行和 packages/contracts/src/knowledge-capabilities.ts 第 159–182 行未投影所属计划、触发类型、上次完整成功时间。U04 的 plugins/notes/src/ui/KnowledgeJobs.tsx 第 48–71、117–135 行汇总最新一条并链接内置计划，等待原因缺少中文映射，未展示发生号及重试时间。U11 的 plugins/automations/src/ui/KnowledgeReceipt.tsx 第 39–61、91–101 行可显示当前发生的操作数和时间。建议按计划与发生关联两入口，区分等待、完成和可重试，保留上次完整成功时间。目前桌面测试通过实际能力读回计划和发生，再比对界面可见字段，不能据此签收 A4 全部展示要求。

本批不覆盖 A5 全部故障矩阵。三次瞬时失败、租约易主、处理中撤权或变更计划、词法重建失败及性能窗口等仍需联合 W07、W09 和自动化恢复验收。没有新增生产计时器或日志，无附件。

## 未运行的验证

Lead 独占验证额度。本终端未运行 Vitest、Playwright、类型检查、lint、构建、安装、打包或截图。下列命令供 Lead 满足主树资源门槛后逐项串行运行。桌面用例需在合入 U04、U11 及本票的验收版本执行。

~~~powershell
pnpm exec vitest run plugins/notes/test/knowledge-archive-schedule.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-maintenance.engine.test.ts
pnpm exec vitest run plugins/automations/test/plan-journal-recovery.test.ts
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'W08 暂停时从两个入口立即整理'
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'W08 自动归档达到双门槛后只发布一次'
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'W08 第二批预算不足时保留页面'
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/08-automation.md)。
