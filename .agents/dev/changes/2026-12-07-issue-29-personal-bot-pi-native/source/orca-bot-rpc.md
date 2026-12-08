# Orca Bot RPC 完整方法索引

基准为 `stablyai/orca@945b86fc0a4c5cf9af4bb0e945baf30fd7249850`。从该提交的 `BOT_RPC_METHODS` 依次展开 **39 个顶层注册项、210 个不同的最终方法名**。此表给出上游实际注册的调用名，用于通过产品对象追查权限、命令、事件与恢复语义。Huhu 的公开命名、宿主传输与持久化遵循本项目契约，各行的 B 编号对应产品对照表中的业务要求。[上游注册表](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L41-L81) · [产品对照与验收目录](../orca-parity.md)

## 核对方法与边界

1. 固定同一提交，读取注册入口、定义、重导出和符号常量，共 51 份源文件。去除 TypeScript 类型并保留源码行号，解析 JS 语法树；从根数组递归展开 spread、标识符绑定与 import。只对可达的 `defineMethod` 声明求方法名。
2. 对字符串引用继续求值；手机接受和拒绝是同一个 `[true, false].map(...)` 声明的两条有效分支，所以两个方法指向相同行号。对照了每个原始文件的 `name:` 行。结果由 48 份文件声明，210 个方法均解析成功，命名重复数为 0。另用独立的直接声明扫描核对 203 个字面量方法名，余下 7 个与 Slack/手机授权的共享常量逐一核对。
3. 范围是该根注册表的全部叶子。独立注册的 orchestration、structured session、automation、host、文件和外部 CLI 等系统接口由产品对照表的 A1–A6、B6–B8、B11、B15–B16 另行覆盖。本次是固定源码静态核验，运行时授权、开关、平台、行为及 Huhu 实现仍须通过联验。

## 逐项追溯

每节标题给出顶层注册符号及该符号展开的数量；同组各行沿用这一归属。源码链接定位到具体实现声明。

