# Personal Bot · Orca 架构复刻与可插拔 Harness

## 实施计划

本票按一个端到端场景交付：从用户、渠道或自动化收到工作，逐级委托 Bot 和项目 HC，把可核验的工作结果送回原处。首版以原生 Pi 为唯一生产执行器，宿主及协作层通过可替换契约调用。此计划尚未实施。启动条件、接口所有者与产品编号分别见[目标](goal.md)、[跨模块交接](coordination.md)、[P01–P21](spec.md)。

实施启动时固定实际 Huhu main、Orca 参考、Pi 安装与账号环境，复核前序交付和当期插件作者规范。先冻结跨模块写者、DTO 与方法的可用性，按任务分别记录新增和复用的具体调用位置。基线有 manifest、没有真实接线的分支必须在本票补齐并联验。上游范围与每项方法的出处见[逐项对照](orca-parity.md)；Harness 与 Pi 资源分见[宿主契约](harness.md)和[Pi 接入手册](extensions.md)。

## 工程任务

依赖列表示开始对应集成或签收时所需的前置结果。任务编号保留原六张票的路径；新增业务票位于 07–10。06 是最后的发行签收。准备通用 UI 与接口设计可先行，功能验收需能通过真实拥有者产生或查核证据。

| 任务与产出 | 依赖 | 主要产品场景 | 技术验证 |
| --- | --- | --- | --- |
| [01 身份、Home、模板与创建提议](tasks/01-bot-home-and-identity.md) | 启动条件及 Kernel/文件契约 | P01、P02、P08、P11、P20 | T03、T08、T15 |
| [02 Harness 注册、路由、Pi 生产适配](tasks/02-pi-launch-and-rpc.md) | 启动条件；与 01 对齐 ID、host 和配置 | P02、P09、P19 | T01、T02、T10 |
| [03 会话、运行、恢复与所有权](tasks/03-session-run-and-recovery.md) | 01、02 | P03、P06、P07、P08、P11、P19 | T02、T03、T07、T10 |
| [04 Pi 原生扩展、工具与人工交互](tasks/04-native-extensions-and-dialogs.md) | 02、03 | P04、P05、P06、P09 | T04、T05、T06 |
| [07 工作项、委派、群组及项目接管](tasks/07-collaboration-and-work.md) | 01、03；Tasks、HomeCLI/HC 与活动读模型 | P12、P13、P14、P18 | T11、T12、T13 |
| [08 Automations、记忆与主动察看](tasks/08-automations-and-memory.md) | 01、03、07 的对象引用；Automations、Notes/Knowledge | P15、P16；补 P20 的暂停计划 | T14、T15 |
| [09 渠道、共享授权及远端宿主](tasks/09-channels-sharing-and-hosts.md) | 01、03、07；接入 08 的事件目标 | P14、P17、P18、P20 | T13、T16、T17 |
| [05 工作台 Web/H5 全流程](tasks/05-workbench-web-and-h5.md) | 01–04；07–09 的接口逐条集成后签收 | P02、P05、P06、P08、P11–P18、P20 | T06、T08、T11–T17 |
| [10 上游全量映射与领域联验](tasks/10-parity-audit.md) | 01–05、07–09 | P01–P21，主责 P21 | T18，复核 T01–T08、T10–T17 |
| [06 最终发行环境与签收](tasks/06-packaged-platform-acceptance.md) | 01–05、07–10 与冻结候选；最后执行 | P10、P21 及全部必需的真实链路 | T09、T18，汇总 T01–T18 |

## 交付节奏与验收

1. **能开机办一项工作。** 01–04 先在测试替身上证明业务宿主不依赖 Pi，再在真实 Pi 上完成两 Bot 隔离、身份续接、对话与工具执行。记录两个证明链的差异和具体运行环境。
2. **能交付并收回。** 07 验证 A→B/C、B→HC、人工 Gate、原来源回报与失败重试；08–09 将统一自动化、记忆、真实渠道/分享/远端验权接入同一工作对象。05 持续接入各阶段，最后在桌面及手机完成一条跨域旅程。
3. **能逐项对账。** 10 在同一候选对 A1–A6、B1–B16、39 个注册项及[210 个方法](source/orca-bot-rpc.md)、共享模块和 P01–P21 逐项绑定证据，记录能力门控及其责任方。06 在发行包上重验，不能用开发环境运行结果替代。
4. **关闭条件。** [验证协议](validation.md)规定证据分层、具体步骤及缺口处理。所需域接口未接通、商业服务没有有效账号/授权、实机或平台未测时，该分支保持待验，填写缺少条件、责任票和重测步骤。通过“不可用提示”仅证明限制分支；不得据此宣告对应业务能力或全量复刻完成。

执行有结果后才在本 Change 的 `evidences/` 下写与任务同名的普通 Markdown 文件。每条结果标出被验证的候选、复现步骤、产物/记录定位、异常用例、影响面与真实覆盖；临时样本放项目约定的 `temp/dev/`。整个 Change 完成后汇总为根 `evidence.md`。本次规格更新本身不触发产品发布。

[仓库执行规则](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/AGENTS.md) · [Change 与证据约定](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/.agents/dev/changes/AGENTS.md)
