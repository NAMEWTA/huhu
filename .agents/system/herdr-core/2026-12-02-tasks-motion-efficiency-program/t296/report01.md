# t296 阶段二效率票验收报告

草稿，待 Lead 在同一候选复测。正式基线 A 为候选 5 `d9b3eb9a7551c2053fb0cbd8175a3572578951b6`。Git 核对其与候选 4 `dd60c31b` 的差异仅为 TaskQuickAdd 及对应的单测和 E2E。候选 4 已采的相同引擎文件与依赖锁可作为 A 的等价证据。定向单测在切换前的阶段二工作检出完成。生产代码和对应单测留在 `/home/wta/projects/huhu-program-work` 的 `feat/tasks-motion-efficiency`，未提交。改动范围为三个插件的引擎及测试和四张票据的验收记录。公共包与渲染进程源码均未修改。

共 **111 项定向用例通过**。涉及 HTTP 真实入口的两个定向文件合计有 121 项按筛选跳过。运行日志和可复测脚本在 [t296 取证目录](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296)，逐条记录启动门槛、命令、退出码和原始采样。目标 E2E、D12 的连续帧和终态、构建、打包、全仓类型检查和 lint、knip 由 Lead 按整体验收范围执行。

## 基准口径

Linux x64，Node `v26.11.1`，pnpm `12.10.1`。同一探针对照前从固定提交提取领域与相关公共包源码。B 在独立的临时源目录仅覆盖对应生产文件，依赖来自已有安装。每对交替 AB/BA，预热每侧 2 次，正式样本每侧 9 次。表中时间为 ms，范围取最小与最大，样本 p95 用最近秩。进程与 OS 文件缓存为暖态；夹具生成、模块加载及输出比对不计入操作时间。带 GC 的堆取样另跑 5 对，且只用于观察指定取样点上的 JS 堆增量。原始结果包含各对差值、夹具 SHA-256 及补丁 SHA-256。这些数字反映列名所示的 Engine 服务入口，用户界面首击和主线程帧时间另由 Lead 验收。

在 `/home/wta/projects/huhu-program-work` 中复跑。每个命令都用同一把 `/home/wta/projects/huhu/temp/dev/verify.lock`，分配到名额后检查系统、当前 cgroup 与祖先的可用内存，并核对仓库、产物、pnpm 缓存与临时卷。下面的包装脚本分别串行调用各单项 `flock` 命令。

```bash
probe_dir=/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296
bash "$probe_dir/run-verification.sh" unit
bash "$probe_dir/run-verification.sh" bench
```

## ef04 从来源设置到一次业务发生

已验证优化。250 项已产生发生记录的计划每次暖读少 500 次 `prepare`，服务 p50 缩短 19.3%。9 对同次序同字段，发生身份、回执状态和顺序相同。

计划目录读取由 `plugins/automations/src/engine/plans.ts:413` 进入 `PeriodicPlans.summary`（`periodic-plans.ts:112`）。候选只复用 SQL 预编译语句。每次仍依序取最近身份、以身份再读当时的 committed payload，然后做相同的校验和公开投影。过期/未知发生和日志回退路径保留两个原观测点。数据库尚不存在、独立连接提交或关闭均按原语义处理。改动为 `plugins/automations/src/engine/periodic-occurrences.ts:52` 与 `plugins/automations/test/periodic-plans.test.ts:11`。

`plugins/automations/src/engine/index.ts:435` 仍每 1 秒检查专注截止、观察和周期计划，每 5 秒检查跟进和提醒，并恢复已受理的提醒、扫描和终端。空计划时每分钟名义 60＋12 次回调实际可同一轮事件循环合并，无计划时的 OS 唤醒数仍待实测。两计时器随插件释放。规则调度复用 Croner 11.0.0 的超时检查及 stop，固定间隔由 `scheduler.ts:67` 计算下个槽。五个周期来源仍经自身服务登记，日历/时区变化通过原有重排流程。周期扫表在各计划变化的观察点读取，合并或延后一轮会影响无主动通知的来源和到期偏差。真实闲置 CPU 或系统唤醒超过预算，且能证明所有来源、过期和重启事件可触发原有行为时，再量化改动轮询频率的收益。

