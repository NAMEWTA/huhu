# Huhu 整体优化与迭代编排

**当前接续点 · 2026-12-13**　用户已确认 [P7 全部原型](../2026-12-12-workbench-ui-ux/prototype-review.md#用户反馈与决定)。产品实施和本候选验证待开始。本轮审查基准为 `main@bb0e2d7c42b68cca6017396991c1762fffc2007b`。接手先读[差异与依据](review.md)，再按[联合计划](plan.md)取票。每次候选、确认范围或前置产物改变，在这里更新下一项和对应的原票链接。

**下一步**　启动 [Goal](goal.md#启动目标模式) 后，先保全[Web 1280 原失败](../2026-12-13-seven-integrated-verification/tasks/01-web.md)及[实包和 trace](../2026-12-13-seven-integrated-verification/tasks/02-traces.md)，在改变相关路径前按[性能 01](../2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants.md)冻结受影响的对照。Wiki 01–03 可分别准备，工作台从 U01 公共控件开始，U02 外壳接续。所有成员以 P7 为界面基准。

[启动 Goal](goal.md) · [用户请求](source/request.md) · [跨模块行为](spec.md) · [先后顺序与写入分工](plan.md) · [旧失败、跳过及最终验收](validation.md)

## 成员与终点

| 代号 | 既有 Change | 交付给整批的结果 | 当前状态 |
| --- | --- | --- | --- |
| U | [工作台 UI/UX](../2026-12-12-workbench-ui-ux/plan.md) · [规格](../2026-12-12-workbench-ui-ux/spec.md) | 17 票。统一布局、输入、动效和返回。U17 对照确认范围，覆盖 J01–J20、M01–M05。 | P7 延续 23 组 276 个场景，沿用[D21 主题配色](../2026-12-12-workbench-ui-ux/decisions.md#d21-侧栏和按钮跟随主题)，更新[提交图、会话返回与档案目录](../2026-12-12-workbench-ui-ux/prototype/README.md#从四张反馈图开始)。全部已确认，产品待实施。 |
| W | [Markdown Wiki 与记忆](../2026-12-12-markdown-wiki-memory/plan.md) · [规格](../2026-12-12-markdown-wiki-memory/spec.md) | 9 票。保留通用全文，撤向量，交付按授权读写、增量检索和定时归档。按 S8 A–H 验收。 | 01、02、03 无票据前置。运行时仍为现有实现。 |
| P | [全系统性能 #30](../2026-12-08-whole-system-performance/plan.md) · [规格](../2026-12-08-whole-system-performance/spec.md) | 9 票。逐旅程取证，P09 在同预算、同功能下核算整体容量 G、资源和回归。 | 现有研究可复用。A/B 未冻结，不能承诺提速倍数。 |
| V | [七项复杂验证](../2026-12-13-seven-integrated-verification/plan.md) · [判据](../2026-12-13-seven-integrated-verification/spec.md) | 3 票。定位 Web 动效与收件选择、复核布局成本与实包超时，V03 对账历史验证和新候选。 | 原实现已合入本次检出。旧失败仍待追因和复验。 |

共 38 张原票，保持原编号和唯一报告。本 Change 只新增[四张组合票](plan.md#组合验收票)。[旧七项批次](../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/evidence.md)的 61 张开发票已经归档，遗留验证由 V 承接。[#29](../../archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/brief.md)已拒绝，不纳入。

## 调度与收尾

Lead 统一管理[本机资源](../../../../AGENTS.md)。当前无实施派发或重任务预留。进入执行时用 `hc ls --all`、进程、`git worktree list --porcelain`、内存与逐级 cgroup、各卷空间和 inode 复测。含主检出最多 4 个工作树，含 Lead 最多 7 个会话，逐一放行。同机验证和重任务共一个名额。创建检出、启动会话和定向单测需至少 12 GiB 可用内存，重任务需 20 GiB，各级有限 cgroup 也须满足。相关卷预计写入后仍需空余至少 40 GiB，空间使用率 ≤85%，inode 使用率 ≤90%。运行中低于 6 GiB、出现 OOM 或磁盘越线时停止本任务重负载并保留现场。

最终由 Lead 在同一候选集中验收。每张票有实际结果或确认阻塞后，在所属 Change 的 `evidences/` 写同名报告，重试更新原报告。原件分别留 `temp/dev/<change-id>/tasks/<票名去扩展名>/<run-id>/` 或 `temp/dev/<change-id>/integration/<run-id>/`，共用运行只存一份。失败、跳过、不可比、未运行与豁免分开写。各成员达到自己的终点才写根报告，整批再按[组合 04](tasks/04-acceptance.md)汇总。本次按[用户要求](source/request.md#2026-12-13-原型确认与交付要求)提交并推送文档与原型。Goal 启动后按[宿主机范围](validation.md#本批测试范围)验收，将所有 worktree 成果和分支[合回 `main`](goal.md#合并与分支收尾)，最终本地和远端仅保留同步的 `main`。发行打包由 CI/CD 负责，打标签、公开发布和部署另行授权。

## 后续迭代目标

从 [goal.md](goal.md) 复制启动文本。启动后按本页顶部的接续点继续，最终按[组合 04](tasks/04-acceptance.md)核实整批交付。