### BOT_METHODS（27）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L42)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.list` | B1 | [bots.ts:69](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L69) |
| `bots.roster` | B1 | [bots.ts:122](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L122) |
| `bots.create` | B1、B2 | [bots-create.ts:14](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-create.ts#L14) |
| `bots.agentChoices` | B1、B3 | [bots-agent-choices.ts:135](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-agent-choices.ts#L135) |
| `bots.chats` | B3、B9 | [bots-chats.ts:57](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-chats.ts#L57) |
| `bots.chats.unseen` | B9 | [bots-chats.ts:78](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-chats.ts#L78) |
| `bots.chats.seen` | B9 | [bots-chats.ts:86](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-chats.ts#L86) |
| `bots.chats.open` | B3、B9 | [bots-chats.ts:111](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-chats.ts#L111) |
| `bots.chatTree` | B9 | [bots-chat-tree.ts:62](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-chat-tree.ts#L62) |
| `bots.chats.own` | B3、B9 | [bots-chat-tree.ts:84](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-chat-tree.ts#L84) |
| `bots.chats.search` | B9 | [bots-chat-tree.ts:100](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-chat-tree.ts#L100) |
| `bots.memory.forget` | B10 | [bots-memory.ts:49](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-memory.ts#L49) |
| `bots.memory.edit` | B10 | [bots-memory.ts:67](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-memory.ts#L67) |
| `bots.memory.history` | B10 | [bots-memory.ts:102](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-memory.ts#L102) |
| `bots.memory.undo` | B10 | [bots-memory.ts:120](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-memory.ts#L120) |
| `bots.update` | B1 | [bots.ts:173](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L173) |
| `bots.skillProjects.scan` | B13 | [bots.ts:180](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L180) |
| `bots.avatar.upload` | B1 | [bots.ts:195](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L195) |
| `bots.avatar.read` | B1 | [bots.ts:208](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L208) |
| `bots.avatar.slackIcon.wanted` | B1、B12 | [bots.ts:218](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L218) |
| `bots.avatar.slackIcon.upload` | B1、B12 | [bots.ts:224](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L224) |
| `bots.activity` | B9 | [bots.ts:236](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L236) |
| `bots.delete` | B1 | [bots.ts:247](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L247) |
| `bots.chat.open` | B3、B9 | [bots-kickoff.ts:54](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-kickoff.ts#L54) |
| `bots.kickoff.retry` | B1、B2 | [bots-kickoff.ts:84](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-kickoff.ts#L84) |
| `bots.chat.reset` | B3、B9 | [bots.ts:254](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L254) |
| `bots.session.start` | B3、B9 | [bots.ts:262](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots.ts#L262) |

### BOT_TAKE_OVER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L43)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.takeOver` | B8 | [bots-take-over.ts:23](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-take-over.ts#L23) |

### BOT_RUN_SEND_AGAIN_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L44)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.sendRunAgain` | B8、B11 | [bots-run-send-again.ts:97](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-run-send-again.ts#L97) |

### BOT_GROUP_METHODS（11）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L45)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.groups.list` | B5 | [bot-groups.ts:40](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L40) |
| `bots.groups.create` | B5 | [bot-groups.ts:49](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L49) |
| `bots.groups.update` | B5 | [bot-groups.ts:60](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L60) |
| `bots.groups.reorder` | B5 | [bot-groups.ts:71](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L71) |
| `bots.groups.read` | B5 | [bot-groups.ts:86](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L86) |
| `bots.groups.turnRows` | B5 | [bot-groups.ts:97](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L97) |
| `bots.groups.send` | B5 | [bot-groups.ts:110](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L110) |
| `bots.groups.stop` | B5 | [bot-groups.ts:124](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L124) |
| `bots.groups.newThread` | B5 | [bot-groups.ts:140](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L140) |
| `bots.groups.renameThread` | B5 | [bot-groups.ts:151](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L151) |
| `bots.groups.delete` | B5 | [bot-groups.ts:162](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-groups.ts#L162) |

### BOT_ACCESS_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L46)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.access.list` | B9、B12 | [bots-access.ts:16](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-access.ts#L16) |
| `bots.access.decide` | B9、B12 | [bots-access.ts:27](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-access.ts#L27) |
| `bots.access.redeem` | B9、B12 | [bots-access.ts:47](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-access.ts#L47) |

### BOT_SLACK_METHODS（10）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L47)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.slack.saveGrant` | B12 | [bots-slack.ts:158](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L158) |
| `bots.slack.forgetGrant` | B12 | [bots-slack.ts:166](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L166) |
| `bots.slack.state` | B12 | [bots-slack.ts:174](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L174) |
| `bots.slack.setUpApp` | B12 | [bots-slack.ts:185](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L185) |
| `bots.slack.setUpAppForAccount` | B12 | [bots-slack.ts:193](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L193) |
| `bots.slack.handOff` | B12 | [bots-slack.ts:203](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L203) |
| `bots.slack.adoptApp` | B12 | [bots-slack.ts:216](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L216) |
| `bots.slack.remove` | B12 | [bots-slack.ts:236](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L236) |
| `bots.slack.setPostAs` | B12 | [bots-slack.ts:289](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L289) |
| `bots.slack.members` | B12 | [bots-slack.ts:297](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-slack.ts#L297) |

### BOT_LINEAR_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L48)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.linear.state` | B12 | [bots-linear.ts:16](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-linear.ts#L16) |
| `bots.linear.unlink` | B12 | [bots-linear.ts:27](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-linear.ts#L27) |
| `bots.linear.members` | B12 | [bots-linear.ts:42](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-linear.ts#L42) |
| `bots.linear.setDefaultBot` | B12 | [bots-linear.ts:50](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-linear.ts#L50) |

### BOT_GITHUB_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L49)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.github.state` | B12 | [bots-github.ts:16](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-github.ts#L16) |
| `bots.github.users` | B12 | [bots-github.ts:38](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-github.ts#L38) |
| `bots.github.unlink` | B12 | [bots-github.ts:46](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-github.ts#L46) |
| `bots.github.setDefaultBot` | B12 | [bots-github.ts:54](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-github.ts#L54) |

### BOT_DISCORD_METHODS（8）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L50)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.discord.state` | B12 | [bots-discord.ts:15](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L15) |
| `bots.discord.install` | B12 | [bots-discord.ts:26](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L26) |
| `bots.discord.guilds` | B12 | [bots-discord.ts:34](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L34) |
| `bots.discord.join` | B12 | [bots-discord.ts:42](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L42) |
| `bots.discord.people` | B12 | [bots-discord.ts:50](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L50) |
| `bots.discord.setDefaultBot` | B12 | [bots-discord.ts:58](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L58) |
| `bots.discord.disconnect` | B12 | [bots-discord.ts:68](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L68) |
| `bots.discord.unlink` | B12 | [bots-discord.ts:76](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-discord.ts#L76) |

### BOT_CONNECT_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L51)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.connect.start` | B12 | [bots-connect.ts:37](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-connect.ts#L37) |
| `bots.connect.wait` | B12 | [bots-connect.ts:54](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-connect.ts#L54) |
| `bots.connect.cancel` | B12 | [bots-connect.ts:61](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-connect.ts#L61) |
| `bots.connect.redeem` | B12 | [bots-connect.ts:72](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-connect.ts#L72) |

### BOT_LOOK_AROUND_METHODS（7）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L52)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.suggest` | B11 | [bots-look-around.ts:91](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-look-around.ts#L91) |
| `bots.suggestions.start` | B11 | [bots-look-around.ts:114](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-look-around.ts#L114) |
| `bots.suggestions.dismiss` | B11 | [bots-look-around.ts:132](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-look-around.ts#L132) |
| `bots.lookAround.lookNow` | B11 | [bots-look-around.ts:149](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-look-around.ts#L149) |
| `bots.upNext.unseen` | B11 | [bots-look-around.ts:163](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-look-around.ts#L163) |
| `bots.upNext.seen` | B11 | [bots-look-around.ts:173](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-look-around.ts#L173) |
| `bots.lookAround.set` | B11 | [bots-look-around.ts:187](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-look-around.ts#L187) |

### BOT_TIDY_UP_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L53)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tidyUp.get` | B10、B11 | [bots-tidy-up.ts:61](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tidy-up.ts#L61) |
| `bots.tidyUp.now` | B10、B11 | [bots-tidy-up.ts:68](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tidy-up.ts#L68) |
| `bots.tidyUp.undo` | B10、B11 | [bots-tidy-up.ts:82](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tidy-up.ts#L82) |

### BOT_WORK_METHODS（2）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L54)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.work.list` | B7、B8 | [bots-work.ts:33](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-work.ts#L33) |
| `bots.work.forget` | B7、B8 | [bots-work.ts:44](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-work.ts#L44) |

### BOT_ITEMS_METHODS（17）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L55)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.items.add` | B4 | [bots-items-write-methods.ts:44](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L44) |
| `bots.items.set` | B4 | [bots-items-write-methods.ts:52](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L52) |
| `bots.items.comment` | B4 | [bots-items-write-methods.ts:130](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L130) |
| `bots.items.done` | B4 | [bots-items-write-methods.ts:200](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L200) |
| `bots.items.cancel` | B4 | [bots-items-write-methods.ts:208](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L208) |
| `bots.items.link` | B4 | [bots-items-write-methods.ts:216](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L216) |
| `bots.items.reassign` | B4 | [bots-items.ts:214](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items.ts#L214) |
| `bots.items.owner.list` | B4 | [bots-items-owner-methods.ts:52](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L52) |
| `bots.items.owner.show` | B4 | [bots-items-owner-methods.ts:127](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L127) |
| `bots.items.owner.comment` | B4 | [bots-items-owner-comment.ts:21](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-owner-comment.ts#L21) |
| `bots.items.owner.status` | B4 | [bots-items-owner-methods.ts:169](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L169) |
| `bots.items.owner.snooze` | B4 | [bots-items-owner-methods.ts:219](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L219) |
| `bots.items.owner.opened` | B4 | [bots-items-owner-methods.ts:250](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L250) |
| `bots.items.owner.mark` | B4 | [bots-items-owner-methods.ts:271](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L271) |
| `bots.items.owner.reassign` | B4 | [bots-items.ts:258](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items.ts#L258) |
| `bots.items.list` | B4 | [bots-items.ts:54](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items.ts#L54) |
| `bots.items.show` | B4 | [bots-items.ts:97](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-items.ts#L97) |

### BOT_CONNECTOR_OFFER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L56)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.connector.offer` | B2、B12 | [bots-connector-offer.ts:133](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-connector-offer.ts#L133) |

### GOOGLE_SETUP_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L57)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.googleSetup.read` | B12 | [bots-google-setup.ts:216](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-google-setup.ts#L216) |
| `bots.googleSetup.write` | B12 | [bots-google-setup.ts:226](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-google-setup.ts#L226) |
| `bots.googleSetup.answer` | B12 | [bots-google-setup.ts:262](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-google-setup.ts#L262) |
| `bots.googleSetup.start` | B12 | [bots-google-setup.ts:279](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-google-setup.ts#L279) |

### GOOGLE_SETUP_SAVED_KEY_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L58)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.googleSetup.importHostKey` | B12、B13 | [bots-google-setup-saved-key.ts:15](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-google-setup-saved-key.ts#L15) |

### BOT_REQUEST_OUTCOME_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L59)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.request.outcome` | B6 | [bots-request-outcome.ts:10](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-request-outcome.ts#L10) |

### WORKTREE_RELEASE_BOT_HOME_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L60)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `worktree.releaseBotHome` | B1、B8 | [bots-home-release.ts:50](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-home-release.ts#L50) |

### BOT_CREATE_OFFER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L61)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.createOffer` | B2 | [bots-create-offer.ts:205](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-create-offer.ts#L205) |

### BOT_REMOTE_OFFER_METHODS（6）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L62)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.offer.reserve` | B2、B15 | [bots-remote-offers.ts:45](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-remote-offers.ts#L45) |
| `bots.offer.reservation` | B2、B15 | [bots-remote-offers.ts:66](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-remote-offers.ts#L66) |
| `bots.offer.settle` | B2、B15 | [bots-remote-offers.ts:76](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-remote-offers.ts#L76) |
| `bots.offer.create` | B2、B15 | [bots-remote-offers.ts:93](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-remote-offers.ts#L93) |
| `bots.offer.lookup` | B2、B15 | [bots-remote-offers.ts:130](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-remote-offers.ts#L130) |
| `bots.offer.abandon` | B2、B15 | [bots-remote-offers.ts:140](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-remote-offers.ts#L140) |

### BOT_OFFER_ANSWER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L63)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.offer.answer` | B2 | [bots-offer-answer.ts:51](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-offer-answer.ts#L51) |

### BOT_TEMPLATE_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L64)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.templates.suggest` | B2 | [bots-templates.ts:7](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-templates.ts#L7) |

### BOT_IMPORT_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L65)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.import.sources` | B2 | [bots-import.ts:54](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-import.ts#L54) |
| `bots.import.plan` | B2 | [bots-import.ts:69](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-import.ts#L69) |
| `bots.import.done` | B2 | [bots-import.ts:87](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-import.ts#L87) |

### BOT_SHARE_METHODS（5）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L66)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.share.prepare` | B14 | [bots-share.ts:40](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share.ts#L40) |
| `bots.share.publish` | B14 | [bots-share.ts:57](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share.ts#L57) |
| `bots.share.view` | B14 | [bots-share.ts:70](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share.ts#L70) |
| `bots.share.stop` | B14 | [bots-share.ts:81](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share.ts#L81) |
| `bots.share.status` | B14 | [bots-share.ts:91](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share.ts#L91) |

### BOT_TEAM_SHARES_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L67)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.teamShares.add` | B14 | [bots-team-shares.ts:57](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-team-shares.ts#L57) |
| `bots.teamShares.resend` | B14 | [bots-team-shares.ts:84](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-team-shares.ts#L84) |
| `bots.teamShares.remove` | B14 | [bots-team-shares.ts:112](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-team-shares.ts#L112) |

### BOT_SHARE_PHONE_METHODS（6）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L68)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `botShare.provisionPhone` | B14、B15 | [bots-share-phone.ts:61](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share-phone.ts#L61) |
| `botShare.revokePhone` | B14、B15 | [bots-share-phone.ts:75](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share-phone.ts#L75) |
| `sharedBots.phone.list` | B14、B15 | [bots-share-phone.ts:89](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share-phone.ts#L89) |
| `sharedBots.phone.accept` | B14、B15 | [bots-share-phone.ts:100](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share-phone.ts#L100) |
| `sharedBots.phone.decline` | B14、B15 | [bots-share-phone.ts:100](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share-phone.ts#L100) |
| `sharedBots.phone.provision` | B14、B15 | [bots-share-phone.ts:111](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share-phone.ts#L111) |

### BOT_SHARE_RECEIVE_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L69)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.share.review` | B14 | [bots-share-receive.ts:9](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-share-receive.ts#L9) |

### BOT_LINKS_METHODS（2）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L70)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.links.list` | B12 | [bots-links.ts:24](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-links.ts#L24) |
| `bots.links.unlink` | B12 | [bots-links.ts:35](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-links.ts#L35) |

### BOT_CONNECTORS_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L71)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.connectors` | B12 | [bots-connectors.ts:38](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-connectors.ts#L38) |

### BOT_TOOLS_METHODS（11）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L72)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tools.list` | B13 | [bots-tools.ts:156](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L156) |
| `bots.tools.problems` | B13 | [bots-tools.ts:172](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L172) |
| `bots.tools.cancelProblems` | B13 | [bots-tools.ts:192](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L192) |
| `bots.tools.add` | B13 | [bots-tools.ts:201](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L201) |
| `bots.tools.context` | B13 | [bots-tools.ts:232](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L232) |
| `bots.tools.details` | B13 | [bots-tools.ts:241](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L241) |
| `bots.tools.update` | B13 | [bots-tools.ts:251](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L251) |
| `bots.tools.remove` | B13 | [bots-tools.ts:264](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L264) |
| `bots.tools.connect` | B13 | [bots-tools.ts:276](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L276) |
| `bots.tools.finishSignIn` | B13 | [bots-tools.ts:288](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L288) |
| `bots.tools.signInStatus` | B13 | [bots-tools.ts:307](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools.ts#L307) |

### BOT_TOOLS_HOST_MCP_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L73)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tools.setHostMcpServers` | B13 | [bots-tools-host-mcp.ts:16](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools-host-mcp.ts#L16) |

### BOT_TOOLS_OWNED_SIGN_IN_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L74)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tools.signIn.start` | B13 | [bots-tools-owned-sign-in.ts:52](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L52) |
| `bots.tools.signIn.wait` | B13 | [bots-tools-owned-sign-in.ts:76](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L76) |
| `bots.tools.signIn.finish` | B13 | [bots-tools-owned-sign-in.ts:89](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L89) |
| `bots.tools.signIn.cancel` | B13 | [bots-tools-owned-sign-in.ts:99](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L99) |

### MCP_SERVER_METHODS（17）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L75)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `mcpServers.list` | B13 | [mcp-servers.ts:104](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L104) |
| `mcpServers.add` | B13 | [mcp-servers.ts:115](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L115) |
| `mcpServers.details` | B13 | [mcp-servers.ts:139](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L139) |
| `mcpServers.update` | B13 | [mcp-servers.ts:145](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L145) |
| `mcpServers.remove` | B13 | [mcp-servers.ts:161](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L161) |
| `mcpServers.problems` | B13 | [mcp-servers.ts:175](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L175) |
| `mcpServers.cancelProblems` | B13 | [mcp-servers.ts:215](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L215) |
| `mcpServers.setAgentEnabled` | B13 | [mcp-servers.ts:225](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L225) |
| `mcpServers.setWorkspaces` | B13 | [mcp-servers.ts:237](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L237) |
| `mcpServers.setSharedProcess` | B13 | [mcp-servers.ts:251](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L251) |
| `mcpServers.discover` | B13 | [mcp-servers.ts:262](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L262) |
| `mcpServers.move` | B13 | [mcp-servers.ts:271](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L271) |
| `mcpServers.copy` | B13 | [mcp-servers.ts:278](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L278) |
| `mcpServers.agentFiles.allow` | B13 | [mcp-servers.ts:285](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L285) |
| `mcpServers.connect` | B13 | [mcp-servers.ts:298](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L298) |
| `mcpServers.sessions.stale` | B13 | [mcp-servers.ts:312](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L312) |
| `mcpServers.sessions.restart` | B13 | [mcp-servers.ts:320](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers.ts#L320) |

### MCP_SERVER_SIGN_IN_METHODS（5）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L76)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `mcpServers.signIn.start` | B13 | [mcp-servers-sign-in.ts:37](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L37) |
| `mcpServers.signOut` | B13 | [mcp-servers-sign-in.ts:61](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L61) |
| `mcpServers.signIn.wait` | B13 | [mcp-servers-sign-in.ts:70](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L70) |
| `mcpServers.signIn.finish` | B13 | [mcp-servers-sign-in.ts:85](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L85) |
| `mcpServers.signIn.cancel` | B13 | [mcp-servers-sign-in.ts:96](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L96) |

### MCP_SERVER_PASTE_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L77)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `mcpServers.previewPaste` | B13 | [mcp-servers-paste.ts:12](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/mcp-servers-paste.ts#L12) |

### BOT_COMPOSIO_METHODS（16）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L78)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.composio.status` | B12 | [bots-composio.ts:151](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L151) |
| `bots.composio.setKey` | B12 | [bots-composio.ts:160](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L160) |
| `bots.composio.key` | B12 | [bots-composio.ts:177](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L177) |
| `bots.composio.removeKey` | B12 | [bots-composio.ts:186](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L186) |
| `bots.composio.checkLimit` | B12 | [bots-composio.ts:204](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L204) |
| `bots.composio.apps` | B12 | [bots-composio.ts:213](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L213) |
| `bots.composio.app` | B12 | [bots-composio.ts:220](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L220) |
| `bots.composio.connections` | B12 | [bots-composio.ts:226](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L226) |
| `bots.composio.connect` | B12 | [bots-composio.ts:235](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L235) |
| `bots.composio.cancelConnect` | B12 | [bots-composio.ts:245](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L245) |
| `bots.composio.disconnect` | B12 | [bots-composio.ts:254](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L254) |
| `bots.composio.add` | B12 | [bots-composio.ts:263](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L263) |
| `bots.composio.remove` | B12 | [bots-composio.ts:272](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L272) |
| `bots.composio.startSetup` | B12 | [bots-composio.ts:281](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L281) |
| `bots.composio.setup` | B12 | [bots-composio.ts:293](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L293) |
| `bots.composio.declineKey` | B12 | [bots-composio.ts:308](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio.ts#L308) |

### BOT_COMPOSIO_EVENTS_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L79)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.composio.events` | B11、B12 | [bots-composio-events.ts:26](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio-events.ts#L26) |
| `bots.composio.eventsStatus` | B11、B12 | [bots-composio-events.ts:56](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio-events.ts#L56) |
| `bots.composio.setUpEvents` | B11、B12 | [bots-composio-events.ts:66](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio-events.ts#L66) |
| `bots.composio.eventsByHand` | B11、B12 | [bots-composio-events.ts:91](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bots-composio-events.ts#L91) |

### WEBHOOK_METHODS（11）

[注册处](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L80)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `webhooks.list` | B11、B12 | [webhooks.ts:33](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L33) |
| `webhooks.card` | B11、B12 | [webhooks.ts:40](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L40) |
| `webhooks.calls` | B11、B12 | [webhooks.ts:47](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L47) |
| `webhooks.call` | B11、B12 | [webhooks.ts:54](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L54) |
| `webhooks.check` | B11、B12 | [webhooks.ts:61](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L61) |
| `webhooks.sample` | B11、B12 | [webhooks.ts:68](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L68) |
| `webhooks.pause` | B11、B12 | [webhooks.ts:76](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L76) |
| `webhooks.delete` | B11、B12 | [webhooks.ts:88](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L88) |
| `webhooks.reveal` | B11、B12 | [webhooks.ts:102](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L102) |
| `webhooks.rotate` | B11、B12 | [webhooks.ts:109](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L109) |
| `webhooks.secret` | B11、B12 | [webhooks.ts:116](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/src/main/runtime/rpc/methods/webhooks.ts#L116) |

共 39 组、210 个叶子方法。实现阶段如合并多个入口，须逐名说明它们分别由哪条 Huhu 命令、查询或领域接缝履行，并保留各自的授权与失败分支。[业务验收](../orca-parity.md)
