# A19 · 19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解 · 验证进展（未签收）

## 2026-12-30 14:32 · 暂停时的调度分支与知识库首败

`fe5f72646def5655f9adbec4e440b6ea6c9fa625` 的 22 文件差异与 `baee356006626117fbca933002e81aacd39973e3` 上的 q837a 受测内容一致。q835a 知识库 84 文件 941 过、0 败、2 跳过，4297.80 秒，JSON SHA-256 `e8d761e8841c71ab98827a116605d53751cd2b16d8ad9b4316efe33755ebaedc`。两项跳过均为 Windows 无法建立文件符号链接。该轮早于 Wiki 连续抢占修复。

q837-red 两项首败分别是每秒 Wiki 连续占位和在执行中插入的索引被后续 Wiki 抢占。q837a 优先保障首次启动窗口，再把下一次空闲机会留给同一登记下的原发生记录。定向 22/22，心跳 5/5，规则 3/3，日志恢复 22/22。两包类型、受影响文件格式与 lint、规模和清单检查通过。自动化 28 份 235/235，JSON SHA-256 `4e479cdad771ae9e0557d616918cb4f2913757a7ad0c6330f9b0251ed9259668`。知识库在完成 Wiki 文件后按要求停止。Git sync filters Wiki by export purpose 在 264742 ms 轮询未命中。不能沿用上一轮代签。复验须覆盖导出授权、待确认祖先和遗忘后新提交内容，另查连续定时合并替换。

### 调度与落盘的首败

Windows x64，D 盘独立桌面，验收检出 `wt-owner-ssh-26`。工作差异逐轮记录在 `2026-12-26-delivery-0948` 下同名 `.gate.jsonl`，包含基点、实际命令、受测文件 SHA-256、写入卷和输出摘要。执行 `node node_modules/vitest/vitest.mjs run <文件或插件测试目录> --maxWorkers=1`，定向时加 `-t`。下列轮次基于 `baee356006626117fbca933002e81aacd39973e3` 或其仅差文档的父提交，差异组不同，分别记账。

| 轮次 | 实际观察 | 修正或复验 |
| --- | --- | --- |
| q819a、q819b | 真实多文件发布首次 4 过 5 败，原样单跑仍 8 过 1 败，10,823 ms 超过整例 5 秒 | Windows 仅为多次落盘留足整例时间，保留提交、回滚和重开断言。q822a 发布 9 过、提取 1 过、引用创建 2 过 |
| q822-red | Wiki 超时后原命令仍在写入，索引已填 actualAt | 按注册信号计数真正执行中的 Promise，成功与拒绝均释放。原号检查不占这条队列，换代不继承旧计数 |
| q822a-automations | 28 份，219 过、3 败。已派发恢复 6,109 ms、断连 6,355 ms，CLI 12,264 ms 后另有清理 EPERM | 每例独占引擎，按关停、回收测试库顺序释放。跨重开断言留在处理器外，核对派发时状态，防止异常被当成回执丢失 |
| q822a-notes | 84 份，921 过、20 败、2 跳过。q815a 的三处已过。Wiki 15 过，混合资料集初次 51,459 ms、增量 17,406 ms。W08 在第一天领取时未见执行结果 | q830-watch 在 34,182 ms 看到调度信号已中止，原号 retry，SOURCE_PENDING_RECONCILIATION，无批次。另一输入 13,157 ms 得 blocked，次日 15,549 ms 得 committed。未认定为租约到期 |
| q830 | 检索、维护、遗忘和模型在原时限分别 7、10、4、1 过 | 原样复验保留撤权、换库和过期版本判定。其余 Windows 调整仅针对真实引擎与多次持久化的等待 |
| q834-red → q834a | 同一新增测试先 11 过 6 败。整理仍取 30 秒、损坏的状态或计划占位、同轮选择错误。修复后 17 过、原心跳 5 过。预算的两种第七项恢复均过，130,416 和 134,524 ms | 仅内置 notes 的 Wiki 与 knowledge-stage/consolidate 执行给 120 秒。其余执行、预检和查询保持 30 秒。显式值优先。模型预算和工作租约未改。校对状态列、计划正文与冻结输入后才能占位 |
| q834a-jobs | 模型已返回，knowledge.jobs.read 仍是 running，尚未读到 no-op | 仅调整 Windows 终态与回执轮询，取消、暂停、删除、插件停用时请求关闭的原时限与重开检查保留 |
| q835-red → q835a | 每秒整理会挤掉先到的手动索引。修复后 20 项时限与排队、5 项原心跳通过。自动化整组 28 份，231 过、2 败，Wiki 到期例 6,870 ms、多对象重开 12,369 ms 均超过 5 秒 | 同一事务按原领取顺序选择知识任务。整例时限复用 Windows 真实写入夹具，受测的截止、超时和重试判定不变 |

q822a 两份原始 JSON SHA-256 为 `a78aec679a84fea326ce6eab98c9449e34ec0d41468badf9cd63f8649f6d1a38` 和 `696893ee8b8f64e9866a7122498105ac2d21040df69d12743e8edbeb0c938011`。q835a 自动化为 `eac2d7ade68fb23d94b75854fbf5c5b14bdc527951303833d4b136770bd633ec`。此处所有测试均属开发复验。

## 2026-12-30 01:08 · 调度截止修复与知识库整组复验（938 过 / 3 败 / 2 跳过，未合入）

Windows x64 独立桌面，D 盘（SATA 机械盘），验收检出 `wt-owner-ssh-26` 基于 `178e2d92ab048bb509e7deffc2fc0567fcd325e4` 叠加 `fix/knowledge-publication-deadlines-20261229` 的 15 文件差异（4 自动化生产 + 2 自动化测试 + 9 知识库测试；`wt-owner-ssh-26` 上已 `oxfmt` 格式化并暂存，需同步回 `wt-knowledge-commit-29` 后提交）。

- **定向与自动化整组全绿**：
  - `q815a-deadline`：`plan-execution-deadline.test.ts` **7/7** 通过（120s Wiki / 30s knowledge / 4s override 独立截止、排队期可取消、同心跳窗口不被先到索引挤掉、损坏 Wiki 记录隔离）。
  - `q815a-slot`：原 5 项心跳测试 **5/5** 通过。
  - `q815a-mixed`：`knowledge-wiki.engine.test.ts` 混合资料集原失败用例 **1/1** 通过（223.30s；91 步准备→提交，17 文本完成 + PDF 保留缺口，增量 1 份/1 主题与重建均通过）。
  - `q815a-automations`（23:58:47 完成）：28/28 文件、**220 过 / 0 败 / 0 跳过**，JSON SHA-256 `04680bac9b6fb0235b3edf14fce017f5b6065b1d99f0bfad1ca0014466fec8ce`。
- **知识库整组复验 `q815a-notes`（01:08:26 完成，总耗时 4,176.12s ≈ 69.6 min）**：
  - 84/84 文件完整收集，**938 过 / 3 败 / 2 跳过**（首轮 19 败收敛至 3 败，`knowledge-wiki.engine.test.ts` **15/15 全绿**，耗时 1,113.92s），JSON SHA-256 `1413c493e6b615990c617235ad80ce96fed7731b8747155dc9b0457452718901`。2 跳过仍为 Windows 文件符号链接权限项（`knowledge-catalog` 与 `service`）。

| 剩余失败文件与行号 | 实际观察与耗时 | 顾问根因定位与修复建议 |
| --- | --- | --- |
| `plugins/notes/test/knowledge-ingestion.test.ts:563` | 整例 44,501 ms；`expect.poll(() => jobs.read(firstJob).state, { timeout: durableWait(3_000) }).toBe("committed")` 失败，**预期 `"committed"`，实收 `"running"`** | **澄清原会话误判**：并非后半段撤权逻辑失败，而是前半段 `firstJob` 收到 `respond(requests[0]!)` 后持久化提交超过 12s；收到 `"running"` 而非 `"retry"` 证实未触调度器 30s 截止。建议将此用例中 `expect.poll` 轮询窗口改为 `durableWait(3_000, 30_000)`（不改非 Windows 3s 与任何业务断言），并顺带复查 `notes.knowledge.run` 在慢盘下的 30s 调度截止余量 |
| `plugins/notes/test/knowledge-publication.test.ts:185` | `reconciles missed changes and retained work after re-open without admitting unexpected bytes` 耗时 **5,014 ms**，触发 Vitest 默认 5 秒上限 | 同文件前 7 个用例均已有 Windows 20s 限时，仅漏配第 8 个（第 9 个相邻用例已达 4,799 ms，同样逼近 5s）。建议第 8、9 用例同补 `durableWait(5_000)` |
| `plugins/notes/test/reference-create.engine.test.ts:36` | `B11 真实缺失且普通父目录可写...` 耗时 **5,041 ms**，触发 Vitest 默认 5 秒上限 | 用例内执行完整 `boot({ create: true })`（含 11 个随包技能安装，D 盘机械盘实测 3–6s）；相邻第 2 用例亦达 4,333 ms。建议两例均补 `durableWait(5_000)` |

- **调度改动审查提醒（`plan-scheduler-selection.ts`）**：① Wiki 进入 `dispatched` 后若超时转 `unknown` 仍在后台占用 `jobs.ts` 队列时，`active` 映射该槽为 `null`，后续心跳在 `reconcile` 期间不会置 `waitForWiki = true`，须留意并发排队的 30s 计时边界；② 将 C 盘 SSD 清理出 ≥ 25 GiB 空间迁回测试临时目录可从根本上消除机械盘 70 分钟级单测耗时与 5s 抖动。

## 2026-12-29 23:46 · 评论交付与计划互斥复验

Windows x64 独立桌面，D 盘。分支 `fix/tasks-http-fixture-20261229`，叶提交 `b326981a5377ba4fc305311d374f5df2a9589485`，双亲合并 `761cc9851da1bba24b55e56a714a29d368310f9c`。验收检出以 `71244fa9f3b7147cf2fc5f6f1b0aa830ba28b1d6` 加该提交 6 份测试文件差异进行复验，与合并树逐文件核对一致。未改变用户请求、调度或评论的业务时限。

