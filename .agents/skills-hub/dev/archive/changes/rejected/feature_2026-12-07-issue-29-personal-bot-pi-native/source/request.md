# 需求与版本

## 2026-12-12 用户决定拒绝

用户在本次会话中指定这个 Change，要求「先拒绝，然后对应的 issue 也先 close 掉，当前先不实现这种」。该决定取消下文的实施安排，并授权关闭 [NAMEWTA/huhu#29](https://github.com/NAMEWTA/huhu/issues/29)。

GitHub 于 `2026-12-12T15:29:05Z` 关闭对象 `I_kwDOVmq61M8AAAABl3K2yw`。当日 23 时 29 分（台北时间）回读确认状态为 `closed`，原因为 `not_planned`。标题与正文和[原快照](github-com-NAMEWTA-huhu-29.md)一致，评论 0 条。快照保留 Issue 当时的链接，归档资料从[本地入口](../brief.md)查阅。

## 2026-12-12 用户重订

用户指定原位全面重构本 Change，交付可以交给开发人员的文档方案和架构，期间只研究和写文档。完整意图按原请求顺序留存如下。

1. 研究 GitHub、OpenAI、Claude Code、Orca 等当下实现。以已有项目和可核对的原理、逻辑、设计为主，不自行扩张基础设施。
2. 新的内置功能插件叫 **虎虎 BOT**。下层可替换，今天只接 Pi Coding Agent。上层复刻 Orca Personal Bot Team。通过 HomeCLI 和 HC 将工作派往各处。
3. 每位 Bot 创建即有独立持久目录、提示词、性格、长期记忆、Skills、MCP、工具配置。Bot 专用和全局技能安装在同一个指定全局目录，多个 Bot 通过软链接复用。
4. Huhu 插件已经暴露的工具应可内置使用，清单按插件分类，每个 Bot 可单独启用。用户举例「Home CI（这是库）」和「只能查不能写」。本仓对应工作区能力在 HomeCLI。按[决策 D05](../decisions.md)处理，不凭口述另造同名库。
5. Bot 的长期记忆属于自身，与外挂的 Wiki 长期记忆彼此独立。其他 Agent 或 Bot 可以按权访问 Wiki。
6. 作为个人助理和统一入口，可整理知识库、开发项目、写 Task，定时任务要与 Bot 和 Task 联动。

2026-12-12 按[项目读取办法](../../../../../project/issue-automation/README.md)核对 [NAMEWTA/huhu#29](https://github.com/NAMEWTA/huhu/issues/29)，对象 `I_kwDOVmq61M8AAAABl3K2yw`，OPEN，updatedAt 为 2026-12-08T23:03:39Z，评论 0。保留[远端原文](github-com-NAMEWTA-huhu-29.md)和原型供追溯。新指示优先，冲突已在[决定](../decisions.md)裁定。没有远端写入授权。本次检索版本与证据见[复用台账](../research.md)。

## 2026-12-09 历史要求

用户于 2026-12-09 要求原位重构 [Huhu #29](https://github.com/NAMEWTA/huhu/issues/29)，并同步 main 原有的 `2026-12-07-issue-29-personal-bot-pi-native` Change。用户明确指定完整复刻 Orca 整体架构模式、设计模式和业务流。AI Harness 层当前先接 Pi，其他实现暂不接入；未来自研 SDK 必须有现成接口，现在直接采用已有实现。与此决定冲突的旧要求应从现行规格中删除。

- [改版前的 Issue 正文快照](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/source/github-com-NAMEWTA-huhu-29.md)。改版前 Issue 为 open，读取到的讨论数为 0，无另附讨论或附件。
- [#23](https://github.com/NAMEWTA/huhu/issues/23) 与 [#26](https://github.com/NAMEWTA/huhu/issues/26) 已关闭。保留团队分工、外层派遣与项目执行树等与新要求一致的业务语义。运行方式按 [D02](../decisions.md)。
- 对照样本为 [Orca](https://github.com/stablyai/orca/tree/945b86fc0a4c5cf9af4bb0e945baf30fd7249850)、[Pi](https://github.com/earendil-works/pi/tree/3a298874ead360c085477277b7d694bff0ecc1e4)、[Huhu](https://github.com/NAMEWTA/huhu/tree/a1c0c2a82165aeb465ae0be57f70eac5ed48164f)。对应关系、差异、证据入口见 [Orca 对照](../orca-parity.md)。
- 采用原生 Pi RPC 是依据 Orca 实现作出的接入决定。未来 SDK 到底进程内还是进程外，由具体适配器选择；能力、归属、幂等与恢复要求在当前版本就确定。
