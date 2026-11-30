# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t241
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report04.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M06-hybrid-search.md
- 执行结果 — done

## 成果与运行指针

- 分支 — `wave/knowledge`。实现提交 `c3e271e94aca92805858b02ef09247bac06d5c5e`，实施报告提交 `8adfb16226109906f8f0eb8c995f71e9063b3d9c`。
- 在授权后的当前修订集合中运行 FTS5/BM25 和 sqlite-vec KNN，按名次 RRF 并按根证据去重。片段从已核验原文取得，模型等待期间重查治理与修订。加入 10,000 条权限外近邻后，许可范围内的排名与小库一致。
- `knowledge.index.status/rebuild` 提供代次、积压、模型空间和降级原因。取消保留上一可用代次。接入 M7a 的索引计划和模型端口，同时配置 Linux x64、macOS arm64、Windows x64 安装包的 ASAR 外扩展位置及 SHA-256。
- 定向验证 — `pnpm exec vitest run <单个文件>` 依次运行冻结 BM25、混合检索、知识契约、代次与取消、Engine 混合检索、原召回与索引计划，共 7 文件、27 项通过。四个改动包 `@huhu/contracts`、`@huhu/vault`、`@huhu/plugin-notes`、`@huhu/desktop` 分别通过 `pnpm --filter <包名> run typecheck`。原始日志、逐条命令与性能数据见实施报告，附件目录为 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M06-hybrid-search/`。
- Lead 待跑 — `tests/e2e/knowledge/hybrid-search.spec.ts` 的「M06 真实桌面向量召回限定作用域，来源修订变更后立即排除旧命中」。开发版准备命令为 `node scripts/fetch-knowledge-vector.mjs linux-x64`。本次用 Node 24 加载 Linux 发布扩展，真实 Electron utilityProcess 装载布局已有 M0 证据。
- 未验证（用户自测）— Windows、macOS、release 打包和三平台包内向量与离线词法。正式模型质量与费用待独立实测。冻结夹具 RRF 的 Recall@5 与 BM25 同为 0.9444，MRR@5 为 0.9167，低于 BM25 的 0.9444。

## 阻碍与接续

M8 尚待接入。已开放 `knowledgeSearchIndex.purgeEntities`，供 M8 在耐久墓碑提交后清理受影响实体的派生定位和向量。索引投影保存在内存，由启用的索引计划或手动操作重建。M5 在共享契约文件中的改动保留在工作区，M6 只提交索引相关区段。暂无交付阻碍。

## Lead 验收

清单：t241 task04.md → done（派发层面）。hybrid-search E2E 由 Lead 运行。后续：task05.md（#19 08，在 wave-remote）。