- `q806-ack-old` 在原版 `d4b597fe1` 单跑“包验收先阻止接收”通过，7,301 ms。整组首败保留。原实现 ACK 能证明收件，结果评论在后续投递成功后才可观察。复验按 taskId、runId、receiptId 等待 delivered，再检查原评论正文、标识和条数。两次 ACK 与重放仍逐一断言。
- 重叠策略的闸门在退出时释放。清理在引擎关闭后等待所有测试库删除，失败向外报告。仅 Windows 的真实启动和多次持久化用例使用分组等待时限。
- `q807a-ack` 筛中 1/1，`q807a-overlap` 筛中 skip 与 coalesce 各 1/1。每次单文件运行 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1 -t <用例>`。格式、lint、tasks 与 automations TypeScript 均通过。合并前另在暂存合并树复查 `q814-ack, q814-overlap, q814-size, q814-f11`。
- `q807a-automations`、`q807a-tasks` 按首轮同命令逐插件串行。自动化 27/27 文件、213 过、0 败、0 跳过，234.22 秒。任务 35/35 文件、704 过、0 败、2 跳过，868.06 秒。HTTP 组 73 项中执行 72，未见原先的清理 EPERM。TW6 需要 POSIX 的 getuid，本机未验。F11 在默认组跳过。JSON SHA-256 分别为 `8018b5fa1cbaa1d2ff2d0bd837d06ed84a4e2698ffabff0b1b5cae0295e66db0`、`99ce07b2e7d364c34c4e4f5b8e0ff16771ac7199beee247cf8037e45defd7da2`。
- 合并树另开 HUHU_F11_BENCH=1 与 HUHU_F11_ASSERT_ACTIVITY=1，单独运行 `plugins/tasks/test/activity-reconciliation.test.ts`。1 过、0 败、0 跳过。0 / 1,000 / 10,000 条已终结记录，均保留 2 条活动记录，重启预热后每档实测 5 次，15 次回读正确，读取次数 p95 均为 8，HTTP 响应 p95 分别为 57.26 / 34.27 / 414.31 ms。万条档五次读取数为 8、0、0、0、0。仅确认该样本满足每次少于 25 次读取的断言，不据此认定响应提速。样本 SHA-256 `52edb17e79defeef999dee7de567356ffa134db3649eec77cbe31217781f522f`。

待复验知识库首轮失败、Wiki 执行和抢占时限。后续生产调度改动须再验自动化。

## 2026-12-29 23:19 · 知识库插件完整首轮

Windows x64 独立桌面，D 盘，干净检出 `d4b597fe1be89d48b18c242bd8a845d038b07856`。`q799a-notes` 执行 `node node_modules/vitest/vitest.mjs run plugins/notes/test/ --maxWorkers=1 --reporter=default --reporter=json --outputFile.json=<D 盘报告>`，登记与收集均为 84 个文件，922 过、19 败、2 跳过，3,891.95 秒。JSON SHA-256 `081f7c31a55e54937c6aaf94af779819bb3913094827f9f577469c1a89df5609`。catalog 替换文件链接与 service 移动相对链接因 Windows 文件符号链接权限跳过。

| 文件 | 失败 | 首个观察与复验对象 |
| --- | ---: | --- |
| knowledge-wiki.engine | 1 | 混合来源在 1048 行等待第二轮发布。原 occurrenceId 已匹配，提取 5、复用 12、跳过 1，收到 cancelled，额外缺口为构建已取消。原断言要求 partial 且只有 PDF 缺口 |
| knowledge-ingestion | 6 | 3 种会话历史续读、选中文本与附件、跨重启自动扫入、原生工具回执。整例上限分别为 20、20、60、5 秒 |
| knowledge-recall.engine | 4 | 原始召回、主体绑定、分页、移除核心条目。20 或 30 秒触顶 |
| domain-exposure.engine | 2 | 档案重命名及外部草稿路径复用，整例 5 秒 |
| knowledge-publication | 4 | 在准备、正文、治理和发布指针后中断，恢复与同意图重试各触发 5 秒上限 |
| knowledge-source-passages.engine、document-events.engine | 2 | 撤回引用权限及 Markdown 外改通知，各触发 5 秒上限 |

18 个整例超时与 1 个内容断言分列。结束后有 3 个临时导入目录只留下 `.huhu/operations/` 下的 needs_attention 记录，不能把测试钩子清理当作所有写入已结束。优先把目录生命周期交还各自的异步用例，保留独立重开、落盘和回滚。Wiki 默认模型预算 36 秒，最高 50 秒。外层调度器原本为执行单独设置 30 秒信号。原始回执没有 signal.reason，尚需受控时限与整例复验，不能从总耗时推定具体取消阶段。

## 2026-12-29 22:34 · 自动化插件首败

Windows x64 独立桌面，干净检出 `d4b597fe1be89d48b18c242bd8a845d038b07856`。`q799a-automations` 采用任务插件同样的串行命令，目标 `plugins/automations/test/`。27 个登记文件全部收集。212 过、1 败、0 跳过，242.88 秒。JSON SHA-256 `5aeae354705a184c2d0b98c0b72d90c7f053e6248d0e022df30c16738a594c3c`。

`plan-journal-recovery.test.ts` 的 coalesce 重叠计划在第 5,036 ms 触发整例 5 秒上限。保留另一个计划可推进、单个计划仅一名发送者及两种策略的跳过与完成次数断言。需验证忙碌期间释放闸门和最后一轮执行回读，再核对整个插件。

## 2026-12-29 22:13 · 三插件整组首败

Windows x64，独立桌面，D 盘。产品 `d4b597fe1be89d48b18c242bd8a845d038b07856`，干净检出，`q799a-tasks`。依次在同一提交用 `node node_modules/vitest/vitest.mjs run plugins/tasks/test/ --maxWorkers=1 --reporter=default --reporter=json --outputFile.json=<D 盘报告>` 执行。35 个登记文件与收集清单一致。658 过、46 败、2 跳过，850.34 秒。JSON SHA-256 `e16e1cf84203884a5d1c29e36cc21bcd29266ca97c8452932a4621a8ed064465`。

| 文件 | 失败数 | 原始观察 |
| --- | ---: | --- |
| persistence-http | 34 | 33 个整例超时。包验收重放的两次 ACK 已过，最终 result 评论期望 1 条，实际 0 条 |
| service | 1 | 复制分类子树超时 |
| automation-task-chain | 10 | 真引擎计划与任务联动超时 |
| task-folder-copy | 1 | 分类复制超时 |

45 个整例触发 5 秒上限。清理另有 10 条 EPERM 与一次钩子超时，未重复计算为额外用例。TW6 需要 `process.getuid`，活动对账基准需要 `HUHU_F11_BENCH=1`，本轮均未运行。恢复时单跑原先的包验收用例，分辨事件受理和评论持久化，核对原回执、重放与最终条数，再复核原组和另外两插件。保留失败记录，不用重试覆盖首败。

## 2026-12-29 · 原票文件逐一回读

`f4df5553628bcf6ec91b778789021e397c26811a`，Windows x64 独立桌面。`q773-prior` 使用 A23 的脚本和 Git 对象，与 `81ed9dc1d` 逐路径比较 LF。三插件原有超过 950 行的 11 份均已低于 950 行。原票另列的 `PlanDirectory.tsx` 为 885 → 468 行，未混入原 11 份。三插件完整测试和职责验收另核。

| 文件 | 原版 LF | 当前 LF |
| --- | ---: | ---: |
| `plugins/automations/src/engine/plan-service.ts` | 1033 | 943 |
| `plugins/notes/src/engine/knowledge/recall.ts` | 1115 | 814 |
| `plugins/notes/src/ui/KnowledgeMemory.tsx` | 1389 | 796 |
| `plugins/notes/src/ui/NotesModule.tsx` | 1317 | 828 |
| `plugins/notes/src/ui/documents/DocumentSession.ts` | 1370 | 809 |
| `plugins/notes/src/ui/notes.css` | 2083 | 222 |
| `plugins/tasks/src/engine/dispatch.ts` | 1649 | 823 |
| `plugins/tasks/src/engine/index.ts` | 1445 | 835 |
| `plugins/tasks/src/ui/TaskEditor.tsx` | 1200 | 912 |
| `plugins/tasks/src/ui/TasksModule.tsx` | 1268 | 912 |
| `plugins/tasks/src/ui/tasks.css` | 1271 | 20 |

## 2026-12-29 · 知识目录同实例的 14 个用例

`034ae36e3`。保留测试名称、实际写入与原有 121 条 expect 调用，增加扫描前状态检查。用例独享资料库，在第一个并发请求失败时也等其余原请求结束后才回收。清理期间编辑其他记忆的用例直接等待真实提交与扫描，测试中止时解除等待。11 个实际多文件发布场景复用 `durableWait(5_000)`，本机 Windows 为 20 秒，其他系统保持 5 秒。原有三个非该类用例保留默认上限。对比 `knowledge-maintenance.test.ts` 与 `knowledge-publication.test.ts`。生产事务、超时、轮询和刷盘策略未改。

Windows x64 独立桌面 D 盘，`1c53de833` 加单一测试文件差异。所有整文件均为 `node node_modules/vitest/vitest.mjs run plugins/notes/test/knowledge-catalog.test.ts --maxWorkers=1`。

- `q691-catalog` 4 过、9 失败、1 跳过。8 个超过 20 秒，碰撞与 Wiki 资料库遍历超过原 5 秒。独立审查要求处理并发首拒后的资源释放，补等待后未再延长时间。
- `q693-sync` 只选 `a pending forget`，1 过、13 未选。诊断探针记录 180 次真实同步写入，用于操作日志的 152 次刷盘合计 9916 ms，其余 28 次合计 2819 ms。时长只到最后一次观测，不能外推到整个文件。
- `q694-catalog` 去掉探针，13 过、0 失败、1 跳过，文件内 145.10 秒。Windows 文件符号链接创建权限不足，保留替换链接断言待实际验证。最慢的来源身份与改名 19274 ms，四个并发场景按顺序 11989、15468、5819、17090 ms。改动文件格式、lint 与 `plugins/notes/tsconfig.json` 通过。日志 SHA-256 `00829ff8e32b210f5428591b33eed5eb06129b9e48e18a7c1fc7d68b9fecac0b`。

此结果保留机械盘耗时波动和首次失败，不据此宣称提速或全部插件套件通过。

## 2026-12-29 · 目录持久化与等待上限的独立诊断

Windows x64 D 盘独立桌面，`f62322e67`，`node node_modules/vitest/vitest.mjs run plugins/notes/test/knowledge-catalog.test.ts --maxWorkers=1`。原 5 秒首败继续保留。

| 运行 | 实际范围 | 结果 | 日志 SHA-256 |
| --- | --- | --- | --- |
| q677-catalog | 干净检出，原 14 项 | 3 过、11 超时 | `9137d5401341b8032a9e44c51ab0224bc626973d65c34a90ec286c7d03775528` |
| q678-catalog | 单文件实验，分组准备真实资料库，复制后重开 | 11 过、10 超时、1 断言失败、2 跳过，另有一个准备钩子超时 | `a06ce1064198dd279d7b749791b9ba59d3a6615009eb6d322a9b3f77c1395809` |
| q679-queued | 恢复记忆处理器并断言扫描前身份，筛选 a queued save | 1 过、23 未选 | `07f0b196da38217d4b90d28c469f77573274cbb27188f85bf96f7281d937f7de` |
| q680-catalog | 同实验，直接观察清理提交，筛选并发的四项 | 排队保存通过，顺序发布、反向遗忘、后台清理 5196 / 6614 / 6011 ms 均超时，20 未选 | `e92feb0664f58ae1eff5c5429d6c7f97654add92fbc33457083d4390e5c524c7` |

复制重开方案未采用。独立复核定位一处副本没有重新注册 `KnowledgeMemory` 处理器，使保存报错却未隔离重复记录。进一步复测表明，去掉前置数据准备仍不能让三组真实并发操作稳定落在五秒内。保留原案相同服务实例、提交顺序、落盘和全部断言。此前 p627 探针只覆盖一项执行中途。

升级诊断确认 5 秒是 Vitest 默认执行限时。仓库已有 `plugins/notes/test/fixtures/durable-wait.ts`（`af971b78c`），维护与摄取测试用 `durableWait(5_000)` 等待 Windows 真实多文件事务。其余平台仍为 5 秒。不改全局、产品轮询、回收站 20 秒上限、事务刷盘和 E1–E3 指标。按同类用例单列 Windows 的结果，不能由等待上限推导性能。

## 2026-12-29 · 回收站提前结束和目录持久化计时

在 `9d63106c4` 加 `3e07b52a2` 的测试差异。独立审查发现删除若在宿主接手前返回，单等宿主信号会丢失错误。现同时观察删除结果和进入宿主的信号，先返回就报告原回执。退出时放行并等待原删除，再关闭引擎。保留回收站内阻塞、同时遗忘、恢复后拒绝读取被遗忘内容、无关文件仍可读等断言。

Windows x64，主检出、D 盘独立桌面，本地 Vitest `run plugins/notes/test/knowledge-forget.engine.test.ts --maxWorkers=1`。`u627-trash` 加 `-t "system trash preserves"`，1 过、3 未选，18985 ms。`u628-forget` 完整 4 过、0 败、0 跳，回收站用例 19964 ms，原时限 20000 ms。日志 SHA-256 `a9dc634329dfd25ce122a06335782428368a03b8bf6c444d3ee66a4f8b8d1217`。`u628-notes` 的单文件 oxfmt、oxlint 和 Notes 项目 tsc 均通过。同期主检出另有其他会话的引擎和插件改动，本轮仅核对目标文件，须在干净产品头再验，不能归因旧超时或宣称稳定。

`p622-identity` 与 `p627-identity`，干净检出 `f1bb10b0f` 在 D 盘按原 5 秒时限复测 `knowledge-catalog.test.ts -t "uses Notes identity"`，各 1 超时、13 未选。前次退出钩子未取得计时，后次以测试进程临时探针逐次记录真实同步调用，最后一项观察时已过 5135 ms，56 次日志 fsync 合计 3236 ms，另 11 次合计 858 ms。诊断本身有额外写入，不能代替无探针复验。

## 2026-12-29 · 目录整文件复验

`f1bb10b0f` 干净 Windows 验收树，独立桌面 D 盘。`p614-catalog` 按原 5000 ms 时限，单 worker 完整运行 `plugins/notes/test/knowledge-catalog.test.ts`，14 项中 3 过、11 超时、0 跳过。新增回执与列表校验通过。超时涉及来源身份和覆盖、精确修订、遗忘与发布、并发保存、隔离、符号链接及缺失文件。不能判为只有环境原因，也不能由无断言报错推导内容正确。等有足够余量的 SSD 写入卷可用后，复核同一文件及遗忘引擎文件，保留首败对照。输出 SHA-256 `f59c7427e52ec4e071719ab1cfa729f0ea4efbe21358ab12a92ff05e0d0f422f`。

## 2026-12-29 · 回收站组合诊断

`f1bb10b0f` 的干净 Windows 验收树，在独立桌面用 `vitest run plugins/notes/test/knowledge-forget.engine.test.ts -t "system trash preserves" --maxWorkers=1`。`p611-trash` 单跑超时，0 过、1 败、3 未选。`p612-trash` 保持原 20 秒上限，仍为 0 过、1 败、3 未选。第二次在进程外约每 100 ms 检查合成库几个固定名字是否存在，不读取文件内容。

从测试临时目录创建计算，首次观测到指南文件 2.375 秒，知识库状态目录 4.645 秒，模拟回收站有第一个条目 10.740 秒。最后一项观测时无关文件仍在库内，未采到该文件进入回收站或还原副本出现。采样可能错过短暂状态，不能判定调用卡死或证实恢复保护。须继续核查并发删除回执、遗忘提交、恢复后被遗忘内容不可读及无关文件仍可读。不能放宽超时或用空目录清理成功抵扣。

## 2026-12-29 · 遗忘回执与重试说明

实现 `f1bb10b0f`。复用 `memory.cleanup.read` 已公开的定义。遗忘回执仍含清理编号、删除代数和分项结果。原件、备份、远端副本、清理目标与读取权限分别处理。说明可省略，提供时必须非空，写入端只生成非空说明或清除字段。对给定空说明的无效记录按契约拒绝。文件行数核对见 [A23](23-repo-gates-ts-coverage-and-ci-sharding.md)。

Windows 独立桌面，D 盘。`bc18ff470` 加下列差异。按 `pnpm exec vitest run plugins/notes/test/<文件> --maxWorkers=1` 的本地 Vitest 入口执行，未调整超时。

| 批次 | 输入 | 通过 | 失败 | 未选 |
| --- | --- | ---: | ---: | ---: |
| u608-forget | 仅增加断言，`knowledge-forget.engine.test.ts` | 1 | 3 | 0 |
| u610-summary | 复用契约，`knowledge-catalog.test.ts` 选“遗忘回执按公开契约” | 1 | 0 | 13 |
| u610-forget | 复用契约，`knowledge-forget.engine.test.ts` | 3 | 1 | 0 |

`u608-forget` 还原包后遗忘、回收站并发删除、技能与共享索引分别超过原 120、20、60 秒。`u610-summary` 使用合成快照和真实文件字节，读取和列表均无内部目标字段，空说明报错位置为第一项 `reason`。`u610-forget` 核对失败原因、重试后去除旧原因、外部副本提示保留、重启后草稿保护与无关技能未误删。回收站组合仍超时 20020 ms。两轮环境负载不同，不能据此宣称优化生效。

## 2026-12-29 · 记忆还原和任务编辑器

`5183edb57`，Windows 独立桌面，先完成 `pnpm build`、`pnpm check:ok-css`、独立 Web 构建，然后以 `pnpm e2e` 指定文件与用例，单 worker、无重试。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w547-audit | 2 | 0 | 0 | `9070544c4555e95442b7320cb302d25cd3d37c6c798f8bfc3e6988f4b49d8ee0` |
| w547-memory | 3 | 0 | 0 | `ae7e316a69cc6fe9be2ec0665e5776eccb38d285a3179df10ca3aff17fb2a9ca` |

删除前验证返回文档，遗忘后检查重建、两个读入口及已阻止状态。M8 另确认无关笔记原文可读，M11 从记忆详情打开原件检查只读属性、遗忘后 Wiki 不可读及分享包不再含标记。Windows 只替代系统移入回收站，实际 XDG 留到 Linux。任务编辑器未替换受理请求。单个提供方检查最长可达 5 秒，截图改为等待完成，最长 15 秒，保留选目录前后禁用和启用、选项及可视范围检查。

## 2026-12-29 · 遗忘与其他原件交错的反例

Windows 单文件 Vitest，`--maxWorkers=1`。`5969fa80f` 加 `94a10b46e` 的反序用例 `u543-red` 失败，先遗忘再扫描时，另一条合法编辑被隔离。`c08600fc1` 把扫描开始也放入已有队列。`u544-catalog` 10 过、1 跳，`u544-forget` 4 过。`u543-anchor` 2/2、`u543-owner` 1/1，另见 `w544-embed` 真实重开。

独立复审指出已入队扫描前保存使用旧状态、后台清理发布回执两种情况。`u545-red` 在 `c08600fc1` 加 `32f4e4747` 的测试，两例均失败，另 11 未选。第一例重复身份仍写入新正文，第二例清理回执抢先发布使无关原件被隔离。`u546-catalog` 在 `32f4e4747` 加 documents.ts、forget.ts 差异，12 过、1 跳。原件拒写并逐字不变，另一项编辑可读。`u546-forget` 4/4。同组 `u546-wiki` 15/15，共 31 过，1 项因本机无文件符号链接权限跳过。差异收于 `4c4699246`。

## 2026-12-29 · 受管记忆移入回收站后立即遗忘

`final488-e2e` 第 644 项收到 `VERSION_CONFLICT`。`u540-red` 在 `72697337e` 加 `eac3607c3` 的 `knowledge-catalog.test.ts`，定向一例失败，另 9 项未选。删除时受管文件撤回不改变文档修订，却写入一份新目录。撤回与遗忘同时起步，遗忘使用了已失效的全局提交序号，实见 `KnowledgeWriter.commitQueued` 第 290 行拒绝。

`cb967e201` 把受管记忆的修改与撤回接入已有记忆写队列，保留原编辑的快照、来源、权限及修订检查，不在冲突后重发。`u541-catalog` Windows 单文件 9 过，1 项因符号链接权限跳过，反例核对两次顺序提交、一个遗忘代次和还原后拒读。`u541-forget` 4/4，含错误修订、无关回收项、归档恢复和清理重启。两份均 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`。`memory.ts` 920 LF。实际界面将另外核对删除回执、目录重建与两种拒读。

