# HUHU 下一阶段 · 六个 Change

**仍在评审 Change。** 共 43 张实施票。本轮更新了总览、HomeCLI、任务、网关和长期记忆的 P2 离线原型。保留原 P1 记录和快照，未实施产品。后续改了哪里就测哪里，按当时所在环境验证，Android 只要求代码与本地定向单测。不推送、不触发 CI/CD。

[打开离线走查入口](prototype/index.html) · [总编排与接续点](program.md) · [跨模块规格](spec.md) · [逐票依赖](plan.md) · [分支核对与复用来源](baseline.md) · [原型版本](prototype-review.md)

## 本轮先看这三处

1. [工作区线框与一次监督任务](../2026-12-27-homecli-unified-ai-herdr-substrate/walkthrough.md)还原从启动、派发、退回到人工确认的路径。单人保留原体验，四种协作模式都以可编辑的工作方法表达。
2. [共享目录与 CLI 查询](../2026-12-27-homecli-unified-ai-herdr-substrate/collaboration.md)给出三列 TSV、跨机身份、同号派发与回执、断线和返工样本。[本机核对](../2026-12-27-homecli-unified-ai-herdr-substrate/design.md#本机协议核对)解释哪些信息能从 Core 取得。
3. [跨模块验收 G7、G8](spec.md#协作联验)核对终端、任务、网关、记忆和手机是否引用同一件事。P2 把其中的桌面路径串在同一页面。手机只模拟另一端先答，独立的 C5 原型仍是 P1。

用户指定的六个目录是本总编排及 C1–C5。原计划另含 C0 实机反馈，保留其 11 张票及既有依赖，本轮未改该目录。

| 点击模块进入原型 | 票数 | 交付范围 | 成员材料 |
| --- | ---: | --- | --- |
| C0 · [实机反馈](../2026-12-25-issue-2026-12-23-fixes/prototype/index.html) | 11 | 补齐 11 个问题，沿用当前随库凭据和已有入口 | [来源](../2026-12-25-issue-2026-12-23-fixes/brief.md) · [设计](../2026-12-25-issue-2026-12-23-fixes/design.md) · [规格](../2026-12-25-issue-2026-12-23-fixes/spec.md) · [计划](../2026-12-25-issue-2026-12-23-fixes/plan.md) · [确认范围](../2026-12-25-issue-2026-12-23-fixes/prototype-review.md) |
| C1 · [HomeCLI](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype/index.html) | 8 | 工作区与协作看板、模式和进度、统一 AI、历史、执行与资源治理 | [来源](../2026-12-27-homecli-unified-ai-herdr-substrate/brief.md) · [设计](../2026-12-27-homecli-unified-ai-herdr-substrate/design.md) · [规格](../2026-12-27-homecli-unified-ai-herdr-substrate/spec.md) · [计划](../2026-12-27-homecli-unified-ai-herdr-substrate/plan.md) · [确认范围](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype-review.md) |
| C2 · [AI 网关](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype/index.html) | 5 | 拆分工作台与 Agent 接口，技能按需读取 | [来源](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/brief.md) · [设计](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/design.md) · [规格](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/spec.md) · [计划](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/plan.md) · [确认范围](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype-review.md) |
| C3 · [长期记忆](../2026-12-27-standalone-long-term-memory-plugin/prototype/index.html) | 5 | 提取、检索、巩固、恢复和独立模块 | [来源](../2026-12-27-standalone-long-term-memory-plugin/brief.md) · [设计](../2026-12-27-standalone-long-term-memory-plugin/design.md) · [规格](../2026-12-27-standalone-long-term-memory-plugin/spec.md) · [计划](../2026-12-27-standalone-long-term-memory-plugin/plan.md) · [确认范围](../2026-12-27-standalone-long-term-memory-plugin/prototype-review.md) |
| C4 · [任务](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype/index.html) | 5 | 从收件、答复、动作回执到人工结案 | [来源](../2026-12-27-tasks-omni-inbox-issue-console-refactor/brief.md) · [设计](../2026-12-27-tasks-omni-inbox-issue-console-refactor/design.md) · [规格](../2026-12-27-tasks-omni-inbox-issue-console-refactor/spec.md) · [计划](../2026-12-27-tasks-omni-inbox-issue-console-refactor/plan.md) · [确认范围](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype-review.md) |
| C5 · [远程访问](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype/index.html) | 9 | 宿主、中继和本批唯一新增的 Android 客户端 | [来源](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/brief.md) · [设计](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/design.md) · [规格](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/spec.md) · [计划](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) · [确认范围](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype-review.md) |

保留原 C1–C5 编号，实机反馈作为 C0。所有成员在同级目录，P2 五个入口共用本目录的资源，并加载 C1 至 C4 的页面脚本。在本机浏览器直接打开 HTML，无需服务、安装或登录。仅单独下载一个页面会缺少共用资源。

## 建议走查顺序

1. [打开总览](prototype/index.html)，选「打开 Agent 看板」。在「派生关系」和「任务依赖」之间切换，看看为什么构建机上的审查者没有本机父进程。点「共享目录」对照当前三列清单和同号报告。
2. 从「规则实现」点「到原问题回复」。用「模拟另一端先答」检查草稿，点「模拟 Worker 交回」，再选「退回并再次追问」。回答 Q2，交回后让 Lead 验收并交付。返回看板核对派发状态。
3. 到「任务」确认完成，8 秒内按 Z 或点「撤销」。再次确认，等撤销期结束。在「长期记忆 → 来源与健康」恢复补提，检查「记忆流」只多出一条订单摘要。
4. 在「AI 网关 → 工具开放」选择「开发工作台」，到「CLI 与审计」查询。同一主题可与看板对照。暂停资源授权或模拟 Engine 离线后重查。
5. 另测 HomeCLI 新建模式、普通会话的接管与投递，多仓冲突恢复、收件台派发、网关外部来源和记忆按批恢复。顶部显示设置可调主题、密度和动效。窄屏由左上按钮展开各模块导航。

同一窗口用顶部标签切换可保留本轮进度。刷新、另开 HTML 或重置会回到初始样本。C0 [实机反馈](../2026-12-25-issue-2026-12-23-fixes/prototype/index.html) 与 C5 [电脑和 Android](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype/index.html) 独立打开。后者保留邀请、电脑批准、手机控制、断线查回执及撤销路径。所有原型仍待用户评审，真实组合行为见[规格](spec.md)。
