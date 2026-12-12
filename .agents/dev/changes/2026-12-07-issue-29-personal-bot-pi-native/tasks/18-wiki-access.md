# 18 · 受权查询与整理 Wiki

让 Bot 在指定知识范围找证据、提出整理建议并返回知识库自己的引用。

**直接依赖**　[04](04-native-extensions-and-dialogs.md) 受限插件工具与问答。

**实现边界**　由 Notes 提供受限查询、提案与主人确认整理入口，复用 KnowledgeAccessGate。普通读取返回页面和引用位置，持久登记引用另验写权。先用已交付接口，依当期 Wiki 正式契约一次接线。私人记忆实现独立，05 联验。

[产品规格](../spec.md) P24、P27 · [两类记忆](../home.md) · [知识库接口](../tools.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 只查可得授权页及缺口，零 cite 写入。不可见正文、标题与计数均不可推断。
- [ ] 提案有来源；主人确认整理时有 Notes 回执。限制桌面的动作保留人工办理，不用 Bot 代理桌面。
- [ ] 禁用 Notes、撤权、内容修订和重放旧引用均有可见结果。知识库操作不写 Home 记忆。

**验证**　[验收矩阵](../validation.md) T20、T22 的 Wiki 部分。拟增定向用例 `plugins/notes/test/bot-knowledge-access.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-wiki.spec.ts` 核验「只查 Wiki 不登记引用」。

[返回 #29 实施计划](../plan.md)
