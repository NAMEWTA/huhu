# 05 · 统一入口和 Web/H5 跨域接续

从默认助理的一句话完成查询、分工、审批、跟进和回报。

**直接依赖**　[09](09-channels-sharing-and-hosts.md) 授权来源回路；[15](15-hc-pi-projects.md) 项目回件及接手；[18](18-wiki-access.md) Wiki 权限与回执；[19](19-sharing-and-hosts.md) 分享及设备范围。

**实现边界**　整合各票已附带的 UI，负责跨模块深链、回跳和多端一致性。基于 Workbench 与共享 UI，不为手机另建授权或存储。涉及新界面的部分按新版体验取得对应确认，原 HTML 只用于已列明的行为。

[产品规格](../spec.md) P02、P05、P06、P08、P11–P18、P20、P22–P30 · [体验要求](../experience.md) · [历史原型边界](../prototype-review.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 桌面发起，关页后手机一次答复，回桌面进原工作树。主题、看板、当前分支、审批与计划不串。
- [ ] 长名称、窄屏、触控、键盘、读屏、放大、明暗、登录过期、并发编辑和无权限链接覆盖。
- [ ] 完整走查周报、私人记忆、整理 Wiki、写 Task 和项目委托。逐项比对实际工具、权限、受众与回执。

**验证**　[验收矩阵](../validation.md) T08、T11–T17、T19–T26。拟增定向用例 `plugins/bots/test/workbench.test.tsx`。Lead 在拟增 `tests/e2e/workflows/bots-journey.spec.ts` 核验「从默认助理到跨端验收」。

[返回 #29 实施计划](../plan.md)
