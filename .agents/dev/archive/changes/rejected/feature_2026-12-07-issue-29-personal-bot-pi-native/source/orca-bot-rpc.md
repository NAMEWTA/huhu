# 虎虎 BOT · Orca 注册方法索引

2026-12-12 复核 [BOT_RPC_METHODS](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts) 的 41 个顶层注册项。下列 234 个不同方法按注册组列出，映射至[业务矩阵](../orca-parity.md)。方法名供定位实现，Huhu 对外只发布自己的能力契约。

与 [#29 旧取样](github-com-NAMEWTA-huhu-29.md) 的 39 组 210 项逐名比较，原名均保留。新增 `bots.asks`、`bots.chats.adoptContinuedHome`、Telegram 12 项和飞书/Lark 10 项。新增入口分配到 B9、B3 和 B12；独立入口 orchestration、会话、自动化与宿主仍按 A1–A6、B6–B8、B11、B15–B16 核对。

核对时从根数组和各导入组追到聚合的聊天、工作项、手机等声明。227 个名称直接取声明，另 7 个取 [Slack 常量](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/rpc-contract/bots-connector-setup-params.ts) 和[手机常量](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/shared/bots/bot-share-phone.ts)，手机批准和拒绝由同一处分支生成。各行指向名称所在行。静态声明不能证明运行时已授权、已启用或可在 Pi 上使用。

### BOT_METHODS（29）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L44)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.list` | B1 | [bots.ts:73](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L73) |
| `bots.roster` | B1 | [bots.ts:128](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L128) |
| `bots.create` | B1、B2 | [bots-create.ts:14](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-create.ts#L14) |
| `bots.agentChoices` | B1、B3 | [bots-agent-choices.ts:135](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-agent-choices.ts#L135) |
| `bots.chats` | B3、B9 | [bots-chats.ts:57](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chats.ts#L57) |
| `bots.chats.unseen` | B9 | [bots-chats.ts:78](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chats.ts#L78) |
| `bots.chats.seen` | B9 | [bots-chats.ts:86](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chats.ts#L86) |
| `bots.chats.open` | B3、B9 | [bots-chats.ts:111](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chats.ts#L111) |
| `bots.asks` | B9 | [bots-asks.ts:60](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-asks.ts#L60) |
| `bots.chatTree` | B9 | [bots-chat-tree.ts:64](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chat-tree.ts#L64) |
| `bots.chats.own` | B3、B9 | [bots-chat-tree.ts:86](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chat-tree.ts#L86) |
| `bots.chats.search` | B9 | [bots-chat-tree.ts:102](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chat-tree.ts#L102) |
| `bots.chats.adoptContinuedHome` | B3 | [bots-chat-tree.ts:131](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-chat-tree.ts#L131) |
| `bots.memory.forget` | B10 | [bots-memory.ts:49](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-memory.ts#L49) |
| `bots.memory.edit` | B10 | [bots-memory.ts:67](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-memory.ts#L67) |
| `bots.memory.history` | B10 | [bots-memory.ts:102](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-memory.ts#L102) |
| `bots.memory.undo` | B10 | [bots-memory.ts:120](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-memory.ts#L120) |
| `bots.update` | B1 | [bots.ts:188](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L188) |
| `bots.skillProjects.scan` | B13 | [bots.ts:195](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L195) |
| `bots.avatar.upload` | B1 | [bots.ts:210](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L210) |
| `bots.avatar.read` | B1 | [bots.ts:223](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L223) |
| `bots.avatar.slackIcon.wanted` | B1、B12 | [bots.ts:233](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L233) |
| `bots.avatar.slackIcon.upload` | B1、B12 | [bots.ts:239](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L239) |
| `bots.activity` | B9 | [bots.ts:251](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L251) |
| `bots.delete` | B1 | [bots.ts:262](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L262) |
| `bots.chat.open` | B3、B9 | [bots-kickoff.ts:54](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-kickoff.ts#L54) |
| `bots.kickoff.retry` | B1、B2 | [bots-kickoff.ts:84](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-kickoff.ts#L84) |
| `bots.chat.reset` | B3、B9 | [bots.ts:269](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L269) |
| `bots.session.start` | B3、B9 | [bots.ts:277](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots.ts#L277) |

### BOT_TAKE_OVER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L45)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.takeOver` | B8 | [bots-take-over.ts:23](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-take-over.ts#L23) |

### BOT_RUN_SEND_AGAIN_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L46)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.sendRunAgain` | B8、B11 | [bots-run-send-again.ts:97](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-run-send-again.ts#L97) |

### BOT_GROUP_METHODS（11）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L47)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.groups.list` | B5 | [bot-groups.ts:40](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L40) |
| `bots.groups.create` | B5 | [bot-groups.ts:49](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L49) |
| `bots.groups.update` | B5 | [bot-groups.ts:60](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L60) |
| `bots.groups.reorder` | B5 | [bot-groups.ts:71](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L71) |
| `bots.groups.read` | B5 | [bot-groups.ts:86](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L86) |
| `bots.groups.turnRows` | B5 | [bot-groups.ts:97](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L97) |
| `bots.groups.send` | B5 | [bot-groups.ts:110](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L110) |
| `bots.groups.stop` | B5 | [bot-groups.ts:124](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L124) |
| `bots.groups.newThread` | B5 | [bot-groups.ts:140](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L140) |
| `bots.groups.renameThread` | B5 | [bot-groups.ts:151](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L151) |
| `bots.groups.delete` | B5 | [bot-groups.ts:162](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-groups.ts#L162) |

### BOT_ACCESS_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L48)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.access.list` | B9、B12 | [bots-access.ts:16](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-access.ts#L16) |
| `bots.access.decide` | B9、B12 | [bots-access.ts:27](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-access.ts#L27) |
| `bots.access.redeem` | B9、B12 | [bots-access.ts:47](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-access.ts#L47) |

### BOT_SLACK_METHODS（10）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L49)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.slack.saveGrant` | B12 | [bots-slack.ts:158](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L158) |
| `bots.slack.forgetGrant` | B12 | [bots-slack.ts:166](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L166) |
| `bots.slack.state` | B12 | [bots-slack.ts:174](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L174) |
| `bots.slack.setUpApp` | B12 | [bots-slack.ts:185](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L185) |
| `bots.slack.setUpAppForAccount` | B12 | [bots-slack.ts:193](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L193) |
| `bots.slack.handOff` | B12 | [bots-slack.ts:203](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L203) |
| `bots.slack.adoptApp` | B12 | [bots-slack.ts:216](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L216) |
| `bots.slack.remove` | B12 | [bots-slack.ts:236](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L236) |
| `bots.slack.setPostAs` | B12 | [bots-slack.ts:289](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L289) |
| `bots.slack.members` | B12 | [bots-slack.ts:297](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-slack.ts#L297) |

### BOT_LINEAR_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L50)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.linear.state` | B12 | [bots-linear.ts:16](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-linear.ts#L16) |
| `bots.linear.unlink` | B12 | [bots-linear.ts:27](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-linear.ts#L27) |
| `bots.linear.members` | B12 | [bots-linear.ts:42](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-linear.ts#L42) |
| `bots.linear.setDefaultBot` | B12 | [bots-linear.ts:50](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-linear.ts#L50) |

### BOT_GITHUB_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L51)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.github.state` | B12 | [bots-github.ts:16](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-github.ts#L16) |
| `bots.github.users` | B12 | [bots-github.ts:38](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-github.ts#L38) |
| `bots.github.unlink` | B12 | [bots-github.ts:46](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-github.ts#L46) |
| `bots.github.setDefaultBot` | B12 | [bots-github.ts:54](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-github.ts#L54) |

### BOT_DISCORD_METHODS（8）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L52)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.discord.state` | B12 | [bots-discord.ts:15](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L15) |
| `bots.discord.install` | B12 | [bots-discord.ts:26](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L26) |
| `bots.discord.guilds` | B12 | [bots-discord.ts:34](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L34) |
| `bots.discord.join` | B12 | [bots-discord.ts:42](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L42) |
| `bots.discord.people` | B12 | [bots-discord.ts:50](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L50) |
| `bots.discord.setDefaultBot` | B12 | [bots-discord.ts:58](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L58) |
| `bots.discord.disconnect` | B12 | [bots-discord.ts:68](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L68) |
| `bots.discord.unlink` | B12 | [bots-discord.ts:76](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-discord.ts#L76) |

### BOT_TELEGRAM_METHODS（12）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L53)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.telegram.state` | B12 | [bots-telegram.ts:62](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L62) |
| `bots.telegram.startPairing` | B12 | [bots-telegram.ts:77](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L77) |
| `bots.telegram.pollPairing` | B12 | [bots-telegram.ts:90](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L90) |
| `bots.telegram.cancelPairing` | B12 | [bots-telegram.ts:107](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L107) |
| `bots.telegram.clearWebhookAndConnect` | B12 | [bots-telegram.ts:118](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L118) |
| `bots.telegram.connectToken` | B12 | [bots-telegram.ts:128](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L128) |
| `bots.telegram.claimState` | B12 | [bots-telegram.ts:147](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L147) |
| `bots.telegram.checkPrivacy` | B12 | [bots-telegram.ts:155](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L155) |
| `bots.telegram.retry` | B12 | [bots-telegram.ts:163](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L163) |
| `bots.telegram.people` | B12 | [bots-telegram.ts:173](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L173) |
| `bots.telegram.disconnect` | B12 | [bots-telegram.ts:183](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L183) |
| `bots.telegram.exportDiagnostics` | B12 | [bots-telegram.ts:194](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-telegram.ts#L194) |

### BOT_LARK_METHODS（10）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L54)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.lark.state` | B12 | [bots-lark.ts:53](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L53) |
| `bots.lark.startQr` | B12 | [bots-lark.ts:61](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L61) |
| `bots.lark.pollQr` | B12 | [bots-lark.ts:72](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L72) |
| `bots.lark.cancelQr` | B12 | [bots-lark.ts:82](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L82) |
| `bots.lark.connectManual` | B12 | [bots-lark.ts:93](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L93) |
| `bots.lark.completePairing` | B12 | [bots-lark.ts:138](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L138) |
| `bots.lark.checkApproval` | B12 | [bots-lark.ts:156](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L156) |
| `bots.lark.people` | B12 | [bots-lark.ts:177](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L177) |
| `bots.lark.disconnect` | B12 | [bots-lark.ts:187](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L187) |
| `bots.lark.exportDiagnostics` | B12 | [bots-lark.ts:213](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-lark.ts#L213) |

### BOT_CONNECT_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L55)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.connect.start` | B12 | [bots-connect.ts:37](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-connect.ts#L37) |
| `bots.connect.wait` | B12 | [bots-connect.ts:54](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-connect.ts#L54) |
| `bots.connect.cancel` | B12 | [bots-connect.ts:61](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-connect.ts#L61) |
| `bots.connect.redeem` | B12 | [bots-connect.ts:72](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-connect.ts#L72) |

### BOT_LOOK_AROUND_METHODS（7）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L56)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.suggest` | B11 | [bots-look-around.ts:91](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-look-around.ts#L91) |
| `bots.suggestions.start` | B11 | [bots-look-around.ts:114](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-look-around.ts#L114) |
| `bots.suggestions.dismiss` | B11 | [bots-look-around.ts:132](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-look-around.ts#L132) |
| `bots.lookAround.lookNow` | B11 | [bots-look-around.ts:149](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-look-around.ts#L149) |
| `bots.upNext.unseen` | B11 | [bots-look-around.ts:163](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-look-around.ts#L163) |
| `bots.upNext.seen` | B11 | [bots-look-around.ts:173](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-look-around.ts#L173) |
| `bots.lookAround.set` | B11 | [bots-look-around.ts:187](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-look-around.ts#L187) |

### BOT_TIDY_UP_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L57)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tidyUp.get` | B10、B11 | [bots-tidy-up.ts:61](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tidy-up.ts#L61) |
| `bots.tidyUp.now` | B10、B11 | [bots-tidy-up.ts:68](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tidy-up.ts#L68) |
| `bots.tidyUp.undo` | B10、B11 | [bots-tidy-up.ts:82](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tidy-up.ts#L82) |

### BOT_WORK_METHODS（2）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L58)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.work.list` | B7、B8 | [bots-work.ts:33](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-work.ts#L33) |
| `bots.work.forget` | B7、B8 | [bots-work.ts:44](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-work.ts#L44) |

### BOT_ITEMS_METHODS（17）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L59)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.items.add` | B4 | [bots-items-write-methods.ts:45](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L45) |
| `bots.items.set` | B4 | [bots-items-write-methods.ts:53](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L53) |
| `bots.items.comment` | B4 | [bots-items-write-methods.ts:140](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L140) |
| `bots.items.done` | B4 | [bots-items-write-methods.ts:210](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L210) |
| `bots.items.cancel` | B4 | [bots-items-write-methods.ts:218](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L218) |
| `bots.items.link` | B4 | [bots-items-write-methods.ts:226](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-write-methods.ts#L226) |
| `bots.items.reassign` | B4 | [bots-items.ts:214](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items.ts#L214) |
| `bots.items.owner.list` | B4 | [bots-items-owner-methods.ts:52](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L52) |
| `bots.items.owner.show` | B4 | [bots-items-owner-methods.ts:127](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L127) |
| `bots.items.owner.comment` | B4 | [bots-items-owner-comment.ts:23](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-owner-comment.ts#L23) |
| `bots.items.owner.status` | B4 | [bots-items-owner-methods.ts:169](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L169) |
| `bots.items.owner.snooze` | B4 | [bots-items-owner-methods.ts:220](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L220) |
| `bots.items.owner.opened` | B4 | [bots-items-owner-methods.ts:251](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L251) |
| `bots.items.owner.mark` | B4 | [bots-items-owner-methods.ts:272](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items-owner-methods.ts#L272) |
| `bots.items.owner.reassign` | B4 | [bots-items.ts:258](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items.ts#L258) |
| `bots.items.list` | B4 | [bots-items.ts:54](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items.ts#L54) |
| `bots.items.show` | B4 | [bots-items.ts:97](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-items.ts#L97) |

### BOT_CONNECTOR_OFFER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L60)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.connector.offer` | B2、B12 | [bots-connector-offer.ts:133](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-connector-offer.ts#L133) |

### GOOGLE_SETUP_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L61)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.googleSetup.read` | B12 | [bots-google-setup.ts:215](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-google-setup.ts#L215) |
| `bots.googleSetup.write` | B12 | [bots-google-setup.ts:225](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-google-setup.ts#L225) |
| `bots.googleSetup.answer` | B12 | [bots-google-setup.ts:261](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-google-setup.ts#L261) |
| `bots.googleSetup.start` | B12 | [bots-google-setup.ts:278](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-google-setup.ts#L278) |

### GOOGLE_SETUP_SAVED_KEY_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L62)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.googleSetup.importHostKey` | B12、B13 | [bots-google-setup-saved-key.ts:15](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-google-setup-saved-key.ts#L15) |

### BOT_REQUEST_OUTCOME_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L63)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.request.outcome` | B6 | [bots-request-outcome.ts:10](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-request-outcome.ts#L10) |

### WORKTREE_RELEASE_BOT_HOME_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L64)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `worktree.releaseBotHome` | B1、B8 | [bots-home-release.ts:50](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-home-release.ts#L50) |

### BOT_CREATE_OFFER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L65)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.createOffer` | B2 | [bots-create-offer.ts:207](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-create-offer.ts#L207) |

### BOT_REMOTE_OFFER_METHODS（6）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L66)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.offer.reserve` | B2、B15 | [bots-remote-offers.ts:45](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-remote-offers.ts#L45) |
| `bots.offer.reservation` | B2、B15 | [bots-remote-offers.ts:66](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-remote-offers.ts#L66) |
| `bots.offer.settle` | B2、B15 | [bots-remote-offers.ts:76](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-remote-offers.ts#L76) |
| `bots.offer.create` | B2、B15 | [bots-remote-offers.ts:93](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-remote-offers.ts#L93) |
| `bots.offer.lookup` | B2、B15 | [bots-remote-offers.ts:130](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-remote-offers.ts#L130) |
| `bots.offer.abandon` | B2、B15 | [bots-remote-offers.ts:140](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-remote-offers.ts#L140) |

### BOT_OFFER_ANSWER_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L67)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.offer.answer` | B2 | [bots-offer-answer.ts:51](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-offer-answer.ts#L51) |

### BOT_TEMPLATE_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L68)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.templates.suggest` | B2 | [bots-templates.ts:7](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-templates.ts#L7) |

### BOT_IMPORT_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L69)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.import.sources` | B2 | [bots-import.ts:54](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-import.ts#L54) |
| `bots.import.plan` | B2 | [bots-import.ts:69](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-import.ts#L69) |
| `bots.import.done` | B2 | [bots-import.ts:87](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-import.ts#L87) |

### BOT_SHARE_METHODS（5）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L70)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.share.prepare` | B14 | [bots-share.ts:40](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share.ts#L40) |
| `bots.share.publish` | B14 | [bots-share.ts:57](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share.ts#L57) |
| `bots.share.view` | B14 | [bots-share.ts:70](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share.ts#L70) |
| `bots.share.stop` | B14 | [bots-share.ts:81](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share.ts#L81) |
| `bots.share.status` | B14 | [bots-share.ts:91](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share.ts#L91) |

### BOT_TEAM_SHARES_METHODS（3）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L71)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.teamShares.add` | B14 | [bots-team-shares.ts:57](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-team-shares.ts#L57) |
| `bots.teamShares.resend` | B14 | [bots-team-shares.ts:84](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-team-shares.ts#L84) |
| `bots.teamShares.remove` | B14 | [bots-team-shares.ts:112](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-team-shares.ts#L112) |

### BOT_SHARE_PHONE_METHODS（6）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L72)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `botShare.provisionPhone` | B14、B15 | [bots-share-phone.ts:61](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-phone.ts#L61) |
| `botShare.revokePhone` | B14、B15 | [bots-share-phone.ts:75](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-phone.ts#L75) |
| `sharedBots.phone.list` | B14、B15 | [bots-share-phone.ts:89](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-phone.ts#L89) |
| `sharedBots.phone.accept` | B14、B15 | [bots-share-phone.ts:100](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-phone.ts#L100) |
| `sharedBots.phone.decline` | B14、B15 | [bots-share-phone.ts:100](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-phone.ts#L100) |
| `sharedBots.phone.provision` | B14、B15 | [bots-share-phone.ts:111](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-phone.ts#L111) |

### BOT_SHARE_RECEIVE_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L73)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.share.review` | B14 | [bots-share-receive.ts:9](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-share-receive.ts#L9) |

### BOT_LINKS_METHODS（2）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L74)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.links.list` | B12 | [bots-links.ts:24](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-links.ts#L24) |
| `bots.links.unlink` | B12 | [bots-links.ts:35](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-links.ts#L35) |

### BOT_CONNECTORS_METHOD（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L75)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.connectors` | B12 | [bots-connectors.ts:38](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-connectors.ts#L38) |

### BOT_TOOLS_METHODS（11）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L76)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tools.list` | B13 | [bots-tools.ts:157](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L157) |
| `bots.tools.problems` | B13 | [bots-tools.ts:173](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L173) |
| `bots.tools.cancelProblems` | B13 | [bots-tools.ts:196](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L196) |
| `bots.tools.add` | B13 | [bots-tools.ts:206](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L206) |
| `bots.tools.context` | B13 | [bots-tools.ts:237](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L237) |
| `bots.tools.details` | B13 | [bots-tools.ts:246](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L246) |
| `bots.tools.update` | B13 | [bots-tools.ts:256](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L256) |
| `bots.tools.remove` | B13 | [bots-tools.ts:269](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L269) |
| `bots.tools.connect` | B13 | [bots-tools.ts:281](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L281) |
| `bots.tools.finishSignIn` | B13 | [bots-tools.ts:293](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L293) |
| `bots.tools.signInStatus` | B13 | [bots-tools.ts:312](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools.ts#L312) |

### BOT_TOOLS_HOST_MCP_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L77)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tools.setHostMcpServers` | B13 | [bots-tools-host-mcp.ts:16](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools-host-mcp.ts#L16) |

### BOT_TOOLS_OWNED_SIGN_IN_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L78)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.tools.signIn.start` | B13 | [bots-tools-owned-sign-in.ts:52](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L52) |
| `bots.tools.signIn.wait` | B13 | [bots-tools-owned-sign-in.ts:76](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L76) |
| `bots.tools.signIn.finish` | B13 | [bots-tools-owned-sign-in.ts:89](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L89) |
| `bots.tools.signIn.cancel` | B13 | [bots-tools-owned-sign-in.ts:99](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-tools-owned-sign-in.ts#L99) |

### MCP_SERVER_METHODS（17）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L79)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `mcpServers.list` | B13 | [mcp-servers.ts:95](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L95) |
| `mcpServers.add` | B13 | [mcp-servers.ts:106](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L106) |
| `mcpServers.details` | B13 | [mcp-servers.ts:130](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L130) |
| `mcpServers.update` | B13 | [mcp-servers.ts:136](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L136) |
| `mcpServers.remove` | B13 | [mcp-servers.ts:152](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L152) |
| `mcpServers.problems` | B13 | [mcp-servers.ts:166](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L166) |
| `mcpServers.cancelProblems` | B13 | [mcp-servers.ts:206](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L206) |
| `mcpServers.setAgentEnabled` | B13 | [mcp-servers.ts:216](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L216) |
| `mcpServers.setWorkspaces` | B13 | [mcp-servers.ts:228](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L228) |
| `mcpServers.setSharedProcess` | B13 | [mcp-servers.ts:242](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L242) |
| `mcpServers.discover` | B13 | [mcp-servers.ts:253](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L253) |
| `mcpServers.move` | B13 | [mcp-servers.ts:262](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L262) |
| `mcpServers.copy` | B13 | [mcp-servers.ts:269](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L269) |
| `mcpServers.agentFiles.allow` | B13 | [mcp-servers.ts:276](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L276) |
| `mcpServers.connect` | B13 | [mcp-servers.ts:289](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L289) |
| `mcpServers.sessions.stale` | B13 | [mcp-servers.ts:303](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L303) |
| `mcpServers.sessions.restart` | B13 | [mcp-servers.ts:311](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers.ts#L311) |

### MCP_SERVER_SIGN_IN_METHODS（5）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L80)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `mcpServers.signIn.start` | B13 | [mcp-servers-sign-in.ts:37](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L37) |
| `mcpServers.signOut` | B13 | [mcp-servers-sign-in.ts:61](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L61) |
| `mcpServers.signIn.wait` | B13 | [mcp-servers-sign-in.ts:70](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L70) |
| `mcpServers.signIn.finish` | B13 | [mcp-servers-sign-in.ts:85](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L85) |
| `mcpServers.signIn.cancel` | B13 | [mcp-servers-sign-in.ts:96](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers-sign-in.ts#L96) |

### MCP_SERVER_PASTE_METHODS（1）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L81)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `mcpServers.previewPaste` | B13 | [mcp-servers-paste.ts:13](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/mcp-servers-paste.ts#L13) |

### BOT_COMPOSIO_METHODS（16）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L82)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.composio.status` | B12 | [bots-composio.ts:151](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L151) |
| `bots.composio.setKey` | B12 | [bots-composio.ts:160](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L160) |
| `bots.composio.key` | B12 | [bots-composio.ts:177](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L177) |
| `bots.composio.removeKey` | B12 | [bots-composio.ts:186](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L186) |
| `bots.composio.checkLimit` | B12 | [bots-composio.ts:204](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L204) |
| `bots.composio.apps` | B12 | [bots-composio.ts:213](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L213) |
| `bots.composio.app` | B12 | [bots-composio.ts:220](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L220) |
| `bots.composio.connections` | B12 | [bots-composio.ts:226](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L226) |
| `bots.composio.connect` | B12 | [bots-composio.ts:235](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L235) |
| `bots.composio.cancelConnect` | B12 | [bots-composio.ts:245](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L245) |
| `bots.composio.disconnect` | B12 | [bots-composio.ts:254](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L254) |
| `bots.composio.add` | B12 | [bots-composio.ts:263](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L263) |
| `bots.composio.remove` | B12 | [bots-composio.ts:272](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L272) |
| `bots.composio.startSetup` | B12 | [bots-composio.ts:281](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L281) |
| `bots.composio.setup` | B12 | [bots-composio.ts:293](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L293) |
| `bots.composio.declineKey` | B12 | [bots-composio.ts:308](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio.ts#L308) |

### BOT_COMPOSIO_EVENTS_METHODS（4）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L83)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `bots.composio.events` | B11、B12 | [bots-composio-events.ts:26](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio-events.ts#L26) |
| `bots.composio.eventsStatus` | B11、B12 | [bots-composio-events.ts:56](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio-events.ts#L56) |
| `bots.composio.setUpEvents` | B11、B12 | [bots-composio-events.ts:66](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio-events.ts#L66) |
| `bots.composio.eventsByHand` | B11、B12 | [bots-composio-events.ts:91](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bots-composio-events.ts#L91) |

### WEBHOOK_METHODS（11）

[注册处](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/bot-rpc-methods.ts#L84)

| 最终 RPC 方法 | Huhu 业务行 | 上游定义 |
| --- | --- | --- |
| `webhooks.list` | B11、B12 | [webhooks.ts:33](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L33) |
| `webhooks.card` | B11、B12 | [webhooks.ts:40](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L40) |
| `webhooks.calls` | B11、B12 | [webhooks.ts:47](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L47) |
| `webhooks.call` | B11、B12 | [webhooks.ts:54](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L54) |
| `webhooks.check` | B11、B12 | [webhooks.ts:61](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L61) |
| `webhooks.sample` | B11、B12 | [webhooks.ts:68](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L68) |
| `webhooks.pause` | B11、B12 | [webhooks.ts:76](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L76) |
| `webhooks.delete` | B11、B12 | [webhooks.ts:88](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L88) |
| `webhooks.reveal` | B11、B12 | [webhooks.ts:102](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L102) |
| `webhooks.rotate` | B11、B12 | [webhooks.ts:109](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L109) |
| `webhooks.secret` | B11、B12 | [webhooks.ts:116](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/runtime/rpc/methods/webhooks.ts#L116) |