## 2026-12-29 · 完成页和依赖轨道

Windows 独立桌面 `c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，`final488-e2e` 完整 `pnpm e2e --forbid-only --workers=1` 第 1048 和 1074 项均通过。450 个日期分组三种密度下检查真实滚动、折叠、键盘移动、详情还焦和逻辑多选。千条依赖轨道检查窗口化、折行节点对齐、读屏和批选。另见总编排对第 1018 项阅读表关签失败的记录。

## 2026-12-28 · 两库派遣和文件链接的环境边界

`a1a000255`。Windows 主检出 `b1c376ea1` 加本次测试增量。`node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1` 串行。知识目录与移动路径共用实际临时文件链接探测，删除按平台无条件跳过知识目录用例的判断。探测成功后的替换和断言失败不跳过。派遣反例在两份资料库分别产生未知任务，逐库读回实际活动占用。Windows 无私有 Unix 套接字，设备限额和占用均为空。没有以此代替 POSIX 正向共享名额。

| 批次 | 通过 | 失败 | 跳过或未选 |
| --- | ---: | ---: | --- |
| u463-catalog · plugins/notes/test/knowledge-catalog.test.ts | 8 | 0 | 1 文件链接 |
| u463-service · plugins/notes/test/service.test.ts | 49 | 0 | 1 文件链接 |
| u463-tw6 · plugins/tasks/test/persistence-http.test.ts -t TW6 | 2 | 0 | 1 项 POSIX 共享，70 项名称未选 |

保留两项文件链接和一项跨库正例未验，须在有文件链接权限及 POSIX 身份、私有套接字的最终平台回读。全组结果仍归属上一次实际测试的版本。

## 2026-12-28 · 三插件与任务活动基准

Windows x64，Node 24.21.0，独立桌面，电源未知、共享负载。D 盘临时目录的 plnotes-446 在 `878dec91a` 首文件尚未产出结果时人为中止，退出码 15。没有完整计数，未算作通过或用例超时。后续 `1d35ca794` 仅改报告和测试，改用 C 盘逐项隔离临时目录。核对干净检出的首尾提交和日志摘要。

依次运行 `pnpm exec vitest run plugins/<插件>/ --maxWorkers=1 --no-file-parallelism`。另设 HUHU_F11_BENCH=1 和 HUHU_F11_ASSERT_ACTIVITY=1，运行 `pnpm exec vitest run plugins/tasks/test/activity-reconciliation.test.ts --maxWorkers=1`。

| 批次 | 文件 | 通过 | 断言失败 | 超时 | 跳过 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| plnotes-448 | 84 | 892 | 0 | 0 | 2 | 0 |
| pltasks-448 | 35 | 701 | 0 | 0 | 2 | 0 |
| plautomations-448 | 26 | 205 | 0 | 0 | 0 | 0 |
| pl448-f11 | 1 | 1 | 0 | 0 | 0 | 0 |

常规三组合计 1798 过、4 跳过。任务组默认关闭的 F11 单独启用后通过。另三项仍未验。知识目录的同字节文件换链接在 Windows 显式跳过，移动时相对链接换指向需要可创建文件符号链接，任务跨 Vault 名额 TW6 需要 POSIX 用户身份。保留这些平台条件，待最后主线的可用宿主复核。三组标准错误均有 React `act` 警告，未报告未处理异常。

活动任务固定 2 个。每档 5 个样本逐一核对返回和读取次数上限，p95 取最大值。测的是任务检查与 HTTP 请求，样本 RSS 只含被测进程。

| 已关闭 | 活跃 | 样本 | 读取 p95 | 响应 p95 ms | 样本内最大 RSS 字节 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 2 | 5 | 8 | 47.08 | 517009408 |
| 1000 | 2 | 5 | 8 | 29.60 | 520425472 |
| 10000 | 2 | 5 | 8 | 21.70 | 559312896 |

按 `git show` 逐一计 LF。前 11 项为原票超限入口，末项为同票额外拆分的目录页。仅核对这 12 个文件，不替代 A23 全仓行数校验。

| 文件 | LF |
| --- | ---: |
| `plugins/automations/src/engine/plan-service.ts` | 946 |
| `plugins/notes/src/engine/knowledge/recall.ts` | 814 |
| `plugins/notes/src/ui/KnowledgeMemory.tsx` | 796 |
| `plugins/notes/src/ui/NotesModule.tsx` | 828 |
| `plugins/notes/src/ui/documents/DocumentSession.ts` | 809 |
| `plugins/notes/src/ui/notes.css` | 222 |
| `plugins/tasks/src/engine/dispatch.ts` | 823 |
| `plugins/tasks/src/engine/index.ts` | 835 |
| `plugins/tasks/src/ui/TaskEditor.tsx` | 912 |
| `plugins/tasks/src/ui/TasksModule.tsx` | 912 |
| `plugins/tasks/src/ui/tasks.css` | 20 |
| `plugins/automations/src/ui/PlanDirectory.tsx` | 468 |

本机 `temp/skills-hub/dev/2026-12-26-delivery-0948` 各批 `.log` 的 SHA-256 如下。标准错误和起止记录分别同名 `.err` 和 `.gate.jsonl`。

- plnotes-446 `ee8f9899fcf98ee33d1d5d03e3de1f1b3d650069fbbd154fb734834a7820bbfa`
- plnotes-448 `2fcf8c2371ac6671d2bce9d234538d26aa8319cf6c570594cf73e98aa283f3f1`
- pltasks-448 `fea69be761f09d491e0f2c31e25e7e6dcd029c948ed5b01a9acd2d7e0506d3f2`
- plautomations-448 `6dbf9b6c41e7f309336e7460a6ab3993e30be23afc7e49bc49f09ed30dd87749`
- pl448-f11 `af7b56cff15efc06fda0177ff25e76c81d02904f6bcd46f4a5404468da13f8d0`

## 2026-12-28 · 首份正文、延迟字数与跨会话模式

`878dec91a` 在布局提交后记录已初始化的会话。普通文档不再为了标记已加载而同步重绘。统计移入状态栏，未计算时不报字数，保留空文档的实际 0 字 1 行。大文档首帧仍用源码，编辑中变长不会重设模式。`607cfede9` 把窄窗真实工具栏的触控选择和正文回读加入 A16 场景。

Windows x64 独立桌面，主检出 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`。主测试在 `plugins/notes/test/note-document-write-readiness.test.tsx`，无超时。各轮单列。

