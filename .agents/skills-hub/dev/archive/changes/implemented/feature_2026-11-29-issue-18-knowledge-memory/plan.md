# Issue #18 实施计划

2026-11-30 按 Issue 新正文（统一知识库：原始资料 + 持续更新的 Wiki + 长期记忆）重排。里程碑沿用 [规格 §20](spec.md) 的 M0–M11 编号，M7、M9 各拆为 a/b 两票，次序改为“先完成原文 → Wiki → Agent 的可用闭环”。产品功能尚未实施。[代码分析](brief.md) · [决定](decisions.md)

由[批次调度](../feature_2026-11-30-program-workbench-wave/program.md)统一派发、分配共享文件并组织同一候选的验收。界面采用用户确认的[原型 a6d49fdd](prototype-review.md)。[复刻源码与绝对路径](../feature_2026-11-30-program-workbench-wave/sources.md#知识库)列出可直接读取的本机文件及对应上游固定提交。

| 阶段 | 票据 | 直接依赖 | 主要验收 |
| --- | --- | --- | --- |
| 基线 | [M0 基线、合同与复刻冻结](tasks/M00-baseline.md) | 无 | A57、A58、A59、K24 |
| 底座 | [M1 来源与共同治理](tasks/M01-sources-governance.md) | M0 | A06、A07、A67、K01、K02、K04、K17、K23 |
| 底座 | [M2 提交与恢复](tasks/M02-publication.md) | M1 | A02–A05、A08–A10、K13、K20 |
| 底座 | [M3 授权与撤回底线](tasks/M03-authorization.md) | M2。M3 提供资源组 CAS | A28、A31、A37、A38、A54、A68、A69、K19 |
| 第一可用切片 | [M4 统一读与手动记忆](tasks/M04-unified-read-memory.md) | M3；界面消费 U01，实际日期控件消费 U02；原型已确认 | A01、A12、A16–A18、A53、A62、A64、A65、K03、K05–K07 |
| 第一可用切片 | [M7a 知识计划与有界模型调用](tasks/M07a-knowledge-plans.md) | M4 | A41、A42、A50、A71、K05 |
| 第一可用切片 | [M9a 首条 Wiki 闭环](tasks/M09a-first-wiki.md) | M7a。来源侧栏使用 U03 属性面板 | A45–A48、K08–K12、K14–K16、K18、K21；U12–U15 |
| 扩展 | [M5 历史与异步准入](tasks/M05-evidence-ingestion.md) | M4；真实联调等 #19 05 | A11、A13–A15、A19、A20、A27、A63、K22 |
| 扩展 | [M7b 持续整理](tasks/M07b-consolidation.md) | M5、M7a | A43、A44、A49 |
| 扩展 | [M8 时序、遗忘与恢复完善](tasks/M08-time-forget-restore.md) | M7b、M9a。系统还原联验等 U03 | A09、A10、A29、A30、A32–A36、A61、A70、K19 |
| 扩展 | [M9b Wiki 规模与维护](tasks/M09b-wiki-maintenance.md) | M8、M9a | A45、A48、A66、A72 |
| 扩展 | [M6 混合检索](tasks/M06-hybrid-search.md) | M4（可与上面各票并行） | A21–A27、A57、A58 |
| 扩展 | [M10 程序经验与接入完善](tasks/M10-skills-clients.md) | M7b、M8。homecli 名称的联验等 #19 10 | A36、A39、A40、A51–A53、A64、A65、K22 |
| 交付 | [M11 全部交互、质量与交付](tasks/M11-workbench-release.md) | M0–M10 | A01、A55–A60、A68、K23、K24；U01–U15 |

每项验收的原文判据见规格 §21。逐票覆盖已核对：A01–A72、K01–K24 每项至少归属一张票。

## 先后与并行

**第一可用切片是 M0–M4 加 M7a、M9a。** 它交付：无模型也能检索和打开原文、显式记住、外部 Agent 经现有 MCP/CLI 发现与读取，以及少量 md/txt 编出的首个 Wiki 与过期回退。M1、M2 实现生产模块，在隔离 Vault 夹具上验证写入；M3 落下全部入口的授权与撤回底线之后，才对真实 Vault 和外部客户端开放。

向量（M6）、全面会话提取（M5、M7b）和 Skills（M10）不是原始知识库接入的前置。M6 在 M4 之后可与其余扩展票并行；它若晚于 M8 合入，chunk 与向量须接入 M8 的遗忘清理。M8 在 M7b、M9a 之后补齐全部派生副本的遗忘与恢复，M9b 再在其上做规模、回滚和 Git 同步。Issue 关闭仍要求全部验收。

**界面随里程碑交付，不留到最后。** M4 带“全部资料 / 记忆”视图、搜索结果与记住/审核；M9a 带 Wiki 首页、页面、构建状态与来源侧栏；M11 做整合与三平台验收。界面实现以[已确认的 #18 原型](prototype-review.md)对应区块为准，并使用界面修复 U01、U02 的共享原语。

## 与其他 Change 的对接

| 对接 | 本 Change 的票 | 解除条件 |
| --- | --- | --- |
| 网关资源组按组比较、合并与 CAS | M3 | 与 [#20 08](../feature_2026-11-30-issue-20-ssh-workbench/tasks/08-management-grants.md)、界面修复 U08 共用 M3 独占的通用组补丁、比较、合并与 revision CAS；两位消费者可先用合同夹具开发 |
| homecli 原生历史分页端口，来源身份含 HC machine | M5 | 合同夹具先行；真实两机联调等 [#19 05](../feature_2026-11-30-issue-19-homecli/tasks/05-native-history.md) 合入 |
| #19 10 的 `homecli` 正式名称 | M5、M10 | 同批更新历史合同和派遣能力引用 |
| 系统回收站、YAML 标签、顶部属性面板 | M1、M2、M8、M11 | 界面修复 U03 合入后，M8 用“系统回收站还原”验证 |
| 共享界面原语与日期组件 | M4、M9a、M11 的界面 | U01 的布局/对话框/表格与实际使用的 U02 日期控件可用；M9a 的属性面板使用 U03 |

## 旅程归属

| 旅程 | 准备与实施 | 最终观察 |
| --- | --- | --- |
| U01、U04 | M1–M4 | 真实 MD、三入口共享修订、并发更正保留草稿 |
| U02、U05 | M4、M5、M7b | 候选可审，L0 → search → read → 定位原句 |
| U03、U07、U10 | M2、M8 | 双时态；遗忘不复活；清索引与恢复包保留治理 |
| U06、U13 | M9a、M9b | 只改受影响页与导航，新文档触发相关主题重审，人工段保留 |
| U08 | M3、M4 | 跨项目、主体和用途的工具、文件、事件与回执都守边界 |
| U09 | M7a | 同一计划可暂停、手动执行、删除，重启不复活 |
| U11 | M7b、M10 | 按 hash 批准技能，修改文件或撤证据后状态可解释 |
| U12 | M4、M9a | 外部 Agent 首连即可发现、搜索、读页、开证据；无模型时原文链完成 |
| U14、U15 | M7a、M9a | 过期回原文、strict 不满足新鲜度；人工区与构建并发时草稿保全 |

全部旅程由 M11 在同一候选版本复核。

## 执行与留证

Lead 按[项目资源与测试规则](../../../../../../../AGENTS.md)统一安排机器容量与验证。实施者每次只运行一个受影响的单测文件，编写并移交 E2E；Lead 串行执行 E2E 与包内验证。开发期不跑全量，仅在最终验收的同一候选上串行运行完整套件。依据各票真实结果更新同名报告，原始日志存入 `temp/dev/2026-11-29-issue-18-knowledge-memory/`。通过、失败、未执行与平台限制分别记录，最终验收前保持 Issue 开放。
