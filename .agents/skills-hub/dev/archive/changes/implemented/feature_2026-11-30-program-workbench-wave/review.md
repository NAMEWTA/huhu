# 工作台批次实施前审查

2026-11-30，四个 Change 的规格、计划、实施票、验收报告、决策与原型已对齐到同一批次。用户对 Huhu `9779354c80abc791e6908f9213cff149252d6a40` 的四份原型答复“四份均作为实施基线”。五张开发票可开工，另有一项 Lead 基线取证可继续。领票、共享文件归属和整体验收以同一份[批次调度](program.md)为准。

## 规格审查

| 会影响实施的问题 | 已落到哪些票 | 怎样核实 |
| --- | --- | --- |
| #18 首个 Wiki 闭环曾与后续治理和规模化能力混在一起，部分公开操作缺少实施归属 | M0–M4、M7a、M9a 交付首条链路。M1/M2 的写入先在隔离 Vault 验证，M3 交付权限后才能接真实来源。策略与来源治理、索引检查和重建、Skills 审批与导出、Wiki 还原均已分配 | M11 核收 U01–U15、A01–A72 与 K01–K24。还原归 M9b，M9a 先验证人工块、过期回退和首批生成。[知识库计划](../feature_2026-11-29-issue-18-knowledge-memory/plan.md) |
| #19 将交互登录和更新列作普通 RPC，并给删除随包 HC 留了过渡路径 | 02 按固定协议区分官方登录/更新命令与 `machine.connect`，记录可见终端及各平台参数。#20 02 移除 SSH 私有 Shell，#19 03 收到该产物后删除随包分发链 | 分别在 SSH 停用和 homecli 停用时走完相应流程，核对全局 HC、Agent PTY 和原生历史。[协议票](../feature_2026-11-30-issue-19-homecli/tasks/02-remote-transport.md) · [一次切除随包链](../feature_2026-11-30-issue-19-homecli/tasks/03-host-runtime.md) |
| #18、#20 和界面修复都可能改写网关整份策略，交错保存会丢另一组变更 | M3 独占组补丁、比较、合并与 revision CAS。#20 08 写 SSH 组、守卫与专用面板。U08 写目录、筛选、批量操作与插槽 | 用同一新策略交替写组、过期重试并重开 Vault，检查其他组及 revision。[M3](../feature_2026-11-29-issue-18-knowledge-memory/tasks/M03-authorization.md) · [SSH 08](../feature_2026-11-30-issue-20-ssh-workbench/tasks/08-management-grants.md) · [U08](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U08-extensions-gateway.md) |
| 两个终端、知识来源侧栏与系统删除的公共文件缺少唯一写入方 | U01 管共享标签、工作台及 Notes 接入。#19 08 管公共 TerminalView，#20 05 管 SSH 桥与本插件接入。U03 管系统删除、YAML 标签与属性。#19 05 给 M5 提供带 machine 身份的历史分页 | 两个终端分别验输入、交接、尺寸及关闭。两台 machine 建同名会话再撤权查询。还原文件后验证墓碑及受管属性。[跨 Change 产物](program.md#跨-change-的写入归属与解除条件) |
| 原型确认、Windows 现场与上游截图的状态曾混记，日期输入及截图转交数量也有偏差 | 四个版本分别记录确认与尚待实测的交互。18 张反馈图中 12、13 归 #19，14 归 #20，其余 15 张归界面修复。U02 按源码修订为 15 处原生输入和 6 个文件中的 9 处共享调用 | 15 处原生输入分布在账本 12 处、自动化 2 处、Tasks 1 处。RuleEditor 的时刻字段使用共享 DateInput。[界面审计](../bug-fix_2026-11-30-workbench-ux-repair/audit.md) · [U02](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U02-date-time.md) |

## 项目规范审查