| 基点加增量 | 批次 | 通过 / 失败 | 发现 |
| --- | --- | ---: | --- |
| 4d18fef49 | u443-paint-red | 37 / 1 | 普通文档首次载入的模拟编辑面被调用 3 次 |
| 同上 | u443-ready | 38 / 0 | 初次渲染和延迟更新分开，模拟编辑面调用 1 次 |
| 同上 | u445-initial-red | 38 / 1 | 非空正文首帧误报 0 字 1 行 |
| 同上 | u445-ready | 39 / 1 | 首帧已修，严格模式把前一文档延迟提交当成下一文档第一帧 |
| d912d701b | u446-commits | 0 / 1 | 仅运行诊断，39 未选。该次提交的所属会话、路径都仍是上一文档 |
| 同上 | u446-ready | 40 / 0 | 逐次断言归属与路径一致，再核对大、小、大三个会话各自首个提交的正文长度、模式及实际终态 |

u443-menu 的 note-editor-menu-render 8/8，u443-intent 的 notes-editor-intent 28/28。u445 的笔记包、根测试类型和 u446 的格式、lint、根测试类型通过。模拟编辑面调用次数只用于定位重复渲染，真实交互按 A18 计时。

干净检出 `878dec91a`，`pnpm build`、Web 构建、行数、`pnpm check:ok-css` 通过。`pnpm e2e <文件> --workers=1`。w446-narrow 覆盖窄窗键盘和触控，w446-direct 覆盖直达和索引，w446-session 选 session-flush 的 B09、手动保存回执在途和两次手动保存重叠，w446-cm 覆盖样式首用、原始 MDX 和源码模式。无重试或跳过。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w446-narrow | 1 | 0 | 0 | `f41d5b0d21175c074fd259e3dfcd04ce4b3ac9647fec12366fa8c1514f1be647` |
| w446-direct | 2 | 0 | 0 | `66ceae239d0b9db842eefc4324dd0785483bb5f8fdf09175330f67ccf0146e38` |
| w446-session | 5 | 0 | 0 | `991af32f62e0f7a6b50c6f8d7bf357b38fda6f3619c369f7da7b15262e09ac0f` |
| w446-cm | 8 | 0 | 0 | `2550cb97310bb11737e3b606914319806acebdb6f8a3fcd238b425b5bd47a70b` |

## 2026-12-28 · 直达时保留最后一次明确操作与附件标签

`0900efb90`、`14bc0a652`。只在笔记模块等待列表时处理点击、聚焦和关闭当前标签，按提交后的实际活动标签记地址。点击 Wiki、记忆或列表立即取消旧直达，仍由浏览器处理后续后退。恢复资料库、裁剪、隐藏和切换身份不代替用户选择。只在两个查询均启用并且没有失败或复取时使用列表裁剪。保留原来的正文和附件鉴权。

Windows x64 独立桌面，主检出增量，`node node_modules/vitest/vitest.mjs run <单文件> --maxWorkers=1`，无跳过或超时。以下均按当时的测试集实计，不累加复跑次数。

| 基点与批次 | 通过 | 失败 | 结论 |
| --- | ---: | ---: | --- |
| 1b6138f57 · u437-intent-red | 15 | 5 | 连续改选或关闭、后台列表失败和二级视图冷加载被旧地址覆盖 |
| 同基点 · u437-intent | 20 | 0 | 等待期间记录变化。独立审查发现自动状态变化也可能写地址 |
| 同基点 · u438-intent-red | 20 | 3 | 旧列表裁剪已存标签，覆盖直达或已准入的后退目标 |
| 同基点 · u438-intent-views-red | 20 | 7 | 增加无路径列表与档案首页、进入 Wiki 后后退再点文件或记忆 |
| 同基点 · u438-intent | 27 | 0 | 撤回共享层试改，仅显式操作接手地址。另有模块归属 14、浏览器位置 25 和标签操作 8 项通过，笔记包和根测试类型通过 |
| 0900efb90 · u439-intent-red | 27 | 1 | 独立复核发现禁用查询时仍会返回旧的附件空缓存，恢复的图片标签被过早删除 |
| 同基点 · u439-intent | 28 | 0 | 已启用索引才能裁剪。关闭正文回到图片，真实快照移除文件后标签正常关闭。另有模块归属 14/14 |

