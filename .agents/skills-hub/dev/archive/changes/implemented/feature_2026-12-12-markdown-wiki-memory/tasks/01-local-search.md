# 01 移除向量运行时，离线检索仍可用

**[源码已交回，待实测](../evidences/01-local-search.md)，直接依赖无。** [S1](../spec.md#s1-完整撤掉向量搜索) · [逐层删除清单](../reuse.md) · [不兼容决定](../decisions.md#d1-一次替换)

删除向量搜索、精确余弦回退及专用服务和能力，消除模型配置与查询的耦合。用现有受限语料证明精确和词法搜索独立可用。此票负责清单中 01 的全部生产调用者、契约、客户端、测试和约束文案。保留通用全文索引的搜索、重建、清理与取消，保留生成凭据和生成请求。

**代码入口**　从 `plugins/notes/src/engine/index.ts` 的服务装配反查 `knowledge/{recall,search,search-index,jobs,model,model-settings,capabilities}.ts` 与 `wiki/read.ts`。同步修改 Vault 导出、Kernel 传输、contracts、插件清单和知识库 UI。不得保留空实现或恒为 off 的字段。保留 `KnowledgeLexicalIndex`、中文词典和受限语料匹配。`knowledge.jobs.run(stage=index)` 只重建 Vault 文本索引。遗忘清理项 `index` 保留。交出本地匹配和有权、无权、同根与缺口的响应样本。04 负责最终集合、路由和版本切换，09 负责表的生命周期。

## 验收

- [ ] 用[工作台 J05 与 J13](../../feature_2026-12-12-workbench-ui-ux/spec.md)的入口核对设置、来源与权限。替换混合用例时同步更新[性能对照表](../../refactor_2026-12-08-whole-system-performance/validation.md)的测试链接。将无向量构件清单交 02，两票同批切换。
- [ ] 无模型、已配置模型和模型断网三种条件下，相同授权下的繁简中文、单字、英文和精确文档命中一致。记录查询期间零模型请求，读源发生变化后不返回旧片段。
- [ ] 从注册端删除 `knowledge.index.status` 及桌面专属 `knowledge.index.rebuild`。按[逐名清单](../tools.md)核对注册项 48→46，可开放项 23→22，默认均不开。CLI/MCP 原本就不能看到重建工具。旧设置输入失败，表单、结果、遗忘报告均无向量字段。生成调用仍遵守端点与密钥约束。
- [ ] 删除专用向量测试及模拟服务。保留排名前的权限过滤、根去重、词法重建和取消的可观察断言。查同一原笔记，`vault.search` 仍按正文命中，显式 `raw` 能给修订引用。不能以 Wiki 是否编译为前置条件。

**验证入口**　拟新增 `packages/vault/test/knowledge-lexical.test.ts` 和 `plugins/notes/test/knowledge-local-search.engine.test.ts`。复查 `plugins/notes/test/` 的 `knowledge-model.test.ts`、`domain-exposure.engine.test.ts`、`crossfade-views.test.tsx`。编写 `tests/e2e/knowledge/local-search.spec.ts` 用例“离线检索与无向量设置”，交 Lead 执行。