定向单测

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/periodic-plans.test.ts`，2 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/scheduler.test.ts`，14 项通过。

A/A、A/B 复跑分别用同锁执行 `node --expose-gc "$probe_dir/automations.mjs" --aa` 和 `--ab`。夹具 SHA-256 为 `661acd783b50bca827f3b381f3da45a2441db93b83d243fba63f926d157fb232`，250 项、750 条发生。[A/A](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/automations-aa.out) · [A/B](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/automations-ab.out)

| 入口 | A p50 / p95 | B p50 / p95 | A/B 成对差范围 |
| --- | ---: | ---: | ---: |
| 暖读计划目录 | 11.794 / 15.533 | 9.512 / 10.868 | −6.021 至 −0.926 |
| 60 次空载周期检查 | 12.274 / 14.135 | 11.273 / 13.687 | −3.497 至 +1.973 |
| 60 次未到期检查（250 项） | 128.367 / 140.414 | 128.138 / 138.989 | −6.078 至 +12.106 |

目录 A/A 两侧 p50 为 11.680 / 13.305 ms，成对差 −4.555 至 +4.989 ms。目录 A/B 的 9 对方向一致，成对中位改善 2.197 ms。暖目录的预编译由 500 次降至 0 次，仍执行 500 次已绑定查询。空载两侧均尝试读取 180 次且无文件，未到期均读 120 次共 12,358,200 字节。轮询时间波动在 A/A 范围内。

Lead E2E 和 D12。用 1280×800 及 760×800 对比中心目录打开、切换来源、抽屉查看发生及计划更新后的终态，同时对照首次反馈和减少动效。

- `pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g '同一 Vault 的双端目录列出每个来源并同步修订|旧提醒候选取消，评论效果中断后按原发生核实'`
- `pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g 'T4.1 与 T5.5 在工作台处理 DST 回拨与缺口'`

建议把「暖计划目录 SQL prepare 数」单列于 measurement。给 P4 增补语句复用说明，限定同一 DB 连接/现行 schema 并说明查询时才取行值。S1–S3 仍需五源受理、休眠和系统回拨下的端到端证据。

## ef05 收件转笔记、档案与任务的领域回执

有证据保留。实际转换每份目标只在写后查证一次。相同输入的处理后重交只读一次捕获，目标创建、目标读取和变更通知均为零。

改动仅为 `evidences/05-inbox-conversion.md`。能力入口先做调用者、源路径与可用性检查，创建请求携原意图调用目标域。Notes 把正文、稳定 ID 和凭据一起提交，Tasks 用保留 ID 查询，Inbox 原绑定用于已处理重交或查证未知目标。[引擎组装](/home/wta/projects/huhu-program-work/apps/engine/src/boot.ts:381) · [转换](/home/wta/projects/huhu-program-work/plugins/inbox/src/engine/service.ts:113) · [调用约束](/home/wta/projects/huhu-program-work/plugins/inbox/src/engine/index.ts:143)

已知失败且目标已落盘的罕见分支可能两次查同一目标。首次观察决定是否解除绑定，后一次观察决定回填目标。外部改写或句柄失效可使两次观察结果不同。能力入口对源的读取另用于路径检查，跨该检查复用会改变源观测点。保留这些边界。可在生产轨迹显示该分支或多份收件的全域扫描占主要成本，且有可验证的一致读取边界后重查。

定向单测

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/inbox/test/service.test.ts`，13 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run apps/engine/test/engine.test.ts -t 'inbox/archives'`，1 项通过，52 项筛除。