详见 `plugins/notes/test/notes-editor-intent.test.tsx`、`notes-module-complete-owners.test.tsx`、`notes-tab-navigation-owner.test.tsx` 和 `packages/workbench/test/web-location.test.ts`。组件和单包验证不覆盖所有实际宿主。

## 2026-12-28 · 直达顺序和长文回读

干净检出 `1b6138f57`，Windows x64 独立桌面。`pnpm e2e` 选中 knowledge 下 direct-note-entry 和 notes-index-observers 两份 spec，单 worker，无重试或跳过。Web 先读正文，附件索引在途可以编辑，索引返回后保留输入并能保存回读。持续挂载超五秒并切换正文，完整笔记列表和引用索引沿用同一份。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w436-direct | 2 | 0 | 0 | `9316622508505569abf9d8cb80d779cba9a41bc5e5f759bc26871eeff85eda5e` |

`node run.mjs --root <检出> --phase editor --label <批次> --power unknown --idle shared`，e2-427-editor 与 e2-436-editor 使用同一驱动、10000 笔记、2000 任务、50000 字节长文。各 37 过，0 失败、超时、跳过。两次均核对 API、磁盘全文及版本变化。输入 20 次，其余每项仅 1 次。用时 ms，峰值为驱动 worker 字节。

| 提交 | 造数 | 引擎启动 | 打开 | 保存及回读 | 末次核对 | 输入 p95 | 峰值 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3cd5ddc0f | 15708.9 | 17065.6 | 28439.7 | 10103.6 | 6.5 | 6.5 | 668196864 |
| 1b6138f57 | 52056.5 | 21852.4 | 10449.5 | 10605.3 | 6.2 | 7.2 | 619868160 |

打开、保存和输入的变化方向不同。两次造数时间相差较大，不据单次打开判断稳定提速。e2-436-editor 报告 SHA-256 为 `c2e422a5bd6deef37d926bd04a1cbfe0a6f895d00911c98ef9989fe0fa913a3a`。

## 2026-12-28 · Web 直达普通笔记先读正文

`956a54915`。只对已准入的 Web 普通 Markdown 路径调整请求顺序。笔记列表确认当前主体可见后由原会话读取正文。给会话一次启动机会就释放附件快照，旧会话结算或重连无需先结束。保留快照订阅、标签剪枝和保存后的权限刷新。Web 事件可能没有 noteIndex，不能从写入标识推断标签和可见集合未变。已恢复的原标签仍可保留其自身会话。

独立审查指出缓存列表复取失败仍能重放、冷启动期间本地切换后旧链接抢回焦点，以及取消时快照可能一直不启动。补齐快照已缓存、标签切换或关闭、列表取消等反例。列表复取期间暂缓首次直达，换位置时按已准入的最新地址处理，原文档读取仍由引擎鉴权。

Windows x64 独立桌面，`node node_modules/vitest/vitest.mjs run <单文件> --maxWorkers=1`。`af3f34f96` 加测试，u433-intent-red 9 过 6 败。`e85c0060b` 加本次差异，u434-intent 13 过 2 败，夹具缺 Web 宿主，实际标签剪枝代码无法读取 endpoint.host。删去闲置导入、补齐 Web 夹具后，u435-intent 15/15。u434 的 notes-module-complete-owners 14、notes-tab-navigation-owner 8、web-location 25 通过。合计 62 项，0 败、0 超时、0 跳过。工作台与笔记插件类型通过，u435 格式及静态检查通过。整合检出 `956a54915` 的 size435 通过，2025 文件 363247 LF。仍需在双端成品和相同 L3 驱动上查实际顺序、回读和耗时。

## 2026-12-28 · 三个插件目录的本机结果

Windows x64，独立桌面，干净检出串行执行 `pnpm exec vitest run plugins/<插件>/ --maxWorkers=1 --no-file-parallelism`。F11 另按下文启用两个开关，只执行活动核对文件。

| 批次与提交 | 文件 | 通过 | 失败 | 超时 | 跳过 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| plnotes-427 · 3cd5ddc0f | 84 | 862 | 0 | 0 | 2 | 0 |
| pl379-tasks · 47780cfab | 35 | 701 | 0 | 0 | 2 | 0 |
| pl379-automations · 47780cfab | 26 | 205 | 0 | 0 | 0 | 0 |
| pl383-f11 · 28c4c815c | 1 | 1 | 0 | 0 | 0 | 0 |

笔记的 `knowledge-jobs.engine.test.ts` 三项均过，真实 CLI 与 MCP 的 `knowledge-context-client.engine.test.ts` 通过，整目录用时 875.20 s。日志 SHA-256 为 `2e760073e74d233151fef3510156611bc276f0a57a34b95aeb04eff9cbe22689`。保留前两轮各自的一项失败。stderr 仍有 Vitest 工作区弃用提示和 React act 提示。

笔记跳过 `knowledge-catalog` 和 `service` 各一项链接场景。任务跳过 POSIX 的 TW6 和默认关闭的 F11，后者独立跑过。`47780cfab` 至 `3cd5ddc0f` 两个插件目录内只改了 F11 的测试代码，`28c4c815c` 已包含这处修改。这里分列提交，公共依赖、其他平台和同版全套仍按最终候选核验。

## 2026-12-28 · 万篇库长文保存与回读

`3cd5ddc0f`，Windows x64 独立桌面，无头浏览器。`pnpm build` 含桌面样式检查和 Web 单独构建均通过。e2-427-editor 对照 `5922b0981` 的 e2-409-editor。两轮的 12 个驱动模块散列相同。`node run.mjs --root <检出> --phase editor --label e2-427-editor --power unknown --idle shared`。固定 L3 的 10000 笔记、2000 任务与 50000 字节长文。两次各 37 过、0 败、0 超时、0 跳过。20 次输入均保留，保存后的版本变化，API 和磁盘全文均匹配。单位 ms，峰值 RSS 为工作进程字节数，不含子进程。

| 提交 | 打开 | 输入 p50 | 输入 p95 | 最大值 | 保存到回读 | RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 5922b0981 | 35676.1 | 3.9 | 9.1 | 15.6 | 25008.1 | 587333632 |
| 3cd5ddc0f | 28439.7 | 3.5 | 6.5 | 9.5 | 10103.6 | 668196864 |

打开和保存各只有一次计时，等待仍长。e2-427-editor 的 SHA-256 为 `6542b7385454ad75947af21aa381bbd6fd9c654d2822cbab24a485c808b72dc6`。

另跑 fs427-editor 的文件调用诊断，37/37，SHA-256 `cc016db31da82b73d4b4a00ae416108bfc0ba2d5652069b6e5df74cb512904c4`。采集期间原生路径解析共 268086 次。首次 `notes.list` 分发 7928 ms，`vault.indexSnapshot` 17293 ms。保存后再次分发 `notes.list` 用 7845 ms。窗口中仅见两次列表调用，第二次快照没有响应头记录。与 fs416-editor 的调用数和采样覆盖不同，不能按两轮差额归因。

## 2026-12-28 · 打开与保存后回读的耗时位置

`720f96686`，fs416-editor，Windows x64 无头浏览器、独立桌面，E2 editor 的相同 10000 笔记、2000 任务与 50000 字节长文。另加同步文件调用计数和每 491 次采样的源码栈。此轮为故障诊断，不能替代正式同输入计时。37 项成功，零失败、超时和跳过。报告 SHA-256 为 `3496ce79050f691a9998d1f52c85eb005153e1ce0ef8cd6fef047bd9f0a280e5`。

- 编辑器打开 35618.70 ms。首次 notes.list 在分发层 10797 ms，vault.indexSnapshot 为 23205 ms。实际请求正文后到可编辑未满一秒。
- 保存到回读 26888.61 ms。网络记录中保存请求在 37438.27 ms，回执到达 37816.90 ms，回读从 37821.03 ms 到 64072.47 ms。期间再次出现列表与快照请求，多次分发有重叠，不能简单相加。
- 采集段内原生路径解析 528230 次。按调用栈，知识文件检查的前置观察和读取正文分别解析相同的根与目标。`3cd5ddc0f` 在本次读取内核对句柄和路径，保留分轮鉴权。见 [A12](12-restricted-search-bm25-and-read-models.md)。需关闭计数后重新测量。

## 2026-12-28 · 干净检出的命令行与随包手册

Windows x64 独立桌面，`5e9ab9a83714a2cab8985d7018a8073eb5966dae`。CLI、contracts、workbench、vault 单包 typecheck 以及根 `pnpm exec tsc --noEmit -p tsconfig.json` 全部通过。context-422 与 startup-422 分别 `pnpm exec vitest run <单文件> --maxWorkers=1`，2/2 通过，无跳过。真实 CLI 与 MCP SDK 用例本轮 20031 ms，计多次独立进程与上下文操作。

cli-422 构建 CLI，bundled-422 用 Node 运行 `apps/cli/dist/cli.mjs`，技能路径指向本次生成的 dist/skills。`--version` 与清单均为 0.0.23，`--skill` 输出 26320 字节，依次包含 huhu-guide 的 SKILL.md、references/cli.md 和 references/mcp.md。仅覆盖 Windows 生成的单包，Linux 拆包及正式安装包留至发行阶段。

## 2026-12-28 · 命令行冷进程与真实上下文

`d37181bbc` 干净检出，Windows x64 独立桌面。plnotes-414 继续使用下节的整目录命令，84 文件 1336.00 秒，857 过、1 败、2 跳过。此前的材料预算例通过。本轮 knowledge-context-client.engine 在真实 CLI 的 `confirmTools` 调 `tools` 时收到 `HUHU_CLI_UNAVAILABLE`。用例耗时 34216 ms。这个错误不足以判断是命令超时或进程退出。跳过项在 knowledge-catalog 和 service 两个测试文件。

