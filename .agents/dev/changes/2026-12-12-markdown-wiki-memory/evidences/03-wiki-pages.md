# W03 · Wiki 页面与记忆修订

[原票](../tasks/03-wiki-pages.md) · [源码交回](../../../../system/herdr-core/2026-12-13-alignment/t2rm/report02.md)

2026-12-13 回读 `alignment/wiki` 的 34 份提交前差异。工作期间 Lead 已推进 W01、02，实际基点为 `eb7a359f0`，差异副本在批次开工目录 `W03.patch`。集合绑定资料库和完整范围，正文保存到受管分区。按资源身份与修订重新核对，人工段落与生成证据分开，保留改名、冲突、发布恢复、同步和遗忘路径的测试。

W04 接小节、导航和联查，W05 接逐页治理，W06 接候选。全文权限及索引失效与 W01 修复一起复验，尚未验收跨端。

W03 提交 `cd83dd2759913247ff5a4d18e9f8cba2505a0b82`。`pnpm exec vitest run packages/contracts/test/knowledge.test.ts` 初次 14/15，发现删除 `knowledge.index.status`、`knowledge.index.rebuild` 后旧期望仍是 43。将期望对齐为 41 并明确断言两项不存在，复验 15/15。Notes 的 knowledge-publication 8/8、knowledge-catalog 8/8、knowledge-maintenance 7/7。逐文件原件在主检出 `temp/dev/2026-12-12-markdown-wiki-memory/tasks/03-wiki-pages/`，复测目录为 wiki-knowledge-count。

[独立审查](../../../../system/herdr-core/2026-12-13-alignment/t2s9/report04.md)发现外删一页会阻断其他页面重编、人工修改可被旧时间查询读到、小节使用整页事实、重复保存未更新治理标志。列为修正及联验条件，另需在真实重开路径验证幂等回执。

[五个文件修正](../../../../system/herdr-core/2026-12-13-alignment/t2w3/report01.md)见 `de0d9aeef`。含 W05 在途差异时 `wiki-knowledge-wiki-r1` 结果 1/9，失败项涉及改写受管页、删除、诊断与目录投影。须先隔离复核，不能签收。
