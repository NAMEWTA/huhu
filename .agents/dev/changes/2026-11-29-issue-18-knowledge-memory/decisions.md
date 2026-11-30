# #18 知识库长期记忆决策记录

2026-11-30（台北）复核。此处记录会改变实现顺序、授权或验收的取舍。正式规格涵盖 15 条用户旅程、A01–A72 与 K01–K24 验收和 M0–M11（M7、M9 各分 a/b）。[规格](spec.md) · [现行 Issue 快照](source/issue-18-20261130T063431Z.md) · [11/29 发布版](source/issue-18-20261129T145625Z.md) · [修订前原文](source/issue-18.md) · [来源记录](source/issue-18.json) · [计划](plan.md)

## 2026-11-30 用户补充：不做兼容

用户原话：“目前所有的change的改动都无需考虑兼容性等问题，你当我这个软件还没有正式发布，故无需任何的兼容，不需要无用冗余代码，旧代码导致整体项目的过度膨胀”。本 Change 的实现直接替换旧代码：不写旧格式读取器、迁移器、别名、双写或过渡开关，被替换的实现、样式、测试与文档在同一提交删除。用户的项目文件、外部程序的全局数据（如 `~/.config/herdr-core`、原生会话历史）不由 Huhu 删除。仓库内旧插件数据不再读取，需要时由用户重新配置。

## 已在 Issue 中确定

| 决定 | 理由与可观察后果 | 归属 |
| --- | --- | --- |
| Markdown 是接纳后的内容原件，耐久治理记录决定可见修订、来源、批准及墓碑，SQLite 可重建 | 外部编辑有价值，但一份 MD 或一份陈旧索引均不足以恢复权限。已有同名目录先预览、允许取消。文件、治理与待办在同一发布代次可恢复。 | [来源与治理](tasks/M01-sources-governance.md) · [发布](tasks/M02-publication.md) |
| 主体与用途先限定候选，再在许可集合内分别计算词法和向量 Top-K，按排名融合 | 先全库取 K 个再过滤会漏掉合法排位，也可能从排名或计数暴露权限外资料。快照、回执、事件重放、草稿和导出都要按当前治理重新判断。 | [授权](tasks/M03-authorization.md) · [统一读](tasks/M04-unified-read-memory.md) · [检索](tasks/M06-hybrid-search.md) |
| 显式“记住”与后台候选共用提交器。历史须有可回读的准确原句和来源代次 | 预览截断、fork 副本、工具回声和同源多次引用都会扭曲证据。L0 导航/L1 记忆/L2 原证据分别按预算、需要与用途开放，已发给外部客户端的内容由其管理。 | [历史摄取](tasks/M05-evidence-ingestion.md) · [客户端契约](tasks/M10-skills-clients.md) |
| 整理由 Automations 运行，Notes 保存耐久工作意图和断点 | 暂停允许一次明确的手动发生，重启后按计划和工作意图追补。删除计划后不得自建。提交前复核租约及治理代次，丢弃迟到结果。 | [知识计划](tasks/M07a-knowledge-plans.md) · [持续整理](tasks/M07b-consolidation.md) |
| 更正保留有效时间与获知时间。遗忘先阻断读取，再逐项清理派生副本 | 历史查询可以解释当时的决定。旧索引、在途整理、历史回执、影子 Git 和旧备份均不可让已遗忘内容重新可见。恢复缺治理时隔离。已分发的外部副本单列处理边界。 | [遗忘与恢复](tasks/M08-time-forget-restore.md) |
| Wiki 按受影响的结论和页面重编，保留人工块。Skills 草案按内容 hash 单独批准 | 来源更正应触及引用它的结论。撤销证据后派生结论/Skills 失效。同步 Wiki 必须检查导出用途和待推祖先。审批经验草案不会安装 Harness Hook。 | [首条 Wiki](tasks/M09a-first-wiki.md) · [Wiki 维护](tasks/M09b-wiki-maintenance.md) · [Skills](tasks/M10-skills-clients.md) |

## 2026-11-30 Issue 方案修订：统一知识库

