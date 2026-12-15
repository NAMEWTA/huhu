# U05 任务

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/05-tasks.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。dec2140225f694db4b942df912fc0a4daed8f47b 共 23 个文件，覆盖录入、计划、完成撤销和日历关系图。另须实测快速切换与撤销并发。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

在 dec214022 上逐文件跑回执的 10 份定向测试，原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/05-tasks/u05-win-*。首轮 207 过 1 败。task-rows 期待详情切换重算 8 行，实测 2。6b67391ec 已将分组从 8/12 改为 2/2，旧测试未更新。将按 65 项中应更新的具体任务核对。tasks-module 有 act 警告，保留原始输出。

e2303e51af52824e418114a364e6b23e5c68563e 按具体 ID 检查首组、末组和跨组选择，保留焦点及后续链路断言。u05-win-rows-r1 复验 15/15。累计涉及 208 项，包含与 U03 重复的首页 3 项。

### Windows P7 操作复核

b846a126e 构建，win-p7-knowledge。U05 首轮 2/3，分类创建、录入位置、项目菜单、依赖图、空搜索与收起导航通过。清除筛选后原列表在弹窗关闭前已可见，直接按 Enter 未打开任务。win-p7-knowledge-r2 先等弹窗退出再聚焦并按键，详情 ID、标题、Escape、撤销、已完成和日历同路径复测通过。 取证原件在本成员临时目录 tasks/17-integration/，保留首次结果。视觉对照与整合验收另列于 [U17](17-integration.md)。

### Windows 引用索引

只读纯文本在 win-refs-red 中意外请求索引。改为富文本实际挂载时才订阅，删除转发文件。win-refs-green 84/84，含轻量只读页、Wiki 链接委托与编辑，win-refs-panel 7/7。integration/windows-1214/refs-check 直接运行 tsc 时主树缺 vendor 声明，Cordis 和 Cosmokit 源码报错。按根脚本在 vendor-decl 串行生成三包声明后 refs-check-r2 通过，未更改编译选项。V01 待实测。

### Windows 回焦与缩窗 · 2026-12-15

联合 freeze-92ea5b2a9/11-touch 实测。U05 保存后焦点在表单卸载时落回正文的情况，现移到详情标题，Escape 返回原任务，日历核日期。U16 横竖屏保留草稿、标题完整可见，保存后桌面同库读回。日历缩到 320 后仍能可信按下、抬起和点击。11-fixture 的 T3 在点击之前只有 81.557% 可见，原件 probe-t3b/run.log 证实 [顾问判断](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1fn/report02.md)。390 宽时行宽 360，前置 126，删除 96，实际位置 222 且 data-open 成立。行面左移 96，标题左侧裁去 45，剩 199 / 244。保留 100% 标题可见与一次可信激活断言。
