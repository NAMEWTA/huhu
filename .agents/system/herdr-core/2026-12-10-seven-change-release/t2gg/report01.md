# 笔记编辑器与批注终验回归回执

- 派发身份：Lead t2dd，执行者 t2gg，[task01.md](task01.md)，共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release。
- 执行结果：done，代码已交回，候选运行验收待 Lead。
- 工作目录：/home/wta/projects/huhu/.agents/dev/worktree/seven-editor-geometry
- 基线：08836acc16b5d003582c425ac2e166ccd0e429ad。提交：e3ca4e88ee747917a7ac19d65480abc6d79b95ae（batch/seven-editor-geometry）。提交后三个本票文件均已保存，工作树干净。

## 失败与修改

主检出 temp/dev/2026-12-10-seven-release/targeted-08836acc16b5d003582c425ac2e166ccd0e429ad/repaired.log 及 repaired/results/knowledge-editor-s3-toolbar-F07*/trace.zip 的 test.trace 显示六个宽度都失败。800、1024 px 从 150% 开始，1280、1439、1440、1920 px 从 200% 开始。首个失败组合均为详情关闭、选大纲。菜单打开前工具栏中心命中、尺寸与溢出断言通过；点击笔记操作、看见菜单和导出命令后，文档详情的中心首次失去命中。原 trace 没有记录遮挡节点。

NoteDocument 从工具栏额外传入四个命令，NoteContextMenu 再拼接文件命令。共享浮层以几乎整段视口高度限制菜单，在锚点两侧都容纳不下长菜单时会把浮层向视口内夹紧，覆盖同行按钮。修改仅为这个入口设置菜单高度上限，从浮层可用视口中扣除按钮高度后取半并预留锚点间隙，沿用共享菜单的滚动、命令、关闭与焦点行为。Modern Web Guidance 的工具栏指南用于核对溢出菜单与相邻操作的放置。文件树菜单沿用原布局。

E2E 的 clickCenter 现在在失败时报告 CSS 坐标和实际命中的元素。六个原视口、四档真实 Chromium 缩放、四种详情/批注状态、实际鼠标点击和批注编辑框命中断言均保留。

## 已核对与未运行

- git diff --check 通过。复查基线运行记录，comments-edge-rail D02、comments-s4 D03/D06、i18n-zh-hans H03 两项均通过；本域该批新增失败均在 F07。
- 按派发单，本 worker 未运行单测、E2E、构建或截图。上述通过来自基线，不能替代候选验收。
- Lead 复验：tests/e2e/knowledge/editor-s3-toolbar.spec.ts 的六个 F07 矩阵（96 格），以及 1280px 详情专项。批注复核用 tests/e2e/knowledge/comments-edge-rail.spec.ts 的 D02 和 comments-s4.spec.ts 的 D03、D06。
