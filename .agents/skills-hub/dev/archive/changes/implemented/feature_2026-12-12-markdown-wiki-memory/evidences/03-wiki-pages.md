# W03 · Wiki 页面与记忆修订

[原票](../tasks/03-wiki-pages.md) · [源码交回](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rm/report02.md)

2026-12-13 回读 `alignment/wiki` 的 34 份提交前差异。工作期间 Lead 已推进 W01、02，实际基点为 `eb7a359f0`，差异副本在批次开工目录 `W03.patch`。集合绑定资料库和完整范围，正文保存到受管分区。按资源身份与修订重新核对，人工段落与生成证据分开，保留改名、冲突、发布恢复、同步和遗忘路径的测试。

W04 接小节、导航和联查，W05 接逐页治理，W06 接候选。全文权限及索引失效与 W01 修复一起复验，尚未验收跨端。

W03 提交 `cd83dd2759913247ff5a4d18e9f8cba2505a0b82`。`pnpm exec vitest run packages/contracts/test/knowledge.test.ts` 初次 14/15，发现删除 `knowledge.index.status`、`knowledge.index.rebuild` 后旧期望仍是 43。将期望对齐为 41 并明确断言两项不存在，复验 15/15。Notes 的 knowledge-publication 8/8、knowledge-catalog 8/8、knowledge-maintenance 7/7。逐文件原件在主检出 `temp/dev/2026-12-12-markdown-wiki-memory/tasks/03-wiki-pages/`，复测目录为 wiki-knowledge-count。

[独立审查](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report04.md)发现外删一页会阻断其他页面重编、人工修改可被旧时间查询读到、小节使用整页事实、重复保存未更新治理标志。列为修正及联验条件，另需在真实重开路径验证幂等回执。

[五个文件修正](../../../../../../tools/herdr-core/2026-12-13-alignment/t2w3/report01.md)见 `de0d9aeef`。含 W05 在途差异时 `wiki-knowledge-wiki-r1` 结果 1/9，失败项涉及改写受管页、删除、诊断与目录投影。须先隔离复核，不能签收。

## Windows 复现 · 2026-12-14

检出 `alignment/wiki@782b4baba007db4a630a477ed2402b378ff3def7`。Windows x64，Node 24.21.0，pnpm 12.10.1，Vitest 3.2.7。原件根为 `temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/03-wiki-pages/`，每轮保留 argv、head、run.log 和 exit。旧机 115 项原件的 SHA-256 已核验。只重跑交接单指定的三个用例，未选用例不计通过。

- `win-base` 三例失败。外删后目录已去掉 A，受邀 Web 检索 B 却返回空数组。用例退出时目录更新尚未完成，保留了多文件操作需要复核的记录。人工保存返回 NOT_FOUND。六来源的分页用例 30 秒超时，当时包含 54 步的发布操作尚在准备中。
- `win-r1` 人工保存与 knownAt 读回通过。另两例在登记来源时中断，结果未知。单独执行的 `win-registration-diag` 在重编时找不到计划，分页超时。
- `win-durable-diag` 记录到三个触发点。人工发布改变内容修订时授权策略未变。页面显示成功与调度器释放上轮计划有时间差。Windows 在替换 `.huhu/notes/identities.json` 时返回 EPERM，调用栈进入 VaultFiles.replaceChecked。分页用例并未到达内容断言。针对机械盘的 Windows 夹具单独调整持久写入等待时间，保留原样本、内容断言和性能判据，并要求前一轮调度和关联效果已完成。

- win-kernel 4/4，通过错误回执、授权换代等检查。win-vault-replace 选中的 Windows 占用与外改用例 1/1。win-r2 外删和人工修订通过。分页仍有一次登记时结果未知，带诊断单跑 win-r2-more 通过，用时 45.57 秒。保留首轮失败，不认定偶发问题已关闭。Windows 机械盘功能夹具按原时限的四倍等待持久提交和发布，不修改任何产品超时、内容判据或性能预算。

win-durable-file 整文件 419.60 s，4/9。外删、knownAt、分页和恢复通过。原子构建在第 165 行未取得 REVISION_UNAVAILABLE，失败隔离、混合增量和 Git 同步分别在 374、552、743 行再次编译返回 NOT_FOUND，精确遗忘 518 行导出包遇到 VERSION_CONFLICT。此次保留内部夹具日志以核实临时占用，没有出现登记失败。

- win-scheduler 复测五项，通过首次原子发布、Git 同步。两项再次编译已越过计划占用点，分别在保存未发布的生成段草稿和识别含积压的 skipped 调度终态时失败。备份栈落在 knowledgePackageSelection，能够读取已提交的新指针，提交凭据尚未写完。
- win-proof 新增跨实例等待提交凭据的测试通过。整文件 8/9，并发 CAS 用例超过 5 秒。win-proof-r1 仅用命令行 --testTimeout=20000 复跑 9/9，CAS 耗时 4869 ms。win-proof-engine 精确遗忘后的备份与恢复、混合集合均通过，18 个来源中 17 个完成首次提取，增量只提取新来源并复核 1 个主题。首轮和增量分别 25470、9516 ms，属于功能夹具记录。
- win-draft-gate 和 win-draft 均在未接纳的生成区编辑后返回 NOT_FOUND。保存时已核实版本，输出重新投影时未带版本。win-draft-gate-r1 回执及读取边界断言通过，另一例在替换网关 tool-access.json 时出现 EPERM，整文件 3/4。Windows 文件占用仍待复核。

