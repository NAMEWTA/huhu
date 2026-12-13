# W01 · 离线词法检索

[原票](../tasks/01-local-search.md) · [源码交回](../../../../system/herdr-core/2026-12-13-alignment/t2rk/report01.md) · [分发联验](02-distribution.md)

2026-12-13 在 `alignment/wiki` 开工提交 `429675fd3cbb01436078e01055377609d304f8d3` 上核对 W01、02 合并的 51 份暂存差异。查看 Vault 词法搜索、Notes 装配、来源核对、模型传输、工具表与混合用例的替代断言。搜索以精确路径和有权语料上的 FTS 匹配合并，按根去重，临时索引在 finally 关闭。Wiki 读页的向量属性已去掉，可交给 W03 接入新修订。检查 apps、plugins、packages、scripts、tests/e2e、skills 和现行说明，移除服务名及两个能力名只在负向断言仍需识别。配套声明随 W02 一同生成。W04 的集合与契约 2、W09 的索引生命周期不在本次交回范围。

在 `alignment/wiki@eb7a359f08c0fd4327e808a854707d04fe60a0c9` 加 W03 在途差异上，用 `pnpm exec vitest run` 逐文件执行 `packages/vault/test/knowledge-lexical.test.ts` 通过 22/22、`plugins/notes/test/knowledge-local-search.engine.test.ts` 通过 3/3。覆盖同根修订不重复、三种模型状态下的本地查询、来源权限与撤销、取消和清理。原件在主检出的 `temp/dev/2026-12-12-markdown-wiki-memory/tasks/01-local-search/wiki-knowledge-{lexical,local-search}/`。

[独立审查](../../../../system/herdr-core/2026-12-13-alignment/t2s9/report02.md)发现现有通过样例不能排除刷新失败时保留旧词条、页外修订变化参与排名、清空后错误报告就绪以及集合字节预算偏差。正在补充反例，不据首轮结果签收。

[修复交回](../../../../system/herdr-core/2026-12-13-alignment/t2rm/report03.md)见 `97771b081`。含 W05 在途差异的 `wiki-*-r1` 逐文件执行 vault-index 29/29、knowledge-local-search 5/5。knowledge-forget 2/3，系统回收站删除后遗忘在第 186 行返回 NOT_FOUND，已转 W05，待复验。
