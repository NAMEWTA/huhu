# C4 · 任务原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `393046c68c0773275876563f9abddd733862a90515f66936bd80ac46b111f69a`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 收件台 | `tasksView`、`inboxView`、`taskDetail` | 需你拍板与今日待办分组，未回复时保留问题。检查逐任务草稿、答复、交付、人工结案及撤销。 |
| 四级派发 | `targetPicker`、`#step0` 至 `#step3` | 从快速记录选择目标，逐级核对机器、项目、CLI、会话和派发结果。 |
| 动作与通知 | `tasksAction`、`mail`、`snooze` | 停用邮件后显示原因，重新启用后执行示例动作并查看回执。区分稍后、归档通知和完成任务。 |
| 任务板与视图 | `taskBoard`、`move` | 移动卡片，切换日历与分类空间。键盘快捷键只在非输入区处理。 |

## 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。切换任务保留草稿，快速答复，模拟交付，D 完成和 Z 撤销，稍后，邮件停用与动作回执，新建及四级派发，移动卡片并切换视图。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

## 确认记录

当前没有针对本版本的用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。