持共享锁执行 `node --expose-gc "$probe_dir/inbox.mjs" --aa`，同一引擎来源分别装载为 A/A。夹具 SHA-256 为 `16c90cdd42a4b5810a4e28dcadfcdb94c33323dc96dce880d5e2343757cd7244`。使用真实 Inbox、Notes、Archives 与 Tasks 服务，注入写后丢回复分支。HTTP 准入另由定向用例检查。[A/A 原件](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/inbox-aa.out)

| 操作 | A1 p50 / p95 | A2 p50 / p95 | 实际创建 / 查证目标 | 文件读取调用 / 成功 |
| --- | ---: | ---: | ---: | ---: |
| Unicode/CRLF 笔记 | 27.370 / 29.327 | 27.391 / 30.412 | 1 / 1 | 18 / 10 |
| 已处理重交 | 0.696 / 0.775 | 0.738 / 0.900 | 0 / 0 | 1 / 1 |
| 写目标后丢回复 | 23.512 / 28.643 | 23.833 / 26.153 | 1 / 1 | 18 / 10 |
| 目标正文为空 | 20.124 / 29.764 | 19.834 / 21.182 | 1 / 1 | 18 / 10 |
| 同名目标拒绝 | 7.023 / 35.398 | 6.764 / 8.682 | 0 / 1（创建尝试 1 次） | 10 / 9 |
| 档案 | 26.439 / 27.166 | 26.177 / 28.599 | 1 / 1 | 27 / 22 |
| 任务 | 12.560 / 14.281 | 11.430 / 13.611 | 1 / 1 | 12 / 11 |

比对了正文、原捕获、目标身份关系、状态与通知。正常提交及丢回复均恰有两条捕获更新通知，已处理重交为零。重名时保留原目标文件，解除本次绑定并继续返回 `NAME_CONFLICT`。

Lead E2E 和 D12。用 1280×800 及 760×800 在桌面及独立 Web 对照收件项转换、目标即时入列、返回焦点与终态。

- `pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g '桌面与 Web 将捕获的 Markdown 直接写入笔记并保留关联|H05 收件转任务的描述可撤销重做'`

建议在 measurement 记录首次转换、重交和回复丢失三种工作量。P7 使用阶段一基线的读口，N5 长序列状态搜索和异常两次读取的同一观测点仍开放。

## ef11 任务列表与派遣回执

已验证优化。1,000 项任务每次列表少解析 1,000 份正文，接下来及分类筛选的完整 DTO 和顺序逐项相同。成对耗时差的中位数仍处于 A/A 波动区间；结论限于重复解析的消除。

`plugins/tasks/src/engine/task-dependencies.ts:21` 已解析用于图的正文，列表仅在同次仓储快照内复用。仓储扫描先排除重复 ID。恢复投影只覆盖旧分类、排序，仍保留同一正文（`task-recovery.ts:105`）。未来 schema 只读文件仍由列表投影解析。各筛选、行次序、评论引用及修订计算使用原输入并独立运行。改动涉及 `plugins/tasks/src/engine/service.ts:297`、`plugins/tasks/src/engine/task-dependencies.ts:68`、`plugins/tasks/test/service.test.ts:45`。

`dispatch.ts:723` 仍按首个受理记录回放，比较各阶段的输入修订，摘要读取 `dispatch.ts:1008`。目前 Notes 的改名共用事务在 `plugins/notes/src/engine/service.ts:536` 组装，第 81 行以原 frontmatter 字节加重写后的完整正文（含任务及评论区段）拼接。双链规则排除行内代码和围栏代码（`plugins/notes/src/shared/links-rewrite.ts:37`）。其他笔记走自己的全文重写分支，共用第 556 行同一个操作日志提交和每个文件的期望版本。把重写职责移入 Tasks 需覆盖写后故障、并发编辑和多文件回退。该跨域边界本轮保留。

定向单测

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/service.test.ts`，61 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/persistence-http.test.ts -t '旧派遣重传保持原身份|重复收件仅保留原评论|同 dispatchId 仍重交原记录'`，3 项通过，69 项筛除。

