# 07 合并重复记忆并安全归档过时条目

**待实施。** [A1–A4](../archive.md) · [S6](../spec.md#s6-定时归档) · [D5](../decisions.md#d5-归档审核与遗忘)

**直接依赖**　[04](04-recall.md) 的目录和短导航生成函数、[05](05-governance.md) 的治理复核与失效规则、[06](06-extraction.md) 的提取结果及消费键。先从现有手动整理入口交付一个完整归档批次。计划触发与跨入口显示归 08。

**代码入口**　Notes 的 `knowledge/{jobs,maintenance,maintenance-evidence,maintenance-policy,maintenance-work,memory-use,publication}.ts` 与 Wiki 待办。用范围、来源和版本固定工作清单，按现有预算领取和续做。核实无变化时省去生成请求。自动只合并有确定依据的等价条目，冲突和新的推断留待审。暂存、重试、取消和失去租约都要保全人工修订。最终一次发布切换页面、两份 Markdown 导航、失效依据、消费记录和业务回执。可重建的词法表按已提交修订更新，不参与业务提交。为 08 提供等待、无变化、失败和可续批次样本。

## 验收

- [ ] 对相同事实、不同范围同名事实、冲突、锁定、人工纠正、已替代、过期和无证据条目逐条核对处理原因。发布后当前页及引用正确，受控历史可追溯，未批准提案和过时断言不进入自动回忆。
- [ ] 无变更时不调模型，不改正文。只修失效链接时不重编无关主题。重编需求交 Wiki 计划，既有人工段落不变。
- [ ] 用至少两批材料模拟日预算不足、失败重试、租约易主、提交前改文件、撤权、遗忘、中断与回执丢失。对照磁盘哈希、消费记录和重开后的查询，确认没有部分发布或重复归档。
- [ ] 已发布但未更新词法表即中断，重开后只用已发布修订。按 [A5](../archive.md#a5-验收时间线) 复核缺口和重建结果。先用故障夹具核对发布边界，整合时与 [09](09-lexical-reuse.md) 联验。

**验证入口**　`plugins/notes/test/knowledge-maintenance.test.ts`、`knowledge-maintenance.engine.test.ts`、`knowledge-publication.test.ts`、`knowledge-skills.engine.test.ts`。在 `tests/e2e/knowledge/memory-maintenance.spec.ts` 补“归档保留人工修订且可查看替代关系”。
