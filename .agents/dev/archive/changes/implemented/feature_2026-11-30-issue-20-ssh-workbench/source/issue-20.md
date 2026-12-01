## 0. 目标与决策摘要

以 **TypeScript 自有实现 + 现有 Node.js / ssh2 执行层**，将 Huhu SSH 插件重构为一套连接清楚、操作连贯、可由外部 Agent 使用的远程工作台。用户首先需要的是：

1. 输入服务器地址、端口、账号、密码即可连接；密码认证是新建主机和快速连接的首要路径。
2. 完整支持 **Huhu Engine 所在机器 → A → B → C → D**。A/B/C 是逐级跳板，D 是目标；每台可有不同账号、密码与主机指纹。
3. 远程终端、SFTP、命令执行、端口转发全部使用同一条路由和连接服务，具有一致的状态、取消与错误定位。
4. 优先复制成熟项目的交互与适用实现，特别是主机配置、分栏、终端旁文件面板和隧道管理；适配 Huhu 现有插件框架与设计系统。
5. UI、MCP、CLI 共用领域能力，外部 Agent Harness 可以从配置主机到执行、传输、建隧道完整操作。
6. 产品尚未正式发布，允许破坏性重构；不增加旧新双栈、兼容别名或长期双模型。
7. 服务器监控、Docker/进程等扩展保留规划和现有可用入口，增强工作后置，不阻塞上述主线。

**本 Issue 的关键事实：当前远程 SSH 已经由 TypeScript + ssh2 执行，并不存在需要翻译成 TS 的 Motty Go SSH 引擎。** 此次工作是在现有实现上完成产品与代码边界重构，消除 SSH 对本地终端/Herdr 的专属耦合，重做主要 UI/UX，并补足真实链路与外部入口验收。

**交付状态：可认领实施。** 本文交付完整开发方案；创建 Issue 不代表实现、运行测试、合并或发布已经完成。

## 1. 调查基线与既有工作