`f149a72a5` 将资料库发现与写入拆开，客户端直接引用现有协议定义。普通启动保留端点发现，`--skill` 才读取手册。保持每次命令 15 秒和整例 90 秒限制，保留根路径及资料库 ID 双重验证。Windows 主检出 `720f96686` 加本轮命令面板、客户端和 SSH 用例差异，独立桌面串行 `node node_modules/vitest/vitest.mjs run <单文件> --maxWorkers=1`。

- u417-cli-red 1 败，真实端点与写入、全契约目录、手册同时加载。u420-startup 1 过，确认端点仍加载，其余三组已移出。
- u420-context 真实 CLI 和 MCP SDK 1 过，24932 ms，覆盖失效、到期、重连、换主体与断开。u420-contexts 的 CLI 示例 6 过。u420-cli 的 18 项均通过，包括同 ID 不同根和离线手册。
- u420 的 calls 1 过，host 1 跳过，files 1 过 1 跳过，endpoint 2 过，metadata 79 过 1 跳过，package 62 过。三处跳过分别要求进程 UID、Linux 和数字 UID。以上复验共 171 过、0 败、3 跳过。仍须在新提交上重跑笔记整目录和打包入口。

## 2026-12-28 · 同一提交恢复大库回读

Windows x64 独立桌面，`5922b09816e91229fc3bebdaf9923e9b6f666830`，供电未知、共享负载。E2 editor 的 e2-404-editor 首次在构造夹具时超过操作上限，350907.46 ms，0 过、0 败、1 超时、36 跳过，没有输入或保存结果。文件 SHA-256 为 `a9f5ccc523b71add3f5ad481bb7e67c3813e4b16a454fd9959a377fa0a225cfd`。

将 e2-pair-192 的 12 个模块逐字节复制到本机同卷独立临时目录，e2-409-editor 启动前后核对驱动散列、检出提交与工作区。保留 L3 的 10000 笔记、2000 任务、50000 字节长文、20 次按键和原时限。`node run.mjs --root <验收检出> --phase editor --label e2-409-editor --power unknown --idle shared`。`e2-pair-192-isolated-408` 下 report.json 的 SHA-256 为 `c081fefb17ccf97831d28cf1695ecbbfab1a58489fd013172e10e45ad6f137b5`。

37 过、0 败、0 超时、0 跳过。建库 8661.23 ms，启动 14585.28 ms，打开 35676.13 ms，保存回读 25008.10 ms，最终复核 8.72 ms。API 与磁盘均匹配且版本改变。按键到 DOM 命中 20/20，按升序取第 19 个的 p95 为 9.1 ms，中位 3.9，最大 15.6。工作进程峰值 RSS 587333632 字节，不含子进程。达到本轮输入目标。两次外部负载不同，未单独归因，打开和保存仍耗时数十秒。

## 2026-12-28 · 笔记整目录与大库输入的反例

Windows x64，独立桌面，干净检出 `cffaf924d`。plnotes-395 执行 `pnpm exec vitest run plugins/notes/ --maxWorkers=1 --no-file-parallelism`，84 文件共 860 项，857 过、1 败、2 跳过，822.65 秒。先前 CLI 与 MCP 的跨进程用例已过。`knowledge-jobs.engine.test.ts` 的单个原文超预算用例，首次轮询得到预期的 `MATERIAL_BUDGET`。上调 maxTokens 到 24000 后，第二次期望 no-op，实际为 dead-letter。属于断言失败。

主检出 `bac0b955b` 加列表路径和滑尺测试差异。用 `node node_modules/vitest/vitest.mjs run plugins/notes/test/knowledge-jobs.engine.test.ts --maxWorkers=1`，u398-jobs-case 按原文超预算标题筛选 1/1，其余 2 项未选。u398-jobs 完整文件 3/3。两轮该例分别为 3750、3815 ms。没有放宽超时或改断言。单文件未复现，不能排除整目录执行的影响，须重新运行整目录。

fs397-editor 在 `cffaf924d` 的 E2 校准驱动上给引擎附加文件调用计时。同一调用栈只计最外层，不留文件名。37/37，打开 43072.24 ms，持久化 33493.54 ms。80 个秒桶内，通用 realpath 589774 次共 50935.03 ms，单次最长 177.03 ms，readFileSync 98189 次共 5983.69 ms，lstatSync 696885 次共 4971.86 ms。此轮用于定位，未计入正式对比。报告 SHA-256 为 `6f11fb0476993b08cbe85f2949546440bc01329a2ae3eb8d625e5e325f9b2578`。

e2-400-editor 用下节相同 Windows、L3、校准驱动与超时，`85716cffd` 不加文件计时。打开 51112.31 ms，20 次按键全部收到，保存回读到 65761.91 ms 仍未成功。按原规则 15 过、20 败、1 超时、1 跳过。报告 SHA-256 为 `a076312a5b2b953bd0c74a19b7865008ec0fa31c15afdc62da8dddee297128ad`。最后补查 editor.unconfirmedTerminal 时 API 与磁盘均已匹配且版本已变。原时间窗内缺少最终文本，保留超时与 20 次失败，不据此报告输入达标。

## 2026-12-28 · L3 笔记打开、输入与回读

Windows x64 独立桌面，E2 校正驱动 e2-pair-192，Web 直达 50,000 字节普通笔记，1440 × 900、DPR 1。两版使用同一驱动和成功条件。`81ed9dc1d` 的 e2-old192 为 14 过、20 败、2 超时、1 跳过，无成功输入序列。`639cf5c36` 的 e2-392-editor 为 37/37，输入 20/20，p50 / p95 / 最大值为 3.6 / 5.3 / 11.3 ms。保存和重新读取均成功。工作进程峰值 RSS 为 575819776 字节，不含浏览器等子进程。两版无可比输入延迟。

本轮打开 47008.58 ms，约 45.99 秒后才发出正文请求。按原始请求时间线复核，前面的 notes.list 和 vault.indexSnapshot 分别处理约 14.85 秒、30.57 秒，正文只用 24 ms。持久化阶段 34995.63 ms，其中保存步骤 762.04 ms，回读 33908.61 ms，期间两次列表各耗时约 15.88 秒、16.79 秒。需保留授权与物理路径复核，未证实两次刷新可合并。另有 v-cli-391 客户端 18/18，不能替代笔记目录整跑。

报告 SHA-256

- e2-old192 `98911cc8db74b82c4ca5488c4fd0362a823e9004cf8d433519705d83ee642d3c`
- e2-392-editor `27b2894858280d54965018207914bd7cb9229a8450b7976e3f4207673bab823b`

## 2026-12-28 · 实际恢复队列与热读

Windows 隔离桌面，干净检出 `28c4c815c`，启用 HUHU_F11_BENCH=1 和 HUHU_F11_ASSERT_ACTIVITY=1，执行 `pnpm exec vitest run plugins/tasks/test/activity-reconciliation.test.ts --maxWorkers=1`。pl383-f11 1/1，0 失败、0 超时。每档保留两笔活动，重启完成恢复后再暖机一次，测五次。每档每次均低于原断言的 25 次读。p95 按升序第 5 个样本。原始 traces 在 pl383-f11.log，日志 SHA-256 为 `92d757d9c42390d4364968b283ab8d842d59c2315b5e41f25938be7b5c316239`。

| 历史数 | 最大读次数 | 读取字节 p95 | 检查 p95 ms | HTTP 响应 p95 ms | RSS 峰值 B |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 8 | 15712 | 18.6 | 40.02 | 625307648 |
| 1000 | 8 | 15856 | 23.4 | 31.73 | 543649792 |
| 10000 | 8 | 15936 | 59.67 | 68.07 | 585138176 |

此处仅证明热读次数及实际输入输出，不用五次结果推断整体耗时改善。同一提交另跑 v-deps-383，`pnpm exec vitest run apps/cli/test/startup-dependencies.test.ts --maxWorkers=1`，1/1。

## 2026-12-28 · 干净检出复核

Windows 独立桌面 `28c4c815c` 执行 `pnpm --filter @huhu/cli run build`，退出 0。`pnpm exec vitest run plugins/notes/test/knowledge-context-client.engine.test.ts --maxWorkers=1` 再次 1/1，无失败、超时或跳过。v-context-383 整例 22.33 s，完整进程 38.18 s。

## 2026-12-28 · CLI 启动依赖与派遣恢复

`943b9a174ef94a83b89f07efedefa44fd903a2a5`。独立桌面真实 Node 客户端先运行版本命令，u382-deps-red 实际加载了 HTTP 服务、MCP SDK 和文件监听。命令改从 kernel/ingress 与 vault/client 读取同一请求大小上限和端点查询函数，移除桌面 CLI 打包专用的监听替身。独立服务端与 engine/serve 的加载方式保留。

主检出 `c9723f7d0` 加 CLI 差异。u382-deps 和加子进程时限后的 u383-client 各 1/1，核对实际版本、客户端模块和三个不应加载的模块。u382-context 的 knowledge-context-client 原例 1/1，22421 ms。原 15 秒单次 CLI 调用时限、上下文检查、过期、重连、换主体、失效和断线断言都保留。未能还原前次子进程退出原因，这次定向通过不能单独证明首败原因。

pl381-f11 在 47780cfab 显式开启，0 档完成。1000 档再次开库时，轮询 5 s 尚未观察到 TaskDispatch.check。实际调用顺序为 boot 放行 schedulingReady，任务插件 startRecovery 通过 setImmediate 调度首次检查。`28c4c815c` 改为等该队列一轮，断言已真实调用，等原检查结束后才采样。未直接调用恢复来代替启动，180 s 整例时限、三档输入与每档五次热读保持不变。

## 2026-12-28 · 三目录实际退出状态

干净检出 `47780cfab2f4deb5ee9f1ad7f4d18f8abe357372`。Windows 独立桌面，每次一个插件，`pnpm exec vitest run plugins/<插件>/ --maxWorkers=1 --no-file-parallelism`。复核文末 11 个原入口的 LF 计数仍与前表相同。pl379 每组的原日志、标准错误及退出记录保存在本机 2026-12-26-delivery-0948 下，经摘要及首尾提交核对。

| 本机批次 | 测试文件 | 通过 | 非显式超时失败 | 明确报超时 | 跳过 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pl379-tasks | 35 | 701 | 0 | 0 | 2 | 0 |
| pl379-automations | 26 | 205 | 0 | 0 | 0 | 0 |
| pl379-notes | 84 | 857 | 1 | 0 | 2 | 1 |

