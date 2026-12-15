# 七项补验 · 保留失败再重放

**下一会话重点：核对 main 的 464da142e 收件优化与 087347b99 SSH 隔离，按动作验收。** [计划](plan.md) 和 [规格](spec.md) 不变，旧版 758a21e44 的结果不属于当前候选。

- [V01](evidences/01-web.md) / [V02](evidences/02-traces.md)：Lead 会话行 5644、5702–5709 和 replay-464da/status.tsv 对应 after 退出 1、paired 退出 2。浅色收件缩窄慢帧约 10.27%，任务详情关闭最高 35%。先读归档 replay-464da 下 costs.tsv、timeline.tsv、after.json、paired.json，按主题、动作、试次核查边界与布局，区分配对复查和绝对门槛；勿以外层脚本退出 0 判通过。新机按原票重建隔离 Web 1280 后再录制，不跨主机拼原始轮次。
- [V03](evidences/03-acceptance.md)：按归档 follow-up.tsv 和 source.sha256 复核旧 E2E 的 4 失败、63 跳过及 Vitest 的 2 失败、9 跳过。SSH 单例 1 passed（Lead 行 5656）不等于整组已过。逐一保留条件、复跑和本机无法执行项，最终以同一候选作整组验证。

## 建议使用的技能与接续提示

2026-12-14 10:15 +08:00，wta-ubuntu 换机暂停，未签收。使用 dev-handoff 读取 main 的 .agents/skills-hub/dev/archive/changes/implemented/process_2026-12-13-seven-integrated-verification/handoff.md 和 [批次交接](../process_2026-12-13-program-system-alignment/handoff.md)，按其恢复检出、历史索引与[原件包](../process_2026-12-13-program-system-alignment/source/pause-20261214.zip)核对版本，重查资源后使用 dev-program、dev-verify 继续原票。
