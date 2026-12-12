# 04 · 用真实 Pi 调用已选工具和技能

在原会话看到工具来源、实际结果和待答问题。

**直接依赖**　[03](03-session-run-and-recovery.md) 会话和代次；[11](11-shared-skills.md) 固定技能链接；[12](12-plugin-tool-policy.md) 受限工具目录与调用。

**实现边界**　负责会话受信扩展、资源冻结、受控入口、工具受理和 H5 问答绑定。验证本地真实扩展与独有随机标记。外部 MCP 由 13 消费相同边界。

[产品规格](../spec.md) P04–P07、P09、P23、P24 · [Pi 接入](../extensions.md) · [工具策略](../tools.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 安装、启用、实际加载、成功调用可分别证明，B 未选扩展无初始化；正文可按需读取，关闭发现后祖先配置不越界。
- [ ] select、confirm、input、editor 可在手机回答一次。问题早于 ACK、超时、仅 TUI、坏包或工具抛错均有真实结果。
- [ ] 真实模型执行一次允许的 Task 查询；对只查 Bot 的间接执行和临时扩权请求失败。中断后不盲重发。

**验证**　[验收矩阵](../validation.md) T04–T07、T19、T20。拟增定向用例 `plugins/bots/test/pi-bridge.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-tools.spec.ts` 核验「Pi 工具等待手机答复并原位恢复」。

[返回 #29 实施计划](../plan.md)
