# U00 基线、参考冻结与原型确认

冻结 Windows 复现基线和参考项目的同状态截图，完成可交互原型并取得用户确认，作为后续各票的可见效果依据。

- **规格范围**　规格 §1–§8，审计全部 ID。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　无。
- **实施范围**　`temp/dev/2026-11-30-workbench-ux-repair/` 的基线截图；本 Change 的 `prototype/` 与 `prototype-review.md`（按 dev-prototype）。

当前实现与参考：[项目设计系统](../../../../../.agents/dev/notes/context/design-system.md) · [视觉基线工具](../../../../../tests/visual/fixture.ts)。

## 验收

- [ ] 在 Windows 安装包上按规格 §1 条件复现审计表每个 ID，记录缩放比例、窗口尺寸和实测原因（含 F1 两栏断点的实测宽度）。补巡检收件箱、保险箱、版本同步、设置、首页小组件，同类问题并入对应票。
- [ ] 拉取 React Aria、Super Productivity、HomiBook、one-mail、MCPHub 固定提交到 `temp/sources/`，截取各自同状态画面。
- [ ] 原型覆盖：共享骨架/卡片/表单对话框/数据表/日期组件，知识库属性与标签，任务列表与新建，账本总览与报表，邮件三栏，自动化表单，扩展卡片与能力目录。每页与参考截图并排，用户逐页确认或标出修改，记录版本。

## 验证入口

原型走查与用户确认记录；未确认的页面不得开始对应实现。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U00-baseline-prototype.md)
