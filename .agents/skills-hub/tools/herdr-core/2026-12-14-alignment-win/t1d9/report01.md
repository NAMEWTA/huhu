# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d9（Windows 本机默认 Core，HC_TERMINAL_ID 与 topic、manifest 当前 active 行一致）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\report01.md
- 业务验收报告 — 主树 D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\ 下的 06-extraction.md、07-consolidation.md、08-automation.md，由 Lead 更新
- 执行结果 — done（独立中档 Diff 审查交回，规格有阻断项，建议退回）

## 成果与运行指针

审查目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki。使用 git -c core.symlinks=false 的 merge-base、diff、show、grep 读取 429675fd3cbb01436078e01055377609d304f8d3...f7aa7883b9cfab15f441a2b727e968b01eb9972b。合并基点等于左端。仅取提交差异及右端调用链，不含工作区。按主树 huhu-development-gpt、dev-review、AGENTS.md 和上述 Change 的 spec.md、archive.md、tasks/06–08 顺序审查两轴。本回执交回静态发现，无运行附件。以下 K 为 plugins/notes/src/engine/knowledge，T 为 plugins/notes/test，行号均指右端。

### 规格轴 · 直接代码证据

1. **高 · W06 半行补齐后仍无法自动提取（S5、A1）。** 同代会话尾页先报 partial / incomplete-line，随后原游标返回 exact 且已无下一页。预期补齐并空闲 30 分钟后可处理。K/ingestion.ts:223,244–251,324 从旧配置继承 incompletePage，只置真，后续 exact 仍写 complete=false。375、393–405 与 K/jobs.ts:256–260 使轮询虽能读到新事件，自动提取仍拒绝。T/knowledge-ingestion.test.ts:132–159 已模拟补齐，只断言摄取位点。建议用 auto、retain 和完整权限扩展该例，重开后断言模型收到首尾事件各一次，未修复缺页仍阻断。

2. **高 · W06/07 换修订后未消费的同根材料丢失（A1、A3）。** 先提取未归档，再以同身份新修订登记，保留相同原生事件 ID、原句和范围。K/ingestion.ts:74–89,132–152 与 K/ingestion-store.ts:60–61 使根不变而 ref 带新修订。K/extraction.ts:32–42 以根和文本命中旧 complete 后直接跳过。K/archive.ts:97–106 又要求 ref 全等，旧结果既不入批也不形成待核验缺口。预期复核后保留一次有效贡献。建议重登记五个会话之一，对照更名前后待消费数、候选引用、请求数及消费键，另测已消费事件不重放。

3. **高 · W07/08 预算等待和重试未固定输入（A2–A5）。** 第一批六条已暂存，第七条等次日，此时同范围新增一个完整提取结果。K/archive.ts:110–141 每次从当前集合重判门槛。K/maintenance.ts:123–154 先按全部新 inputs 和当前行算键，再查租约，227–229,319–329 用该键找暂存。K/maintenance-work.ts:17–25,100–133 没有可先找回的冻结清单。新增输入换键后旧等待、尝试次数和暂存均未命中，旧页可再次发模型，新材料进入本批，344 又按新集合消费。预期优先续旧批，新材料留下一批。T/knowledge-maintenance.test.ts:84–110 直接复用手写 key，绕过选择器。建议真实计划跨 UTC 日重开并追加第八条，核对请求引用、次数、旧批唯一提交和第八条未消费。

4. **高 · W07 第 17 条以后的证据未核验就被消费（A1、A3）。** 多次提取同一候选可累积超过 16 个引用，见 K/memory.ts:395–409,420–423 和 packages/contracts/src/kinds/knowledge.ts:21。K/maintenance.ts:191–207 固定只读前 16 条，未按剩余引用续批。若新材料只在第 17 条，前 16 条已消费，则没有新证据进入 available。K/archive.ts:135–150、K/maintenance.ts:340–359 仍将全部 pending 与 reviewed 写入最终发布。预期未核验项保留待续。建议用 16 个旧引用加 1 个新引用手动整理，检查末项读取、模型载荷和消费文件，再用前 16 项失效、末项有效检查 215–218 是否误撤候选。

5. **高 · W07 人工导航冲突可以伴随成功消费（S2、A3–A4）。** 在有待消费材料且核心项应降级时手改 MEMORY.md。K/maintenance-policy.ts:139–149 检出物理版本不符仅记录 skipped 并继续。plugins/notes/src/engine/wiki/store.ts:498–516 对已有 override 的目录也直接返回空写集。K/maintenance.ts:334–359、K/archive.ts:142–151 仍提交消费及 completed，K/maintenance-work.ts:147–181 将 no-op 也写为 done。预期保全人工稿，导航未核对完成时不能结清整批。T/knowledge-maintenance.test.ts:214–229 仅检查 demote 函数保留字节。建议在 consolidate 中制造同样冲突，核对两份导航、受控修订和时钟，解决冲突后应能续同批。未发现这条跳过路径直接覆盖人工稿。

