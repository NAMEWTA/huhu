# 01 移除向量运行时，离线检索仍可用

**待实施，直接依赖无。** [S1](../spec.md#s1-完整撤掉向量搜索) · [逐层删除清单](../reuse.md) · [不兼容决定](../decisions.md#d1-一次替换)

删除向量搜索、精确余弦回退及专用服务和能力，消除模型配置与查询的耦合。用现有受限语料证明精确和词法搜索独立可用。此票负责清单中 01 的全部生产调用者、契约、客户端、测试和约束文案。保留通用索引重建、凭据与生成请求。

**代码入口**　从 `plugins/notes/src/engine/index.ts` 的服务装配反查 `knowledge/{recall,search,search-index,jobs,model,model-settings,capabilities}.ts` 与 `wiki/read.ts`。同步修改 Vault 导出、Kernel 传输、contracts、插件清单和知识库 UI。不得保留空实现或恒为 off 的字段。交出本地文本匹配函数及无向量的响应样例，最终 Wiki 选页由 04 接续。

## 验收

- [ ] 无模型、已配置模型和模型断网三种条件下，相同授权下的繁简中文、单字、英文和精确文档命中一致。记录查询期间零模型请求，读源发生变化后不返回旧片段。
- [ ] 桌面与 CLI/MCP 目录无两项旧索引能力，旧设置输入失败，表单、结果、遗忘报告均无向量字段。生成调用仍遵守端点与密钥约束。
- [ ] 删除专用向量测试及模拟服务。保留排名前的权限过滤、根去重、词法重建和取消的可观察断言。

**验证入口**　拟新增 `packages/vault/test/knowledge-lexical.test.ts` 和 `plugins/notes/test/knowledge-local-search.engine.test.ts`。复查 `plugins/notes/test/` 的 `knowledge-model.test.ts`、`domain-exposure.engine.test.ts`、`crossfade-views.test.tsx`。编写 `tests/e2e/knowledge/local-search.spec.ts` 用例“离线检索与无向量设置”，交 Lead 执行。
