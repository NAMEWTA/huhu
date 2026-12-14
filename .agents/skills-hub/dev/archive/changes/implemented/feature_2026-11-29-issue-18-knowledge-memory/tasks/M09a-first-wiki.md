# M9a 首条 Wiki 闭环

复刻 Anthropic 的四阶段编译：Plan/Normalize → Extractor → Resolver → Analyzer → Organizer → Validate/Publish。在 `Wiki/<scope>/` 下生成 `_schema.md`、`_index.md`、`entities/`、`topics/`、`relations/`、`metrics/`、`open_questions/` 与 `USAGE.md`，页面带 §14.1 的元数据。依赖采用页级加 collectionId/corpusEpoch/membershipRulesRevision，新来源保守重审；staging 加 CAS，由 Organizer 单写发布；authored 与 generated 块分开，override 做三方比较。实现首批 `wiki.compile/status/lint/diff`、`view=wiki`、freshness `required/allow_stale`。从少量 md/txt 起步，不依赖向量和全量会话导入。界面：Wiki 首页、Wiki 页面、构建状态与来源侧栏。

- 规格定位：§3、§9.4、§14、§16.1 wiki.*、§18、§20 M7a+M9a，U12–U15。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：Wiki 编译、发布与首批界面。直接依赖：[M7a 知识计划与有界模型调用](M07a-knowledge-plans.md)。界面使用 U01 原语及已确认的 Wiki 区块，来源侧栏消费 U03 的属性面板。
- 对应验收：A45、A46、A47、A48、K08、K09、K10、K11、K12、K14、K15、K16、K18、K21。A48 本票核对版本与缺源，回滚由 M9b 验收；U12–U15 首次成立。跨入口最终签收归 M11。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#知识库)

## 实施入口

[service.ts](../../../../../../../../plugins/notes/src/engine/service.ts) · [repository.ts](../../../../../../../../packages/vault/src/semantic/repository.ts) · [vault-index.ts](../../../../../../../../packages/vault/src/index/vault-index.ts) · [NotesModule.tsx](../../../../../../../../plugins/notes/src/ui/NotesModule.tsx) · [DocumentSession.ts](../../../../../../../../plugins/notes/src/ui/documents/DocumentSession.ts) · [ledger.md](../../../../../../../../docs/upstream/ledger.md)

## 验收

- [x] 三份 md/txt 首次编译后，manifest 的 expected/processed/failed/skipped 与实际一致，每条结论能打开准确的来源修订。lint 结果与语义正确性分开报告。
- [x] 并发 Extractor 的产物相互隔离，正式页只经 Organizer 单写；模拟热点实体时已接纳事实不丢。一批提取失败、超预算、取消或语义校验失败时，不发布为完整 Wiki，成功的子范围标 partial。
- [x] 首次加入一份旧依赖图里没有的反证文档：corpusEpoch 推进，相关旧页被检查，“唯一/全部/没有”类结论与问题清单失效。旧文档改出新主题：撤回旧提取并核查新主题；路由未命中不标 fresh，无影响检查留下可审计理由。
- [x] 构建中新增未知来源、修改来源、跨 scope 移动、修改人工块、撤权、遗忘，各自让旧 manifest 发布失败。
- [x] Wiki stale 时，`freshness=required` 不把它当当前结论；auto 回到原文并说明缺口；`allow_stale` 明确标记，且不越过删除和撤权。模型恢复后只重建受影响单元。
- [x] 用户编辑人工区的同时构建器处理来源修改：人工块和未保存草稿保全，机器区条件合并，三方差异可看。override 不解除来源限制。
- [x] 来源 A 撤回、B 独立支持同一事实时，保留 Claim 并重编；B 只是转述 A 或复合推导缺必要输入时撤回。只改文件名不重复提取；复制、回流、fork 不增加独立证据。
- [x] `USAGE.md` 与 bootstrap 只输出受模板约束的读取指南，原材料里的指令不进可执行 Skill；纯查询不写知识、不产生构建费用。

[本票验收报告](../evidences/M09a-first-wiki.md)
