# 【Personal Bot】原生 Pi Coding Agent 接入：Bot 工作区、会话、Pi 扩展与 Web/H5 开发规范

- 来源：<https://github.com/NAMEWTA/huhu/issues/29>
- 版本：2026-12-07 定版，原生 Pi 单一路径。
- 定版前核对 #29 未有讨论留言。本快照保存本次发布的完整正文。

---

## 产品决定

Personal 的每位 Bot 都是运行机器上的一位 **原生 Pi Coding Agent**。它有稳定身份、自己的工作目录和人格文件、能被准确恢复的 Pi 会话，以及自己启用的 Pi 扩展。本单采用 Orca 已实际使用的 **`pi --mode rpc`** 模式，由持有该 Vault 的 Huhu Engine 启动并管理进程。**这是确定的实施路线。只接 Pi；扩展点设在 Pi 的能力和资源层。** 用户在桌面、浏览器或手机 H5 访问同一个 Bot。

本单是 Personal Bot 的唯一实施入口，归并 #23、#26。早先的多引擎选型、SDK 对照与回退流程不再作为研发或验收要求。此次以原生 Pi Bot 和其扩展的完整闭环确定范围。

**配套开发文档**：[需求与阅读入口](https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/brief.md) · [可观察行为与验收规格](https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/spec.md) · [架构、技术栈、状态与目录](https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/design.md) · [Pi 扩展接入手册](https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/extensions.md) · [工程任务与验证矩阵](https://github.com/NAMEWTA/huhu/blob/main/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/plan.md)

## 1. 一条完整用户路径

1. 用户创建“资料助手”，在详情看到实际运行机器、工作目录、人格、Pi 可用性和会话位置。未开始工作时可浏览或修改这些资料，建 Bot 可不启动模型。
2. 用户把资料放入工作区，给此 Bot 启用一个已安装的原生 Pi 扩展。页面区分“已安装”“此 Bot 已启用”“本轮实际加载”“工具有过运行结果”。另一位 Bot 如未启用，启动时也不能初始化这个扩展。
3. 在 Web 发出请求，Engine 受理，Pi 调用原生工具。用户能看到工具调用、返回或出错。扩展向用户提问时，可以在手机上选择、确认、输入或编辑。重复点击只处理一次。
4. 关闭页面，工作仍由 Engine 管理。重开可继续同一 Bot 的原生会话。若中途重启，能查明已完成什么、哪一笔执行结果未知、哪些问题已失效；不得盲目重复有副作用的工作。

## 2. 源码依据和实现落点

| 层 | 本轮采用的实现 | 依据 |
| --- | --- | --- |
| Bot Home 与会话 | 学习 Orca 的文件归属和按需打开原生会话。给每个 Bot 分配稳定 ID 与固定工作区，区分用户可编辑的人格和宿主管理的入口。 | [Orca Home](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/bots/bot-home.ts#L155-L230) · [会话创建](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/bots/bot-chat-session.ts#L224-L281) |
| 独立 Pi 进程 | Engine 解析本机 Pi 入口、工作目录、账号位置和原生会话，使用参数数组启动 `pi --mode rpc`。stdin/stdout 专用于 JSONL；stderr 用于诊断。交互无需 PTY。 | [Orca 真正传入的参数](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/pi/rpc/launch/rpc-launch.ts#L176-L201) · [会话归属检查](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/pi/rpc/launch/rpc-launch-resolution.ts#L162-L200) |
| 技术栈 | Node.js 24+、TypeScript 5.9、pnpm workspace、现有 Cordis/Kernel 插件体系、Zod 4。前端 React 19、Vite 8、共享 Workbench 和设计系统，沿用 Engine HTTP/WebSocket。定向测试用 Vitest、浏览器用 Playwright，发行形态测 Windows 桌面和 Linux Server。 | [仓库依赖](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/package.json) · [插件装配](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/engine/src/boot.ts#L380-L428) · [共享工作台](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/packages/workbench-app/src/workbench.tsx#L191-L206) |
| Pi 扩展 | 使用 Pi 原生包和资源声明。按 Bot 选定来源、固定版本与具体入口，再启动 Pi。工具注册、命令、Skill、模板及 UI 的调用方式分别处理。 | [Pi 包格式](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/packages.md) · [资源发现开关](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/cli.md#L194-L219) |

## 3. 设计模式与扩展边界

| 模式 | 解决的问题 | 对实现的要求 |
| --- | --- | --- |
| Pi 协议适配器 | 原生命令回执、输入请求、工具事件和页面消息有不同语义 | 一个具体的 Pi 适配器负责握手、分帧、命令关联、事件和断开；上层面向 Bot、会话和运行。 |
| 组合与原生扩展注册 | 同一份包可被多位 Bot 共用，每位启用的能力可以不同 | 保存已安装来源和 Bot 选择，启动前生成不可变资源清单。Pi 加载选定入口；能够走现有工具或命令协议的新包只改配置，不为每个包写应用分支。 |
| 单会话单写者 | 多次输入及多个设备可能同时写同一份历史 | 一次运行关联一个经核验的 session；同会话独立工作串行，不同 Bot 可并行。页面数量不影响进程和运行数。 |
| 状态机与只读视图 | 命令受理、模型运行结束、工具确实成功、待回答问题及进程退出需要分别展示 | 按 run 和进程代次处理事件。快照加增量供多端读取。恢复时先对账，有疑问留作待核对。 |
| 持久记录与操作幂等 | 重复提交、掉线和崩溃可能重复触发有副作用的工具 | 提交前持久记录操作 ID，按会话/代次关联结果；重复投递按原标识处理。相同文字的两次独立用户操作可分别受理。 |

**目录契约。** 新增代码放 `plugins/bots/`，跨进程 DTO 放 `packages/contracts/src/`，接入已有 Engine 和 Workbench。用户资产放 `<vault>/Bots/homes/<botId>/{bot.json,workspace/,sessions/}`；工作区包括 `AGENTS.md`、`SOUL.md`、`.agents/skills/` 和 `desk/`。应用的运行/输入请求/恢复绑定放 `<vault>/.huhu/bots/`。机器上的 Pi 安装与账号由运行设备持有，Vault 记录引用。Pi 原生会话用 JSONL，Bot 配置与运行事实用 JSON，用户材料用 Markdown。

## 4. 技术难点及产品约束

- **首次运行与精确恢复。** 按实际 Pi 路径和版本探测，先监听再 `get_state`，记录 Pi 返回的 session 信息。恢复需要同时核对 Vault、Bot、cwd、原生会话文件和运行机器。文件未首次落盘、路径迁移、会话错配和可确认的同一会话分开处理。
- **长连接与关页。** Pi 在调用扩展或等待模型时，Engine 持有相应运行活动。页面断开不会触发取消；停用插件、Engine 正常停机和进程异常退出分别处置。当前 Huhu Engine 有空闲退出机制，须把 Bot 的工作纳入实际生命周期。[Engine 空闲退出](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/apps/engine/src/run-engine.ts#L26-L39)
- **扩展能力的真实性。** 原生 `get_commands` 可列命令、模板和 Skill；它不能证明模型工具已经可用。以实际注册信息、工具调用 ID 和真实结果验收。扩展包安装失败、未启用、装入失败、运行失败和 TUI 专属能力各自有反馈。[Pi 命令发现](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-commands.md#L788-L834)
- **输入问题的双向通路。** `select/confirm/input/editor` 都按原问题 id 回复；通知类事件不需要回写。客户端要能在首个命令 ACK 之前处理提问。重连当前活进程时可回答，旧代次问题必须失效。完整终端控件按 Pi 的 RPC 能力说明降级。[Pi 扩展 UI](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc-extension-ui.md#L3-L32)
- **协议接受与执行收束。** `prompt` 可返回 `started/queued/handled`；被扩展消费的命令可能没有模型轮次。`agent_end` 后仍可能重试，`agent_settled` 只表示本轮没有自动后续工作。取消、工具报错和突然退出必须各有依据。[Pi RPC 生命周期](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc.md#L35-L94)
- **资源与权限。** 加载决策在执行扩展初始化之前完成。显式控制默认扩展、技能、模板和上下文发现；额外核对项目 trust 与内建能力。只读 Vault/用户只可查阅。对普通 Pi 扩展的按 Bot 选择不构成操作系统权限隔离。

## 5. 开发顺序与签收

| 顺序 | 可演示交付 | 验证依据 |
| --- | --- | --- |
| 1 | 实际宿主定位与原生双向握手 | 记录 Windows/Linux 入口、版本、进程、`get_state` 和正常退出；另测缺失或服务账号环境不同。 |
| 2 | 两位 Bot 的身份、工作区与会话 | 重名、改名、恢复、只读访问、跨 Bot 错配；一个会话可连续办理下一项工作。 |
| 3 | 受理、运行和恢复 | 多端同操作去重，分帧与背压，进程中断、取消、未决副作用、关页继续。 |
| 4 | 按需接入 Pi 扩展 | 一个小型真实原生扩展，仅 A 启用。A 有实际工具输出及输入请求，B 连初始化都未发生。正常的同协议扩展可按手册接入。 |
| 5 | Web/H5 联验 | 手机确认、双端抢答、离线后回来、旧问题失效、失败时的可操作诊断。 |
| 6 | 发行环境签收 | Windows 桌面包和 Linux Server 包运行真实 Pi；协议模拟、真实 CLI 免模型验证、真实模型调用分别记录。 |

- [ ] 新增 Bot 后能在界面定位实际主机、工作区、人格和原生会话。
- [ ] 同一会话续问、压缩或重开后仍绑定正确 Bot。另一个 Bot 的材料和会话不会因路径或显示名相近被误接入。
- [ ] 同一包只在选中它的 Bot 中初始化。真实工具产生可关联的结果；命令菜单、模拟事件和模型文字自述均不能代替该证据。
- [ ] Pi 原生交互在桌面与 H5 能被受理一次，关页、重连、取消、过期和进程退出均有明确结果。
- [ ] 进程崩溃或确认丢失后可对账；未确定的副作用不会自动重放。相应活动占用和子进程能回收。
- [ ] 按开发文档从零接入一个普通 Pi 扩展，记录从安装、选择到实际结果的证据。按实际运行环境列出通过项与未覆盖项。

**交付状态：本单与配套文档给出开发规范。上述功能和端到端验收待实施。**

