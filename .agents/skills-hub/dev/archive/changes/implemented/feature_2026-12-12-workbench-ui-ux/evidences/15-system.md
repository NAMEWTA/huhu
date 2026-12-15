# U15 健康和设置

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/15-system.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report10.md)

2026-12-14。已核对派遣、提交范围和 git show --check。85bc80550 已交回检查结果、日志设置联动、通知筛选、设置检索和重建取消流程。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

2026-12-14，Windows，temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/15-system/win-system，system-motion.test.tsx 19/19。待真实引擎交互及 P7 对照。

2026-12-14。主线 27415998a 加本轮修改，原件 tasks/15-system/win-stagger 19/19，覆盖健康中心状态与取消。240 ms 等待行和 25 ms 逐项时序仍待浏览器量测。 真实交互与整仓验收待执行。

### Windows P7 操作

b846a126e 构建。U17 win-p7-shell 的四主题明暗切换、系统与五插件设置通过。win-p7-shell-r2 先清空搜索再关闭，减少动效、紧凑与触摸密度、字号两端及大字号目录复测通过。健康首轮缺 HomeCLI 只返回 5 项，次轮无真实事件来源。win-p7-shell-r3 显式启用插件、通过 inbox.capture 写入并检查来源，6 项诊断、通知、清除筛选和存储定位通过。
