# Huhu 实施复盘（2026-12-02 至 12-05）

三个阶段已在 Linux 签收并合入 `main`。阶段一把 Tasks 改为带前置关系的二态待办，并将 16 项交互与动效接入工作台。阶段二保留关系图与动效做效率优化，取得局部收益，速度、内存与包体三项整机目标均未达到。阶段三让 Home CLI 的 Space 按机器保存，在同一项目里管理多个工作树，收起窗格后进程仍可继续运行。[三阶段签收](../process_2026-12-02-tasks-motion-efficiency-program/evidence.md)

随后，#22 的三档界面密度、共享数据表与窄屏导航抽屉随 v0.0.3 发布。到本次截止点，#21、#24、#25、#27 已有规格、32 张实施票和四套原型，四套均待用户确认。[发布记录](../../../../deploy/github/releases/2026-12-05-0.0.3.md) · [新批次接续点](../../../../changes/2026-12-05-program-issues-21-24-25/program.md)

## 会话覆盖

本次承接上次复盘，取台北时间 12 月 2 日 06:50 至 12 月 5 日 19:28:30，代码核到 `main@631db5a1`。按原生 ID 和实际工作区定位到 84 个在这段时间有活动的会话，覆盖主检出、仓库内工作树和当时登记的集成检出 `huhu-program-work`。用户决定、返工和争议结果回读到原事件，例行推送与宿主 CLI 升级只计入清点。抽查范围不含全部 worker 工具调用或 Claude 嵌套子代理日志。[上次复盘](../process_2026-12-02-session-reflection/evidence.md) · [集成检出记录](../../../../../system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t2bb/task01.md)

| CLI | 会话数 | 可回查的原始事件（台北时间） |
| --- | ---: | --- |
| Claude Code | 12 | `64230a3e-fcfa-4bcb-9c04-fe5de2997280`，12-02 10:15 用户要求以前两项完成后的状态作效率基线，保留关系图和动效，11:55 确认两份 v2。另在 `0f89dd34-2d21-486b-b814-696853833e71` 的消息 `83f3d493-127f-4bdc-b254-15cac241f88b` 确认 #22 文档与原型。[批次决定](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md) · [#22 确认版本](../feature_2026-12-04-t3-ui-design-system/prototype-review.md) |
| Codex | 60 | `01a233fe-a2e5-7021-90eb-408cacd0c5a8`，12-02 07:48 用户说明待办的完成与 Agent 是否开始执行各有含义。`01a236cb-c231-70f0-97f3-fea591ae36f3`，12-03 13:25 用户将指南的安装职责交给 Vault 打开流程。[Tasks 决定](../feature_2026-12-02-tasks-nexttodo/decisions.md) · [Vault 技能交付](../refactor_2026-12-03-vault-bundled-skills/evidence.md) |
| Pi | 8 | 集成检出会话 `01a23787-4166-7124-b468-1b52528878d0` 的单叶分支上，`c8d12f81` 和 `7461a1f4` 是两轮评审。第二轮指出两张图没有拍到指定状态，需沿操作路径补拍。最终候选的逐图判定由 Lead 留存。[第二轮回执](../../../../../system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27r/report02.md) · [最终视觉验收](../feature_2026-12-02-tasks-nexttodo/evidences/10-integrated-acceptance.md) |
| AGY | 4 | 四个会话均定位到 `transcript_full.jsonl`。`32f31dae-e768-41d9-951f-76d6e4a3aad6` 的 step 75 是用户确认 Home CLI 原型，记录对应 v5。`dce96663-a2e4-4661-9455-5fab5067df85` 的 step 0 要求三项 Issue 做实施前文档，step 398 是 Herdr 转送的 worker 审查回执。[v5 确认记录](../feature_2026-12-03-homecli-persistent-spaces/prototype-review.md) · [批次审查](../../../../changes/2026-12-05-program-issues-21-24-25/review.md) |

## 已落实到长期知识

