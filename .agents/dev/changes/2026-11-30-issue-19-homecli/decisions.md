# #19 homecli 决策记录

2026-11-30（台北）按 Issue §0–15 和 main `06684d78` 整理。同日用户追加了一项决定，它推翻了 Issue §6.2–6.3 的远程接入设计，见下面第一节。“合入顺序”是根据另两个 Issue 拟定的安排。[需求与固定来源](source/issue-19.md) · [用户补充原文](../2026-11-30-workbench-ux-repair/source/feedback-2026-11-30.md) · [规格](spec.md)

## 2026-11-30 用户决定：homecli 远程机器与 SSH 插件分开

用户原话：“homecli的远程remote ssh 和 ssh插件是分隔开的，这是两个不同的东西。一个是herdr-app中类似针对不同的远程服务器设备进行agent cli为基础的管理，另一个则是ssh的运维服务。这两者是同步的。”

| 项目 | 决定 |
| --- | --- |
| homecli 的远程机器 | 采用 herdr-app 的做法：远程机器就是 HC machine。通过 `hc machine add <ssh 目标>` 或 `--via <命令>` 添加，用 `machine.list` 展示，用 `machine login/update/rm` 维护。连接由宿主的 OpenSSH 客户端（`~/.ssh/config`、密钥、ssh-agent）或用户提供的 `--via` 命令建立。[HC machines 文档](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/machines.md) · [machine 命令](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/commands.md#hc-machine-add) · [herdr-app 读取机器状态](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/window.rs#L2215-L2227) |
| SSH 插件 | 仍是运维服务：主机目录、口令、逐跳跳板、终端、SFTP、端口转发、监控，以 #20 为准。 |
| 两者之间 | 不共用主机记录、凭据、信任库或连接。homecli 不调用 SSH 插件的能力，也不经过 SSH 插件的 relay。停用任一模块，另一个的远程功能保持完整。 |
| 主机列表是否互通 | 不互通。用户 2026-11-30 确认：“无需同步，ssh和homecli是分开的”。两边各自维护主机，两条线并行推进。 |

由此删除的原设计：Issue §6.2 的“Huhu 已管理 SSH host”来源、§6.3 的 TypeScript stdio relay 与 SSH 受权内部端口，以及 §13.2 中依赖它们的判据。§6.3 关于 `--via` 必须原样传递 stdin/stdout、Windows 按 CommandLineToArgvW 拆分的约束仍然有效，适用于用户自填的 `--via` 命令。

上游边界照实记录：HC 文档说明口令、验证码和主机密钥确认“需要人在终端前完成”，Windows 不共享交互式口令登录，只能用密钥或 agent。homecli 的处理方式和 herdr-app 一样：在 homecli 终端里运行 `hc machine add` / `hc machine login`，由用户在终端完成交互。不另做表单收集口令。[HC machines 文档 §Add a machine over SSH](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/machines.md#add-a-machine-over-ssh)

## 2026-11-30 用户补充：不做兼容

用户原话：“目前所有的change的改动都无需考虑兼容性等问题，你当我这个软件还没有正式发布，故无需任何的兼容，不需要无用冗余代码，旧代码导致整体项目的过度膨胀”。本 Change 的实现直接替换旧代码：不写旧格式读取器、迁移器、别名、双写或过渡开关，被替换的实现、样式、测试与文档在同一提交删除。用户的项目文件、外部程序的全局数据（如 `~/.config/herdr-core`、原生会话历史）不由 Huhu 删除。仓库内旧插件数据不再读取，需要时由用户重新配置。

## 已定取舍

| 已定取舍 | 理由与影响 | 如何验收 |
| --- | --- | --- |
| 使用宿主官方 HC，Huhu 只负责发现、准备与接续 | 当前锁定 0.1.19 的下载器、安装包及监督器构成独立分发链。官方安装覆盖不同架构和维护归属。可用但离线的安装应能工作。 | 首次进入前查包清单。分别测试已装、缺失、取消、并发、管理器所有及不兼容 generation。核对安装次数与原启动意图。[运行时票](tasks/03-host-runtime.md) |
| 复用安装，隔离 Vault/设备的受管 Core，接入外部 Core 时借用 | `hc connect` 可能启动服务。只读探测必须无副作用。旧私有 Core 的 stop/restart 会影响其他所有者。 | 借用已有 Core，在 Huhu 关闭、停用、切 Vault 后核对其他终端存活。区分文件版本和 daemon 版本。[HC 连接票](tasks/02-remote-transport.md) |
| 运行身份包含 machine、Core 与代次。视图仅引用它 | 重名目录、裸 `t3` 和同一 native session 字符串均可出现在不同机器。以 tab 或显示名为键会让输入和历史串机。HC 的完整地址形如 `box/t3`。 | 本机加两台远端用相同目录/ID，切换、重连后逐一核对目标、输入所有权、历史和布局。[目标工作区](tasks/04-target-workspaces.md) |
| 远程机器只来自 HC machine，与 SSH 插件无关 | 见上一节。连接、登录恢复、更新和保活状态都以 HC 报告为准，Huhu 只展示和发起官方命令。 | 隔离环境中用 `~/.ssh/config` Host、`user@host:port` 和 `--via` 三种方式各加一台机器。在 SSH 插件停用、SSH 插件里没有任何主机的条件下走通。[HC 连接票](tasks/02-remote-transport.md) · [机器维护](tasks/04-target-workspaces.md) |
| herdr-app 定行为和版式，沿用 Huhu 的递归布局和 TerminalView | 用户 2026-11-30 再次要求“按 herdr-app 等相关的复刻复制照抄就行，不要有太多想法”，并给出 herdr-app 侧栏与主区截图作为目标。用户依赖 settle、park、keep 与关闭的不同后果，只改样式或固定网格无法签收。 | 原型与上游同状态截图逐区对照，真实终端操作及进程身份共同核对。[原型票](tasks/07-workbench-prototype.md) · [工作台分栏](tasks/08-terminal-canvas.md) · [工作台其他入口](tasks/09-workbench-tools.md) |
| 一次切换为 homecli。多端共用描述符、领域服务与原生回执 | 双写、旧命令别名及第二套历史扫描会产生不同的权限和数据解释。已有记录需可恢复或显示需重绑。 | 查 package、注册、Task、自动化、公开目录、旧意图与导出，并验证禁用与重连。[切换票](tasks/10-cutover.md) |

## 合入顺序与跨单接口

- **与 #20 只剩一个接触点：Engine 装配里 SSH 自带的本机 Shell。** 当前 `boot.ts` 为 SSH 单独装配了一个 `huhu-ssh-local` HerdrCore，它和 Agent CLI 用的是同一份随包 HC。[当前装配](../../../../apps/engine/src/boot.ts) · [SSH 本机 PTY](../../../../plugins/ssh/src/engine/local-pty-herdr.ts) #20 的 02 票会把这个本机 Shell 从 SSH 移除。建议 #20-02 先合入，之后 #19-03 删除随包 HC 时不会影响 SSH。若 #19-03 先到，它在同一提交里让 SSH 的这个消费者改用宿主 HC 解析，并保留其独立 lease，等 #20-02 落地时一并删除。两种顺序的共同判据：停用 homecli 且机器上没有 HC 时，SSH 的远程连接、传输和转发完整可用；停用 SSH 时，homecli 的本机与远程机器完整可用。[#20 的边界决定](../2026-11-30-issue-20-ssh-workbench/decisions.md)
- **历史服务。** 05 是按 machine 区分的原生来源服务的写入方。#18 M5 负责取得授权、提取证据、审核和持久化断点。两方可先按同一份分页样例验合同，只有真实组合验证依赖提供方。交付检查给两台机器相同 session ID 和不同正文，撤销一条来源后应只读到仍被允许的修订。[05 历史票](tasks/05-native-history.md) · [#18 M5](../2026-11-29-issue-18-knowledge-memory/tasks/M05-evidence-ingestion.md)
- **共享终端组件。** `packages/ui` 的 TerminalView 由 #19 与 #20 共用。改动按候选逐笔整合，共同回归输入、IME、控制权与尺寸。HC 的 attach/credit 与 SSH channel 的 ACK 是两条独立协议，不做共用的桥。[共享终端](../../../../packages/ui/src/components/TerminalView.tsx)
- **共享 UI 原语。** [界面修复 Change](../2026-11-30-workbench-ux-repair/spec.md) 交付的日期时间组件、页面与对话框版式规则同样适用于 homecli。07 原型直接使用它们，不另做一套。

## 首批要取得的证据

P0 冻结能力命名、复刻动作清单、当前设备的性能条件及源文件到目标文件映射。P1 用三种方式添加真实机器，验证 `--via` 在打包后的 Windows 与 Unix 入口按各自规则拆分参数。P4 原型需记录具体版本、终端关闭/借用语义、窄屏状态，以及与 herdr-app 截图逐区对照的用户确认。性能预算、平台原生回执和真机 UI 结果在相应票实测后填写。[基线票](tasks/01-baseline.md) · [原型票](tasks/07-workbench-prototype.md) · [实施计划](plan.md)
