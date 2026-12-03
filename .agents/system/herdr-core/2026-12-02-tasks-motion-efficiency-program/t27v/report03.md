# t27v 任务 03 执行回执

- 执行终端 `t27v`，派发单 `task03.md`，状态 `done`。三条用例等待 Lead 实跑。
- 工作树 `feat/tasks-motion-efficiency`，底提交 `58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6`。改动留在共享工作树，由 Lead 统一提交。
- [派发单](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/task03.md) · [UI 实施回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md) · [断言变更依据](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md:41)

## 三处断言

- **mo10 SSH 窄窗。** 从「SSH 面板」对话框的「关闭」按钮退出，等待对话框收起并检查焦点恢复到「面板」。四个页签仍在「SSH 面板」的 aside 中，保留原有的「隧道」「传输」「文件」切换，补查「监控」可见。通知抽屉与同一终端会话的断言保留。 [lifecycle.spec.ts](/home/wta/projects/huhu-program-work/tests/e2e/ssh/lifecycle.spec.ts:375) · [ConnectionWorkspace.tsx](/home/wta/projects/huhu-program-work/plugins/ssh/src/ui/ConnectionWorkspace.tsx:462)
- **候选看板。** 专注卡翻背后核对标题「专注 · 参数」、推荐尺寸「3 × 2」与来源「工作台」。后续的已添加按钮与其他卡片添加入口继续验证可用性。 [dashboard-appearance-package.spec.ts](/home/wta/projects/huhu-program-work/tests/e2e/workflows/dashboard-appearance-package.spec.ts:143) · [DashboardCatalog.tsx](/home/wta/projects/huhu-program-work/packages/workbench/src/home/DashboardCatalog.tsx:62)
- **L3 账单导入。** 从核对步返回后，检查「账单来源」选择框获焦。继续检查返回核对后保留行处理结果。 [ledger.spec.ts](/home/wta/projects/huhu-program-work/tests/e2e/workflows/ledger.spec.ts:168) · [ImportWizard.tsx](/home/wta/projects/huhu-program-work/plugins/ledger/src/ui/ImportWizard.tsx:159)

## 发现检查

三条命令经共享验证锁串行执行。各退出 0，均返回 `Total: 1 test in 1 file`。

```bash
pnpm exec playwright test --list tests/e2e/ssh/lifecycle.spec.ts --grep 'mo10 SSH 窄窗目录返回恢复焦点，工具切换和通知抽屉保留原终端'
pnpm exec playwright test --list tests/e2e/workflows/dashboard-appearance-package.spec.ts --grep '候选看板：卡片目录翻卡与单列长按排序、取消、保存失败重试和重开读回'
pnpm exec playwright test --list tests/e2e/workflows/ledger.spec.ts --grep 'L3 独立 Web 导入四种账单、保留真实重复消费并导出筛选结果'
```

`git diff --check` 已通过。实际 E2E 待 Lead 执行，看板用例需固定候选包与隔离环境。

## Lead 验收