- 任务的 TW6 需要 POSIX，F11 另设 HUHU_F11_BENCH。笔记的两项分别是知识目录的替换链接和 Windows 当前无法创建的相对文件符号链接。三组 stderr 有 React act 警告。
- 笔记先前的五个失败项均复验通过。此次唯一失败是 knowledge-context-client.engine.test.ts 的真实 CLI 与 MCP 失效、过期、换主体和断开链路。发生在 CLI 的 knowledge.context.check，整例用时 56933 ms，示例客户端返回 HUHU_CLI_UNAVAILABLE。上一次 pl358 同例用时 41704 ms，结果为通过。本次未能取得子进程失败原因，不能据此认定超时或服务端判错。

## 2026-12-28 · 任务和笔记失败项复验

在 Windows 独立桌面串行执行 Vitest，按文件或指定用例筛选。最初检出为 `8193e384e` 加下述差异。u372 从 `1f4dd388c` 加任务测试差异开始。此处列定向结论，未把未匹配的用例计为通过。

| 修复提交 | 批次 | 执行与回读 |
| --- | --- | --- |
| 606ccf68c | u362-scene | task-graph-scene 19/19。按 TypeScript 语法区分纯类型和运行时，继续查静态导入、再导出及样式依赖。 |
| 1f4dd388c | u364-domain | domain-exposure 的 shared capabilities default off，CLI 与 MCP 2/2。notes.referenceCreate 仅供工作台，两个外部入口核对 40 项。 |
| 1f4dd388c | u367-owner、hot | 召回用例传入 memory.remember 必填的 scope。W09 原失败的 indexedSeq 为 0、commitSeq 为 3，测试替身拦掉首次构建。现在等真实启动完成再停止监听，断言索引已建好。召回边界与 W09 热查各 1/1。 |
| 1f4dd388c | u367-wiki-probe | Git sync filters Wiki，1/1，55372 ms。每次请求使用对应预览确认，检查许可、明确排除、遗忘清理、未发布祖先和入站拒绝。 |
| 9e83176b3 | u372-plans | automation-task-chain 全文件 12/12，每日每周场景 1124 ms。保留原 5000 ms 时限和任务重开、通知计数断言。 |

Wiki 补确认后的 u364-wiki 在第二次发送前返回 VERSION_CONFLICT。全自动计划可能在手工操作之间改变引用，首败未记录具体失配字段。手动用例显式检查两个周期计划均暂停，按预览只发送 A.md 等允许的文件，授权生成的 Wiki 页命中排除。实际测试使用临时本地裸仓。未对冲突自动重试，产品的范围和版本复核保持原样。

u367-plans 在 5073 ms 再次超时。u369-timeline 中，模拟跨天后的一轮调度耗时 2953 ms。u371-timeline 的领取阶段约 25 ms，同轮触发提醒和默认派遣扫描，两个动作分别 10 和 3135 ms。扫描调用真正的本机 CLI 探测器，测试此前只替换了可用性读取。测试同时替换探测并核对恰好调用一次，保留调度、领取和历史回执。已移除计时语句。真实 CLI 另按 HomeCLI 用例验证。

## 2026-12-28 · 三插件原用例和新增用例

Windows x64 独立桌面，验收检出 `a81263c060887cfedef3b13bac8c912b24f9d395`，各组前后均无工作区改动。由 Lead 分插件执行 `pnpm exec vitest run plugins/<插件目录>/ --maxWorkers=1 --no-file-parallelism`，临时库在 C 盘。工作目录 2026-12-26-delivery-0948 中按批次名读取 .log、.err、.gate.jsonl，逐一核对退出码、日志摘要与检出提交。超时从失败数中单列。

| Windows 批次 | 文件 | 通过 | 断言失败 | 超时 | 跳过 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pl358-tasks | 35 | 697 | 1 | 2 | 2 | 1 |
| pl358-automations | 26 | 205 | 0 | 0 | 0 | 0 |
| pl358-notes | 84 | 853 | 5 | 0 | 2 | 1 |

笔记的 5 项失败来自 4 个文件。Wiki 同步没有取得预览确认，CLI 与 MCP 把新建任务引用的工作台专有入口计入共享项，W09 第一轮热查用例的冷查返回 partial，召回边界用例调用 memory.remember 时缺必填的 scope。两项跳过为相对符号链接移动和替换链接同字节的测试，本机无法创建对应链接或由用例明确跳过 Windows。

任务插件的关系图检查将 task-graph-projection.ts 的两行纯类型引入当作运行时代码。另两例的时限均为 5000 ms，HTTP MCP 待办依赖与重试耗时 7265 ms，每日每周提醒重开耗时 5066 ms。两项跳过分别为 TW6 的 POSIX 用户身份能力和需显式启用的 F11 成本基准。保留原时限重试，关系图依赖须区分类型、跨行导入、静态再导出和 CSS 导入，继续检查首屏懒加载。


pl362-persistence-http 按原时限单跑 HTTP MCP 普通待办和依赖管理，1/1 通过，3133 ms。pl362-automation-task-chain 的每日与每周重开仍超时，5064 ms。pl364-f11 对 activity-reconciliation.test.ts 同时启用 HUHU_F11_BENCH=1 与 HUHU_F11_ASSERT_ACTIVITY=1，1/1 通过。两项活动任务固定，0 / 1000 / 10000 个已关闭项各 5 个样本全部正确，读取次数 p95 为 8 / 16 / 8，响应 p95 为 79.69 / 112.04 / 42.58 ms。结果只覆盖 F11 活动任务成本。均在 a81263c06 验收检出执行。

按上述提交的 Git 对象核对 LF 数。拆分前数据与全仓统计见 [A23](23-repo-gates-ts-coverage-and-ci-sharding.md)。

| 入口文件 | LF |
| --- | ---: |
| `plugins/automations/src/engine/plan-service.ts` | 946 |
| `plugins/notes/src/engine/knowledge/recall.ts` | 814 |
| `plugins/notes/src/ui/KnowledgeMemory.tsx` | 796 |
| `plugins/notes/src/ui/NotesModule.tsx` | 837 |
| `plugins/notes/src/ui/documents/DocumentSession.ts` | 809 |
| `plugins/notes/src/ui/notes.css` | 222 |
| `plugins/tasks/src/engine/dispatch.ts` | 823 |
| `plugins/tasks/src/engine/index.ts` | 835 |
| `plugins/tasks/src/ui/TaskEditor.tsx` | 912 |
| `plugins/tasks/src/ui/TasksModule.tsx` | 912 |
| `plugins/tasks/src/ui/tasks.css` | 20 |

## 2026-12-28 · 文件树打开路径

`42bb45d44` 保留目录可读性、代次、打开序号和技能来源复核。普通文件无需再查当前目录条目，后发的普通打开仍使之前的技能文件复核失效。原实现的新增测试记录一次额外扫描。Windows 主检出 `35b1294f7` 附对应差异，逐文件运行 Vitest 的 resource-tree-events.test.tsx 41/41。仍须三插件同版全验。

## 2026-12-28 00:05 · 编辑器真实读写

Windows 独立桌面 `90ea9fad0037da447b07300ece2ac33695afd905`，单 worker 串行复验 `knowledge/editor-s3-properties`、`session-archives`、`editor-s3-parity`、`host-routes` 中的 8 项场景，8 通过，无失败和跳过。包括三种属性时序、焦点与组合输入、档案语言切换、退出及换库时保全慢桥正文和重新读取、切换源码和批注的宿主路由。另行复验知识库新建笔记、自动保存、双链预览和改名改写链接通过。后续双链清单与补全改动需另行验证。

## 2026-12-27 · 组合输入、布尔属性与双语提示

独立桌面 `99df00d27` 两条新断言首败。仅触发点击时布尔字段改变，正文仍少末字。英文空档案提示为「正文」。`7a59828d4` 在点击捕获阶段同步待写正文，沿用富文本编辑器的语言提示。保存回执与输入法组合的时序通过真实调用验证，先发起 `notes.save`，组合开始后放行，复核旧内容、新字符和编辑器实例。三种属性顺序、B08、空档案语言及宿主路由在 `db68a3d85` 的 Windows 独立桌面通过。对应 Playwright 文件为 `knowledge/editor-s3-parity.spec.ts`、`editor-s3-properties.spec.ts`、`session-archives.spec.ts` 和 `host-routes.spec.ts`。

主检出 `03bdba6eb` 加上后续分项差异运行定向 Vitest。阅读模式链接 4/4、查找 16/16、宿主请求 7/7，首页快捷入口 4/4，任务显式确认创建 1/1，另有 150 项未选。供应商补丁清单登记 683，缺失与多余均为 0，目录与字节来源核验通过。独立审查的多根隔离与在途补全事项继续核实。

## 2026-12-27 · 慢桥修改属性与档案语言

Windows 独立桌面 `fd68e1c6c` 跑 `knowledge/editor-s3-properties.spec.ts` 的 C04，先确认首笔显式保存，再在正文到源文本的同步尚未交付时键入“末字”并改属性。首次失败时磁盘上标题已成“新题”，正文停在“正文首笔”。`e246327ac` 在指针或焦点进入可写属性区时结算正文，组合中不提交候选。同时记录这段操作实际发出的保存请求，要求仅写最终全文。属性交互单测通过。打包闭包测试首轮未纳入新组件，补入真实静态边后复验 1/1，属性行仍按需加载。Windows 干净检出 `87247535e` 在独立桌面复跑两个 C04 用例，2/2 通过，0 跳过。慢桥场景的唯一保存内容、源文本和磁盘均为最终全文。

档案恢复时，预载英文并不保证紧凑编辑和只读入口采用英文。`529b5ff21` 将设置等待状态和所选语言交给同一宿主。定向 Vitest 在形成上述提交的主检出差异上串行执行，语言切换 1/1、链接 2/2、宿主语言 1/1、意图 2/2。档案浏览首轮 16/20，测试清理重置了预载模拟的异步返回。改为在构造时提供异步实现后，整文件 20/20，覆盖等待设置、首次英文、只读切换、保留编辑稿并保存字段和正文。

原票：[同名任务](../tasks/19-flagship-notes-tasks-automations-polish-and-split.md)。

