# 整体优化的交付约定

[编排入口](program.md) · [请求](source/request.md) · [差异与依据](review.md) · [组合票](plan.md) · [验证清单](validation.md)

用户从同一个工作台查资料、记下决定、处理收件与任务，再从浏览器或终端接续。界面变更要保留实际操作，知识查询只使用有权资料，性能提升要在相同工作量下成立。以下约定只处理成员交界，单项行为仍查各自规格。

## 1　哪份材料决定什么

| 问题 | 采用的依据 | 发生差异时怎么处理 |
| --- | --- | --- |
| 看见什么、点哪里、怎么返回 | [工作台 J01–J20](../feature_2026-12-12-workbench-ui-ux/spec.md)、[设计](../feature_2026-12-12-workbench-ui-ux/design.md)、[M01–M05](../feature_2026-12-12-workbench-ui-ux/motion.md)和[确认记录](../feature_2026-12-12-workbench-ui-ux/prototype-review.md) | 以工作台为统一设计来源。按确认过的版本和场景逐项实现，旧截图或性能实验不能改写它。P7 全部已确认。侧栏和按钮按所选主题配色与明暗切换。 |
| 资料从哪里来、谁能读写、哪些入口撤掉 | [Wiki S1–S8](../feature_2026-12-12-markdown-wiki-memory/spec.md)、[工具表](../feature_2026-12-12-markdown-wiki-memory/tools.md)、[归档规则](../feature_2026-12-12-markdown-wiki-memory/archive.md)及当前宿主权限 | UI 票保全业务，Wiki 票负责明确的功能替换。演示记录不能创建权限、决定调度或证明已落盘。模拟与实际能力不符时沿用工作台反馈方式，说明受限原因。 |
| 等待有没有减少、资源有无增加 | [性能 F1–F6、P0–P5](../refactor_2026-12-08-whole-system-performance/spec.md)与[测量协议](../refactor_2026-12-08-whole-system-performance/validation.md) | 先锁定同功能的 A，再比较 B。A/A 波动覆盖收益时保留结论缺口。局部次数减少、删除功能、改变授权或缩短动效不能充当整机收益。 |
| 旧问题何时算解决 | [七项遗留验证](../process_2026-12-13-seven-integrated-verification/spec.md)与[原批实证](../process_2026-12-05-program-issues-21-24-25/evidence.md) | 分开旧版复现、归因、修正后复验与最终候选。未复现须保留触发条件和未解问题。原型自检、既有豁免或后续一次变绿均不能覆盖原失败。 |

**共同决定。** 依[项目规则](../../../../../../../AGENTS.md)直接切换。替换接口、配置、样式、调用者、用例及说明同批完成，不增旧格式读取、别名、双写、迁移或开关。历史证据可回读，不在产品留旧实现。原件、用户文件和外部全局数据不删除。桌面通过 `window.huhuHost`，共享代码走宿主接口。触及前端时先按具体场景执行 [Modern Web Guidance](../../../../../../skills/zh-modern-web-guidance/SKILL.md) 的 search 和 retrieve，按桌面实际 Chromium 与 Web Baseline Widely available 分别核对。

## 2　同一份知识从保存到撤权

从[工作台](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#home-quick)打开原笔记表单，保存后到[记忆](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#notes-memory)显式记住并手改。命令面板仍走通用全文，知识 `auto` 联查获准 Wiki 与记忆，缺口可见，显式核对来源才读原文。只读 CLI、MCP 与受邀 Web 能复核同一获准修订，不因查询增加写权。撤权或遗忘后，旧快照、链接、页面、索引和迟到结果不能让内容重现。

[自动化详情](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#automations-detail)和知识任务面板展示同一计划的同一次触发记录。内置整理初始暂停。启用后按[当前拟定的双门槛](../feature_2026-12-12-markdown-wiki-memory/decisions.md#d4-调度与整理资格分开)判断同范围经过时间和有效会话数，单次手动运行不改变排期。对照检查、提取、归档和调用次数，不能因重试重复发布。[组合票 01](tasks/01-knowledge.md)

## 3　收件与任务在不同宽度下仍是同一对象

用真实权限打开[收件箱](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#inbox)，转为任务，在[详情](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#tasks-detail)编辑，另一端按 ID 读回。列表重排、缩窄、快速返回、撤销、断线与恢复时，焦点、选中、详情和保存对象一致。验证重复提交只产生一个目标。目标外壳 820px 仍为抽屉，821px 恢复常驻。各专业面板按内容宽度独立响应。

同一批次另取一个收件转入[档案](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#inbox-archive)。写入所选类型的字段与正文，在其子目录添加笔记、文本和附件。从另一端文件树与档案视图读回相同对象。禁止把收件状态变更、档案文件夹和 Wiki 归档当成同一动作。

正常、打断、逆向和减少动效分别走查。首个可见反馈、完整视觉动作、可编辑及持久化读回分开记时。禁止停用动画、替换原始输入或降低样本数改善读数。[组合票 02](tasks/02-workbench.md)

## 4　终端、远程工作区和访问边界

从[多窗格](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#homecli-panes)定位会话，切换到[项目历史](../feature_2026-12-12-workbench-ui-ux/prototype/index.html#homecli-project)再返回。跨机器同路径、嵌套分栏、掉线、恢复与只读访问均须保留正确的机器、根、会话和输入所有权。恢复与分支分别核对原 ID 和新 ID。历史范围不能提升权限。实包 SSH 记录要追到正确工作区及代次。敏感信息、明文凭据和终端内容不进入公共报告。[组合票 03](tasks/03-sessions.md)

[SSH 会话](../feature_2026-12-12-workbench-ui-ux/spec.md#j11远程连接)经概况、设置和切机返回原终端和文件目录。工作区与资料库的[提交图与逐文件预览](../feature_2026-12-12-workbench-ui-ux/spec.md#j15版本git-和同步)按机器和实际仓库区分。进入或返回预览不触发建连、提交或同步。

## 5　交付与否决

在已合入 `main` 的同一功能版本按[本批测试范围](validation.md#本批测试范围)验收。越权、重复副作用、数据丢失、功能缺失、宿主机可执行的必验路径缺证或失败均阻止对应范围签收。当前宿主机无法执行的项目如实记录并跳过，不阻塞本批。性能实验可凭反证保留现状，不能据此报告整体提速。

[组合票 04](tasks/04-acceptance.md)核对成员交付、整合候选和[全部分支合入结果](goal.md#合并与分支收尾)。交付时仅保留主检出，本地与远端都只保留同一 `main`。本机测试范围不改变 Windows、macOS、Linux 和 Server 的发行支持范围，发行打包由 CI/CD 负责。
