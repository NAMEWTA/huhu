# Pi Coding Agent 接入与工具边界

依据 [Orca 的 Pi 工具扩展](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/bots/bot-tools-pi.ts)、[Pi CLI](https://github.com/earendil-works/pi/blob/8d3d0b452c1f4fabe4bdd277df1a5dc616523fc2/packages/coding-agent/docs/cli.md)、[扩展生命周期](https://github.com/earendil-works/pi/blob/8d3d0b452c1f4fabe4bdd277df1a5dc616523fc2/packages/coding-agent/docs/extensions.md)、[RPC](https://github.com/earendil-works/pi/blob/8d3d0b452c1f4fabe4bdd277df1a5dc616523fc2/packages/coding-agent/docs/rpc.md) 和[命令](https://github.com/earendil-works/pi/blob/8d3d0b452c1f4fabe4bdd277df1a5dc616523fc2/packages/coding-agent/docs/rpc-commands.md)。[会话契约](harness.md)面向宿主。这里的 Pi 参数仅供生产适配器执行。Bot 主会话用长驻 RPC 子进程，项目端用[受控 HC 工作终端](dispatch.md)，两者不共享会话文件。

## 一轮的启动清单

| 选择 | 在 Pi 侧落实 | 成功证据或失败动作 |
|---|---|---|
| 执行身份 | 在目标主机查程序和账号，明确 cwd、受管 `--agent-dir`、`--session-dir`，恢复用准确 `--session`。用独立参数数组和最小环境，去除调用者凭据、代理会话和无关配置 | 版本帮助、受控启动、`get_state`、原生标头和绑定一致。认证缺失、模型不可用、进程不存在分别报告 |
| 指令 | `--no-context-files` 和 `--no-approve` 限制祖先与项目发现；用 `--append-system-prompt` 传本轮允许的指令文件。受控目录禁额外 SYSTEM、APPEND_SYSTEM、包与项目设置污染 | 注入指定人格，排除其他 Bot、仓库和宿主个人上下文；只记录摘要与修订。敏感内容不经命令行明文或日志 |
| 技能与模板 | `--no-skills` 后仅 `--skill` 指定[已验证链接](home.md)；禁默认提示模板、主题，获准模板才指定 `--prompt-template`。若受限轮无法使用通用 read，桥仅按技能 ID 和包内相对引用交付正文 | 用真实技能独有内容验证，命令发现本身不足。手动技能仅在明确操作后装入；外部消息直接以斜杠开头不能自动触发命令 |
| 受限工具 | `--no-extensions` 加明确 `-e` 受信桥，`--no-mcp`、`--no-builtin-tools`，只允许解析后的工具名。依据目标版本实测组合，必要时空集合用 `--no-tools` | 比对由扩展上报的活动集合、来源与宿主摘要。排除通用 read/bash/powershell、编辑、间接搜索、codemode 和未审扩展；不匹配即拒绝投放 |
| 记忆整理 | 独立无历史、无工具、无扩展、无 MCP、无技能、无模板、无项目发现的会话，输入只含允许的记忆和材料 | 仅返回结构化变更提案，宿主校验及审核后写。意外工具、缺少隔离证明或格式不符拒绝写入 |

`--tools` 不能单独控制所有 [MCP 暴露方式](https://github.com/earendil-works/pi/blob/8d3d0b452c1f4fabe4bdd277df1a5dc616523fc2/packages/coding-agent/docs/mcp.md)；`--no-mcp` 也无法限制另一个任意扩展。程序参数、执行目录和默认配置均需核对。禁止让 UI 直通 Pi 的 bash、切换会话、加载任意扩展或替换参数等 RPC。来自外部的原始输入固定封装成带来源的数据；显式技能、命令和普通文本经不同宿主动作提交。Pi 会先解析扩展命令，不能只依赖 input 钩子拦截。

## 桥与第三方扩展

1. 复刻 Orca 按会话注入工具的方式。受信扩展在 Pi 内注册本轮工具，将调用送回 Engine 的本机会话通道。会话创建时宿主发行短期凭证，绑定主机、会话、代次和本轮，原生 RPC 的 stdout 仅传协议。工具桥使用受保护的本机 IPC，拒绝未绑定客户端和任意转发。认证材料不写进 Bot 配置、聊天、项目文件或用户的 mcp.json。
2. Engine 查会话快照、重新验权、验证参数和审批、调用提供者，附可公开结果与回执。批准与否由 Huhu 决定。Pi 的确认对话不能替代宿主审批。错误、取消、超时、断线分开，已写未知先查询。进程换代、被撤权或结束即时失效。
3. 现有 Pi 包仍可逐 Bot 选择。执行主机用原生包机制定位固定包版本、入口与摘要；本地代码按实路径与内容摘要。包含技能的包交全局技能安装器登记，禁止整包自动发现其余资源。严格区别已安装、这位 Bot 已启用、本代次已加载、确有调用结果。
4. 第三方扩展可直接使用进程权限。只有主人显式信任且满足该轮隔离要求的具体入口可加载；只查、后台、外部、共享和无工具整理不加载任意第三方扩展。不能限制该包时拒绝，不给弱隔离会话挂只查标识。可信包中多余工具仍需拒绝调用。跨 Bot 不共享进程。升级先装新版本再于空闲时切换，失败说明原因，允许主人明确选择原版本。
5. Pi 的 [Skills](https://github.com/earendil-works/pi/blob/8d3d0b452c1f4fabe4bdd277df1a5dc616523fc2/packages/coding-agent/docs/skills.md) 和工具实际启用分别验证。`get_commands` 可证明命令发现，不能证明工具调用。模型工具须核对 toolCallId、请求摘要、工具执行起止、isError、原提供者结果。公开错误不显示密钥、任意绝对路径或他人资料。

## RPC 与人工交互

- 启动 `pi --mode rpc`。先安装监听再握手。stdout 按 LF 分帧，处理 UTF-8 跨块、上限、背压和不完整末帧，stderr 单独脱敏。每个命令有 ID 与时限；连续坏帧、超时或 EOF 记录受影响的意图，不推断已失败或可重发。
- `prompt` 返回 started 表示起跑，queued 表示排队，handled 表示命令或输入处理器已接管，不能等一个不存在的模型轮。`agent_end` 之后可能继续重试，`agent_settled` 后再汇总消息、错误和工具；任务完成另验。
- [Pi 交互](https://github.com/earendil-works/pi/blob/8d3d0b452c1f4fabe4bdd277df1a5dc616523fc2/packages/coding-agent/docs/rpc-extension-ui.md)的 select、confirm、input、editor 用原 dialogId、sessionId、botRunId 和 generation 关联。抢答先持久认领，用原 ID 回 value、confirmed 或 cancelled，响应本身没有常规 ACK。超时、进程退出、陈旧设备不能再发。notify、setStatus、setWidget、setTitle、set_editor_text 只更新界面，不能默发草稿。仅 TUI 支持的控件给出限制。
- 关闭时停止接收，撤销会话通道，取消在途并等待可核验结果，关闭 stdin 请求有序退出，按期限处理无法结束的自有进程。失联保留恢复依据。停用后从陈旧页面重试仍需经过网关。

[验证入口 T01–T10、T19–T26](validation.md)分别证明协议、有效清单、真实模型、故障与权限。
