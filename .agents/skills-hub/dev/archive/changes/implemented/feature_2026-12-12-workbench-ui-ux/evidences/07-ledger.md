# U07 账本

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/07-ledger.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report06.md)

2026-12-14。已核对派遣、提交范围和 git show --check。a12de5aa3 覆盖业务月份、精度、报表、恢复预览和窄屏。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/07-ledger/。Windows 定向文件 win-motion-adoption 19/19（含 React act 警告待查）、win-money 2/2、win-report-charts 3/3、win-backup-engine 3/3。未测入口继续联验。

### Windows P7 操作复核

620535ef8 和 b846a126e 同模块构建。win-p7-domains-r2 账本创建、记一笔及调整卡片取消、财务笔记、分页面切换和读回通过。 取证原件在本成员临时目录 tasks/17-integration/，保留首次结果。视觉对照与整合验收另列于 [U17](17-integration.md)。

### Windows 切区与导入

f1f70fe92 和 dev-f1f70fe92/01-lead 的 P02 均在导入时超时。两账本原来的流水标题和日期完全相同，选择后仍可在旧账本上通过日期断言，03-lead 观察到尚无导入框。改用带账本名的唯一标题，在每次选择后核对目标行，再核对导入说明中的目标账本。04-books 通过，两次跨月查询、导入来源独立时区、跟随全局和取消后切回 UTC 均执行。另有 U05 缩放 125% 下两列排对但主体多滚动 6px，保留 0 滚动断言，调整记账表单双栏行间距，待重建验证。

U05 记账后总览及流水在 freeze-7eaf33526/11-native 复验通过，P02 两本账同一清单已核对。最终动效、抽屉关闭与拖拽见 [V01](../../process_2026-12-13-seven-integrated-verification/evidences/01-web.md)。