| 下次会影响的判断 | 本轮证据与知识落点 |
| --- | --- |
| 谁能改变一项待办的完成状态 | 复盘前的笔记仍写 schema 2、三态菜单和派发后转为进行中。现行 schema 3 将待办状态限定为 `open` 和 `completed`。同一 ID 的验收走通了 CLI 创建、Agent 回执后仍为未完成、最后人工完成。分类、前置和提醒的写入归属也已按当前实现修正。[任务与自动化](../../../../notes/context/tasks-and-automations.md) |
| 在哪里改 Vault 自带指南 | 12-02 先把内容移入根 `skills/`，12-03 用户明确要求打开可写 Vault 时按随包清单同步。已把首次打开、重连常驻 Engine 与离线 `huhu --skill` 的入口写入工作台笔记，也将旧版原型 CSS 入口替换为现行设计系统。[工作台总体](../../../../notes/context/workbench.md) |
| 如何处理 Pi 的视觉结论和跨 CLI 的“认可” | 第四轮在窄屏发现快速添加的分类名被截断，`d9b3eb9a` 修复后重拍。另一次 #24 的 T2 提醒走查，Codex Lead `01a24583-2492-7283-81a1-a0a21d4c946d` 于 12-05 18:41:48 发出复测结果，一秒后在 worker `01a245b9-7cfd-7611-a342-46970cbd2cd6` 里显示为 `user` 消息。回执末尾已更正发话人。现役笔记增加了同状态补拍、深链刷新和四种 CLI 的取证入口。[T2 回执更正](../../../../../system/herdr-core/2026-12-05-issue-27-batch-prototypes/t2cs/report01.md) · [Agent 编排与会话取证](../../../../notes/errors/agent-orchestration-pitfalls.md) |
| 何时可以签整机提速 | 同一候选的 Home CLI 四次点查快了 22.5 倍，2k 夹具的索引就绪时间略长。新旧包的空库内存差，用同一旧包的两个副本就能重现接近的差值。已记录如何分别结算热路径、整进程树和包体。[阶段二结算](../refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md) · [候选验收经验](../../../../notes/errors/release-and-acceptance-pitfalls.md) |
| 双机、发布与实机各验到了哪里 | Home CLI 阶段三用同机的两套隔离 Core 验证，A1–A16 通过，A17、A18 部分通过。v0.0.3 的三平台包内验证已完成，真实远程 HC 升级和读屏仍缺实测。已校正 Home CLI 笔记先前对 A1–A18 和安装包的笼统表述。[Home CLI 验证边界](../../../../notes/context/agent-launch.md) |

## 未采纳项与待办

- **沿用既有约定。** 项目已有 Linux 实机与确认原型并排验收的规则，也已有团队额度与接管分工。个别 CLI 的更新及一次性跳测指令只适用于当次任务。ELK 排版超时也曾被视作机器慢，第二次失败才定位到假时钟，长期笔记保留了根因与回归用例。[Huhu 工程方式](../../../../../skills/dev-huhu-mode/SKILL.md) · [团队分工](../../../../context/team/huhu-development.md) · [标签 CI 超时复盘](../../../../notes/errors/release-and-acceptance-pitfalls.md)
- **上轮待办已有结果。** `v0.0.2` 已在上次复盘后发出，阶段二的效率工作也已签收并归档。上轮提议的通用归档修链工具仍是技能维护待办。[0.0.2 发布](../../../../deploy/github/releases/2026-12-02-0.0.2.md) · [效率验收](../refactor_2026-12-01-whole-project-efficiency/evidence.md) · [上轮待办](../process_2026-12-02-session-reflection/evidence.md)
- **仍缺的产品证据。** #22 的 Linux 源码候选 `55d4e8b6` 最终 E2E 为 700 通过、1 失败、435 跳过。B06 鼠标拖选在改动前的 `23e6baf1` 上也得到空选区。A08 已测 Electron 与 Web 的五个动效旅程，表格滚动、主题与密度切换的专项 trace 仍待采样。新批次四项原型的内部走查已经完成，产品实施仍待用户授权。[B06 基线复查](../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report06.md) · [#22 最终候选](../feature_2026-12-04-t3-ui-design-system/evidence.md) · [四项原型状态](../../../../changes/2026-12-05-program-issues-21-24-25/review.md)

## 本次复核

回读了 `temp/dev/2026-12-01-whole-project-efficiency/ab/` 的 24 条整机 A/B 样本与 8 条同包副本样本、阶段一第五轮视觉判定，以及 #22 的基线日志、最终 E2E 日志和动效指标。本地 `v0.0.3` 标签与 GitHub 三个打包作业、一个发布作业的提交同为 `01a96b26`。四个作业均成功，正式 Release 有四个安装包和一份校验清单。[发布作业](https://github.com/NAMEWTA/huhu/actions/runs/47461734731) · [v0.0.3 制品](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.3)

本次改动的 7 份 Markdown 共 173 处本地引用，目标均存在，两个 Markdown 片段也已核对。`git diff --check` 通过。本次仅更新开发资料，产品单测、E2E、构建和打包均未重跑。