- 保留 GitHub Issue 的原始快照，把同日用户决定写入成员规格与决策。#19 §13.1 的并发安装改验两个 homecli 激活者，§13.2 的两个 relay 断言按用户已决定的独立接入重写。#20 使用当前 schema 授权，不引入旧策略 reader。#19 一次改名，更新当时所有调用方，保全用户项目、外部 HC 和原生历史。[#18 来源元数据](../feature_2026-11-29-issue-18-knowledge-memory/source/issue-18.json) · [#19 验收映射](../feature_2026-11-30-issue-19-homecli/plan.md) · [#20 合入安排](../feature_2026-11-30-issue-20-ssh-workbench/decisions.md)
- 按“项目现有实现 → 已选上游”给出可直接复制的固定源码、官方文件永久链接、目标模块和必要适配。首条 Wiki 细到 notebook 的 cell 与三份提示词，homecli 细到 herdr-app 的 mods，SSH 细到 Termix 主仓和三个插件，界面修复细到属性、日期、任务行、账本、写信和网关组件。[本机源码索引](sources.md) · [复用台账](../../../../../../../docs/upstream/ledger.md)
- 资源和验证集中由一位 Lead 安排。实施者运行单文件定向单测并写 E2E，Lead 串行执行 E2E、视觉对照、构建和最终套件。共享组件按 Electron 44.9.1 / Chromium 152.0.7977.167 和 Web 的目标分别核对。U01 已补窄表语义、滚动与键盘焦点，U01–U08 均指向具体回归文件。[项目资源与验证规则](../../../../../../../AGENTS.md) · [共享组件票](../bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md)

## 本次核验

| 已执行 | 结果 |
| --- | --- |
| 通过项目配置的 GitHub 来源读取 #18、#19、#20 | 三份正文与本地对应快照一致，末尾换行归一化。三个 Issue 均开放、各 0 条评论。初次调查的 Huhu `06684d78` 至原型版本 `9779354c` 间，业务代码、打包入口及依赖清单无变动。 |
| 用项目 fingerprint 工具对四个原型目录复算 SHA-256 | 与用户确认版本全部吻合。完整值与模拟边界见[知识库](../feature_2026-11-29-issue-18-knowledge-memory/prototype-review.md)、[homecli](../feature_2026-11-30-issue-19-homecli/prototype-review.md)、[SSH](../feature_2026-11-30-issue-20-ssh-workbench/prototype-review.md)、[界面修复](../bug-fix_2026-11-30-workbench-ux-repair/prototype-review.md)。 |
| 逐票核对计划、依赖和验收归属 | 14 + 11 + 10 + 10，共 45 张票，均在计划各出现一次并关联同名验收报告。将已获确认的原型视作已交付产物后，四计划中的依赖联合无环。#18 的 72 项 A、24 项 K、15 条旅程，#19 §13.1–4 的 7/9/9/6 项，#20 的 44 项，以及界面审计的 18 个 ID 均有负责人。 |
| 复核源码版本和文件内容 | 通过 Herdr Core 派遣 `claude-haiku-5-5`（high）同步 32 个仓库，Lead 补到 36 个。16:16（台北）重读全部远端默认分支，期间变化的 6 个干净检出已快进，36 个本机 HEAD 全部吻合。217 个选定文件逐项匹配固定提交的 Git blob，另核对 12 个主要仓库的整组目录，共 2,639 个普通文件。两组统计范围有重叠。20 个仓库的冻结版本与最新检出不同，两版均保留。[文件与默认分支](sources.md#最新检出与冻结版本) · [整组目录](sources.md#可以成组复制的固定版本目录) · [同步回执](../../../../../tools/herdr-core/2026-11-30-wave-sources/t23x/report01.md) |
| 复查批次和成员的现行 Markdown | 114 份文档中的 1,027 处本地引用均可解析，其中 56 处标题锚点均存在。另核对复用台账、派发回执的新增链接及 #18 本地规格摘要。 |

## 实施阶段仍需取得的证据

U00 须在原版 Windows 实测缩放，并补参考 UI 同状态渲染。#19 07 还要核对 01 的关闭合同和有数据的 herdr-app，#20 03 还要核对 01 的端点矩阵、Termix 及截图 14。四份原型确认已满足相应界面设计前置。[U00 现状](../bug-fix_2026-11-30-workbench-ux-repair/evidences/U00-baseline-prototype.md) · [#19 07 现状](../feature_2026-11-30-issue-19-homecli/evidences/07-workbench-prototype.md) · [#20 03 现状](../feature_2026-11-30-issue-20-ssh-workbench/evidences/03-experience-prototype.md)

业务单测、E2E、双机 HC、四节点 SSH、真实 MCP/CLI、恢复与撤权、Windows 安装包和三平台组合验收本轮未执行。各项按成员报告在同一整合候选签收。[组合验收](program.md#组合验收)
