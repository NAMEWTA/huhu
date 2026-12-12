# 性能研究与相邻工作的交接

**2026-12-12。** [七成员编排](../2026-12-05-program-issues-21-24-25/program.md)定义 C01–C14 和写入顺序，[最新目标](../2026-12-05-program-issues-21-24-25/goal.md)明确 #29、#30 都独立。12 月 8 日的进度盘点只代表当时版本。此次在七个目录找到 61/61 份同名分票报告，均未见根 `evidence.md`。有报告、某项用例通过、整批签收和正式发布分别登记。此次按[版本与样本账](research/2026-12-12.md)区分远端主干、本地集成线、联合验收候选与发行物。

## 七个成员各交付了什么接口

下表数字为分票报告数。描述以本地集成代码、分票报告和现有样本为限。后续冻结 A 时逐项检查是否已进入被测制品。

| 工作及证据 | 本轮沿用的事实 | #30 接手后须补什么 |
|---|---|---|
| [#21 统一 Web/H5 Host](../2026-12-05-issue-21-web-h5-unified-host/evidences/10-integration-cleanup-and-acceptance.md) · 10 | 公开 Host 已接通，Web Key、登录、深链、工作台、投影与回放已有实际入口。会话上限每 Key 16、全局 256，TTL 24 h | 06 分开会话数、授权组、事件连接、终端连接。用真实 LAN 旅程量登录和首次编辑，撤权与离线分别试。[窄屏验收](../2026-12-05-issue-21-web-h5-unified-host/evidences/09-deep-links-and-h5.md)的 15 个模块及 320/390/819/820 宽度可复用。原批 G05 的真机豁免只适用于原批，#30 分列 Android Chrome、iPhone Safari 与模拟结果 |
| [#24 Automations](../2026-12-05-issue-24-automations-refactor/evidences/09-registration-scale-e2e.md) · 9 | 统一计划、领取、执行和恢复。到期 SQL 和启动接线已变，旧空查样本不能衡量现行成本 | 08 沿用 1,000 计划、100,000 发生记录的输入，分开建库、落盘、恢复、空闲、到期峰值和实际动作。核对暂停、时区、遗漏时段、外部副作用与结果未知 |
| [#25 插件启停](../2026-12-05-issue-25-plugin-default-enabled/evidences/07-fixtures-and-e2e-regression.md) · 7 | 新库默认开 Automations、Notes、Tasks。HomeCLI、Inbox、Ledger、Mail、MCP、Safe、SSH、Versioning 默认关。MCP 插件与宿主的 MCP 入口分开核对 | 01、09 依[冷启动用例](../../../../tests/e2e/workflows/plugin-cold-start.spec.ts)冻结默认、显式开启、全部可选项关闭、重启和重开。相同启用集合比较，不能把少启插件算收益 |
| [#27 任务树与详情](../2026-12-05-issue-27-task-tree-and-detail/evidences/06-integrated-acceptance.md) · 6 | 普通行选中复用列表，外部定位缺行才补读。分类过滤、后代集合、内联详情与依赖图已有交互契约 | 04 区分命中、补读、刷新与保存，复核草稿、评论、冲突、批选和另一端读回。05 只按当前可见且约简的边计数，验选中到高亮入帧 |
| [#28 HomeCLI / HC](../2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/08-integrated-verification-packaged-evidence-and-closeout.md) · 8 | 普通环境变量、固定命令审批、唯一 HC 会话后端。Engine 重启后须找回同一 Core 与会话 | 08 记真实 HC 版本、帧和信用。保留控制与数据顺序、回放与退出。禁止恢复凭据注入、另开 PTY、迁移或清理外部全局数据 |
| [全仓 UX 与动效](../2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md) · 12 | 既定骨架、普通动效与减少动效各有约束。已有“减少扫描、首次反馈仍变慢”的反例 | 04–06 沿用千条夹具，分别验首次反馈、最终正确内容、慢帧、动效长任务、触摸和焦点。正常与减少动效分层，不关动画换分 |
| [核心 UI 与插件前端](../2026-12-07-core-ui-plugin-contract/evidences/09-integrated-acceptance.md) · 9 | 核心拥有通用控件、主题、导出及作者检查，插件拥有专业图形适配 | 图算法、分包与延迟装载均遵守现有边界。复用宿主接口，连同双端、焦点与正反夹具验证，避免复制控件或绕过规则 |

## 独立计划与历史收益

- [#29 Personal Bot](../2026-12-07-issue-29-personal-bot-pi-native/goal.md)计划先建可切换 Harness 的宿主，发行端接 Pi。它按自身前序归档条件启动。现在用已经开放的 CLI、MCP 和 Web 主体测试。未来若接入，在相同工具链、响应、授权、模型和 token 预算下重测派遣、恢复及回报。不得把模拟 Bot 请求当作真实用户占比。
- 本机同期草案 `../2026-12-12-markdown-wiki-memory/brief.md` 与 `reuse.md` 计划移除向量能力，保留文本和通用 Vault 搜索，按授权从导航补读最多 5 页，整理走统一计划。该工作尚未实施。02 仍以当前 `vault.search` 为准，Notes 混合检索保持独立验证。若草案先落地，改按新契约重建 02、03、08 的检索、文件失效和到期对照。删除功能产生的差额归原 Change，不为比较保留旧入口。
- [归档效率项目](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md)的 `7ce75818` 曾将 10k 索引可查 2,778.0 ms 降到 2,706.9 ms。沿用固定 Vault、交错启动及进程树 PSS 口径。[索引](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/06-vault-index.md)、[受限查询单事务](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/07-knowledge-search.md)和[任务解析去重](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/11-tasks.md)已属于基线。[#13](https://github.com/NAMEWTA/huhu/issues/13)、[#15](https://github.com/NAMEWTA/huhu/issues/15)的历史交付也不重复计入。

## 文件交接和重测规则

1. **取证可独立开始。** 先查当前合入状态、实际写者、制品及同机验证名额。旧编排中的接线待办不能覆盖后来落地的代码。以 [boot.ts](../../../../apps/engine/src/boot.ts) 为例，已能看到 #24 的调度与 #21 的公开 Host。沿提交、接口和调用端核实交接，再决定哪一项仍需补测。
2. **同一文件一次写入。** 写入前记录路径、现任写者、交接 SHA、原契约和验证责任。终端和自动化按 C01，Tasks 与 Mail 按 C03，工作台按 C05，公共规则、文档与共享 E2E 按 C08/C14。若文件仍在其他工作中变动，先交复现与约束，由现任写者整合或交接后再改。此限制只作用于相关文件。
3. **改变输入就重新配对。** 合流改变路径、授权集合、生命周期、计时点或夹具时，从新版本重取受影响的 A。若上游已消除重复工作，保存其 SHA 和复验结果。仅将相邻 A/B 的剩余差额计入本项。按[项目规则](../../../../AGENTS.md)一次替换旧实现及调用方，保留历史样本，不保留兼容分支。
4. **各自签收。** 其他批次结果可说明入口、已知失败与设备缺口。#30 的结论按[计划](plan.md)和[验收协议](validation.md)逐项建立。上游归档后沿原目录名、仓库历史及固定提交找回记录。