6. **高 · W08 业务已提交而自动化回执丢失时无法对账（A4–A5）。** K/maintenance-work.ts:188–201 将业务结果与写集同次发布。若此后在 packages/kernel/src/automation-checkpoints.ts:49–52 第二次写前退出，初始 receipt 仍为空。K/jobs.ts:491–504 的 inspect 仅查该检查点，内核 37–47 返回 unknown。plugins/automations/src/engine/plan-scheduler.ts:420–438 继续推迟，未从业务结果恢复。K/jobs.ts:527–546 却能按发生号显示已提交。预期两端找回同一结果。建议在此窗口注入退出，重开检查同一发生的最终状态、模型次数及消费记录。此处能证实对账缺口，不能据此断言重复写入。

7. **中 · W08 取消被记入失败预算（A4）。** 有效租约内取消模型请求，K/maintenance.ts:362–368 传 cancelled，K/maintenance-work.ts:151–177 仅日预算等待扣回次数，把取消也存成 retry 并给出 retryAt。相同输入连续取消三次后，退避到期再手动领取会在 73–84 直接得到 lease-exhausted。预期取消不作为瞬时失败反复重试，新手动发生仍可处理。建议在首个子批前连续取消三次，推进时钟后再次手动运行，核对尝试次数、发生号和零迟到写入。T/knowledge-maintenance.engine.test.ts:148–154 只取消一次 reflect。此发现指工作记录，不推断调度器重投原发生。

8. **中 · W08 两入口无法按计划完整核对结果（A4）。** 同时存在内置及自建整理计划时，K/jobs.ts:524–547,565–583 汇总历史却未在 job 返回所属 planId、触发方式、批次和上次完整成功时间，packages/contracts/src/knowledge-capabilities.ts:159–182 也无这些字段。plugins/notes/src/ui/KnowledgeJobs.tsx:67–71,91–102,121–137 取最新一条并链接内置计划，可能将自建发生和内置计划并列。K/jobs.ts:469–477 只向中心交固定摘要及粗粒度结果。建议两计划交错产生等待、成功和预算受阻，在两入口按 planId / occurrenceId 查触发、最近成功、操作计数及重试时间，避免把轮询当成功。

### 规范轴

在审查范围内未发现可直接认定的主树 AGENTS.md 硬性违规。K/jobs.ts:410–445,486–516 沿用自动化动作、计划、检查点和队列，内置初始暂停，默认 3600 秒，宽限 60 分钟。458–460 从发生取手动标志，210–214 整理独立返回。K/jobs.ts:181–194,377–402 将候选和窗口回执放入同一次提交。K/maintenance-work.ts:188–201 与 K/publication.ts:222–226,311–333 可见提交序号、代次与最终围栏。未见为这些阶段新增 Notes 计时器或旧格式兼容入口。以上是代码结构观察，不代表运行验收。

### 假设与待验

- K/ingestion.ts:136–138 将 nativeSessionId 作为 sessionId，branchId 为空。K/extraction.ts:25–35、K/archive.ts:32–40 按该身份及证据根计数。原生提供方若给同根分支不同 ID 且各含新发言，可能多计。需用真实提供方核实根血缘，不能仅凭字段名判定。
- K/maintenance.ts:174–175,225–269,319–325 的请求前检查不直接比较租约截止时间，advance 和 settle 会拒绝过期提交。长时间读证据后是否仍发起请求待测，未认定发生过过期写入。
- T/knowledge-ingestion.test.ts:601–680 直接调用 arm/select/finish，覆盖部分阈值与局部消费。T/knowledge-maintenance.engine.test.ts:98–146 覆盖手动整理、重复运行和替代。T/knowledge-jobs.engine.test.ts:23 起的差异将主要运行路径改为 extract，增加空整理。未见真实时钟全链路覆盖 A5 的新增调度套件。tests/e2e/knowledge/knowledge-plans.spec.ts:8、memory-maintenance.spec.ts:10 在本差异未改，evidence-ingestion.spec.ts:7 有修改。建议 Lead 联合 plan-journal-recovery.test.ts 补查双入口暂停运行、24 小时恰满且同范围五会话、休眠宽限与回拨、在途改计划或撤权、发布后索引失败重开。

## 阻碍与接续

只读审查无阻碍。按派发限制，未运行任何单测、E2E、类型检查、构建、安装、故障注入、真实调度或其他验证，未派发、修复、合并或推送。上述场景均为验证建议。未改工作树、清单及业务证据。

## Lead 验收
Lead 核对身份、基准、结论及引用，审查工作交回，W06–08 规格发现转入[成员复核](../../../../dev/changes/2026-12-12-markdown-wiki-memory/review.md)和三份同名验收报告，待处理。