用户在 Issue #18 中把方案从“给记忆加 Wiki”改为“整个知识库的一套来源与证据底座，原文、Wiki、记忆三种读取方式”，并要求复制复刻 Anthropic knowledge-wiki@4a4224bd。Issue 正文写明“与旧稿冲突时以本正文和 11/30 用户决定为准”。本次按新正文同步了 `spec.md`、`plan.md` 与全部票据。下面只记录改变实现顺序或验收口径的部分，完整内容见规格。

| 变化 | 规格位置 | 对实施的影响 |
| --- | --- | --- |
| 原始资料优先：现有笔记、目录、附件留在原处，复用 Notes ID 作为来源身份，不先复制到 Evidence，不要求每篇笔记先转成记忆 | §0 第 1 条、§1、§5 | M1 改为“来源与共同治理”，覆盖整个 Vault 的来源登记和格式覆盖状态（K01、K02） |
| Source/Revision/Evidence/Claim/Scope/Publication 是共同模型，Wiki 与 Memory 都是其上的视图 | §0 第 2 条、§2.0、§6.0 | 同一事实三处读取共用来源修订与根证据（K03）；回流不增加独立证据 |
| 公共读取面统一为 `knowledge.*`，`memory.*` 管准入与遗忘，`wiki.*` 管编译与版本；旧稿的 `memory.search/read/context`、`wiki.search/read` 不再实现，也不留别名 | §0 第 4 条、§16.1 | M0 冻结实际能力名；M4 交付 `knowledge.describe/search/read/context`，带 `view=raw/wiki/memory/auto` |
| Wiki 编译复刻 Extractor → Resolver → Analyzer → Organizer，单 writer 发布；prompt 与常量先复制原文再适配 | §3、§14.2 | M0 登记 R16-a 至 R16-i；M9a 实现四阶段与 staging/CAS |
| 新增 collectionId/corpusEpoch/membershipRulesRevision：新文档即使不在旧依赖图里，也让旧页的“已核当前语料”失效 | §14.3 | M9a 实现集合 epoch 与保守重审（K10–K12） |
| freshness 与 coverage 是查询合同：`required` 时 stale Wiki 不作为当前结论，auto 回原文并说明缺口 | §9.4 | M9a 验收 K14、U14 |
| 实施顺序改为先完成原文 → Wiki → Agent 的可用闭环。第一可用切片是 M0–M4 加 M7a、M9a；向量、全面会话提取和 Skills 都移到其后 | §20 | M7 拆为 M7a（计划与模型适配器）与 M7b（持续整理），M9 拆为 M9a（首条闭环）与 M9b（规模、回滚、Git 同步）。M6 只依赖 M4；M8 依赖 M7b 与 M9a |
| 界面随可用里程碑交付，不全部留到 M11；知识库内增加“全部资料 / Wiki / 记忆”视图，不新增顶层应用或第二编辑器 | §18 | M4、M9a 各带本阶段界面；原型需覆盖 Wiki 首页、页面、构建状态与来源侧栏 |
| 新增 U12–U15 旅程与 K01–K24 验收；A01–A72 保留编号 | §2.3、§21 | 逐票覆盖已核对，见[计划](plan.md) |

本 Change 已在本地同步。Issue 正文中“仓库 Change 尚未与本轮正文同步”一句在同步后已不准确，`spec.md` 对此写了本地说明（见 `source/issue-18.json` 的差异清单）；是否修改 Issue 正文由用户决定。

## 与 #19、#20 的接手约定

**原生历史。** #18 发布时计划在 Agent CLI 扩展公共历史端口。#19 将提供方改为 homecli，并让 host、profile、原生 session、来源修订进入身份。建议由 #19 提供读取端口，M5 负责准入、断点与证据根。M5 可先用合同样例及其他已授权来源推进。联验时在两台主机上放置同名会话，撤销其中一条来源，核对只摄取获准的原句。[#19 历史票](../2026-11-30-issue-19-homecli/tasks/05-native-history.md) · [M5](tasks/M05-evidence-ingestion.md)