## Windows 整文件复验 · 2026-12-14

alignment/wiki 831d9cc7ade57068aca11c6eeade052628500b16。原始路径同上，按子目录的 head、changes、argv、exit 和 run.log 核对。仅为 Windows 定向结果。

- win-draft-r1 的并发失败隔离与草稿 1/1。win-replace-r2 选定一次替换遇占用和外改 1/1，win-draft-gate-r2 内核知识访问 4/4。Windows 替换 EPERM 只短时有限重试，每次重新核对目标和授权。草稿回执限精确版本与所有者，不开放普通读取。
- win-published 发布与提交凭据 9/9。Windows 并发 CAS 功能测试单独限时 20 秒，保留相同断言，未设置命令行超时。备份等待同库写者完成提交凭据后再核对。
- win-joined 的 knowledge-wiki.engine.test.ts 共 9/9，473.61 秒。外部删除、历史时点、逐行追证、并发、遗忘、恢复、导出与 Git 同步均通过。混合夹具 18 份来源，首次提取 17 次、26011 ms，增量提取 1 次、1 个主题、9646 ms。模型调用分别为 19、3 次。这是功能观测，未用于性能签收。
- 该提交仍是 W04 联查前的语义。首例中的过期降级将随契约 2 整体替换，需改验缺口和显式追证。完整 S8、组合 01、独立审查及最终候选复验未运行。

### Windows 整合回查 · 2026-12-15

knowledge-wiki.engine 12/12，knowledge-document-policy 6/6，knowledge-publication 9/9，knowledge-detail-pane 18/18。F5 的 wiki-first-build 与 wiki-maintenance 失败，F6 逐名复查均已通过，核对来源、并发编辑和从版本面板恢复人工内容。用新契约结果覆盖早期九例的结论，保留早期原件。

按[联合异常账](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)追到 integration/windows-1214/freeze-92ea5b2a9/08-audit/results.json 的文件和 refs，以及 mapping/rows.json 的完整标题、首次结果与复测。跨构建只沿用未受后续改动影响的断言。

### 2026-12-15 · 生成后立即外删

首轮 CI 的 Linux 发行作业 152243229399 与一般作业 152243229168 均在 A 删除后留下目录链接。Windows 增加独立的仅父目录通知场景，禁用该例的原生监听，真实删除 A 并只发布父目录事件。ci-2c42d046a/wiki-red 在原 10 秒磁盘断言失败。原生路径仍即时删除，不等待监听预热。2e8dad771 合并同一批目录提示，复用受管目录相关性检查，只核对知识文档，不触发全库来源发现。Linux 补订阅完成后再通知相应子树，覆盖订阅切换期间尚未进入快照的页面。

wiki-green 2/2。freeze-2e8dad771 的 wiki 13/13，watcher 11 过、3 条件跳过，含仅 Linux 执行的补订阅测试。11-wiki 的 M09a、M9b 两条实机通过。旧目录引用失效、B 授权检索、增量及全量重编断言均保留。原件在组合 04 的 Windows 原件根。

### 2026-12-15 · v0.0.6 外部删除复验

[前版 macOS 普通 CI](https://github.com/NAMEWTA/huhu/actions/runs/49468299105/job/152282208955) 在删除 A 后仍读到目录链接。该日志能说明结果，无法还原底层事件序列。Windows 禁用该用例的原生监听，删除已发布的文件且不发送任何通知，在 wiki-red 重现相同的目录超时。另在 bulk-red 同时删除 A、B，单页修复仍会因读取另一个缺失页面而放弃更新目录。

读取已发布页面发现文件缺失时，继续拒绝旧内容，向既有串行队列提交文档复核。同一轮同步读取共用一次扫描。重写目录时，同时检查同一轮扫描未检出该身份、原路径确已消失、原发布仍承认这份文档。保留改名、冲突和目录草稿的保护。只读库不写入。没有文件通知也没有后续读取时，不保证后台立即发现删除。

Windows 的 wiki-final 首轮 3/4，双删后磁盘两条链接均已消失，首次读取时新版目录尚未可见。保留磁盘断言，另等待接口返回与初始引用不同的同一目录，新断言在 bulk-green 通过 1/1。合计 4 个不同场景通过，覆盖原生通知、只有父目录通知、完全没有通知和一次删除两页。只有父目录通知的用例在再次调用页面接口前先检查目录。单删保留对 B 的授权检索和两种重编译，双删保留目录并移除两条链接。原件位于 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/v006/`。
