# #25 P39、P36 行为核对

t2dp 交回 task02。P36 已通过。P39 的 Tasks 命令缺少产品注册，需 Lead 分配可写产品路径的实施者。E2E 定位改动提交为 `1b8e3f45530eb95a2a2297c1302d360e884bd825`。

## P39 的可重复原因

新 Vault 启动后 Tasks 默认激活。按 Ctrl+K，在“搜索模块、命令和内容”输入“新建任务”。Lead 的 plugin-shell-fixed.log 记录面板成功输入，在首次启用阶段的 5 秒内 14 次查询均返回零个选项。测试尚未进入停用阶段。

- `plugins/tasks/huhu-plugin.json` 的 contributes.commands 声明 tasks.new。
- `plugins/tasks/src/ui/index.tsx` 的 contributions 只导出 modules、homeWidgets 和 homeWidgetSource。`packages/workbench-app/src/workbench.tsx` 把这个对象直接传给 r.register(tasksUi)。
- `packages/workbench/src/contributions.ts` 从注册对象的 commands 填入工作台命令表。`CommandPalette.tsx` 将其中的命令投影为 role=option、data-group=command 的条目。作为第二来源的 plugins.commands.list 在 external-plugins.ts 中只列外部扩展命令。
- Tasks 页面内的“新建任务”按钮调起详细创建流程。工作台需要为清单所声明的 tasks.new 注册名为“新建任务”的可执行命令，绑定到此流程并沿用 Tasks 的启停过滤。

本轮仅调整 shell.spec.ts。先确认结果列表可见，在命令组内检查精确名称及出现次数，避免文件搜索结果同名引起误判。保留插件停用和恢复后的所有检查。产品注册补齐前，首次启用仍预期失败。

## 验证与缺口

- Lead 的 plugin-reminder-fixed.log 记录 P36/P37 通过，1 passed (38.3s)。plugin-shell-fixed.log 同时记录 P38、P42 通过。
- 本轮 git diff --check 通过。遵循 E2E 单写范围，实施者未运行 E2E、单测、类型检查或构建。
- 产品修复完成后，请 Lead 运行 `pnpm e2e tests/e2e/shell.spec.ts -g 'P39 插件开关与后台计数' --workers=1`。新定位和后续恢复阶段尚待实际验证。
