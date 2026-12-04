# Task: Stage 1 Linux 视觉对照 · 第四轮 b1+b2

- **终端**：`t27r`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27r/report04.md`（只写执行状态与结论指针）；**结论文件**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/b1.md`、`/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/b2.md`。
- **只读任务**：不改代码、不跑命令以外的构建或测试；不派发其他 agent。
- **输入**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/batches/b1.txt`、`/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/batches/b2.txt` 列出的每张 `*.pair.jpg`（左：已确认原型 v2；右：Linux Electron 实机，同一状态）。状态定义见 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md`；原型确认范围见 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md` 与 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md`。

## 判定方法
逐张打开图片，对照左原型判断右侧实机是否按原型落位。只判可见画面，不判交互。
- **PASS**：布局、控件、层级、间距、配色与原型一致；样本数据、日期、外壳（实机有工作台标签栏、图标栏、状态栏，原型是简化外壳）差异不计。
- **P1**：可见的样式/布局/组件偏差，用户能看出与原型不同，但功能入口齐全（例如控件换成原生 select、缺少原型中的图标或分组样式、卡片样式不同）。
- **P0**：原型中的主要区域、控件或状态在实机缺失、错位、被裁切、空白或明显未实现。
states.md 中标注 `Prototype reference` 的四张只比照通用交互样式。

## 输出
每批一个文件：表格「对照图 | 结论 | 画面依据（具体指出哪个区域、什么不同）」，末尾合计 PASS/P1/P0。每条依据要具体到控件或区域，便于实施者修复。写完结论文件和报告后，在终端输出一行 `DONE t27r`。

- 这是修复后的第四轮。上一轮结论在 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews/`，供参照，但以本轮图片为准独立判断。
- 本轮 39 张全部出图。上一轮结论 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r3/`。
