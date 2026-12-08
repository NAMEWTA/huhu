# 需求来源及取样

用户于 2026-12-09 要求原位重构 [Huhu #29](https://github.com/NAMEWTA/huhu/issues/29)，并同步 main 原有的 `2026-12-07-issue-29-personal-bot-pi-native` Change。用户明确指定完整复刻 Orca 整体架构模式、设计模式和业务流。AI Harness 层当前先接 Pi，其他实现暂不接入；未来自研 SDK 必须有现成接口，现在直接采用已有实现。与此决定冲突的旧要求应从现行规格中删除。

- [改版前的 Issue 正文快照](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/source/github-com-NAMEWTA-huhu-29.md)。改版前 Issue 为 open，读取到的讨论数为 0，无另附讨论或附件。
- [#23](https://github.com/NAMEWTA/huhu/issues/23) 与 [#26](https://github.com/NAMEWTA/huhu/issues/26) 已关闭。保留团队分工、外层派遣与项目执行树等与新要求一致的业务语义。运行方式按 [D02–D03](../decisions.md)。
- 对照样本为 [Orca](https://github.com/stablyai/orca/tree/945b86fc0a4c5cf9af4bb0e945baf30fd7249850)、[Pi](https://github.com/earendil-works/pi/tree/3a298874ead360c085477277b7d694bff0ecc1e4)、[Huhu](https://github.com/NAMEWTA/huhu/tree/a1c0c2a82165aeb465ae0be57f70eac5ed48164f)。对应关系、差异、证据入口见 [Orca 对照](../orca-parity.md)。
- 采用原生 Pi RPC 是依据 Orca 实现作出的接入决定。未来 SDK 到底进程内还是进程外，由具体适配器选择；能力、归属、幂等与恢复要求在当前版本就确定。
