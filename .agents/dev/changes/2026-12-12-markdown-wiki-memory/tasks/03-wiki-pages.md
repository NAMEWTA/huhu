# 03 在同一个 Wiki 中保存、手改和重开记忆

**[文档读写实现已交回](../evidences/03-wiki-pages.md)，待联验。** [S2](../spec.md#s2-一套可编辑的-markdown-页面) · [S5](../spec.md#s5-写入提取与审核) · [文件与治理决定](../decisions.md#d2-一套文档两种导航用途)

所有者明确保存或审核后，从同一集合的 Markdown 页读回正文、条件、出处和版本。候选、历史和活动页分别受控。提供根据 ID、修订和授权获取文档的入口、按预期版本写入及订阅失效的契约，给后续读写票使用。即便没有 Wiki 编译产物，也能以完整范围找到已保存的记忆。

**代码入口**　`packages/contracts/src/kinds/{index,knowledge}.ts`、`packages/vault/src/semantic/repository.ts`、Notes 的 `knowledge/{catalog,memory,publication,evidence-filter}.ts`、`wiki/{store,compiler,read}.ts` 与现有 Notes 编辑入口。语义扫描要按分区和种类分派，避免把相邻类型当成损坏页面。统一根、受管键和修订格式，移除分立根和独立 JSON 正文读取。新建来源和手改文件共用安全检查。保留人工段落、选文定位、锁定、时态和更正历史。提供标题、别名、YAML 标签、小节、正文、链接文字和对应证据边界。交出可核验的稳定 ID、内容哈希、修订、旧新路径与删除状态。发布通知仅提示更新，回读仍核对当前字节。

## 验收

- [ ] 空库创建记忆，重试相同意图，重开后只见一页。无模型也可保存、读取和纠错。删除可重建索引后仍能读到相同字节与来源。候选经审核才能成为有效结论。
- [ ] 外部改正文、改名、删除、伪造权限、并发编辑冲突、重复 ID、同名已有根、软链接和无效 YAML 分别按 S2 接纳或隔离。旧修订不会冒充当前内容，失败不覆盖人工文件。
- [ ] 只在人工小节写入新词，接纳后可按同一修订取到搜索用文本和小节。禁止借用相邻事实的原句。关闭观察或延迟通知，同大小外改或删除也先拒绝旧值。
- [ ] 在准备、写页和提交后分别模拟中断。重开只见一个完整版本，稳定回执和文件哈希对应。删除旧代码不触碰原有项目文件。

**验证入口**　复用 `packages/contracts/test/knowledge.test.ts`、`plugins/notes/test/knowledge-{catalog,publication,recall.engine,wiki.engine}.test.ts` 对应文件。在 `tests/e2e/knowledge/unified-recall.spec.ts` 增加“外部编辑 Wiki 记忆并重开”，由 Lead 复测 `wiki-maintenance.spec.ts` 的人工段落。
