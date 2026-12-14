# W03 · Wiki 页面与记忆修订

[原票](../tasks/03-wiki-pages.md) · [源码交回](../../../../tools/herdr-core/2026-12-13-alignment/t2rm/report02.md)

2026-12-13 回读 `alignment/wiki` 的 34 份提交前差异。工作期间 Lead 已推进 W01、02，实际基点为 `eb7a359f0`，差异副本在批次开工目录 `W03.patch`。集合绑定资料库和完整范围，正文保存到受管分区。按资源身份与修订重新核对，人工段落与生成证据分开，保留改名、冲突、发布恢复、同步和遗忘路径的测试。

W04 接小节、导航和联查，W05 接逐页治理，W06 接候选。全文权限及索引失效与 W01 修复一起复验，尚未验收跨端。

W03 提交 `cd83dd2759913247ff5a4d18e9f8cba2505a0b82`。`pnpm exec vitest run packages/contracts/test/knowledge.test.ts` 初次 14/15，发现删除 `knowledge.index.status`、`knowledge.index.rebuild` 后旧期望仍是 43。将期望对齐为 41 并明确断言两项不存在，复验 15/15。Notes 的 knowledge-publication 8/8、knowledge-catalog 8/8、knowledge-maintenance 7/7。逐文件原件在主检出 `temp/dev/2026-12-12-markdown-wiki-memory/tasks/03-wiki-pages/`，复测目录为 wiki-knowledge-count。

[独立审查](../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report04.md)发现外删一页会阻断其他页面重编、人工修改可被旧时间查询读到、小节使用整页事实、重复保存未更新治理标志。列为修正及联验条件，另需在真实重开路径验证幂等回执。

[五个文件修正](../../../../tools/herdr-core/2026-12-13-alignment/t2w3/report01.md)见 `de0d9aeef`。含 W05 在途差异时 `wiki-knowledge-wiki-r1` 结果 1/9，失败项涉及改写受管页、删除、诊断与目录投影。须先隔离复核，不能签收。

## Windows 复现 · 2026-12-14

检出 `alignment/wiki@782b4baba007db4a630a477ed2402b378ff3def7`。Windows x64，Node 24.21.0，pnpm 12.10.1，Vitest 3.2.7。原件根为 `temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/03-wiki-pages/`，每轮保留 argv、head、run.log 和 exit。旧机 115 项原件的 SHA-256 已核验。只重跑交接单指定的三个用例，未选用例不计通过。

- `win-base` 三例失败。外删后目录已去掉 A，受邀 Web 检索 B 却返回空数组。用例退出时目录更新尚未完成，保留了多文件操作需要复核的记录。人工保存返回 NOT_FOUND。六来源的分页用例 30 秒超时，当时包含 54 步的发布操作尚在准备中。
- `win-r1` 人工保存与 knownAt 读回通过。另两例在登记来源时中断，结果未知。单独执行的 `win-registration-diag` 在重编时找不到计划，分页超时。
- `win-durable-diag` 记录到三个触发点。人工发布改变内容修订时授权策略未变。页面显示成功与调度器释放上轮计划有时间差。Windows 在替换 `.huhu/notes/identities.json` 时返回 EPERM，调用栈进入 VaultFiles.replaceChecked。分页用例并未到达内容断言。针对机械盘的 Windows 夹具单独调整持久写入等待时间，保留原样本、内容断言和性能判据，并要求前一轮调度和关联效果已完成。

- win-kernel 4/4，通过错误回执、授权换代等检查。win-vault-replace 选中的 Windows 占用与外改用例 1/1。win-r2 外删和人工修订通过。分页仍有一次登记时结果未知，带诊断单跑 win-r2-more 通过，用时 45.57 秒。保留首轮失败，不认定偶发问题已关闭。Windows 机械盘功能夹具按原时限的四倍等待持久提交和发布，不修改任何产品超时、内容判据或性能预算。

win-durable-file 整文件 419.60 s，4/9。外删、knownAt、分页和恢复通过。原子构建在第 165 行未取得 REVISION_UNAVAILABLE，失败隔离、混合增量和 Git 同步分别在 374、552、743 行再次编译返回 NOT_FOUND，精确遗忘 518 行导出包遇到 VERSION_CONFLICT。此次保留内部夹具日志以核实临时占用，没有出现登记失败。