持共享锁分别执行 `node --expose-gc "$probe_dir/tasks.mjs" --aa` 和 `--ab`。1,000 项，两级分类、跨夹依赖、评论和代码区段。夹具 SHA-256 为 `e0b72e8a1856ad8c4055aecc14a12d7b76bd44b3c0e5868d69ae71806845d964`。[A/A](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/tasks-aa.out) · [A/B](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/tasks-ab.out)

| 入口 | A p50 / p95 | B p50 / p95 | A/B 成对差范围 |
| --- | ---: | ---: | ---: |
| 接下来（650 项） | 452.859 / 610.849 | 431.885 / 527.906 | −185.276 至 +23.518 |
| 分类筛选（100 项） | 449.872 / 546.997 | 435.625 / 512.420 | −92.527 至 +30.411 |
| 追加评论 | 844.807 / 1169.112 | 819.197 / 930.148 | −359.555 至 +101.311 |
| 人工完结或重开 | 1187.616 / 1431.668 | 1135.023 / 1340.357 | −346.595 至 +191.194 |
| 同派遣重交 | 0.701 / 1.482 | 0.802 / 1.523 | −0.786 至 +0.822 |

接下来和分类的 A/A 成对差范围分别为 −64.634 至 +367.481 ms 和 −91.140 至 +131.495 ms，A/B 成对中位差 −8.167 / −34.576 ms。V8 在计时区外确认正文解析调用 2,000 → 1,000。两侧接下来与分类均读 1,000 个文件共 1,062,527 字节，写入 0。代表性评论及状态样本分别读 3,003 / 4,003 次、各写 1 次。派遣重交读 1 条原回执，任务扫描和写入为零。异输入同派遣身份返回 `IDEMPOTENCY_MISMATCH`。摘要 p50 为 348.145 / 340.192 ms，样本范围 296.856–826.864 / 296.815–411.868 ms。

候选在本次请求中保留正文解析结果。首行投影开始的强制 GC 取样，5 对堆增量中位为 0.39 / 1.70 MiB，A 的范围 −0.91 至 +4.27 MiB，B 的范围 +0.39 至 +1.80 MiB。A/A 两侧中位均约 3.7 MiB；这些取样点波动较大，尚无稳定的整机内存结论。

Lead E2E 和 D12。用同一 1,000 项夹具在 1280×800 与 760×800 对照接下来、分类筛选和滚动、关系图首屏与终态、快速添加及派遣摘要。保持同一视口的连续帧及终态，记录首次反馈和减少动效。

- `pnpm e2e tests/e2e/perf.spec.ts -g '任务列表 1,000 行滚动：没有超过 50 ms 的长任务'`
- `pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '接下来、快速收集与完成历史|分类轨道与关系图共用依赖'`
- `pnpm e2e tests/e2e/workflows/tasks-motion-combo.spec.ts -g '阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列'`
- `pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g 'CLI 创建到派发回执与人工完成|前置解锁、有效截止与循环拒绝'`

候选 5 全量验收的基线记录中，同一滚动 spec 未通过，1,001 行下最大帧间隔 133 ms，超过 66 ms 有 6 次。单独用同夹具复测 A/B 后再判定渲染结果。[基线日志摘录](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/candidate5-tasks-scroll-observation.txt)

建议在 measurement 加上 1,000 项的服务层扫描计数，并与 Lead 的滚动/首屏口径一起报告。T1 仍需完整的多个派遣、乱序回复及重开，列表正文的同快照复用可另增等价条件。

## ef16 Git 历史及备份的工作量与保真

已验证优化。320 条受管版本的最新项比较由 2,235 次降至 319 次。近末次读取、强制 GC 后的 JS 堆增量中位由 26.67 MiB 降至 0.22 MiB。两侧完整读取、验证后作同一不写入判定。

