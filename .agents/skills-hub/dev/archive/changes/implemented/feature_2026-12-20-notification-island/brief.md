# 顶部通知灵动岛

2026-12-20 已随 [v0.0.14](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.14) 交付。查看[验收与归档](evidence.md)和[交互原型](prototype/index.html)。

2026-12-20，HUHU 工作台的新功能开发。使用者在写作、终端或任务处理中想快速看到未读数量、查看提醒并回到来源。现有面包屑右侧的小铃铛只显示圆点，打开后需要转向屏幕右缘看整列抽屉。目标是在窗口上方中央点一次，从原处展开可操作的通知列表。

## 本次委托和交付

- 用户在本次会话指定执行最新新功能开发剧本，调研灵动岛，先交付完整 Change 与原型，再直接实施。用户明确委托设计，不需要逐版确认。补充决定为打 v0.0.14 标签，校验五份制品并公开发布。
- [决策与范围](decisions.md) · [行为规格](spec.md) · [复用调查](reuse.md) · [交互原型](prototype/index.html) · [原型记录](prototype-review.md) · [实施计划](plan.md)
- 仅改变手动查看通知的入口与展开体验。系统通知、定时提醒、健康中心的查询与删除、外部调用者的权限和资料库格式保持原样。保留原有通知数据。

## 本轮执行身份

NAMEWTA/huhu，基线 `a408b31b863d08fdecd92564609ff243c449a916`，已用 fetch 与远端 main 核对。[new-feature](https://github.com/NAMEWTA/huhu/blob/a408b31b863d08fdecd92564609ff243c449a916/.agents/skills-hub/tools/playbooks/new-feature.md) 和同提交的 `common/delivery.md`、`common/quality.md` 以及 `.agents/skills/<名称>/SKILL.md` 为执行依据。Codex Lead 在 Windows 单机独占本票写入，任务分支 `feature/2026-12-20-notification-island`，主检出下 `temp/skills-hub/worktree/island`。未派发 worker。使用 tools-playbook、dev-huhu-mode、dev-worktree、dev-workflow、dev-intake、zh-modern-web-guidance、dev-spec、dev-prototype、dev-plan、dev-build、dev-review、dev-verify、dev-archive 与 ops-deploy、ops-execute。仅本轮工作树的 Git 进程按 Windows 文件权限以普通文件检出链接，提交保持原始链接类型。
