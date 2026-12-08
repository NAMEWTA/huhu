# 产品与架构决定

| 决定 | 实施含义 | 依据 |
|---|---|---|
| D01 复刻 Orca 的完整 Personal Bot 业务体系 | Bot、group/thread、item/work、mail/request/receipt、worker、来源回路、协作与宿主生命周期逐项映射。产品相关的外围工作台能力登记对接位置与验收责任。 | [本次请求](source/request.md) · [上游方法装配](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts) |
| D02 宿主管理业务，会话由 owner 选择 Harness | 定义、注册、能力校验、按会话路由、事件翻译和恢复构成完整扩展面。身份与会话分别保存。UI 通过能力与事实绘制。 | [注册表](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-registry.ts) · [路由](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/native-chat/agent-session-wire/providers/structured-agent-session-adapter-router.ts) |
| D03 生产仅 Pi，保留其原生运行方式 | 选择与 Orca 相同的既有 CLI 子进程和普通双向 RPC。Pi 包、Skills、插件 UI 的装载属于 Pi 适配器。当前不开发自有 Agent 循环、SDK 或第二个生产适配器。 | [Pi 启动](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/pi/rpc/launch/rpc-launch.ts) · [Harness 契约](harness.md) |
| D04 用业务行为判断等价性 | 保留 Orca 的职责划分与可见结果。以 Huhu Kernel、Vault、Web/H5、Tasks、Automations、Notes、HomeCLI 承载各自事实；上游 Electron IPC、原生手机壳、SQL 表或托管中继均按责任映射。 | [跨模块交接](coordination.md) · [Orca 对照](orca-parity.md) |
| D05 第一版能力真实可证 | 测试专用适配器能在无 Pi 二进制的环境通过宿主用例。真实 Pi 和真实外部业务另行联验。模拟器不会进入生产清单；无法验证的上游能力须公示实际状态及补测条件。 | [验证协议](validation.md) |
| D06 用新方案整体替换旧规划 | 原票及原路径继续作唯一入口。废止“扩展点仅在 Pi 资源”“业务层直接依赖具体 Pi”“协作以后另议”的有效要求。新规格也不引入旧版选择器、回退机制或旧数据迁移。 | [仓库约束](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/AGENTS.md) |