**网关策略。** 当前 schema 及 Kernel 比较逻辑仅处理 `ssh.hosts`。M3 是通用资源组补丁、比较、合并与 revision CAS 的唯一写入票。#20 08 实现 SSH 的使用权、配置管理权和专用授权面板，U08 实现能力目录与授权面板的布局插槽。验证从同一 revision 交错改组时迟交者获冲突，重读后重试，重开 Vault 后各组完整。[策略存储](../../../../packages/kernel/src/exposure.ts) · [SSH 授权](../2026-11-30-issue-20-ssh-workbench/tasks/08-management-grants.md)

## 仍需证据的技术选择

| 接续点 | 如何定案 |
| --- | --- |
| 向量后端与规模上限 | M0 在实际 Electron utilityProcess 载入候选扩展，核验 asar 路径并查已知授权向量。失败时测受权子集的精确余弦。M6 用冻结评测集记录召回、延迟、内存与降级，M11 按三个包验证。 |
| 影子 Git 清除与备份恢复 | M0 用多个修订、重命名、无关历史及 pending 写入比较清理方案。M8 用中断、旧备份与新 Vault 身份验证。成功条件包括无关历史可恢复、受限内容不再发布。 |
| 体验与部署证据 | M4、M9a 沿用已确认的[知识库原型](prototype-review.md)，M11 在同一候选核验桌面、邀请 Web、CLI 和真实 MCP SDK。每个平台分别记录实测范围。 |

## 2026-11-30 与 homecli、界面修复的对接

同日用户对 #19 和知识库界面提出了新要求。下面三项改变 #18 的入口或验收口径，但不改 #18 的产品规则。[用户原文](../2026-11-30-workbench-ux-repair/source/feedback-2026-11-30.md)

| 变化 | 对 #18 的影响 | 处理 |
| --- | --- | --- |
| #19 把 `agent-cli` 一次切换为 `homecli`，远程机器改为 HC machine，与 SSH 插件无关 | 规格 §10、§20 和 M5 写的 “agent-cli 公开端口” 指 homecli 的原生历史服务。来源身份里的 host 指 HC machine 名称与 Core，不是 SSH 插件的 hostId。 | M5 按 #19 05 票的分页合同实现。若 M5 早于 #19-10 落地，先接当前 agent-cli 端口，在 #19-10 的同一提交切名，不留别名。[#19 决策](../2026-11-30-issue-19-homecli/decisions.md) |
| [界面修复 Change](../2026-11-30-workbench-ux-repair/decisions.md) 删除 Huhu 自己的回收站：删除文件交给操作系统回收站（系统拒收须另行明确确认永久删除） | 规格 §12.2 第 7 条、§13 的“历史/回收站”和 A34、A37 中的“回收站”，在现行规格中按操作系统回收站判定。删除后，从系统回收站还原的文件等同于外部写回 Vault 的文件。 | 墓碑检查改由文件监听在还原时触发，规则不变：已遗忘内容外部还原后仍被阻断，“恢复文件”不等于重新授权。M8 用“系统回收站还原”替换“回收站恢复”场景。受管目录的删除不再经 `.huhu/trash`，M3 的资源 gate 少一个入口。 |
| 知识库只从 YAML `tags` 取标签（字符串或数组中有效的字符串），正文里的 `#` 是普通字符；YAML 在文档顶部按 Obsidian 式“笔记属性”显示和编辑 | 记忆、Wiki 文件的 frontmatter（`huhu:`、`memory:`）会出现在属性面板。规格已规定 frontmatter 不是权限凭据，在面板里修改等同外部编辑。 | 受管文件的 `huhu:` 与 `memory:` 键在属性面板里只读，并附“由记忆服务维护”说明。用户改普通键走 U04 的接纳或冲突流程。M11 的界面原型沿用界面修复 Change 的属性面板与标签视图，不另做一套。 |

**参考项目许可证。** 2026-11-30 用户明确：复制复刻不受许可证限制，前提是符合 Huhu 项目规范（见根 `AGENTS.md`）。规格 R11 等处“AGPL-3.0，不复制源文件”的限制随之取消，Basic Memory、OpenViking 等的源码可以直接移植。