同一检出执行 `knowledge/editor-s3-toolbar.spec.ts` 15/15。含长标题 480 至 1440 像素、125% 至 200% 缩放和 F07 六档宽度各四个缩放、四种详情或批注状态。独立审查提出无指针、无焦点的布尔属性激活和空档案占位语言，另行补验。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：Notes精确失效/隐藏停取、Tasks列表虚拟、Automations统一控件/普通操作、11大文件拆解。
- 当前具体收口：冻结联合只覆盖 B10/B11/B12 独立切片（各见对应 B 票），不能证明旗舰 Notes/Tasks/Automations 全模块拆分与原型。5ebc 有独立 Notes 首次加载所有权和相关来源，尚无本票完整真实覆盖；按原任务补关键入口。

## 实际来源与分支边界
- 本次分支索引未发现能准确归属于原票的专有 feat/fix ref。共享来源与原入口如下，不借其它票的名称签证。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：Notes/Tasks/Automations 常规单测与原 viewer、tasks/automation-forms、explorer-keyboard等普通入口。
- 原后续缺口（历史记录，不替代已知新事实）：Notes树 B06–10及Tasks B11/12可跟随产品拆解；单一测试批，不并行重活。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 后续实际宿主回执（#532；范围明确，非当前 SHA 整票）

[正式 Linux #532](https://github.com/NAMEWTA/huhu/actions/runs/51768171724)，QA edc6ac64cfa127c2f46584e98cde5aa5c832cdb6，真产品 c0b86639ea701726839359caa319d809b90824a1、tree 8a67a5ccb5b0466c3b9c5e02a001938b849657c2，原 artifact 260012B/63 项、SHA256 ea13d9152efda1a40b21c34b87ef9e2bad5dfc33bf878e543baf367013aab6d8，CRC全过。十单测文件与五条原生旅程之外的结论不外推。

- A19相关六组计划内 **28/28**：虚拟行1、目录视图12、列表7、TasksModule选5、派发摘要选1、图 memo选2；165个其他已登记但未选项（125+10+30）不计作通过。
- 原2条真实 Linux x64 headed Electron/Xvfb 原生旅程 **2/2**，均 exactInventory、1次、零跳过、原 owned child-exit：完成页450日/675任务 compact/default/touch 三密度（12/19、12/19、10/15实际组/行观察），千任务依赖轨道窗口/实际圆心/读屏/批选及1280×800合成截图一张验真。旧#525的日期入口timeout及#529监管124仅历史，不应继续列作当前#532红，也未消除其原历史失败。
- 同批另有B05四文件150/150、三条原位草稿与提交旅程3/3，见B05，不能将该票据套给 A19全部 Notes/Tasks/Automations。

### 当前独立源码审计与尚待验收

5f7fe0d97466f20773c8e49b82be9fc486aaecc2 已含 c0b86639 原SHA祖先；祖先不是同SHA复验。原11个 >950 LF大文件现有逐源如下（原口径精确 LF；另列 PlanDirectory）：

| 文件 | LF |
|---|---:|
| plugins/notes/src/ui/notes.css | 1561 |
| plugins/notes/src/ui/KnowledgeMemory.tsx | 821 |
| plugins/notes/src/ui/documents/DocumentSession.ts | 1761 |
| plugins/notes/src/ui/NotesModule.tsx | 1897 |
| plugins/notes/src/engine/knowledge/recall.ts | 1484 |
| plugins/tasks/src/engine/dispatch.ts | 823 |
| plugins/tasks/src/engine/index.ts | 1721 |
| plugins/tasks/src/ui/tasks.css | 1309 |
| plugins/tasks/src/ui/TasksModule.tsx | 1708 |
| plugins/tasks/src/ui/TaskEditor.tsx | 1452 |
| plugins/automations/src/engine/plan-service.ts | 946 |
| plugins/automations/src/ui/PlanDirectory.tsx | 720 |

尚有原目标8处 >950 LF，不许用仅切文件或脚本声明签行数及职责门。已检查 NotesModule 的 inspectorActive/outlineVisible 和 NoteInspector links open&&active+Crossfade读取门；结构存在不等于原生隐藏停取/外改复位全部实证。单独真实入口应验证文档详情隐藏→正常事件→重新开启、跨文档迟到/连接恢复，另原三视图与#532原五条旅程在最终同源复验。

Automations 当前目录的筛选按钮原无激活数，来源下拉曾只由当页20项与 action catalog 合成，从而漏跨页、已关闭或只退休来源。拟独立真实 tests-first+产品候选：沿本主体 plans.list 同Vault权限的 opt-in 全来源摘要，旧普通/外部行为不扩，独立真实筛选激活数、已失效项、弹层实际生命周期、真实计划变更和大库 SQLite EXPLAIN/重复读；尚未实际运行，不记入#532或任何已签收。其余原票 M04/M05/K10 轻暂停+撤销、计划上游失权和终端审批的宿主验收互不替代。最终依本票三项全部原证同SHA及A24再签，现未达成。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

Web 长文 90 秒等正文请求超时，20 键均未执行，无保存。旧 89 秒观察亦超时。分派器分段 10,000 项列表含目标。vault.info 两次各 26.6 和 24.3 秒，notes.list 20.1 秒，vault.indexSnapshot 29.4 秒，时段有重叠。下一步复核工作台名称和可写性查询不触发无关统计，外部默认契约与实际统计入口保持。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

长文 的 L3 Web 正文在 58127 ms 打开。20 次原始按键收到输入，notes.save 仅发一次，35758 ms 后传输失败，没有保存回读，20 键均不计有效样本。全阶段 15 成功、21 失败、1 跳过。重复订阅 notes.list 和 vault.indexSnapshot 的响应记录已保留，不能断言它们是保存失败的唯一原因。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

Windows 分段验证。过滤宿主停用只发重同步，旧能力仍在时 Markdown 与 TXT 延迟保存均误放行；另有 3 种普通文本未停写。接入既有知识权限边界，保留独立技能来源。Web 重查期间的新末字只在当前授权确认后留档，临时失败时提供当前路径的原页重试。复测写条件 19、会话 140、档案 20、插件停用 3，均通过。长文与设备暂未计为成功。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

Windows 批注与索引 w30-obs 10/11。真实双向定位在切换源码后再次选文失败。追踪中首次打开批注成功，切换后即时查询 .count() 未等到源码挂载，第二次调用时源码已被选中。f14952b8e 仅改用模式选中与正文真实可编辑状态同步，保留原超时和浮层清理断言，待合入复验。L3 长文 保存回读已成功，耗时仍长。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

批注及目录实机 使用测试 ebb231a20 与产品 af29cfd2e，git 对比仅改动测试与开发记录。D03 等待源就绪后原流程通过。初次打开应只读一次的反例实收两条 notes.list，原实现失败。标签、目录、初读与撤权反例见逐文件记录，改动前空标签多查一行、首目录重读与迟到失权共 3 败，改后标签 2/2、资源树 30/30。还需新构建验证实际读取和保存回读。

## 2026-12-26 · Windows 整合版 62aff085f

Windows 实机 w32-obs 批注与目录 11/11。首次打开只有一次 notes.list，切换后观察和 D03 再次选择源码都通过。w32-times 3 成，两个需 Linux 固定版本受控 Codex 的任务派遣用例按条件跳过。模板与跟进不能报通过。

## 2026-12-27 · Windows 工作台定向复核

首败与修复覆盖卸载后迟写、模块拒绝、批注与正文同页重试。105002 项引擎启动超时仍需定位。F09 记录。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

大文档、批注、附件和 SSH共 17/17。F09 105002 文件库原首启超时，首建优化后的独立桌面 1/1，冷开、热切换、输入及保存读回完成。只证实这一轮。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` 实机中任务 7/7，自动化 3 过、3 败、1 超时。首轮 U11 和 UX09 保留原始失败。见任务来源与撤销和补验。停用来源仍可紧急暂停，恢复是否可用取决于新修订的操作权限。换库和关抽屉不应恢复旧请求。等新构建确认实际操作。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。大文档、附件与批注 14/14，待办 7/7。自动化首轮 3 过 3 败 1 超时，复验 9 过 1 败 1 超时。保存完成后关闭、历史返回、筛选撤销及任务插件回挂现已定向通过。830360898 单测 49/49，回程实机 6/6。待同版性能与全量。 本机分轮实录。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

编辑器宿主检查解决两处 ImportMeta.hot。终端命令同一版先拒绝、确认无触发无会话，后批准产生新标识、只运行一次，撤销后核对历史。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

原检索 10 过 1 败。隐藏后重连读到两次，撤权时 Notes 还会在提交清空前重置查询。新反例覆盖联合和会话两类检索，显示或隐藏撤权，原实现 4 败。fd960b207 随页面可见性启停读取，只补重置宿主未清的两类历史。夹具与两处真实宿主使用相同的 flushSync。修复后 15/15，详情、资源树与模块回程另 70 项通过，任务目录、依赖图与派遣 57 项通过。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

核心记忆、检索与诊断停放原实现 15 过 5 败。在途移出结果不重发、草稿保留和失权后重读由 ffd31b3e0 修复，交叉淡入与详情 50 过。另查任务与提醒 151 + 35 过，类型检查和重建单列。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

955182913 用现有异步守卫表达延迟确认，保留切库与失权反例。修复后类型检查通过。93e78b192 运行列表与回执 8/8。隔离桌面已完成任务多日期、自动保存与隐藏反链通过。长列表返回读到平铺正文 191，需分辨是否真实错页。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

原文回读失败后固定 240 项、末行正文及可见编辑器。独立桌面诊断按下与抬起同一路径且 scrollTop 均为 5688，中间 Preact 移除该按钮，未发 click。eb145c6f7 沿用 @pierre/trees 的补丁，将区分流式、吸顶及停放行的路径键交给 jsx 第三参数。独立审查复核了锁定版本的 key 读取和拖动处理。离线锁定安装与双构建后，回读、自动保存 2/2 和资源树 10/10，无重试。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

定向单测覆盖千条任务列表、节点与边引用稳定、原生选项、历史和当前名称、暂停撤销、拒绝审批与上游失权。实际入口 6/6核对自动化卡片和审批、任务轨道千条窗口、紧凑标签、自动保存和隐藏关联栏。另见树及标签和批注操作。三个插件全量与拆分行数终验未签。
