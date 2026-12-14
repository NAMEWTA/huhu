# 08 · 从 Bot 建立统一时间计划

主人可以安排周期周报、群主题工作和私人记忆整理，在自动化中心管理同一计划。

**直接依赖**　[14](14-private-memory.md) 无工具整理动作；[17](17-teams-and-threads.md) 群主题和成员校验。

**实现边界**　只在现有 Automations 注册 Bot 动作；复用 Workbench 计划预览、发生、效果和检查。任务模板、扫描与提醒仍由 Tasks 实现。本票负责时间计划，事件源另由 16 接入。

[产品规格](../spec.md) P15、P16、P18、P20、P29 · [发生与副作用](../dispatch.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 一次性、间隔、日历与 cron 计划预览时区、成员、动作与回报目的地。模板计划暂停，批准后统一编辑、运行、暂停、恢复及删除。
- [ ] 同一发生不重复建单或派工。纯摘要零 Task，既有开放项可关联，多项写入各有回执。验证漏跑、跨时区、暂停、失效目标和用户显式再发一次。
- [ ] 手动和定时整理共用同一授权与提案。Pi 主动巡看不可用时给出原因，不能混作整理通过。

**验证**　[验收矩阵](../validation.md) T13–T15、T24。拟增定向用例 `plugins/automations/test/bot-plans.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-plans.spec.ts` 核验「同一发生只写一份任务」。

[返回 #29 实施计划](../plan.md)
