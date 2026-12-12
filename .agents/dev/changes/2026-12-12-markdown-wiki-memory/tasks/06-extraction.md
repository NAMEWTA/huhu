# 06 从已授权会话增量提取可审核的 Markdown 候选

**待实施。** [S5](../spec.md#s5-写入提取与审核) · [A1](../archive.md#a1-输入与进度) · [Codex 提炼对照](../research/openai-codex.md)

**直接依赖**　[03](03-wiki-pages.md) 的候选写入、审核、安全检查与修订回执。交付从现有会话来源到可消费的提取结果。使用已存在的 extract 计划，主对话不等待。

**代码入口**　`plugins/notes/src/engine/knowledge/{ingestion,ingestion-store,admission,jobs,model}.ts`。保留 NativeHistory 身份、逐字引用和权限。替换只看最近片段或整路径完成标记的做法，持久化已完整处理的事件区间、根会话键、合格材料与无事实结果，供 07 使用。原始资料按授权保留，处理清单只引用已登记证据。候选和处理进度走同次发布。

## 验收

- [ ] 两台机器同名会话可区分，重复导入、分支继承、系统或工具回声不重复入数。未空闲、未完整、关闭保留、只准显式处理和撤权材料不进入自动模型请求。
- [ ] 让材料跨页、跨批且超过现有尾部截取长度，首条唯一事实最终能被核对。超预算、失败、取消及重开不漏不重。新增事件只处理差异，空结果有区间记录。
- [ ] 核对出站载荷和模型回包。错误引用、伪造标签和伪密钥不能进候选。合法提案显示原句与范围，拒绝后不会因重试自动重建，接纳后可按修订回读。

**验证入口**　`plugins/notes/test/knowledge-ingestion.test.ts`、`knowledge-model.test.ts`、`knowledge-jobs.engine.test.ts`。扩展 `tests/e2e/knowledge/evidence-ingestion.spec.ts` 的原句核对和撤权场景。
