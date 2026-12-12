# 14 · 在无 Wiki 环境保留私人记忆

主人可让一位 Bot 记住偏好，复查来源、修改、遗忘并审核整理差异。

**直接依赖**　[04](04-native-extensions-and-dialogs.md) 有工具和无工具的受控会话。

**实现边界**　只写 Bot Home 与自身状态。对主人私聊、共享及后台会话分别装配。实现手动无工具整理和可复用的整理动作，定时注册归 08。

[产品规格](../spec.md) P16、P26 · [私人记忆](../home.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 禁用 Notes 时记住随机内容，新私聊可读；同名 Bot、群、转派、计划和项目均无访问。
- [ ] 手改与整理并发不覆盖，审核可拒绝、撤回编辑受版本约束。遗忘不会经重索引、提案或原会话恢复。
- [ ] 模型自动推断只出提案。整理会话不可访问工具或 MCP。全程对 Notes 零写入。

**验证**　[验收矩阵](../validation.md) T15、T22 的私人部分。拟增定向用例 `plugins/bots/test/private-memory.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-memory.spec.ts` 核验「关闭知识库后私人记忆独立工作」。

[返回 #29 实施计划](../plan.md)
