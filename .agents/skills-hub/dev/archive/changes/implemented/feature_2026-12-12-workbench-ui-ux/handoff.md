# 工作台 · U03 / U09 接续

**下一会话重点：在 alignment/ui@322fd662b 复核首页真实交互和终端回归。** [P7 确认记录](prototype-review.md) 和 [原型入口](prototype/index.html) 已随 main 版本化（63 份，指纹前缀 e4c2e1970ba2）。确认的是全部设计，不是产品验收。沿用 [动效](motion.md)、[规格](spec.md) 与 [原票](plan.md)。

- c0a57c74f、3aea5f3a6、a6b635a64 接入主题、外壳、导航。d70c75355 接入终端与历史；[U09](evidences/09-terminal.md) 初轮 workbench-motion 44/50，ee0d219e1 后 Lead 复测 50/50，比 worker 的未测回执更新。四处 E2E 未跑，复查历史修订绑定、次级项目 worktree 归属和远端拖放；另看 t2s9/report05.md 的导航反例。
- [U03](evidences/03-home.md) 的实际交回已在 322fd662b。先对照 t2rn/report03.md 重跑四个 dashboard 单测，再用真实菜单核对宽窄切换、焦点、挂载销毁及事件。补齐逐项展开、中断逆放、相邻边光和任务撤销。不要拿 main 的收件性能样本代替 UI 分支验证。
- Codex 01a26d91-f837-7cb2-b631-8967859ac983 行 1494–1550、01a26d92-2d8d-70d2-9311-0770a265b134 行 1360–1378：额度收束时仅交最小实现，不是任务完成。

## 建议使用的技能与接续提示

2026-12-14 10:15 +08:00，wta-ubuntu 换机暂停，未签收。使用 dev-handoff 读取 main 的 .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/handoff.md 和 [批次交接](../process_2026-12-13-program-system-alignment/handoff.md)，按其恢复检出、历史索引与[原件包](../process_2026-12-13-program-system-alignment/source/pause-20261214.zip)核对版本，重查资源后使用 dev-program、dev-verify 继续原票。
