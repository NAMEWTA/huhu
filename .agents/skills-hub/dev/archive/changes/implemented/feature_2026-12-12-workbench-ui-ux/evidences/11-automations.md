# U11 自动化

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/11-automations.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report08.md)

2026-12-14。已核对派遣、提交范围和 git show --check。d02653f5c 交回计划目录、批量启停、运行记录和知识整理详情。两份测试尾部空行另行修正。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## Windows 单文件初验

原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/11-automations/。win-motion-adoption 17/17、win-runs-panel 4/4、win-plan-presentation 4/4。win-plan-journal-recovery 首轮 21/22，Windows 下 chmod 0555 后目录仍可写，Vault 没有进入临时状态目录。f1fe3ed02 在 Windows 上仅对打开只读查看器时的原元数据目录 W_OK 检查模拟 EACCES。保留真实 SQLite、原文件字节一致、无认领和调度、待执行记录不变及状态目录为空的检查。win-read-only 单例通过，win-recovery-r1 整文件 22/22。四个文件共 47 项，跨入口归档、E2E 及整合复核待做。

### Windows P7 操作复核

620535ef8 和 b846a126e 同模块构建。win-p7-domains-r2 自动化预览、保存、取消暂停通过。 取证原件在本成员临时目录 tasks/17-integration/，保留首次结果。视觉对照与整合验收另列于 [U17](17-integration.md)。
