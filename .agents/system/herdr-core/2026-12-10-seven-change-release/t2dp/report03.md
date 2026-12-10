# #25 P39 Tasks 命令产品修复

t2dp 已完成 task03 实施。提交 `61de105b4c1aed4ccf0c6191a79a45521f858506`。Lead t2dd 已明确将共享工作台注册点及对应 settings-pages 单测交本票接线，后续 #21/UX 可从此提交接手。

## 操作与实现

在首页按 Ctrl+K（macOS 为 Cmd+K），输入“新建任务”并选择命令，工作台进入 Tasks，打开与任务页加号相同的详细编辑器。若任务页尚在初次加载，待 Vault 读写状态就绪后交给该实例处理。原有快速创建、详细草稿、所属分类、日历日期及只读限制共用原实现。工作台的命令贡献绑定 Tasks，沿用插件启停过滤及现有导航离场检查。

P39 现在在启用和恢复时均从面板点击唯一命令，检查“新建任务”对话框及任务名称输入焦点，取消后继续检查卡片、任务页、能力与提醒投递。停用时在可见的命令列表中要求零项。

## 已测

两份定向 Vitest 通过，分别用 `/tmp/huhu-seven-run 12 pnpm exec vitest run <file>` 串行执行。

- `plugins/tasks/test/tasks-module.test.tsx`，55/55。新增用例覆盖导航回调、模块首次等待时区与重复请求最终只有一个编辑器。日志为 `temp/dev/2026-12-10-seven-release/tasks-command-unit.log`。
- `packages/workbench-app/test/settings-pages.test.ts`，7/7。日志为 `temp/dev/2026-12-10-seven-release/tasks-command-registration-unit.log`。
- 这六份提交文件的 git diff --check 通过。

## 待 Lead 运行

按派发分工，此提交的桌面构建、类型检查与 E2E 由 Lead 执行。重建集成候选后，用 `pnpm e2e tests/e2e/shell.spec.ts -g 'P39 插件开关与后台计数' --workers=1` 检查真实命令执行、启停与后台计数。
