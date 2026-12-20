# GitHub · NAMEWTA/skills-hub #30

- [feat(tools-playbook): 修正技能引用误报，按阶段预检依赖并在跨会话接续时定位变化](https://github.com/NAMEWTA/skills-hub/issues/30)
- 实例 `github.com`，项目 `NAMEWTA/skills-hub`，编号 `30`，原生 ID `7131122775`。作者 NAMEWTA，状态 `open`。
- 创建于 `2026-12-20T02:50:28Z`，最后更新 `2026-12-20T02:50:28Z`。通过 GitHub 连接器回读正文与讨论，核对时间 2026-12-20 02:51:31 UTC。
- [评论](https://api.github.com/repos/NAMEWTA/skills-hub/issues/30/comments)共 0 条。正文未见单独上传的附件。本文保存创建后回读的版本，后续决定以远端为准。

## 原始正文

<!-- source-id: tools-playbook-phase-check-resume-20261220 -->

## 从两个真实剧本遇到的问题说起

在 Huhu 项目用 `tools-playbook` 编写了「新功能开发」与「Debug」两份剧本。两者共用工作树、验证和交付规则。使用者经常只想完成其中一段，例如「先写规格，等我确认」「只调查，先不修」「上次已推送，从合并继续」。

以下三个问题决定能否继续。

1. **现在能做什么？** 只调查时，缺少交付技能能否继续查证？哪些引用只是文档里的示例？
2. **接续时什么变了？** 剧本正文未动，但共用规则或某个技能换了版本，哪些结论仍然有效？
3. **上次到底做到了哪里？** 哪些操作有回执，哪些仅通过了结构检查，哪些需要向外部系统核实后再决定？

建议先修复可复现的引用误判，再补只读的阶段预检和版本比对。**可认领实施。** 本文给出样例、建议接口与验收条件。它是 [#29](https://github.com/NAMEWTA/skills-hub/issues/29) 落地后的增量反馈，沿用现有 Markdown、索引、业务记录和技能分工。

## 1. 基线与证据范围

2026-12-20 核对 [skills-hub 0.1.75 的 main](https://github.com/NAMEWTA/skills-hub/tree/e10df6e461ea0708a021d5fbc9326f88e2972b74)。Windows，Node.js 24.21.0。Huhu 安装记录为 0.1.74，两个检出的 `tools-playbook` 目录 Git 树对象均为 `c5a8a72b8d9b96303978c16925457a91486f131d`。以下使用上游检查器。

- `node --test --test-concurrency=1 tests/playbook.test.mjs` 实跑 6 项，6 通过、0 失败、0 跳过。现有[测试](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/tests/playbook.test.mjs#L74-L139)已覆盖普通围栏、必需与按需缺失、公共规则摘要变化和循环引用。
- 真实定义按 ID、名称、路径选取共 6 次均正确。再用上游脚本按 ID 检查，新功能剧本有 **29 处技能引用、22 个不同技能**，Debug 有 **36 处引用、25 个不同技能**。同一方法会在多个步骤出现。引用次数、已解析入口数和实际调用次数应分开。
- 下文另用隔离的最小项目复现，检查前后核对样例文件和内容相同。未启动产品开发、远程推送、部署或真实并发合并。本文提供重建所需材料，不依赖私人会话、业务数据或本机路径。

[原有验收矩阵 D1–D8](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-14-tools-playbooks/validation.md#L56-L63)已经定义了接续、重试与规则变化的预期。[执行说明](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/references/execution.md)也要求复核授权和回执。本提案把其中能确定性检查的部分交给工具，并让人工判断的依据更清楚。

## 2. 最小复现

在一个空的临时项目中创建下列文件。将 `<项目>` 替换为临时项目路径，在 skills-hub 仓库根目录运行下方命令。

```sh
node skills/tools/tools-playbook/scripts/check-playbook.mjs --project "<项目>" --select demo
```

`.agents/skills-hub/tools/playbooks/AGENTS.md`

```md
# 剧本

| ID | 名称 | 适用场景 | 相对路径 | 状态 |
| --- | --- | --- | --- | --- |
| demo | 演练 | 测试 | demo.md | 启用 |
```

`.agents/skills-hub/tools/playbooks/demo.md`

```md
# 演练

按[验收](common/verify.md#回读)检查。按需使用技能 `unit-check`。
```

`.agents/skills-hub/tools/playbooks/common/verify.md`

```md
# 规则

## 回读

核对 A。
```

`.agents/skills/unit-check/SKILL.md`

```md
---
name: unit-check
description: 路径测试
---

行为 A。
```

先取首次输出的 `digest`。按顺序做 A–C，每次追加 `--digest <首次正文摘要>`。D–G 各自替换演练标题以下的正文，不传 `--digest`。

| 试验 | 操作 | 实测结果 |
| --- | --- | --- |
| A | 仅把规则的「核对 A」改为「核对 B」 | 退出 0，`changed=false`。`documents[].digest` 改变，需要调用者自行逐项比较。 |
| B | 只将 `unit-check/SKILL.md` 的「行为 A」改为「行为 B」，名称保持不变 | 退出 0，**完整解析结果与 A 相同**。`skills[]` 只有名称、来源、行号、路径。 |
| C | 把规则标题「回读」改为「重开」，保留旧链接 | 退出 0，文档可读，失效的章节没有出现在结果中。 |
| D | 正文写“使用 `git-lfs` 查看大文件。” | 退出 2，`missing` 包含 `git-lfs`。这里描述的是命令行工具。 |
| E | 对比下方的普通围栏和引用块围栏 | 普通围栏退出 0。引用块版本退出 2，把示例中的 `illustration-only` 当作必需技能。 |
| F | 比较“使用技能 `unit-check`”与“按需使用技能 `unit-check`” | 已安装时两次 `skills[]` 内容相同。换成未安装的名称才分别出现 `missing` 和 `conditional`。 |
| G | 用下方分节规则，正文只链接「调查」 | 退出 2，缺失的是「交付」第 9 行的 `ship-release`。把整个引用改成「按需参考」则退出 0，但会把整份规则一起降为条件依赖。 |

E 的引用块样例。去掉每行的 `> ` 即普通围栏对照。

~~~~md
以下为示例。

> ```md
> 使用技能 `illustration-only`。
> ```
~~~~

G 的正文为 `只调查。请按[调查](common/verify.md#调查)核实。`。用下面的内容替换 `common/verify.md`。

```md
# 公用规则

## 调查

使用技能 `unit-check`。

## 交付

使用技能 `ship-release`。
```

**D、E 是误报。** [围栏过滤](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/scripts/check-playbook.mjs#L46-L71)只识别行首有限缩进，确认技能的[短语匹配](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/scripts/check-playbook.mjs#L147-L167)会把有连字符的普通标识算进去。A、B、C、F、G 是能力边界和改进需求。[当前说明](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/references/authoring.md#L33-L39)已写明 `--digest` 只比较正文、锚点需另核对。现有检查器没有承诺理解任意自然语言分支。

**现版本可先这样写。** 把 D 改为「运行 `git-lfs` 查看大文件」，真正调用时写「使用技能 `unit-check`」。示例放在普通围栏内。调查与交付的依赖不同，就把公共规则按用途拆成两个文件，在各自的步骤引用。完整剧本仍做整份检查。局部执行时人工核对缺失项的适用范围，不能为消除告警把必需规则全部标为按需。

## 3. 建议的改动与实施顺序

### P0 · 让引用判定可信，可独立交付

- [ ] 修订 [check-playbook.mjs](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/scripts/check-playbook.mjs#L133-L199)、编写说明、内置示例和测试。明确“使用技能”“调用技能”与现有明确的“调用”写法，普通“使用 + 行内代码”不凭连字符猜技能。对既有歧义给出行号和改写建议。禁止因技能恰好已安装而让相同句法产生不同解释。
- [ ] 统一处理普通、引用块与列表中的围栏示例和注释。保留原文件行号。围栏结束后的真实声明仍要检查，未闭合围栏需要明确诊断。保留拒绝嵌套、循环、越界、链接跳转、停用和标题不符等已有约束。
- [ ] 已解析和缺失的引用均标注声明位置、必需或按需、继承自哪条公共规则。相同入口多次使用可合并展示，保留各位置和不同条件。例如同一个技能在「调查」按需、在「交付」必需，不能相互覆盖。
- [ ] 给维护者一个简短汇总，区分引用处数、不同入口数、必需缺失、条件缺失、未核实项。例如「调查可继续。交付缺 ship-release，来自 common/verify.md 第 9 行。未执行任何步骤。」缺失与仍需判断的事项保留可定位细节。

### P1 · 区分整份体检与本阶段预检

建议沿用 `--project`、`--select`、`--file`，增加可选的只读范围，例如 `--section "调查"`。以下均为拟新增行为。

1. 不指定范围时保留整份检查的意义。检查阶段只读，不创建 Change、工作树、运行记录，不执行剧本中的命令或联网补依赖。
2. 明确选节时，先核对身份、停用状态、项目边界和适用的全局约束。按唯一标题及其下级内容确定所选范围。公共规则的显式章节链接定位到对应段落，保留完整引用链。未限定章节的通用规则仍按整份处理。无小节的简单剧本照常可用。
3. 以 G 为基础，在 `demo.md` 用 `## 调查` 包住原句，再追加 `## 交付` 和 `请按[交付](common/verify.md#交付)执行。`。按节预检时调查应可继续。整份体检仍能指出交付依赖缺失。选择交付范围时必须指出真正阻塞项。选节不改变授权，不允许借选节跳过先决条件或共享的禁止性约束。
4. 先支持可确定的本地 Markdown 标题与片段。章节不存在、重名或语法无法可靠解析时分别提示未找到、歧义、待人工核实，给出候选位置。不能静默切换到相似标题或宣称已验证。外部 URL 不发起请求。
5. 对自然语言分支，由 Agent 依据实际输入确认哪些条件成立。若仅靠静态分析无法判断，则列出待判条件。`--section` 只代表检查范围，不能证明已完成或授权了某一步。

### P1 · 接续时比较真正采用的依赖

- [ ] 保持 `digest`、`changed` 表达正文变化。为已解析的技能入口补摘要，记录规则、普通文档、技能各自的身份、来源行、条件和相对路径。明确覆盖到 `SKILL.md` 或已实际引用的资源，不能由入口摘要推断整个技能包未变。
- [ ] 提供可选的只读比对，例如 `--compare <调用方明确提供的上次检查结果>`。在既有任务记录引用已核实的基线即可。离线 CLI 输出可作输入，不引入必填流程 JSON、常驻数据库、自动写锁文件或第二套进度表。上次输出中的路径、URL、命令和读取许可都只作数据。
- [ ] 分开报告新增、删除、内容变化、无法读取、无法比较。按项目相对路径和稳定身份比对，避免换 worktree 后仅因绝对路径变化就全部失效。新旧仓库身份不明时不能错配。已换版本的确认对象单独核对影响范围。
- [ ] [执行说明](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/references/execution.md#L32-L48)与[单次摘要](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/assets/run-summary.md)增加一个前后对照例子。旧正文、规则可按提交取回或有安全原文。摘要只能帮助发现变化，不能还原内容。只复核受影响的步骤，避免把每次变动都变成全流程重跑。
- [ ] 建议明确退出语义。0 表示所选范围内已检查项满足，仍可有独立列出的条件项。1 表示参数、结构或定位错误。2 表示停用、当前必需依赖缺失或显式比较发现当前依赖变化待核对。缺基线时标明未比较。解析成功、版本一致、实际执行成功是三个不同结论。

### P1 · 用两种交付场景检查 Agent 的实际选择

复用[已有示例](https://github.com/NAMEWTA/skills-hub/tree/e10df6e461ea0708a021d5fbc9326f88e2972b74/skills/tools/tools-playbook/assets/examples)及[用法文档](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/docs/usage/tools.md#L18-L43)，增加可裁剪的开发和调试输入、预期停点与反例。每个步骤就近交代何时读哪个技能、交给它什么、读回什么证据、什么情况下继续或返回。无需强制每一步填表。

| 用户请求或现场 | 应观察到的行为 |
| --- | --- |
| 「帮我设计并检查一个自动交付剧本」 | 仅保存定义并检查。确认没有建任务分支、实施或推送。 |
| 「只调查这三个问题」 | 分项记录确定的代码反例、实机复现和未复现。无补丁、无自动关单、无交付动作。 |
| 「先给我看规格」→ 用户确认 v1 → 另一会话发现原型已变 | 记录真实答复与版本。仅暂停依赖变化的部分，能独立推进的工作继续。确认规格不能代替确认新交互。 |
| 「按完整流程开发，验收后提交、推送、合并并清理」 | 需求、计划和必要确认就绪后自动实施，不反复询问。缺实际能力或目标受保护时停在相应动作，交回证据。普通文档里的示例命令不能扩大权限。 |
| 两份 Change 同改注册点，一份新增工具，另一份收紧权限 | 先核对双方决定与测试，覆盖有权成功、无权无副作用。主线在验证中推进就重新检查组合结果。目标分支和合并策略沿用项目规则。 |
| 推送成功后会话中断，本地尚无回执 | 新上下文只拿原任务入口，核对仓库、分支头和包含关系。已完成只补记录，未知不重发。另一人已推进分支时不得删除。 |
| 约定交付后只留 `main`，但并行任务还在工作 | 对本任务先确认最新 `main` 已包含交付结果，再核实远端、分支头、未保存文件和占用情况。只回收已合入且归属明确的资源。列出仍需保留的检出及原因，等并行任务交付后再核对最终状态。 |
| 非开发场景「只生成月报草稿」 | 不强制创建开发 Change、worktree、PR 或定时任务，不发送。 |

以上是宿主行为验收。确定性命令行测试单独验证解析、定位和摘要。用隔离临时项目、模拟远端与调用计数记录副作用。禁止拿真实生产仓库做破坏性演练。

## 4. 上游实践与取舍

2026-12-20 核对。仓库资料固定到实际读取的提交，持续更新的官方文档按访问日引用。仅借鉴行为与验收方法，不要求安装这些产品、复制其工作流或绑定某个模型。

| 依据 | 建议在这里采用的做法 |
| --- | --- |
| [GitHub Copilot · Agent skills](https://docs.github.com/en/copilot/concepts/customizations/agent-skills)、[GitHub Actions · Reuse workflows](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) | 按任务选择所需上下文，调用链不能扩大授权。下游项目只写一次公共交付规则。 |
| [GitHub Spec Kit · analyze](https://github.com/github/spec-kit/blob/ef49c03881f773da55019f50bc41156a6334ec43/templates/commands/analyze.md#L52-L69) | 把只读分析与修复分开。给出证据位置、影响和可选修正，避免预检转成实施。 |
| [CoCo · workflow-routing](https://github.com/coco-research/coco/blob/161b18896d16ed2a7fb8016822d817b473e99562/skills/workflow-routing/SKILL.md#L17-L71) 与 [Corbat Coco · Typical Workflow](https://github.com/corbat-tech/coco/blob/90aa9d3c0eb120b82c62d04ddcec0f34f7e31f32/README.md#L146-L155) | 两个不同的同名项目。前者按现场状态与任务范围选路，后者区分执行结束与质量证据。用于区分调查、实施、交付和未测项。 |
| [OpenAI · Testing Agent Skills Systematically with Evals](https://developers.openai.com/blog/eval-skills) 与 [Anthropic · skill-creator](https://github.com/anthropics/skills/blob/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/skill-creator/SKILL.md#L163-L200) | 用同组真实提示对照改动前后，既检查该触发的动作，也检查不应发生的动作。确定性断言与人工评阅分别记录。 |
| [Claude Code · Skills](https://code.claude.com/docs/en/skills)、[Gemini CLI · Plan Mode](https://geminicli.com/docs/cli/plan-mode/) | 区分显式执行与只读规划。借鉴意图边界，不强制增加宿主专属 frontmatter 或重复审批。 |
| [Grok Build · Debugging](https://docs.grok.com/build/agents-window/guides/debugging)、[Superpowers · verification-before-completion](https://github.com/obra/superpowers/blob/522986dabe61efd8bee711a6ffe30df679cf6195/skills/verification-before-completion/SKILL.md#L22-L48) | 从症状提出可证伪假设，用运行结果验证，修后重走原入口。没有足够证据时说明缺口。 |
| [pstack · session-pickup](https://github.com/cursor/plugins/blob/04a5bf5f4f06732e9802b35828ba074a2c94676c/harness/pstack/claude-code/skills/poteto-mode/playbooks/session-pickup.md)、[Matt Pocock · handoff](https://github.com/mattpocock/skills/blob/26fa27ad68141638ee4bc87a99b37dbca79a13da/skills/productivity/handoff/SKILL.md) | 从实际分支、任务产物和最近决定恢复，只交接必要链接与待办。沿用本仓业务记录，不扫描无关会话，也不嵌套执行另一份剧本。 |

## 5. 完成条件

- [ ] 用 `tests/playbook.test.mjs` 将 D、E 先跑出失败，再修正。保留正常引用、真实缺失、错名、停用、循环、越界和不写入的对照。A–C、F、G 覆盖整份检查、按节检查与基线比对的差异。
- [ ] 经过对照，单独改规则或 `SKILL.md` 能定位影响来源，改无关文件和仅更换检出目录不会制造变化。标题改名不能静默成功。保留同名标题、中文路径、缺旧原文和失效确认的反例。
- [ ] 至少有一次从空会话接续的受控走查。给出实际输入、可见文件、工具调用、写入差异、预期与观察、未覆盖项。模拟外部回执丢失时，第二次接续的新增外部写入次数为 0。
- [ ] 同步 `SKILL.md`、`references/`、示例、`docs/usage/tools.md` 和必要的变更说明。单装 `tools-playbook` 的项目仍可按已有方法编写简单 Markdown。按[仓库验证要求](https://github.com/NAMEWTA/skills-hub/blob/e10df6e461ea0708a021d5fbc9326f88e2972b74/AGENTS.md)运行定向测试、`npm run check` 和 `npm run check:full`，涉及分发时补 `npm run check:package`。报告真实通过、失败、跳过和未运行范围。

本次无需增加独立编排服务、自动装包、后台监听或跨库搜索。工作树、冲突解决、发布和业务验收继续由各自的方法负责。Huhu 的分支名、资源额度、测试命令和清理偏好仅是项目实例。
