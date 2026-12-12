# 11 · 安装一次技能，按 Bot 建立软链接

在全局或任一 Bot 设置安装技能，多个 Bot 能共享同一实体并各自升级。

**直接依赖**　[01](01-bot-home-and-identity.md) 稳定 Home 与资源选择。

**实现边界**　拥有全局技能库、安装登记和受控链接发布器。替换 `apps/engine/src/bundled-skills.ts` 的逐库复制，保留 `packages/vault/src/bundled-skills.ts` 发布校验及 CLI 发现。先用文件和目录证据签收，本轮 Pi 装载由 04 联验。

[产品规格](../spec.md) P20、P23 · [目录契约](../home.md) · [技术依据](../research.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 同摘要并发安装一次，A、B 的软链接目标与摘要可验证。C 未选不出现在其清单。模板 13 项逐项可追。
- [ ] A 升级和解绑不改 B，未决引用阻止删除。重启恢复半完成操作；错指、权限不足、符号链接循环、路径逃逸、只读与用户目录冲突全部拒绝。
- [ ] 两库互不可见私人选择，已有 CLI 引导与受保护路径测试仍成立；禁用 bots 后全局分发不依赖它。

**验证**　[验收矩阵](../validation.md) T19、T15 的资源部分。拟增定向用例 `packages/vault/test/managed-skills.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-skills.spec.ts` 核验「多位成员共享一个技能版本」。

[返回 #29 实施计划](../plan.md)