| 项目 | 核验依据 |
| --- | --- |
| 读取日期 | 2026-11-29 |
| Huhu 默认分支 | `main` |
| 源码分析提交 | [dea3143313a83911a3339ad4e0201e86f6b96af4](https://github.com/NAMEWTA/huhu/commit/dea3143313a83911a3339ad4e0201e86f6b96af4) |
| 提交前 main 复核 | [06684d786d9ea84bffbb6814eb4a1f385dc46d5a](https://github.com/NAMEWTA/huhu/commit/06684d786d9ea84bffbb6814eb4a1f385dc46d5a)；[与分析提交的差异](https://github.com/NAMEWTA/huhu/compare/dea3143313a83911a3339ad4e0201e86f6b96af4...06684d786d9ea84bffbb6814eb4a1f385dc46d5a) 为开发文档、规范和 #18 计划，产品源码未变 |
| 当前源码版本 | `0.0.3-rc.1`，见 [package.json](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/package.json) |
| 实际宿主 | 本地优先 Electron 工作台，Node Engine 管理 Vault；独立 Web、CLI 和 MCP 使用同一个 Engine，见 [README](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/README.md) |
| 研究方法 | 阅读 Huhu、上游源码、官方文档及既有验收记录；本次没有启动应用、连接用户服务器或进行现场视觉点测 |
| 规范 | [最新 AGENTS.md](https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/AGENTS.md)、[dev-huhu-mode](https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/.agents/skills/dev-huhu-mode/SKILL.md)、[开发资料导航](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/.agents/dev/AGENTS.md)、[现行设计系统](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/.agents/dev/notes/context/design-system.md) |

### 1.1 与旧 Issue 的关系

- [#7：Motty SSH 完整复刻](https://github.com/NAMEWTA/huhu/issues/7) 已关闭，其 [关闭说明](https://github.com/NAMEWTA/huhu/issues/7#issuecomment-7189620387) 和 [归档计划](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/.agents/dev/archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/plan.md) 是历史实现与回归依据。本 Issue 承载新的 TypeScript 边界、密码优先与体验重构要求；不把旧单重新标成未实现。
- [#6：统一工具与 Web](https://github.com/NAMEWTA/huhu/issues/6)、[#9：模块凭据自管](https://github.com/NAMEWTA/huhu/issues/9)、[#15：上一批次父计划](https://github.com/NAMEWTA/huhu/issues/15) 已完成的框架、授权和数据边界继续复用。本 Issue 不新增一套网关、凭据保险箱或旧批次的第二份进度表。
- 旧 #7 包含 Go 核心候选、较宽功能范围和历史原型；以本次用户的新要求及当前源码为准。当前 [SSH 知识记录](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/.agents/dev/notes/context/ssh.md) 已明确 Go 核心提取未采用。
- 不修改历史完成证据来迎合新设计。实施时建立新 Change，保存完整本 Issue、来源讨论、选型、原型和正式验收结论；进入实施后由同一 Change 维护规格/任务，Issue 保留可独立接手的摘要和链接。

### 1.2 现状与需要改变的部分

| 已核实的现状 | 证据 | 本次动作 |
| --- | --- | --- |
| 远程 SSH 已使用 TS + ssh2 | [依赖](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/package.json)、[manager.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/manager.ts) | 保留协议栈，整理职责和调用路径，不再引入 Go SSH sidecar |
| SSH 附带本机 Shell，宿主专门为它建立 HerdrCore | [boot.ts#L580-L600](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/apps/engine/src/boot.ts#L580-L600)、[local-pty-herdr.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/local-pty-herdr.ts) | 解除 SSH 对该本机终端执行器的专属依赖；远程功能在没有 Herdr 和原生 PTY bridge 时仍完整运行 |
| 仓库 Go 文件主要在 Agent PTY | [native/agent-pty/README.md](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/native/agent-pty/README.md)、[Agent 调用层](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/agent-cli/src/engine/native-pty.ts) | 说明归属，不把 SSH 重构扩大为误删其他模块的 Go 基础设施 |
| 新建主机已默认 password | [device-preferences.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/ui/device-preferences.ts)、[HostEditorDialog.tsx](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/ui/HostEditorDialog.tsx) | 改进主流程与状态，不能把已有密码支持描述为新加能力 |
| 快速连接密码标为可选，空值会选择 agent | [QuickConnectionDialog.tsx#L118-L131](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/ui/QuickConnectionDialog.tsx#L118-L131)、[manager.ts#L412-L430](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/manager.ts#L412-L430) | 认证方式显式化；选择密码时不得因空值静默切换到 agent |
| 多跳已递归实现，每台配置一个直接跳板 | [route.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/shared/route.ts)、[dialChain#L579-L679](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/manager.ts#L579-L679) | 保留链路算法，配置过程就地展示全链，补四台隔离网络下的真实验收 |
| 表单只显示直接跳板，完整路径另在路由页；主页面并列很多功能入口 | [跳板表单](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/ui/HostEditorDialog.tsx#L228-L264)、[RoutePanel](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/ui/RoutePanel.tsx)、[主导航](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/ui/SshModule.tsx#L472-L583) | 重排主要路径、保留当前终端上下文；这是源码确认的交互结构，不是已复现的渲染 Bug |
| 工作台 Exec 在执行期间累积全部 stdout/stderr，close 后才裁到末 2000 行 | [manager.ts#L1483-L1513](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/manager.ts#L1483-L1513)、[调用点](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/index.ts#L813-L822) | 收敛到现有有界输出机制；静态可证内存风险，实际影响需测量，不宣称已复现卡顿 |
| 已有旧主机读取与旧 SFTP 输入分支 | [HostStore](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/hosts.ts#L36-L53)、[LegacySftpHost](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/capabilities.ts#L80-L84) | 按本次无兼容要求删除运行时旧模型与修复分支，现存真实资料先保全 |

已存在的 SFTP、传输队列、分栏、四种转发、主机密钥校验、外部作业主体隔离和自动化计划接口均需复用；本次不能为“全面重构”把这些可靠基础全部丢弃。

## 2. 本期范围和完成边界

| 优先级 | 范围 | 完成含义 |
| --- | --- | --- |
| P0 | TypeScript SSH 边界 | 远程主机连接、PTY、Exec、SFTP、隧道与 MCP/CLI 不要求 Go、Herdr、原生 Agent PTY、宿主 ssh 命令或独立 SSH 服务进程 |
| P0 | 密码接入 + 多跳 | 新建/快速连接/编辑/测试流程一致；A/B/C/D 独立认证、信任、状态和取消；所有功能共享完整链 |
| P0 | 终端与工作区 | Tab/Pane、四向分栏、焦点、拖动比例、最大化、恢复、错误状态和 SFTP 伴随面板形成连贯工作流 |
| P0 | SFTP 和传输 | 文件管理、递归上传下载、冲突、进度、取消/重试/续传、编辑保存冲突；桌面/Web/外部文件来源语义明确 |
| P0 | 隧道 | 本地、远程、SOCKS5 及已有 HTTP CONNECT 转发完整工作；规则/实例分离、真实流量、停止与恢复 |
| P0 | MCP/CLI | 核心动作有外部等价入口、同一授权和运行对象；无需先手动在桌面连接 |
| P0 | 维护性与质量 | 消除旧兼容支线、统一有界输出、按风险完成回归、来源台账及文档 |
| P1 | 监控增强 | 单主机指标/多主机面板/历史、进程和容器工具按当前架构继续迭代；不作为 P0 完成的前置依赖 |
| 后续独立范围 | VNC/RDP、Mosh、Telnet/串口、X11 新增增强、完整运维平台、共享本机终端平台 | 不在本 Issue 内另起一套产品，明确以已存在能力及后续专门需求为准 |

P1 是规划范围。本 Issue 的关闭以 P0 验收全部满足为准；现有 P1 功能受本次改动影响时必须回归，不能借“后置”删除仍可用的监控功能或留下断开的入口。

## 3. 选型与复刻来源

遵守项目顺序：**Huhu 已有实现 → 实际存在的 temp/sources → 已采用成熟依赖 → 优秀上游项目 → 必要适配**。本次未取得开发者本机的 `temp/sources` 内容，不将其视为已检查；实施者先核查，再下载明确要参考的固定版本。

### 3.1 候选比较与最终选择

| 项目 | 真实技术边界与本次固定版本 | 适用内容 | 取舍 |
| --- | --- | --- | --- |
| [Termix](https://github.com/Termix-SSH/Termix) | 核心 TS/TSX、React、Node、ssh2；`c43f799d72db2253b24568cc581cf95b8a7a18c3`；Apache-2.0 | 主机、多跳、逐跳提示、React 分栏；官方 SSH/SFTP/Tunnels 插件 | **主要功能与体验参考**；不导入其账号系统、数据库、插件沙箱和应用壳 |
| [WebSSH2](https://github.com/billchurch/webssh2) | TS/Node + ssh2；`8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393`；MIT | 浏览器到 Node SSH 的会话、SFTP 子系统复用与流处理 | 运行时补充参考；不为它更换 Huhu 网关或引入第二个 Socket.IO 服务 |
| [Tabby](https://github.com/Eugeny/tabby) | TS/Angular/Electron；`dc72f059410a5dd51bfd9ca40242abc9d04579ec`；MIT；最新 SSH 使用 Rust russh | 配置、Tab/Pane、四向拖放、焦点与布局恢复 | 只提取交互/数据结构；不把最新底层误标为 TS/ssh2，不搬 Angular 或 russh |
| [Electerm](https://github.com/electerm/electerm) | 主要 JS/JSX/React；`d08c116248b744b77310d874240edb18505a9bd6`；MIT | 本地/远端文件双栏、目录联动、传输及隧道方向表达 | 行为参考或小范围转写 TS；不宣称全项目为 TypeScript |
| [Netcatty](https://github.com/binaricat/Netcatty) | TS/React 前端，Electron SSH bridge 为 JS/CommonJS；`4b05b03776f6506a86ca766062dc04f702e752f3`；GPL-3.0-or-later | 终端旁 SFTP 面板、会话所有权、传输中心组织 | 补充 UX 参考；不整包引入其 bridge、Mosh 下载或 Electron 壳 |
| [Wave Terminal](https://github.com/wavetermdev/waveterm) | TS/React 前端 + Go 后端；`9f1c9670d407be3b93cf090319a63ef30bf54d0e`；Apache-2.0 | 块布局与文件预览思路 | 可选体验参考；不导入 Go/wsh/RPC 执行栈 |
| [Motty](https://github.com/t8y2/motty) | #7 已有固定基线与历史映射 | 已经落地且有价值的主机、文件、转发交互 | 保留成熟产品行为；旧 Go 核心候选不再是本期实施路线 |

选型依据是当前代码、宿主契合度和可抽取范围，不用星标或项目热度替代功能验证。账号密码优先是本次 Huhu 产品决定，不冒称所有上游都采用相同默认值。

### 3.2 具体复制范围与完整 URL

所有条目核验日期为 2026-11-29。实施前如需更新上游版本，重新登记差异；不能保留旧引用却复制新代码。

| 编号 | 固定源码 / 文档 | 要复刻的内容与适配 |
| --- | --- | --- |
| R01 | [Termix jump-host-chain.ts](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/backend/hosts/jump-host-chain.ts) | 上一跳 forwardOut stream 交给下一跳 sock，逐跳认证/错误定位；与 Huhu 现有 dialChain 对照补缺，不复制第二套连接池 |
| R02 | [Termix HostKeyVerificationDialog.tsx](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/ssh/dialogs/HostKeyVerificationDialog.tsx)、[主机指南](https://docs.termix.site/guide/hosts/) | 新/变更指纹、算法、当前 hop、接受/拒绝；沿用 Huhu 信任存储和授权 |
| R03 | [Termix split-tree.ts](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/split-tree.ts)、[SplitView.tsx](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/SplitView.tsx) | 分栏树、四向插入、拖动和焦点；优先改造 Huhu WorkspaceLayout，不另建持久布局状态 |
| R04 | [Tabby splitTab.component.ts](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-core/src/components/splitTab.component.ts)、[连接配置模板](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-ssh/src/components/sshProfileSettings.component.pug) | 递归分割、方向拖放、配置分组；转为现有 React 组件。排除依据：[ssh.ts 的 russh 导入](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-ssh/src/session/ssh.ts) |
| R05 | [Termix Terminal.tsx](https://github.com/Termix-SSH/Plugin-SSH-Terminal/blob/da41a27a28f68d019a7c826ee72cfd24dbad4ccd/src/frontend/terminal/Terminal.tsx)、[terminal-socket.ts](https://github.com/Termix-SSH/Plugin-SSH-Terminal/blob/da41a27a28f68d019a7c826ee72cfd24dbad4ccd/src/backend/terminal-socket.ts)、[终端指南](https://docs.termix.site/plugins/ssh-terminal/) | xterm 会话、工具栏、输入/resize、提示和分栏协作；只提取适用小模块，不搬几千行大组件或 tmux/Mosh 产品范围 |
| R06 | [Termix FileManager.tsx](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/FileManager.tsx)、[NameConflictDialog.tsx](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/components/NameConflictDialog.tsx)、[session.ts](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/backend/session.ts)、[文件指南](https://docs.termix.site/plugins/file-manager/) | 伴随文件面板、冲突覆盖/跳过/保留两者、会话绑定；映射到现有 FileSessions/Transfers |
| R07 | [Termix TunnelForm.tsx](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/frontend/TunnelForm.tsx)、[ssh-primitives.ts](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/backend/ssh-primitives.ts)、[manager.ts](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/backend/manager.ts)、[隧道指南](https://docs.termix.site/plugins/tunnels/) | 监听/目标方向、模式表单、启动停止与恢复；不导入 WireGuard 网关或远端安装逻辑 |
| R08 | [Electerm sftp-entry.jsx](https://github.com/electerm/electerm/blob/d08c116248b744b77310d874240edb18505a9bd6/src/client/components/sftp/sftp-entry.jsx)、[隧道说明](https://github.com/electerm/electerm/wiki/How-to-use-ssh-tunnel) | 文件双栏、选择/刷新/目录联动和隧道方向说明；适配 TS、Huhu 主题和宿主文件接口 |
| R09 | [WebSSH2 ssh-service.ts](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/ssh/ssh-service.ts)、[sftp-session.ts](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/sftp/sftp-session.ts)、[SFTP 文档](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/DOCS/features/SFTP.md) | 既有 SSH 连接复用 SFTP、deadline/错误映射、Web 数据流；Huhu SFTP 为必备功能，不复制上游默认关闭策略 |
| R10 | [Netcatty SftpSidePanel.tsx](https://github.com/binaricat/Netcatty/blob/4b05b03776f6506a86ca766062dc04f702e752f3/components/SftpSidePanel.tsx)、[startSession.cjs](https://github.com/binaricat/Netcatty/blob/4b05b03776f6506a86ca766062dc04f702e752f3/electron/bridges/sshBridge/startSession.cjs) | 侧栏宽度/会话绑定/共享链所有权；JS 后端仅作对照，不引入新的运行桥 |
| R11 | [ssh2 README](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/README.md)、[SFTP.md](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/SFTP.md)、[node-ssh TS 包装](https://github.com/steelbrain/node-ssh/blob/4ebbb2752f6570df7a714dfac3e8c4d2698530b4/src/index.ts) | password/KBI、shell/exec、forwardOut/forwardIn、SFTP 流和取消错误；不为 Promise 包装再建一套会话层 |
| R12 | [xterm 流控](https://xtermjs.org/docs/guides/flowcontrol/)、[安全集成](https://xtermjs.org/docs/guides/security/)、[ssh2-sftp-client 兼容说明](https://github.com/theophilusx/ssh2-sftp-client/blob/5b3df8d58d340cf765cfe901ff7dccf9584387ee/README.md) | 有界缓冲、消费 ACK、背压、粘贴/链接处理，以及 fastGet/fastPut 的服务器适配限制 |

可用作实施时视觉对照的 Termix 官方资源：[终端](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/02-terminal.png)、[分栏](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/03-split.png)、[主机](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/04-hosts.png)、[管理](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/packaging/appstore/screenshots/en-US/05-manage.png)。本次仅核验资源路径存在，未将其称为已完成视觉点测。

### 3.3 复刻要求

- 每项实际复制/行为复刻记录：仓库、固定 SHA、原文件 URL、目标文件、采用方式、修改原因、对应验收。沿用 [docs/upstream/ledger.md](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/docs/upstream/ledger.md) 与现有 notices 流程。
- 保留被复制代码需要的版权、LICENSE/NOTICE 和修改说明；使用 Huhu 品牌资源。阅读参考不等于已经复制，不把所有候选都列成实际移植。
- 上游缺陷不能随“复刻”照搬。例如 Termix 的链路清理/取消、动态 SOCKS 握手均需按本项目异常场景审查。既有 Huhu 实现已经更完整的部分继续保留。
- 视觉一致指操作层级、状态与交互一致；色板、字重、间距、按钮、浮层和字号服从 Huhu 设计系统。实施时按 zh-modern-web-guidance 的 search/retrieve 流程核对宿主，使用上游实际渲染与 Huhu 同场景截图对照验收。
- 命名按 Huhu 当前领域与结构，不以参考项目名建立另一套前缀；对外只通过 MCP/CLI，不向外部 Harness 安装或要求 Hook。

## 4. 最终技术栈和运行边界

| 层 | 选择 | 实施约束 |
| --- | --- | --- |
| 插件与领域代码 | TypeScript，现有 Huhu contracts/kernel/插件生命周期 | 自有新增/重构代码用 TS；不另起 Go/Rust SSH 服务 |
| UI | 现有 React 19、@huhu/ui、@huhu/workbench | 不迁入 Angular、另一套 Electron 应用壳或全局 Tailwind/preflight |
| 远程协议 | 现有 ssh2 + @types/ssh2 | ssh2 自身为 JS 库；TS 通过类型封装使用。无需把成熟 JS 依赖重写为 TS |
| 终端 | 现有 @xterm/xterm、TerminalView 和 terminal bridge | 远端 PTY 使用 ssh2 shell/setWindow；不需要本地 node-pty |
| 文件 | 现有 FileSessions、SFTP、Transfers + Node streams | 共用 SSH transport，流式传输，不增加独立 SFTP 登录服务 |
| 隧道 | 现有 ForwardRules/ForwardRuns/ForwardListener + node:net | local/remote/dynamic/HTTP CONNECT 共用最终 SSH client |
| 凭据 | SSH 自管配置 + Kernel ModuleCredentials + 宿主受保护存储 | Safe 锁定/停用不影响 SSH；普通列表/导出不回显秘密 |
| 对外 | 现有能力描述符、Dispatcher、HTTP MCP /mcp、普通 huhu CLI | 一个能力实现、统一开放设置与主体校验，不创建 ssh-mcp 服务 |
| 业务计划 | 现有 Automations 计划源 | 定时任务、长期监控、巡检/定时重连由自动化中心登记管理 |

“TypeScript 方案”的可验收定义是：**远程 SSH 全部核心路径不要求用户安装 Go、SSH sidecar、Herdr 或本机 ssh 二进制**。Node/Electron、系统凭据后端以及依赖可能存在的预编译原生组件不因此被虚构成“所有底层代码都是 TS”。ssh2 的可选 crypto 加速不得成为基础功能必需条件。

### 4.1 本机终端的明确处置

本期将本机 Shell 退出 SSH 的领域边界：

- 清理 `plugins/ssh` 对 `local-pty-herdr.ts`、专属 `ssh.local.*` 能力、`huhu-ssh-local` Core 启动/停止和相关 SSH 导航的依赖；同步所有真实消费者与测试。
- `plugins/ssh/huhu-plugin.json` 中仅为这条支线存在的 `optionalDeps: ["agent-cli"]` 在查清消费者后移除。
- 本机终端继续归宿主/Agent CLI 的现有能力。若没有合适的公共宿主入口，本期直接移出 SSH 的本机 Shell 入口，后续另行处理；不为这一非核心功能新建庞大通用终端框架。
- `native/agent-pty` 属于 Agent CLI，本 Issue 不删除其正常使用的源码、构建和许可。活动文档明确区分它与远程 SSH；历史归档保留历史身份。
- 通过无 Herdr、无 `huhu-agent-pty`、Agent CLI 停用的定向场景证明远程连接、SFTP、隧道和 CLI/MCP 都可用。无 Agent CLI 是功能隔离测试，不能只用静态依赖图代替。

## 5. 架构与领域对象

保持 Huhu 单一 Engine / Vault / 公共能力入口。下面是目标职责关系，不代表这些服务需要全部新建文件；现有类和接口足以承担的直接复用。

```mermaid
flowchart TD
  UI["Electron / Web SSH 界面"] --> G["现有能力目录与 Dispatcher"]
  CLI["Huhu CLI"] --> G
  MCP["现有 HTTP MCP"] --> G
  G --> S["SSH 领域服务与主体校验"]
  S --> C["路由解析与连接生命周期"]
  C --> H["逐跳 ssh2 transport"]
  S --> T["终端与 Exec"]
  S --> F["文件会话与传输"]
  S --> N["隧道规则与运行实例"]
  T --> H
  F --> H
  N --> H
```

### 5.1 必须复用的 Huhu 模块

| 职责 | 当前入口 | 重构方向 |
| --- | --- | --- |
| 主机、认证、路由 | [host-configurations.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/host-configurations.ts)、[route-edits.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/route-edits.ts)、shared/route.ts | 明确直接跳板语义、复用版本检查与批量路由修改 |
| 连接、Shell、Exec | manager.ts、[public-jobs.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/public-jobs.ts)、[job-output.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/job-output.ts) | 沿认证/拨号/通道/输出的实际边界拆解，保留同一领域状态和主体隔离 |
| 工作区 | [WorkspaceLayout.tsx](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/ui/WorkspaceLayout.tsx)、[workspace-runs.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/workspace-runs.ts) | 优化树操作、焦点与布局保存，不因视图变化重拨号 |
| 文件与传输 | [sftp.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/sftp.ts)、[file-sessions.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/file-sessions.ts)、[transfers.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/transfers.ts) | 保留流式传输、冲突/恢复/发布，统一伴随面板与独立视图 |
| 转发 | [forward-rules.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/forward-rules.ts)、[forward-runs.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/forward-runs.ts)、[forward-listener.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/forward-listener.ts) | 保留规则与运行分离，补外部创建/改端点闭环和监听位置表达 |
| 终端显示 | [TerminalView.tsx](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/packages/ui/src/components/TerminalView.tsx)、[terminal-bridge.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/terminal-bridge.ts) | 保留 xterm、fit、控制权与交接，补高吞吐流控 |
| 公开能力 | [capabilities.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/capabilities.ts)、[index.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/index.ts) | 同一 action 的 UI/CLI/MCP 共享领域实现；入口适配可不同，业务规则不能各写一份 |

拆文件以降低实际耦合为目的；不为满足目录形式新增空壳服务、事件总线、数据库或第二套插件框架。

### 5.2 数据和资源身份

- **HostProfile**：稳定 ID、revision、名称、地址、端口、用户名、认证方式/凭据引用、直接跳板、连接选项。密码不进入普通配置、路由快照、工作区布局或日志。
- **RouteSnapshot**：由主机直接跳板关系计算得到的有序 hop、每跳配置/认证版本及 routeRevision。它是运行绑定与展示快照，不是第二份可编辑路由。
- **ConnectionAttempt**：在开始拨号时即有 ID，可查询准备/逐跳连接/信任等待/认证等待/成功/失败/取消；响应丢失仍可查询原对象。
- **Connection**：持有最终 transport 及本次拥有的上游链，标明目标、路由版本、调用主体和活跃资源。
- **Shell / ExecJob / FileSession / TransferJob / ForwardRun**：各有稳定运行 ID 与父连接绑定，不以 UI Tab ID 代替后端身份。
- **ForwardRule / WorkspaceTemplate**：只保存配置；保存不拨号、不执行登录命令、不监听端口。
- 继续使用 Vault / 模块现有存储与 CAS/revision，不增加 Motty/Termix 全局数据库。运行 socket/client 不持久化，重启后状态必须反映需重新建立连接。

### 5.3 连接复用与生命周期

1. 同一最终连接上的 shell、exec、SFTP 和转发使用独立 channel/lease。关闭某个 Pane 或文件面板只释放其资源；有活跃传输/隧道时不能误断整条链。
2. 连接缓存必须区分 Vault、路由快照、用户、端口、认证修订、信任身份和调用主体。不得仅按 hostId 或 hostname 共享不同权限的连接。
3. 优先在同一连接内共享 channel；本期不为节省少量握手新增跨所有路由的复杂跳板前缀池。
4. 每次失败/取消都幂等收尾：监听器和通道先关闭，按目标 D → C → B → A 的依赖顺序释放本次拥有的 transport；借用资源按租约归还。
5. 处理取消后才到达的 ready、forwardOut callback、信任/认证答案和重复 close/error，避免取消之后仍出现活连接。
6. 页面卸载、布局变化、断开网络、显式断开、停用插件和关闭 Vault 是不同事件。视图变化保留服务端会话；显式停止/插件停用回收本模块拥有的资源。
7. “重挂现有会话”与“网络断开后重新登录”明确区分。未引入远端 tmux 等机制时，不能宣称进程/会话在 SSH 连接真正断开后无损存活。

## 6. 账号密码与连接流程

### 6.1 主机编辑与快速连接

- 新建首屏集中显示：名称、地址、端口（默认 22）、用户名、密码，以及“直连 / 经跳板”。密钥、agent、证书、代理和算法选项放高级分组；已有高级能力继续可用。
- 明确区分“保存”“测试连接”“保存并连接”。测试使用当前未保存草稿，不隐式保存、不制造终端；修改相关字段后旧测试结果失效。
- 密码状态显示“已保存 / 本次输入 / 未配置 / 受保护存储不可用”，编辑非密码字段保持原密码；替换、保留、清空是不同动作，不能把遮罩当密码保存。
- 快速连接同样显式选择认证方式。选择密码后，缺少密码应请求本次输入或提示缺失；不得自动改成 agent。选择 agent/密钥必须是用户明确的选择。
- 临时连接可不保存主机和密码；结束后释放临时记录/秘密。保存为主机是独立动作，复用同一校验和配置服务。
- 凭据由 SSH 经现有 ModuleCredentials 保存。存储不可用时清楚展示保存失败；本次临时密码连接可以采用仅内存的明确模式，不伪装成已持久化。不要通过要求解锁 Safe 恢复 SSH。

### 6.2 每一跳的信任与认证

- A/B/C/D 分别取自己的账号和凭据，界面标明“正在认证 B（第 2/4 节点）”。这里节点数含最终目标，避免“三跳/四台”计数混乱。
- 每跳先验证主机身份，再提交对应认证信息。首次信任、指纹变化、证书信任和算法不支持分别呈现。
- 发现已知主机指纹变化时阻断并展示旧/新指纹和准确节点；不能自动覆盖、忽略或通过换路由静默接受。
- 支持 password 以及需要时的 keyboard-interactive；按服务器问题、echo、多问题/多轮准确呈现。不能将保存的密码盲填到 OTP 或所有隐藏问题。
- UI、CLI、MCP 使用同一个可查询 challenge。挑战绑定 attempt、hop、主体和有效期，支持拒绝/取消，过期答案不可复活旧连接。
- 非交互调用有预置凭据/信任即可继续；缺少信息时返回当前错误体系中的结构化“需要凭据/需要信任/需要认证回答”原因与查询/回答入口，不能永远等一个桌面弹窗。
- 授权的外部客户端可以提交显式信任决定与认证答案；不以“外部调用”为理由跳过校验，也不强制每次回桌面点击。
- Known Hosts 必须区分必要的网络/路由身份。同名私网地址经不同路由指向不同服务器时不得误用另一条链的信任或连接。

## 7. 多级跳板：配置、执行和异常

### 7.1 保留一种路由真相

继续使用“目标主机 → 一个直接跳板”的单父图，由现有 `routeForHost` 递归求得完整路径。例如：

| 主机 | 直接跳板 |
| --- | --- |
| A | 无 |
| B | A |
| C | B |
| D | C |

连接 D 的实际顺序为 **Engine → A → B → C → D**。现有 `jumpHostIds.max(1)` 正是这一模型；不要通过把 max 改大就制造与递归逻辑冲突的第二种表示。

本次可以将容易误解的 `jumpHostIds` 归一为 `bastionHostId?: string`，同步所有 schema、导入、UI、工具、测试和存储；这是明确的无兼容字段整理，不额外保留两个可编辑字段。若实施评估认为无必要改名，也须保留单一来源并解释实际语义。

### 7.2 路由编辑体验

- 在主机编辑、连接详情、隧道表单就地展示完整有序链；每个节点展示名称、账号、地址、认证状态和可编辑入口。
- 可以选择已配置的直接跳板 C，自动显示其 A/B 上游；也可以在同一配置流程添加/编辑缺少的主机和直接跳板，避免用户在多个页面猜测关系。
- 首期提供“添加跳板、替换直接跳板、逐跳编辑、移除、预览结果”。整条链自由拖动不是 P0 依赖；如做拖动，必须执行下面的共享影响规则。
- 修改 C 的直接跳板会影响所有依赖 C 的 D/E 等目标。提交前列出受影响主机、工作区模板和转发规则；路由关系更新按相关 revision 一次核验并原子提交，拒绝一半成功的图。
- 新建凭据/主机和批量路由写入的边界清楚：已显式保存的新主机不会因取消路由而被悄悄删除，但未完成的路由不会自动生效。
- 拒绝缺失节点、自环、间接环、无效协议和超出项目明确深度上限的链；错误标出具体路径。
- 新配置作用于后续连接。现有实例保留原快照；需要换链时提供明确重连。既有“停用路由后后续直连”语义必须在 UI 显示为“改为直连”，不能被误认为暂停原链。
- 配置了经跳板连接后，某跳失败不得自动直连目标或切换其他认证。

### 7.3 运行语义

- 沿用 ssh2 `forwardOut → 下一跳 connect({sock})` 的原生 TCP 通道方式；不向可见终端连续输入 ssh 命令，不通过识别密码提示文本模拟跳板。
- 下一跳地址从上一跳所在网络访问。测试必须证明 B/C/D 不可由 Engine 直连，防止看似多跳、实际绕行。
- 在连接过程内显示已完成节点、当前等待节点和失败节点；失败区分解析/网络超时、指纹、账号密码、服务器拒绝转发和 SFTP 子系统不可用。
- 终端、SFTP、Exec、转发均通过同一解析与拨号入口，禁止文件或隧道路径忽略跳板。
- 现有 ProxyCommand / ViaShell 是明确的高级能力，保留隔离与授权；不是实现普通多跳的默认手段。

## 8. UI/UX 重构契约

### 8.1 导航和工作区布局

主路径按 **主机 → 会话 → 文件/隧道 → 传输结果** 组织：

| 区域 | 目标行为 |
| --- | --- |
| 左侧主机区域 | 分组/标签、搜索、收藏/最近使用、主机状态；可收起，避免重复 Huhu 全局侧栏 |
| 中央会话区 | Tab 和分栏终端；空态提供新建主机/快速连接；新终端进入当前激活上下文 |
| 会话工具栏 | 清楚显示当前主机、账户、完整链、连接状态；就地打开文件、隧道、重连/断开 |
| 文件伴随面板 | 默认位于终端右侧，可调整宽度或收起；窄宽度改为抽屉/标签，不挤压终端到不可用 |
| 传输中心 | 有任务时显示汇总、进度、错误和返回来源；关闭面板不取消任务 |
| 高级入口 | 密钥、Known Hosts、路由全局视图、录制、审计、监控、设置等可发现但不占据首次连接首屏 |

既有独立 SFTP、工作区模板和高级管理页继续可达。不要只通过隐藏旧按钮制造“简洁”：每个保留功能必须有明确入口和完整动作。

### 8.2 Tab / Pane 和终端

- 四向分栏、拖动比例、移动/交换 Pane、关闭、最大化/还原、方向键导航、Tab 重命名和重排形成一套行为。
- “+”使用当前 Tab/活动 Pane 上下文；动作显示目标，不固定把新终端放到第一个容器。
- 关闭当前 Pane 后焦点转移可预测，其他 Pane 保留连接和状态；拖动分栏/切 Tab 不重建 SSH 会话。
- 工具栏始终作用于可见活动 Pane。独立文件管理器固定到打开它的连接，切换主 Tab 不改变其目标。
- 真 PTY、vim/top、Ctrl-C、鼠标模式、备用屏幕、中文 IME、宽字符、UTF-8 分块、粘贴、搜索、复制和链接行为验证。
- 粘贴大量/多行命令时使用现有终端策略；不在组件重挂/重连时重放历史输入或登录命令。
- 输入广播如果保留，显示所有目标，认证输入不得广播。观察模式与控制模式沿用现有单控制者机制。
- 布局仅保存结构、主机/Pane 绑定和偏好；不把明文密码、活 socket 或原始会话秘密写入模板。

### 8.3 状态、可访问性和主题

每个主要页面覆盖空态、加载、已连接、认证等待、失败、断线、取消、无权限、插件停用和重试；不能一律显示“连接失败”。

使用 Huhu 的四套主题及明暗模式、语义 token、`ssh-` CSS 前缀、现有层序与浮层宿主；按现有设计规范保证焦点、label、键盘操作、屏幕阅读器状态和 reduced-motion。不得给插件增加全局 CSS 或另建主题。

同步建立 Desktop/Web 能力可用性矩阵：密码主机创建/编辑、路由、远程终端、SFTP 和由 Engine 监听的隧道应在获准 Web 工作台可操作；核对并修改相应 UI 的 `desktop` 守卫和 descriptor 的 `desktopOnly`，不能只补 MCP/CLI。OS 文件选择、Engine 身份文件路径等宿主动作保持明确平台边界，本机 PTY 按 §4.1 移出 SSH。

实施时先依据已核验上游制作核心流程可交互原型，随本 Change 保存；至少覆盖新增密码主机、四节点链、分栏+文件、隧道编辑、认证错误。原型用于确认体验，不能替代网络实现。若进入项目要求的原型确认环节，确认范围限定于这份具体可操作原型，不重复询问用户已经明确的 TS、密码、多跳和无兼容决定。

## 9. SFTP 与文件传输

### 9.1 必备交互

- 终端伴随 SFTP 面板和独立文件工作区，共用同一 FileSession 模型。
- 路径/面包屑、上级目录、前进后退、刷新、排序、隐藏文件、多选、键盘与右键；展示大小、修改时间、权限和类型。
- 新建文件/目录、重命名、移动、删除、权限查看/修改、上传/下载、递归目录和批量任务。沿用已有受支持的高级文件能力，不用 shell 拼接替代 SFTP。
- 冲突明确选择覆盖、跳过、保留两者；已有续传按文件一致性条件提供。允许应用到同批剩余冲突，显示具体作用范围。
- 传输队列显示来源、目标、进度、速率、状态、取消/暂停/恢复/重试。关闭视图不丢任务；断开实际连接时任务进入真实中断状态。
- 远端文本编辑先检测编码与大小；保存前重新核对远端版本/哈希和权限，已检测到冲突时保留草稿并提示。通用 SFTP 的预检查与 rename 不是原子 compare-and-swap，存在检查后的并发写入窗口，不能宣称完全避免覆盖竞争；需要时保留恢复副本，只有服务器明确支持时才采用锁/专用扩展。编辑远端文件不等于创建 Vault 笔记。
- 目录跟随只用已有可信 shell integration；文件到终端反向 cd 默认关闭且仅在确认空闲 prompt 时执行，不能向 vim、sudo 提示或正在执行的程序插入命令。

### 9.2 正确性和性能

- 从最终 SSH client 打开 SFTP channel；上传下载使用流和背压、受控并发/队列，不能把整个文件转 base64 塞进普通能力 JSON。
- 续传前核对源和部分目标仍匹配；上传用临时文件，校验完成后发布。服务器不支持原子替换时明确能力和失败语义，不承诺所有实现都原子覆盖。
- fastGet/fastPut 仅作为经真实服务器兼容验证的可选路径，不能以名称含 fast 就全局替换流式实现。
- 远端路径使用远端语义；Windows 宿主不能把远端路径拼成反斜杠。处理中文/空格、零字节文件、符号链接、大目录、权限不足与连接断开。
- 删除、覆盖、递归操作和恢复均绑定原 host/route/fileSession；用户切换标签不改变已排队任务的目标。
- 记录传输结果和失败理由，不记录密码，不把“请求已发送”当作文件发布完成。

### 9.3 Desktop / Web / CLI 文件来源

必须区分四种来源：**Engine 本机路径、桌面客户端文件、浏览器上传文件、远端 SFTP 路径**。

当前外部入口明确拒绝 `localPath`；PublicTransfers 主要支持远端到远端，PublicFileSessions 的上传是受限单次写入、下载已有分块能力，尚不能当作完整的大文件双向客户端通道。证据：[index.ts#L1007-L1023](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/index.ts#L1007-L1023)、[public-transfers.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/public-transfers.ts)、[public-files.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/public-files.ts)。

本期目标：桌面复用宿主文件选择和拖放；Web 使用浏览器文件对象；CLI 的上传/下载路径指 **CLI 进程所在机器**。通过明确的流式/分块任务经 Engine 和绑定 SSH 路由传输，不能把这些路径当成 Engine 的同名路径。Engine 本机路径如需对外使用，必须是独立标明且获授权的模式，不作为客户端文件的隐式替代。

在现有 Transfers/PublicFileSessions 上补客户端上传会话，不另起文件服务：开始返回 transferId、大小上限和 offset；分块写入校验 offset/长度/摘要，重复块幂等，越界/跳号拒绝；完成后校验并发布临时目标；取消、过期、断线恢复和主体/路由绑定复用现有任务语义。已有分块下载继续复用。CLI 可用流/有界块适配，MCP 可用有严格大小上限的二进制编码块；禁止整文件编码进入普通 JSON。新增能力名及 CLI 文件便捷命令在 S0 固定并记录为本期新增，不冒称已有命令。

## 10. 隧道与端口转发

保留当前四种模式，以连接 D 后的最终 transport 为出口：

| 模式 | 监听位置与连接方向 | 用户界面必须解释 |
| --- | --- | --- |
| Local | Engine 机器监听 → 经 A/B/C/D → 由 D 访问目标地址/端口 | “本机”指 Engine 机器；目标可为 D 自身或 D 可达服务 |
| Remote | D 侧监听 → SSH 链返回 → Engine 机器访问目标地址/端口 | D 的监听端口由服务器策略决定；返回目标是 Engine 网络可达目标 |
| SOCKS5 | Engine 机器的 SOCKS 监听 → D 代连每个 CONNECT 目标 | 动态模式不要求固定目标；域名由 SSH 出口侧访问/解析 |
| HTTP CONNECT | Engine 机器的 CONNECT 代理监听 → D 访问目标 | 保留已有能力，明确其为 TCP CONNECT，不扩成通用 HTTP 代理平台 |

### 10.1 管理流程

- 列表显示名称、模式、链路、监听所在机器、请求地址/已确认端口、目标、状态、活动连接和流量；表单按模式呈现必需字段，给方向预览。
- 默认回环监听，沿用当前明确支持的地址范围；不因复制上游表单而默认扩大到所有网卡。使用固定端口与系统分配端口均须返回实际值。
- 保存规则不启动；启动返回 runId，bind/forwardIn 成功后显示“已监听”。监听建立不等于最终服务已可达，后者在具体转发流或显式测试中确认。错误区分端口占用、无权限、服务端禁止转发、跳板失败和远端目标不可达。
- Remote 返回请求监听地址与服务器确认端口。forwardIn 成功响应不能证明服务器最终在哪个网卡范围监听；受 GatewayPorts 等策略影响的实际暴露范围由实机验证，界面不得把请求值当成已证实的远端绑定结果。
- 隧道是独立运行资源，可借用连接或持有专用连接。关闭终端 Tab 不应终止仍在使用的隧道。
- 停止先阻止新连接，再按约定关闭本规则已有流并释放监听；Remote 调用相应 unforwardIn。删除或改端点时先正确回收旧实例。
- 修改运行规则显示受影响连接，按统一“停止旧实例 → 保存新配置 → 显式重新启动”流程处理；配置版本变化不悄悄改动已在运行的出口。
- 用户主动停止后不得自动复活；重连要区分可重试网络错误与密码/指纹/配置错误，后者不循环重试。
- 连接生命周期内短时重试沿现有边界处理；长期“按时启动、定期检查/恢复、后台常驻恢复”统一登记 Automations。关闭 UI 后运行是否继续，以 Engine 在线与运行所有者为准，不暗示进程退出后仍在线。

### 10.2 真实协议验收

实际通过隧道传输数据，不能仅检查列表状态。覆盖 L/R/D/CONNECT、多跳、端口冲突、服务端拒绝、并发 socket、主动停止和断线清理。SOCKS/CONNECT 需要分包/合包、IPv4/IPv6/domain、非法认证方法、畸形请求、握手超时、buffer 上限与背压；不直接替换为未经审查的上游自写代理。

Web 页面明确显示“监听于 Engine 主机”。在另一台电脑打开 Huhu 网页，不会自动在那台浏览器电脑建立端口监听；本期不为这个差异新增浏览器本地代理服务。

## 11. MCP / CLI：补齐完整主流程

用户提到的对外协议在本项目中沿用 **MCP**。Huhu 现有入口为 Streamable HTTP `/mcp`，普通 CLI 直接通过 Engine discovery 调用能力；参见 [docs/mcp.md](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/docs/mcp.md)。不增加 SSH 专用 MCP server，也不让 Agent 通过操作终端截图模拟业务接口。

### 11.1 当前存在的断点

当前 manifest 列出 157 个 SSH 能力名称，数量不代表外部闭环已经成立。逐个检查 descriptor、Dispatcher、handler 和资源策略：

| 动作 | 当前情况 | 本期要求 |
| --- | --- | --- |
| 查看授权主机、连接、作业 | 已有外部路径和整链资源校验 | 保留，并提供一致错误与查询 |
| 从零创建账号密码主机 | 外部 hosts.configure 要求已有 hostId、expectedRevision、routeRevision，拒绝创建 | 增加明确获授权的创建路径 |
| 改地址/端口/用户名/认证类型 | 外部 configure 当前硬拒绝；更新密码只适用于原认证类型 | 配置管理授权下完成真实编辑，并使旧连接绑定失效/待重连 |
| 导入/复制 | 能创建部分记录；导入为 agent 认证且新 ID 仍需工作台授权 | 不能当作密码创建闭环的替代 |
| 临时快速连接 | quickConnections 的能力不公开，handler 只允许桌面 | 提供与密码优先一致、获授权的外部临时连接语义 |
| 信任/交互式认证 | 已有外部 resources.trust.decide、auth.keyboardInteractive.respond | 复用，补全密码/KBI/challenge 的一致状态与生命周期 |
| Exec / PTY / SFTP | 已有公开主体隔离接口 | 复用，不另建一套执行服务 |
| 新建/改端点的隧道 | 外部 rules.save 要求旧规则，领域层只允许受限改名 | 补配置管理范围内的创建、修改和删除闭环 |
| 启停已有隧道 | 已有接口；外部非 remote 模式强制系统分配监听端口 | 保留自动分配，并在授权下支持所选固定端口，返回实际监听位置 |
| 工作区/布局/设置 | 已有能力与不同入口限制 | 对本期主要用户动作逐项建立外部等价映射；界面拖放转为领域布局操作 |

精确证据：

- [主机外部 configure 限制](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/index.ts#L642-L681)
- [转发 handler 必须引用原规则](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/index.ts#L379-L420)、[领域层限制](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/forward-rules.ts)
- [外部转发强制随机本地端口](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/public-forwarding.ts#L48-L83)
- [现有已保存主机授权 UI](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/packages/workbench/src/gateway/SshHostGrants.tsx)
- [快速连接能力](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/quick-connection-capabilities.ts)

不能只根据 `desktopOnly` 判断 MCP/CLI 是否可用：当前 [Dispatcher](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/packages/kernel/src/dispatcher.ts#L378-L389) 对工作台与外部入口采用不同分支，外部还受 exposable、工具选择、资源与 handler 条件约束。

### 11.2 最小授权扩展与对象归属

在现有能力网关、客户端身份及 Task 委派中增加必要的 SSH 配置管理范围，不另建审批平台。目标行为确定如下，字段名按现有 contracts 最小扩展：

| 范围 | 允许行为 |
| --- | --- |
| 使用已选主机 | 延续当前限制，只操作明确授权的主机/整条链及其已授权资源，不获得任意新端点配置权 |
| 管理本 Vault 的 SSH 配置（显式授予） | 在已开放的动作范围内创建/修改/删除主机、密码认证、路由和转发配置，使用明确选定的监听端口/出口；适用于用户授权的外部管理 Agent |

- 配置管理是一次可查看、可撤销的授权，适用身份与范围在网关显示；不能让调用方给自己授予它。
- 修改资源 schema、策略 CAS/变更比较、持久化和网关 UI 时保留其他资源组，与 [#18](https://github.com/NAMEWTA/huhu/issues/18) 的并行资源扩展协调；不能保存 SSH 选择就覆盖整个 resources 对象或清空其他域授权。
- 新主机尚无 ID，创建判定使用配置管理授权，不要求一个尚不存在的已授权 hostId。创建返回稳定 ID/revision；该管理主体按所授范围可继续配置/连接，无需每建一台回桌面勾选。
- 创建不会自动给其他受限主体新增主机授权，也不会自动开放尚未启用的工具。全局开放范围、身份范围和 Task 委派取交集。
- 如果现有令牌结构不能区分配置管理范围，扩展其明确授权字段；不能仅开一个全局按钮就让所有旧令牌自动获得新增管理权。
- 接口仍校验 current policy、整条链、revision、意图键和所有权。撤权、插件停用、Vault 切换及时阻止后续动作，按现有所有权模型清理相应资源。
- 账号密码配置使用现有受保护输入和凭据补丁语义；普通 list/status/help/审计不返回明文。无需先 reveal 密码再由 Agent 拼接给另一套 SSH 客户端。
- 大范围管理权限只解决创建/修改资格，不替代明确的主机指纹决定，也不绕过宿主文件访问边界。
- 已经明确授予的正常操作不再要求逐次回 UI 确认；只有实际缺少的认证/信任信息、版本冲突等需要处理。

### 11.3 能力映射与运行结果

优先沿用已存在名称，删除冗余/旧名称时同步所有消费者，不保留兼容别名：

| 用户动作 | 当前可复用能力族 | 结果与语义 |
| --- | --- | --- |
| 主机配置/目录/路由 | ssh.hosts.*、ssh.routes.edit | ID、revision、脱敏认证状态、完整链；创建/改端点是本期补全 |
| 建连/查询/信任/认证 | ssh.resources.connection.*、ssh.resources.trust.decide、ssh.auth.keyboardInteractive.respond | attempt/connection 身份、逐跳状态与可处理 challenge |
| 非交互命令 | ssh.jobs.prepare/start/get/list/output.read/cancel | 任务身份、stdout/stderr 游标、exitCode/signal、结束原因 |
| 交互终端 | ssh.shells.open/read/write/resize/close | 真 PTY；输入/控制权绑定具体 Shell 和主体 |
| 文件/传输 | ssh.fileSessions.*、ssh.sftp.*、ssh.transfers.* | fileSession/transfer 身份、来源/目标、进度、冲突与完成结果 |
| 隧道配置与运行 | ssh.forwarding.rules.*、ssh.forwarding.runs.* | ruleId/runId、配置版本、实际监听位置/端口、启停结果 |
| 工作区/设置 | ssh.workspace.*、ssh.settings.* | 同 UI 的领域布局/配置动作与生命周期 |

MCP 工具名按现有生成规则映射，不手工维护第二份名称表。新增/调整能力同步 manifest、Zod 输入输出、handler、权限/描述、CLI 帮助、MCP schema、Agent Guide 和测试。

当前 CLI 已有 `--input-file <path>` 和 `--input-file -`（标准输入），见 [apps/cli/src/main.ts](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/apps/cli/src/main.ts)。文档使用如下命令形式；具体输入由能力 schema 生成，创建语义待本 Issue 实现：

```sh
huhu call ssh.hosts.list --input-json '{}' --json
huhu call ssh.hosts.configure --input-file - --json
```

不要在命令行参数示例中放真实密码。stdin/文件只是输入通道，服务端仍须将秘密排除在普通回显、审计和意图记录明文之外。

### 11.4 命令执行与结果未知

- 外部非交互命令使用 SSH exec channel，分离 stdout/stderr、exitCode、signal、起止时间；不能从屏幕文本猜成功。
- UI Exec 与外部作业复用有界输出和真实终态规则，保持原有主体隔离，不把 UI 特权直接传给外部 caller。
- 没收到可信退出结果就断线时返回 unknown/等价状态，不能把连接关闭当成功，也不能认定命令从未执行。
- 客户端超时/重试以原 jobId/intent 查询或重取同一操作；不要自动重放可能产生副作用的命令。
- 取消区分“请求已发出”和“已确认退出”。SSH signal 可能被远端忽略，关闭 channel 不证明整个远端进程树已经结束。
- 作业输出有限容量、UTF-8 字节游标、截断标志和跳过字节数可消费；需要完整内容时走明确文件/流通道，不无限积存在内存。

## 12. 性能与可靠性整改

### 12.1 本次必须修正的有界输出

工作台 Exec 的 `out += b / errOut += b` 在 close 前无界，且逐 Buffer 隐式转字符串会产生跨块 UTF-8 处理风险。复用现有 [ExecOutput](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/job-output.ts) 的 StringDecoder、64 KiB 环形保留和字节游标作为起点，按 UI 需要提供合理尾部展示/截断提示。保留 stdout/stderr 的区别，不能把输出无界累积移到 React store 或另一个后台数组。

这是源码证明的风险整改，不声称本次已经测得卡顿比例或速度提升。通过持续输出、单行超长、中文跨块、取消和断线场景证明容量受限与结果正确。

### 12.2 终端端到端流控

当前 [terminal-bridge](https://github.com/NAMEWTA/huhu/blob/dea3143313a83911a3339ad4e0201e86f6b96af4/plugins/ssh/src/engine/terminal-bridge.ts#L13-L67) 已有 4 MiB WebSocket 发送积压保护，超限会断开；这不等于消费端背压已经完整。结合 R12：

- 按 xterm 消费完成 ACK/高低水位将压力传回 channel，避免持续输出让前端缓冲无界增长。
- ACK 单调、绑定当前流并设上限；重复/过期 ACK 不可释放错误连接的额度。只有当前控制者的消费 ACK 决定该 terminal channel 的背压额度；控制权交接生成新 stream epoch/ACK 基线，旧控制者迟到 ACK 无效。
- 多视图下观察者各自维护有界队列/回放游标，不取所有观察者 ACK 的最小值来拖死控制者；必要时明确中断慢观察流。没有控制者或全部视图脱离时，继续按有界后台保留/丢弃策略消费并记录 gap，不能等待已消失视图的 ACK。背压只作用于对应终端 channel，不暂停同 transport 的 SFTP/隧道。
- 批量处理输出、限制 scrollback，避免每个字符更新全局 React 状态。隐藏 Pane 可降低渲染频率，但会话状态和输出保留须符合既定上限。
- 保留现有硬上限作为最后保护，同时提供可解释的“显示流中断/重新附着”状态，不能无提示消失。

### 12.3 测量与证据

先固定当前 baseline 和测试候选、机器/平台/网络与窗口规模，再对比连接分段耗时、Engine/renderer RSS、事件循环延迟、终端输入响应、传输吞吐和资源回收。

测试负载建议作为夹具规模而非承诺性能值：四节点链、多个 Pane、持续几十 MiB Exec 输出、慢渲染终端、至少 GiB 级文件、上万目录项及重复连接/关闭。根据实际测试机调整规模并记录；本次不编造 P95、百分比或“最佳性能”的已达成数字。

验收的硬条件是输出/队列有明确上限、内存不随累计已丢弃输出/已完成文件线性增长、UI 仍能取消/输入、数据正确且无监听/socket 残留。延迟和吞吐阈值在 S0 基线记录后确定并写入同一 Change。

## 13. 监控及后续规划

保留当前监控实现的公共合同及已有功能，增强分三层：

| 层次 | 规划 | 约束 |
| --- | --- | --- |
| 会话伴随指标 | 当前主机 CPU/内存/磁盘/网络、采样时间、错误与暂停 | 不阻塞登录和终端；共享已授权连接，采样失败不关闭 Shell |
| 命名监控面板 | 多主机、历史、采样周期、启动/停止 | 持久后台周期计划统一来自 Automations；自动化中心能查看、编辑、停用、删除 |
| 服务器工具 | 进程、日志、Docker 等已存在能力的体验增强 | 绑定明确主机/用户，区分读取与写操作；不扩为另一个运维平台 |

当前 MonitorPlans 已接入统一计划源，不能将所有 timer 一概判为违规。协议 keepalive、握手/取消超时和活动视图短期刷新属于运行生命周期；持久周期采样、定时命令、巡检告警和计划恢复属于业务计划，必须在自动化模块可见且可管理。没有启用监控时，不因打开 SSH 自动触发全主机扫描/采样。

## 14. 无兼容清理和数据处置

### 14.1 删除或收敛

- 移除 SSH 本机 Shell/Herdr 专属支线及相应 UI、descriptor、manifest、boot 注册和文档；保持其他模块的本机终端正常。
- 清理 `LegacyHostRecord / LegacyHostView / HostStore`、旧主机混合目录、`repairRequired` 兼容 UI、`LegacySftpHost` 等已确认运行时入口。
- 主机/路由字段若变更，所有读写、导入、工作区、转发绑定、工具示例一次切换；不建立永久双读/双写、v2 并存或兼容代理。
- 统一 UI Exec 与公开作业可共用的执行/缓冲逻辑；保留不同主体与交互策略，不以去重为名丢失授权边界。
- 删除被替代页面状态和无消费者工具；高级功能仅调入口的不能误删业务。
- 清理活动文档中将 Go SSH 候选当作现行方案的表述。历史归档和真实第三方 notices 保持可追溯。

### 14.2 数据保全

按当前用户要求与 dev-huhu-mode，直接采用新格式，不新增兼容层、迁移路径、转换器或旧版运行副本。实施前盘点真实主机/密码与文件；需要替换格式时保全仓库之外可恢复的原始资料，并明确要求重新配置受影响项，不静默清空真实密码或用户文件。失败时不覆盖原资料，不在日志输出秘密。只有开发 fixture 可以直接重置；活动代码和示例只保留新合同。

## 15. 实施顺序与交付件

下面是本 Issue 的实施切片与依赖；进入开发后由新 Change 的正式票据承载执行进度，不与旧 #7/#15 的已归档票据重复维护。

| 阶段 | 主要产出 | 前置条件 | 完成证据 |
| --- | --- | --- | --- |
| S0 基线与合同 | 当前能力/缺口矩阵、上游固定来源、路由/身份/授权合同、实际源码/原型任务、性能基线与数据处置清单 | 复读实施时 main、相关规范与 temp/sources | 不误报已实现能力；范围、配置管理授权和无 Go SSH 边界清楚 |
| S1 执行与本机边界 | 去除 SSH 专属 Herdr 本地支线，职责整理、单一路由/连接服务、有界 Exec 输出 | S0 合同 | 无 Herdr/Agent PTY 的远程冒烟；既有关键单测通过 |
| S2 密码与多跳 | 统一新建/快连、链预览/逐跳编辑、认证/信任状态、错误/取消 | S1 + 路由/凭据合同 | UI 和 Engine 四节点链；错密码/指纹变化/取消可定位且无泄漏 |
| S3 主工作台 UX | 主机导航、Tab/Pane、分栏/焦点、文件伴随面板、隧道入口、主题/窄屏、Web 可用性矩阵与 desktopOnly/UI 守卫整改 | S0 原型范围 + S2 稳定接口 | 核心交互对照；终端不因布局操作重连 |
| S4 文件与隧道 | FileSession/Transfers 工作流、客户端大文件上传会话/分块下载、四种转发、固定/动态端口、流控和独立生命周期 | S1/S2；可在接口冻结后与 S3 分工 | 真实传输及 L/R/D/CONNECT 流量与异常证据 |
| S5 外部闭环 | 现有网关最小管理范围扩展、创建/改端点、challenge、客户端文件适配、核心动作映射、CLI/MCP 文档及 Web 合同对齐 | S0 权限合同；与 S2/S4 共享领域接口 | 从空配置到四跳、Exec、SFTP、建隧道，两个独立外部客户端完成 |
| S6 整合与清理 | 删除兼容支线、全部消费者、来源台账、用户文档、安装包/平台结果和正式验收 | S1–S5 完成 | 下列 P0 验收全部有证据；明确 P1 留存，不用未验证项冒充通过 |

S5 的授权与输入合同必须在 S0 明确，不能等 UI 完成后才发现对外创建无法实现。UI 和 Engine 可按冻结接口分工，但最终必须在同一候选提交整合验证。

需要同步的主要位置：

- `plugins/ssh/src/{engine,shared,ui}`、`plugins/ssh/huhu-plugin.json`、相关 package 依赖；
- `apps/engine/src/boot.ts` 的 SSH 本机执行器接入；
- 如流控涉及共享终端：`packages/ui/src/components/TerminalView.tsx` 及其受影响消费者；
- 如配置管理授权需要扩展：现有 `packages/contracts`、`packages/kernel`、`packages/workbench/src/gateway/SshHostGrants.tsx`，严格限定到必要字段/验证与界面；
- `apps/cli` 帮助/示例、`docs/mcp.md`、上游台账、notices、开发与用户说明；
- 当前测试夹具、例子 Vault 和新 Change 的 source/spec/plan/原型/正式验证结论。

## 16. 验收矩阵

以下均为**待实现/待验证**，本次研究没有勾选任何一项。核心基准为四台独立 SSH 服务：Engine 只能到 A，A 到 B，B 到 C，C 到 D；阻断 Engine 到 B/C/D 的直连。可以先用隔离网络 namespace/容器建立可重复的 OpenSSH 拓扑，再补授权实机记录；应用内 fake-server 不能代替这一项。

### A. 技术边界与密码流程

- [ ] A01：未安装 Go、Herdr 和 huhu-agent-pty，停用 Agent CLI，仍能通过 SSH 插件完成远程终端、Exec、SFTP、所有本期隧道及 MCP/CLI 流程；无隐藏启动本机 Core。
- [ ] A02：新用户从主机页创建账号密码主机，测试、保存、连接成功；密码错误、受保护存储不可用分别可理解。Safe 未初始化/锁定/停用不影响连接。
- [ ] A03：快速连接明确选择密码；空密码不会切到 agent；本次输入不意外持久化，改用 agent 必须显式选择。
- [ ] A04：改名称/标签不覆盖密码；密码替换/保留/清空正确；普通主机列表、路由、审计、配置导出与意图记录没有明文秘密。
- [ ] A05：password、KBI 多问题/多轮、OTP、拒绝/取消均定位正确节点；外部 caller 可处理 challenge 且不会无限等待桌面。

### B. 多级跳板

- [ ] B01：四台分别使用不同账号/密码，Engine→A→B→C→D 成功；网络证据证明 B/C/D 未被 Engine 直连。
- [ ] B02：在同一 D 路由上依次/同时打开终端、Exec、SFTP、L/R/D/CONNECT 转发，没有任何功能走错直连或错误账号。
- [ ] B03：A/B/C/D 各自首次指纹、已信任指纹与变化阻断正确；B 密码错误只报告 B；单次取消释放已打开的上游资源。
- [ ] B04：拒绝自环、间接环、缺失跳板；主机表单直接显示完整链。修改共享 C 的路由先列出受影响 D/E；版本冲突不部分写入。
- [ ] B05：路由/密码修改使新连接使用新版本，旧运行实例不悄悄换目标；重连明确采用哪一版本，不自动回放命令。
- [ ] B06：连接中取消和 late-ready/late-stream/late-answer 不产生孤儿连接；任一中间跳断开后终端/传输/隧道状态一致并回收所属资源。

### C. 终端与界面

- [ ] C01：“+”、四向分栏、拖动比例/交换、焦点切换、最大化/还原和 Tab 重排作用于正确上下文，不重连其他 Pane。
- [ ] C02：vim/top、Ctrl-C、中文 IME、宽字符、UTF-8 跨块、resize、搜索与复制正常；隐藏/恢复 Pane 不造成输入串台。
- [ ] C03：活动 Pane 工具栏与独立 SFTP 的绑定分别正确；切换 Tab 不改变已排队传输或隧道目标。
- [ ] C04：关闭一个终端保留同连接仍被占用的 SFTP/传输/隧道；显式断开/停用插件则回收所属资源并展示结果。
- [ ] C05：连接中、指纹等待、认证等待、断线/失败/重试、无权限、空态和停用态均有具体反馈；主题、键盘、焦点、窄屏/高缩放无遮挡与不可达控件。
- [ ] C06：终端旁文件与传输中心的操作顺序能对照 R05/R06；高级导航不挤占密码连接首屏，已有保留功能仍可找到。

### D. SFTP

- [ ] D01：零字节、中文/空格路径、二进制大文件和递归目录上传下载完整；校验内容一致，逐级网络仍走 A/B/C/D。
- [ ] D02：覆盖/跳过/保留两者/符合条件的续传行为明确；断网、取消、磁盘不足、远端无权限不破坏原目标。
- [ ] D03：传输过程中关闭面板或换 Tab 不丢任务；暂停/恢复/重试绑定原源/目标，源文件变化时拒绝错误续传。
- [ ] D04：检测到远端编辑冲突时保留草稿并提示；预检查+rename 不冒称原子并发保护，发生保存竞争时有明确限制与恢复方式；权限和远端路径语义正确，符号链接不造成意外递归越界。
- [ ] D05：桌面本地文件、Web 上传、Engine 路径、CLI 来源可区分；不能用浏览器客户端路径冒充宿主路径。
- [ ] D06：无 SFTP 子系统显示真实能力限制；保留的 SCP/sudo 等高级路径不冒充普通 SFTP 全能力，也不阻塞默认路径。

### E. 隧道

- [ ] E01：四种模式通过多跳实际传输数据；界面/CLI 标明 Engine 或 D 的监听位置、本地实际地址/端口或远端请求地址/服务器确认端口，不把监听成功当作目标服务已探测成功。
- [ ] E02：固定端口与自动分配端口均正确，端口占用/服务端拒绝不显示运行成功；重复启动不会多建监听器。
- [ ] E03：保存不监听；修改/删除/停止回收旧资源；关闭无关 Tab 不杀隧道，主动停止不自动复活。
- [ ] E04：Remote 的请求监听与 unforwardIn、在途连接收尾可证；服务器 GatewayPorts 等限制显示具体原因。
- [ ] E05：SOCKS/CONNECT 的分包/合包、IPv4/IPv6/domain、非法方法、畸形包、握手超时、大流量背压有有效回归，不引入比现有实现更弱的上游代码。
- [ ] E06：断线恢复不重复监听、不静默更换链/出口；长期计划在自动化中心可查看/修改/停用/删除。

### F. 外部 Agent 全流程

- [ ] F01：通过现有网关明确授予配置管理范围和相应工具后，仅用 CLI 从空 SSH 配置创建 A/B/C/D、各自密码与路由，处理信任/认证，连接 D、运行 Exec、传输、创建/修改/启停/删除隧道；无需回桌面逐个授权新 ID。
- [ ] F02：一个真实 MCP SDK 客户端完成相同流程，核对 /mcp 工具发现、输入输出、相同对象与主体绑定；不以直接调用内部 TS 方法代替。
- [ ] F03：受限主体仍不能创建任意端点、变更超出范围的主机或访问另一主体作业；新配置管理授权不会自动赋给旧令牌。
- [ ] F04：撤权/关闭工具/停用插件后真实调用被拒，恢复旧 MCP 会话或猜测 jobId 不绕过；允许操作不增加无关的逐次确认。
- [ ] F05：命令断线且无退出状态为 unknown；重试不自动重跑，取消结果不虚报远端进程树已结束；stdout/stderr 游标和截断信息正确。
- [ ] F06：UI 与外部客户端修改同一主机/路由/规则发生版本冲突时均得到明确结果；两套入口没有各存一份配置或创建第二执行器。
- [ ] F07：CLI 所在机器与 Engine 文件系统不同，完成客户端大文件上传/下载、取消、重复块重试和受控续传；MCP 有界块路径可完成等价传输，源/目标校验一致，无未经授权的 Engine 任意路径访问。
- [ ] F08：获授权独立 Web 可以新建密码主机、配置链、连接、SFTP 和管理 Engine 监听的隧道；平台专属动作显示真实限制。修改 SSH 策略不丢失其他资源组。

### G. 性能、回收与清理

- [ ] G01：持续大输出及单行超长 Exec 不随总输出无限增长内存，中文跨块不损坏；前端和后台均采用有界保留。
- [ ] G02：慢速终端消费时有可验证的背压/有界降级，仍能输入 Ctrl-C/取消；慢观察者不拖死正常控制者。
- [ ] G03：大文件/大目录/并发 Pane 负载按记录的基线对照，数据一致，队列有界；输出实际 RSS/响应/吞吐结果而非主观“流畅”。
- [ ] G04：反复连接/断开、文件/隧道启停、插件停用/启用、Vault 关闭后无本次 socket/listener/channel/进程残留，不误关闭其他插件资源。
- [ ] G05：现有旧主机/旧 SFTP 运行分支、SSH 专属 Herdr 启动和失效公开入口清理完整；无兼容/迁移路径，真实资料的外部保全和必要重新配置有证据。
- [ ] G06：保留的监控/高级能力、共享 TerminalView 的其他消费者通过受影响回归；业务周期计划没有另建调度器。
- [ ] G07：来源映射、许可、能力目录、帮助与用户文档齐全；同一候选的桌面、独立 Web、CLI、MCP 结果及平台/真实服务覆盖范围分别记录。

## 17. 验证方法与资源纪律

优先扩展已有有价值的测试，不重建一套测试平台：

- 领域入口：`plugins/ssh/test/manager.test.ts`、`host-auth.engine.test.ts`、`route-edits.test.ts`、`forwarding.engine.test.ts`、`sftp.test.ts`、`public-resources.engine.test.ts`、`domain-exposure.engine.test.ts`、`terminal-runtime.test.ts`。
- UI/真实入口：`tests/e2e/ssh/host-records.spec.ts`、`trust.spec.ts`、`forwarding.spec.ts`、`entry-parity.spec.ts`、`lifecycle.spec.ts`、`owned.spec.ts`、`remaining.spec.ts`。
- 拟新增/扩展：隔离 OpenSSH 四节点网络夹具、外部密码创建/隧道配置旅程、有界 Exec 和慢消费者回归。新文件实际路径在 S0 选定，不把拟新增路径写成已经存在。
- 升级 ssh2 或改证书路径时回归 `host-certificate.test.ts` 与 `identity-certificate.test.ts`；已有 Ed25519 前导零问题见当前 SSH 知识记录。
- 开发阶段每次只跑一个受影响测试文件，例如 `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts`；E2E 由 Lead 按具体 spec 串行运行。
- 只有最终同一候选做要求的整合验收。遵守 AGENTS 的资源限制：单机最多 3 个 worktree / 3 个 Agent CLI 会话，一次仅一项重负载验证，先核对内存/磁盘，结束回收。
- 当前根 typecheck 脚本已使用 `--workspace-concurrency=1`；仍核对执行时脚本，禁止并行叠加构建、E2E、安装和全仓检查。
- Linux、Windows、macOS 的包内 SSH 核心、宿主凭据与文件路径差异分别登记；自动化环境/实机/真实远端分别标明。某平台没有执行，不得借旧报告或别的平台成绩记为通过。
- 正式报告给出功能 ID → 来源/本地实现 → 测试入口 → 候选提交 → 平台/结果/未覆盖项。原始运行过程材料按项目 temp 规则，规格、讨论、原型与验收结论随 Change 持久化。

## 18. 风险、非目标与完成定义

已识别的实际风险与处理：

1. **路由共享影响**：保留单父图并展示影响范围，版本核验/原子修改，避免编辑一条链意外改变多台目标。
2. **认证与凭据后端**：密码主路径对系统受保护存储、KBI 和每跳信任进行真实验证；提供明确临时模式和错误，不强依赖 Safe。
3. **UI 重构影响共用终端**：复用已有布局/终端并补受影响回归；不把只看截图当协议正确。
4. **外部创建授权缺口**：在既有网关做最小扩展，明确一次授权后的完整管理能力；不以新建 hostId 不在旧列表中为由形成永久死锁。
5. **服务端差异**：SFTP 原子替换/并发、远端转发和 signal 具有实现差异，按实际能力报告；不承诺所有 SSH 服务器具备相同扩展。
6. **性能证据缺失**：先测基线再制定可复核阈值；本次只确认源码风险，未声称实测收益。
7. **无兼容清理**：删除旧运行支线与数据保全分开完成，避免清理代码时误删用户真实资料或其他模块 native 能力。

不另行移植 Termix/Motty 的整套用户系统、数据库、AI 平台、遥测、WireGuard 网关或更新机制；不把服务器监控扩展变成本期阻塞条件。

**完成定义：** P0 行为全部可由真实 UI、独立 Web、CLI 与 MCP 对应入口验证；TypeScript SSH 核心无需 Go/Herdr；密码与四节点多跳、SFTP、四种隧道形成完整闭环；无旧新双栈、无失效菜单、无绕过现有网关的外部服务；代码、来源、文档与当前验收记录一致。尚未验证的平台或真实服务必须如实列出，不自动关闭为“已全面通过”。

