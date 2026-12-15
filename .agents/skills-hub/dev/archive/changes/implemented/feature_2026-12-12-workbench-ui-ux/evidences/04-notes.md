# U04 笔记与档案

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/04-notes.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d7/report03.md)

2026-12-14。已核对派遣、提交范围和 git show --check。479bf6dc1821db2e2e7ae5099c1ff0d04dcbe37b 交回 25 个文件，涵盖新建、查找、目录、知识检索。W04 契约和授权样本仍待联调。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## Windows 定向回归

2026-12-14，alignment/ui 228e1dd50。原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/04-notes/win-<文件主名>/，每项独立 vitest run，保留 head、changes、argv、exit 与 run.log。按回执顺序 settings-pages 7、workbench-plugin-filter 1、archive-browser 12、knowledge-detail-pane 8、archive-directory 2、archive-type-editor 4、shell-state 8、document-session 120、explorer-deps 11、attach 9。共 182/182。该分支仍使用 Wiki、记忆分开的请求。联合排名、原文边界和受邀授权将按 W04 在集成候选上重新核对。实际 E2E、视觉和独立审查均未运行。

## W04 工作台 · 交回待验

[原票](../tasks/04-notes.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report05.md)

2026-12-14。已核对派遣、提交范围和 git show --check。bec7c8302、345904223 和 ffbf4f0da 接入契约 2、只读历史、审核分页和撤权清理。徽标在有下一页时显示下界。引擎合并后要复跑 knowledge-detail-pane、crossfade-views 以及 W04 后端用例。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## Windows · 工作台与 Wiki 首批集成

e4fd51990，原件 2026-12-13-program-system-alignment/integration/windows-1214/merge-ui/。冲突在 KnowledgeAgent、KnowledgeSearch、crossfade-views.test.tsx。保留集合和词法路由、提取后的结果组件、查询次数和索引状态断言。crossfade 10/10，detail 14/14。notes 首轮查出移动对话框 busy 未定义和夹具宿主类型，修正后 r1-notes 通过。workbench、mail 类型通过，tasks 首轮发现日历 tabIndex 类型缺失，修正后 r1-tasks 通过。首轮 build 因账本备份 JSX 括号失败，修正后 build-r1 通过。r1-ledger 发现双击声明遗漏，仅补类型后 r2-ledger 通过。各命令的 tree 记录实际暂存树，完整复验待最终候选。真实入口和独立复核发现待验。

2026-12-14。主线 27415998a 加本轮修改，原件 tasks/04-notes/win-page 16/16，含末页改类型回第一页、来源超过五百条读到最后一台机器。来源读取失败可重试。 真实交互与整仓验收待执行。

## 档案目录复核 · 交回待验

[原票](../tasks/04-notes.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report13.md)

2026-12-14。已核对派遣、提交范围和 git show --check。e0a08f97d 修正跨页同名回执和类型改名重映射，父组件接入待补。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 第二次整合

43220654da9ba424a61c8a00a30487777772c2cd。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/merge-ui2/，各子目录保留 argv、head、tree、run.log、exit。档案浏览 archive-browser 15 项、类型编辑 type-editor 4 项、目录 archive-directory 3 项、标签 tabs 11 项与外壳状态 shell 8 项通过，notes 类型通过。改名先结算当前文档会话，成功后按回执目录更新已打开的标签，跨页重名按实际回执区分。多标签连续输入、跨端权限与恢复须实测。

### Windows P7 操作复核

b846a126e 构建，win-p7-knowledge。U04 六项通过。资料、分类与星标，旅行书单的编辑、阅读与源码写回，新建笔记、文件夹和模板取消与落盘，文本与 PDF 查找返回，隔离模型下知识编译及记忆读回，档案通讯录、字段与文件。未把隔离模型当真实供应商结果。 取证原件在本成员临时目录 tasks/17-integration/，保留首次结果。视觉对照与整合验收另列于 [U17](17-integration.md)。
