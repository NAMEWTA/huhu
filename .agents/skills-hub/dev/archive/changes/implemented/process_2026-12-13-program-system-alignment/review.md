# 四个活跃 Change 的整合审查

**2026-12-13，基于本地检出。** 起始工作树干净，`git rev-parse HEAD`、本地 `origin/main` 及两者的合并基点同为 `bb0e2d7c42b68cca6017396991c1762fffc2007b`。本轮比较既有文档、工作树修订与该提交中的实现，没有重新抓取远端。范围为[四个成员](program.md)的规格、计划、票据、设计与相关代码、旧批归档和可读验证原件。两位只读审查者分别核对规格和规范，以下为交叉核实后的文档结论。

**后续原型修订。** 下文记录 P5 时点的代码与文档审查。收到[侧栏配色反馈](../feature_2026-12-12-workbench-ui-ux/source/sidebar-theme-feedback.png)后，工作台更新为 [P6](../feature_2026-12-12-workbench-ui-ux/prototype-review.md)。保留原场景与断点，侧栏和按钮以[D21](../feature_2026-12-12-workbench-ui-ux/decisions.md#d21-侧栏和按钮跟随主题)为准。此前的指纹和验证范围只适用于原版。

**第二次修订。** [四张反馈图](../feature_2026-12-12-workbench-ui-ux/source/request.md#2026-12-13-提交图谱与会话和档案)对应 [P7](../feature_2026-12-12-workbench-ui-ux/prototype-review.md)。沿用 276 个入口键，更新四项名称和相关操作。[差异复核](../feature_2026-12-12-workbench-ui-ux/audit.md#gp7-对四张反馈图的复核)区分了演示缺口与已有产品能力。组合 02 增加 U04 档案目录，03 增加 U14 的 Git 与同步。P5、P6 的指纹和读数分别保留。

**交付要求更新。** [用户已确认全部 P7 原型](source/request.md#2026-12-13-原型确认与交付要求)。下文的 P5 与 Markdown 检查记录保留为首次审查结果。后续以 [P7 确认记录](../feature_2026-12-12-workbench-ui-ux/prototype-review.md)、[宿主机测试范围](validation.md#本批测试范围)和[单分支交付要求](goal.md#合并与分支收尾)为准。

## 规格审查

| 影响 | 现状与风险 | 已对齐的决定及后续验证 |
| --- | --- | --- |
| 高 · 工作台来源 | 旧 UI 规格以 `4b3e1ad5c` 为产品权威，P5 曾对照 `275d17084`。其后已有[原生展开](../../../../../../../packages/ui/src/components/ui.tsx)、[行分组](../../../../../../../packages/ui/src/components/VirtualRowGroups.tsx)与[终端画布](../../../../../../../plugins/homecli/src/ui/WorkspaceCanvas.tsx)修正。从旧快照实施会漏掉键盘、触摸与首组身份要求。 | [D20](../feature_2026-12-12-workbench-ui-ux/decisions.md#d20-跨-change-的体验与功能)保留原版设计，行为从整合代码起步。U01、05、09、17 覆盖真实命中、首批前插、同向嵌套分屏及确认范围。不把原批 A09 当成 P5。 |
| 高 · 820px | [P5 外壳](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/.agents/dev/changes/2026-12-12-workbench-ui-ux/prototype/js/core/shell.js)在 820 仍收窄，[导航判断](../../../../../../../packages/ui/src/components/SlideDrawer.tsx)、[样式](../../../../../../../packages/workbench/src/shell/shell.css)和[现行测试](../../../../../../../tests/e2e/workflows/ui09-touch-targets.spec.ts)在此已放宽。[桌面](../../../../../../../apps/desktop/src/main/index.ts)最小窗宽 820。 | [J17](../feature_2026-12-12-workbench-ui-ux/spec.md)、U02、16 以 P5 为目标。确认后联改相关判断、消费者和断言，双向测 819/820/821，800 留给 Web 或模拟。专业面板独立判断。 |
| 高 · 知识与权限 | [原型](../feature_2026-12-12-workbench-ui-ux/prototype/js/plugins/notes.js)以星标模拟记忆，重建只更新时间。[现行代码](../../../../../../../plugins/notes/src/engine/knowledge/recall.ts)仍是契约 1，[检索面板](../../../../../../../plugins/notes/src/ui/KnowledgeSearch.tsx)含向量与回查说明。照抄会恢复拟撤能力。 | [J05](../feature_2026-12-12-workbench-ui-ux/spec.md)与[Wiki S8](../feature_2026-12-12-markdown-wiki-memory/spec.md#s8-真实入口和验收)联动。保留通用全文、显式追证和文本重建。知识工具注册 48→46，可开放 23→22，默认开放 0。W01、04、05、08 对接 U04、11、12、15，补实际授权和失效联验。 |
| 高 · 历史和会话 | [当前本机历史](../../../../../../../plugins/homecli/src/ui/history/HistoryPanel.tsx)默认单 Space，每页 50，P5 为 12 条展示并含整机样例。[读取与启动](../../../../../../../plugins/homecli/src/engine/index.ts)限制根和外部调用者。 | U09 分开展示页窗和宿主分页，保留键盘步长、可调余量与受权范围。组合 03 重新验证同名目录、解绑、离线、恢复与分支。不能照演示扩大全机读取。 |
| 中 · 菜单与插件 | [原型动作](../feature_2026-12-12-workbench-ui-ux/prototype/js/core/commands.js)与真实注册项不同。[冷启动](../../../../../../../tests/e2e/workflows/plugin-cold-start.spec.ts)默认仅三插件。[标题“新建”](../../../../../../../packages/workbench/src/home/HomeModule.tsx)只进 Notes。 | [M03](../feature_2026-12-12-workbench-ui-ux/motion.md)已区分任务、账本的现成命令与快速捕获、笔记表单的打开路径。U02、03、04、06、17 核对隐藏、取消、保存及返回。 |
| 高 · 动效和收益 | 旧动效规范、性能提案及 P5 完整时长描述不同阶段。[采样器](../../../../../../../tests/e2e/helpers/ux-motion-evidence.ts)实际检查输入、呈现、帧窗与长任务。 | [V01](../process_2026-12-13-seven-integrated-verification/tasks/01-web.md)保全预选 0、切换 1 和完整样本。[性能协议](../refactor_2026-12-08-whole-system-performance/validation.md)分开反馈与完成时间。UI 改版与去向量后须重新配对，避免收益误归。 |

## 规范审查

- **版本与归属。** `git merge-base --is-ancestor d740dfbeb HEAD` 成功。对比 `d740dfbeb..bb0e2d7c4`，在 apps、packages、plugins、scripts、tests、.github 下只有 [A09 脚本](../../../../../../../tests/e2e/helpers/a09/run.sh)改为读归档路径。旧批的空目录无跟踪票据，正式记录在[已交付归档](../process_2026-12-05-program-issues-21-24-25/evidence.md)。修复 5 份文档中 17 处跨目录失效链接。原始请求、历史样本和归档保持原样。
- **依赖与替换。** W04 的多主体实测需要 W05，W05 的策略可先用 W03 修订样例完成。W09 独立维护可重建表，W07 不等待索引。W01 删除旧测试时同步切性能引用，W04 同步[接入文档](../../../../../../../docs/mcp.md)。[写入分工](plan.md)将布局、数据、性能归因和复验责任分开，防止同一宿主或共享测试被多次改写。
- **证据强度。** 旧版首次失败与专项补跑不得互相抵销。按原始 TSV 和日志细分 E2E 63 条、Vitest 9 条条件跳过。旧实包两次成功仍未解释首轮超时。V01 显式指定新输出，V02 补脚本输入、次数与退出状态。全部交回[补验清单](validation.md)。
- **执行范围。** [项目规则](../../../../../../../AGENTS.md)约束资源和职责。开发只做定向验证，完整套件由 Lead 最终集中执行。首次审查只改 Markdown，未改产品、原型、用例、归档或远端。文档静态复核不构成实现验收、用户确认或发行批准。

## 首次文档复核

核对成员计划中的 38 张原票及 4 张组合票，每张票在所属计划表中各有一行。按票内依赖和跨成员交付物检查，无循环。已逐项对照工作台场景表和原型目录，23 组 276 个入口的键、名称及操作路径一致，59 份资源的目录指纹与 P5 记录相符。检查活跃目录 Markdown 的本地链接、章节与场景定位，并对五个有票目录执行同名报告结构检查。没有预建验收报告。未运行产品单测、浏览器、E2E、性能实测、构建或打包。

## P7 确认后的复核

复查 5 个 Change 的本地链接、章节定位和 42 张票的依赖。所有票均能追到组合 04，无循环依赖。17 张工作台票均已记录用户确认。P7 的 23 组 276 个入口与场景表一致，63 份资源的目录指纹与确认稿一致，38 份 JavaScript 文件通过语法检查。产品测试和发布打包留在对应实施及发行阶段。
