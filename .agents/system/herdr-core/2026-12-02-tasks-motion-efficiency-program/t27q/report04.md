# Tasks 关系图、详情与批量模式原型 v2 回执

- 执行人 Herdr Core `t27q`，对应 [task04.md](task04.md)。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `58fcab16`。修改留在共享工作树，由 Lead 统一提交。
- 执行状态 `blocked`。详情依赖交互、文件夹页头溢出菜单和图的 ELK 原型间距仍待确认可写范围。排队的 task05 等 task04 完成后开始。

## 逐状态交付

| 状态 | 修前问题 | 此次修改与原型依据 |
| --- | --- | --- |
| `tasks-graph` | 大画布居中，缺少连线列表，可做节点为粉色。 | 左上取景，画布按 ELK 内容收紧，上限 26rem。横排节点宽 150px、高 54px，可做为绿底绿描边，等待为灰描边。工具条为「连线」「显示已完成」图标文字按钮。新增可用键盘展开的「查看连线（N）」，删边用已有双端点确认。按决策 B8 和 D12 保留 React Flow、ELK worker、按需加载和键盘操作。 [组件](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskGraphView.tsx:120) · [样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/task-graph.css:14) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:354) |
| `tasks-graph-narrow` | 竖排居中，工具条至节点有大片空白。 | 窄屏节点宽度上限 116px，切换方向后用新布局从左上重新取景，连线时按画布大小缩放。ELK 节点间距和 24px 内边距由独立文件设置，仍待调整。 [组件](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskGraphView.tsx:94) · [ELK 布局](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/graph-layout.ts:75) · [原型样式](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/style.css:837) |
| `tasks-detail` | 任务类型、属性层级和内容结构与原型不同。 | 属性区显示分类、可做时间、截止和提醒，头部显示「人工任务」或「Agent 任务」。继承截止显示后续任务名和相对日期，可打开后续项。描述卡带编辑按钮，Markdown 原文移至活动折叠区。前置和后续卡、添加后续和移除确认待改依赖面板。 [属性](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDetail.tsx:238) · [描述](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDetail.tsx:309) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:457) |
| `tasks-detail-narrow-dark` | 引用为弱强调文本，原型有强调色文档链接。 | 相关资源用 Paperclip 图标、橙色强调链接和独立卡片，保留缺失文档的禁用和提示，标签跟在卡片之后。依赖面板缺口同宽屏。 [链接](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDetail.tsx:319) · [样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:1290) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:499) |
| `tasks-batch` | 页头仍显示文件夹名，计数在右侧，删除底色过重。 | 页标题改为「已选 N 项」，为读屏保留选中计数，工具条改为透明底文字按钮，删除用语义文字色。批量选择时收起依赖轨道。工具条仍为原有文案和顺序。 [页头](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksModule.tsx:450) · [样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:958) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:434) |
| `tasks-rails` | 页头常驻「批量选择」和「手工排序」。 | 列表轨道用主题绿色。移入现有分类操作菜单待确认，两个入口仍在页头。 [轨道](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:1403) · [页头](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksModule.tsx:549) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:142) |
| `tasks-chain` | 父行露出折叠箭头和省略号，后续状态偏长。 | 常态仅显示折叠箭头。额外行操作可用键盘聚焦或悬停触达，触摸按 Q4 使用现有滑动。后续行用「可衔接」「另需 N 项」等短状态，保留完整原因提示。 [后续行](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskRows.tsx:140) · [样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:999) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:209) |

## 验证与重采

通过共享 `verify.lock` 逐文件执行 `pnpm exec vitest run <文件>`，4 个定向单测文件共 91 项通过。关系图 25，任务模块 47，链式行 10，轨道列表 9。`git diff --check` 通过。

在派发单规定的只读时段结束后更新了 `tasks-layout.spec.ts` 的「分类轨道与关系图共用依赖」。检查键盘展开连线列表，按真实关系按钮断言删边结果，避免误命中下拉候选项。 [E2E 改动](/home/wta/projects/huhu-program-work/tests/e2e/workflows/tasks-layout.spec.ts:229)

未运行 E2E、构建、lint、knip 或截图采集。待改动合齐后，Lead 重跑上述 E2E，并重采复审表中全部七个状态。入口进菜单后需同步 `visual-stage1.spec.ts` 的批量状态采集步骤。依赖交互变更后需同步 `task-journey.spec.ts` 的添加和移除步骤。 [上一轮断言日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass6/tl-graph.log) · [修前视觉审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews/b1.md)

## 待 Lead 确认的可写文件

`TaskDependencyPanel.tsx` 管理依赖交互，`TaskFolderMenu.tsx` 管理分类操作菜单，`TaskOrganization.tsx` 包含批量动作按钮，`graph-layout.ts` 向 ELK 传入间距和内边距。派发单的可写清单未列入这四个文件，已请求确认这些文件中与 task04 对应的区域。

## Lead 验收

### Lead 授权后的补齐

执行状态更新为 `done`。详情「前置」「后续」拆为独立卡片，两侧均可从原生选择对话框添加关系。移除前展示两个端点，焦点先放在「取消」，成功后移至同侧添加按钮。移除使用打开确认框时的图版本，版本变动时提示重新确认。添加和移除沿用同一写入口。 [详情关系](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDependencyPanel.tsx:16) · [原型添加流程](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/actions.js:483)

文件夹列表页头保留列表/关系图切换及溢出按钮，「批量选择」「手工排序」进入该页的分类操作菜单。批量常用动作使用原型短文案及顺序，选中未完成和已完成项目时仍可选择「完成」或「重开」，保持现有混合状态操作。 [菜单调用](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksModule.tsx:796) · [分类菜单](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskFolderMenu.tsx:29) · [批量工具条](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskOrganization.tsx:75)

ELK 内边距改为 14px，横排与竖排的节点间距分别为 26px 和 20px。实际 ELK 排版单测核对三节点链的坐标和总尺寸。 [ELK 参数](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/graph-layout.ts:70) · [排版单测](/home/wta/projects/huhu-program-work/plugins/tasks/test/task-graph-layout.test.ts:29)

追加范围使用共享 `verify.lock` 逐文件验证。`tasks-module.test.tsx` 48 项通过，含添加两侧关系、确认及取消移除、焦点恢复和菜单入口。`task-graph-layout.test.ts` 7 项通过。合计 task04 的 5 个定向单测文件共 99 项通过。`git diff --check` 通过。

已经同步 `task-journey.spec.ts` 的详情和文件夹批量步骤，以及 `visual-stage1.spec.ts` 的批量截图入口。需 Lead 运行 `tasks-layout.spec.ts` 的「分类轨道与关系图共用依赖」、`task-journey.spec.ts` 的「前置解锁、有效截止与循环拒绝」「复制分类、批量串联和删除恢复」及包含 NX10 详情依赖设置的用例，并重采本报告表中七个状态。E2E、构建、lint、knip 及截图采集未运行。 [任务旅程](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:1715) · [NX10 依赖步骤](/home/wta/projects/huhu-program-work/tests/e2e/workflows/task-journey.spec.ts:1997) · [批量采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:299)
