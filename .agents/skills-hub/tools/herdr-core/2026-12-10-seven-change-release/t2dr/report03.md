# UI08 作者边界夹具

提交 `c4cd3f7bf6c9864c1a4d0ac7565b8ede1b54924b`。Lead 在共享验证锁下运行单文件，1/1 通过。22 处预期违规中，现行被测生产规则命中 3 处，共 4 条诊断；其余 19 处漏报。UI08 总门禁仍待统一切换。

## 夹具与复用

- `scripts/fixtures/ui-author.mjs` 导出 8 个实际输入路径、各自的独立源文本与按行登记的预期诊断、替代入口。内容只在临时 Git 目录中展开。总切换可直接消费导出数据。
- `scripts/ui-author-fixtures.test.mjs` 使用生产 Oxlint、Stylelint 配置，以及颜色、CSS 分层和归属脚本，比对实际路径、行号和规则。当前命令为 `/tmp/huhu-seven-run 12 node --test scripts/ui-author-fixtures.test.mjs`。
- 合法的公开表单按钮与标签、业务网格与核心间距、拖动列宽、ECharts 读取核心角色绘图均通过。账本工具栏违规和合法绘图放在同一个输入文件，能检验整文件豁免的错误。表单按 Modern Web Guidance 保留可见名称和标签关联。

## 实跑命中与漏报

下列行号均指临时目录展开的夹具输入。完整逐行结果见 [Lead 验证日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui08-c4cd-fixtures.log)。

| 输入 | 当前命中 | 当前漏报 |
| --- | --- | --- |
| `plugins/tasks/src/ui/TaskQuickAdd.tsx` | 第 7 行，手写页面骨架 | 第 4–6、8 行，原生按钮、可点击 div、仿按钮、内联圆角 |
| `plugins/tasks/src/ui/TaskFolderMenu.tsx` | 0 | 第 1–3 行，裸浮层、Toast、公共包转出的底层浮层 |
| `plugins/tasks/src/ui/TaskGraphView.tsx` | 第 4 行，JS 硬编码颜色 | 第 1–3 行，工具栏 SVG 着色、运行时着色与动效 |
| `plugins/tasks/src/ui/tasks.css` | 第 8 行，颜色脚本与 Stylelint 均检出硬编码颜色 | 第 3–7 行，Token 重定义、共享按钮覆盖、主题分支、颜色别名和私有动效 |
| `plugins/ledger/src/ui/LedgerChart.tsx` | 0 | 第 6 行，画布外工具栏使用角色色私自着色 |
| `packages/ui/src/styles/components/btn.css` | 0 | 第 3–5 行，按插件 ID、业务类或页面标题反向设置共享按钮外观 |

## 未运行

全仓 lint、CI、浏览器及十插件生产路径验收留给整合阶段。此次提交仅含独立夹具和定向单测。
