# 17 · 团队、群主题和本人待办

用户能在同一群的两个主题分别点名成员，追踪问题与交接。

**直接依赖**　[07](07-collaboration-and-work.md) 单人工作项与请求关联。

**实现边界**　负责本地组成员、主题、轮次、提及、定向收件、活动与本人请求查询。提供群主题目标资格检查，跨主机组由 19 联验。

[产品规格](../spec.md) P12–P14、P30 · [分派](../dispatch.md) · [工作台](../experience.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 同一帖子只唤醒被点名成员一次，答复回原帖；status 不等待，question 和 handoff 按各自语义办理。
- [ ] 排序、改名、加入、移除、停止和删组可核对。旧成员不能继续领取；无权读取他人 asks 或从数量反推隐私。
- [ ] 有等待的主题与其他主题互不影响；防循环和预算耗尽可解释，不能以转派扩大授权。

**验证**　[验收矩阵](../validation.md) T11、T12、T25。拟增定向用例 `plugins/bots/test/group-threads.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-groups.spec.ts` 核验「移除成员后拒绝旧帖子投放」。

[返回 #29 实施计划](../plan.md)