`plugins/versioning/src/engine/managed-history.ts:35` 依原目录顺序验证全部对象。记录仅选比较器最先项，严格靠前才替换，排序键相等时保留原稳定排序的第一项。损坏的较早对象仍会阻断记录。时间线及 purge 保留按同一比较器的完整排序，避免部分失败时改变已处理对象顺序。改动是 `plugins/versioning/src/engine/managed-history.ts:49` 与 `plugins/versioning/test/history.test.ts:28`。

普通文件的 Git 临时 index 和条件更新保留。`history.ts:125` 从当前 HEAD 建独立树，比较完整树而非正文指纹。相同正文仍可能有不同执行位、命名检查点或正在恢复的意图。已有队列继续验证冻结字节再提交，并等 Git 更新成功后才清回执（`pending-history.ts:180`）。若生产轨迹证明同内容树比较或本地压缩是主要成本，再在只做准确树验证的前提下测量子进程是否可以减少。

定向单测

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/versioning/test/history.test.ts`，15 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/versioning/test/pending-history.engine.test.ts`，2 项通过。含退出或停用、Git 引用被锁、恢复冻结字节及已提交但未清回执的重开。

持共享锁分别执行 `node --expose-gc "$probe_dir/versioning.mjs" --aa` 和 `--ab`。夹具 SHA-256 为 `c7708c17da51e94454a258ce99bd1e860567dd8331f70410f81fbe875e196e8b`。[A/A](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/versioning-aa.out) · [A/B](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t296/versioning-ab.out)

| 入口 | A p50 / p95 | B p50 / p95 | A/B 成对差范围 |
| --- | ---: | ---: | ---: |
| 受管历史，同内容重写 | 85.594 / 90.713 | 76.551 / 92.137 | −19.115 至 +6.804 |
| 影子 Git 同内容 + 编辑 + 外部写入收尾 | 180.188 / 203.030 | 149.105 / 200.260 | −51.880 至 −0.042 |
| 备份导出 | 20.408 / 29.048 | 23.424 / 29.860 | −4.396 至 +7.978 |

受管历史 A/A 耗时成对差为 −88.920 至 +15.058 ms，A/B 的耗时中位差 −7.954 ms 仍在噪声范围内。两侧读取均为 321 个文件和 28,109,927 字节，写入 0。5 对独立受管取样中，A 的近末次读取堆增量范围 26.62–26.67 MiB，B 为 0.17–0.22 MiB。A/A 两侧中位均约 26.67 MiB。此观察点衡量用于选首的对象留存，整棵进程树的内存仍待实测。

影子 Git 对同内容照常起 6 个 Git 子进程，对两个实际写入各起 8 个，待处理文件为 1 个、330 字节，三版恢复字节完全一致。打开日志、VFS 与 Git 进程启动的噪声能影响合计时间，影子 Git 实现 A/B 相同。备份两侧均恢复并复验 18 个文件共 1,467,819 字节，压缩包中位 13,615 字节。导入 p50 为 11.145 / 9.330 ms，样本范围 8.899–15.366 / 8.251–11.758 ms。取消后均无半成品。暂存字节在恢复校验入口记录，Git 临时 index 的瞬时字节和正式备份策略端口另待复验。

Lead E2E 和 D12。用 1280×800 与 760×800 对照版本抽屉、选旧修订、恢复过程和终态，并核对冲突选择和备份导入的正式入口。

- `pnpm e2e tests/e2e/workflows/write-and-restore.spec.ts -g '写作与恢复：批注、版本、恢复，重开后一致'`
- `pnpm e2e:packaged tests/e2e/packaged/packaged.spec.ts -g '打包后：创建笔记并保存；新建任务并勾选；导出数据包'`

建议在 measurement 单列受管历史的按次堆增量、Git 子进程计数和导入压缩/暂存观察；G1 增补流式选择与稳定排序首项等价。V4 的真实备份策略端口、权限及故障矩阵仍待同版验收。
