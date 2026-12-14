# 02 连接已装 HC 并添加真实远程机器验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/02-remote-transport.md)

## 实施记录

**实施完成，待 Lead 验收。** 实现提交 `7d02637b7574898c4cc6dc0213e00a3d7f49d00b`、`770dabf5b039b61b5659b5362c82dc3b3291b151`。

- 工作台的「HC 机器」入口经 Engine 使用本机 Unix socket 或 Windows named pipe。只读状态和载入目录不调用 `hc connect` 或 `server start`，用户显式打开工作台或启动终端时才准备受管 Core。桌面打包入口通过 Engine 环境接收 `HUHU_HOMECLI_HC_BIN` 官方可执行文件。设置 `HUHU_HOMECLI_CORE_ENDPOINT` 与可选的 `HUHU_HOMECLI_CORE_SESSION` 选择借用实例。关闭工作台、停用模块和释放连接各自清理本地流，不停止借用实例。邀请 Web 可查看 Engine 主机和只读状态，机器管理与维护终端由桌面主体操作。官方安装、维护归属及退出随包分发由 03 负责，真实工作区目录与布局绑定由 04 接续。
- 复用 `HerdrClient` 的 plain JSON-RPC、9 字节帧、终端 bridge 和订阅。校验握手 Core 身份、代次、方法及特性，只有明确接受 framed 后才切换。保留普通行及通道 0 有效 UTF-8 检查，终端流按原字节传输。有界缓存首屏，消费后发送 CREDIT。无筛选事件流遇到序号缺口或 `missed` 时重取快照，忽略重复序号与旧连接回调，等快照处理后才交付后续事件。 [冻结协议](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/README.md) · [OpenRPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json)
- Shell 发往所选 machine 的稳定 Core ID，提交前记录意图标识，启动后保留 Core ID、完整地址、创建时间和 PID。断线不重放输入和启动。重挂时先核对机器在线且 Core、标记和进程相符，再验证附着回执。已授权重命名后按同一稳定 ID 重解析地址，旧 ID 的终端不会交给同名新机器。对上游会暂时保留 viewer 的掉线通知，终端桥保留已有输出并释放已断线的附着，用户重新核对原对象后恢复。传输不引用 SSH 插件或 `ssh.*` 能力。 [HC 中继](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/remote.rs) · [HC viewer 重挂](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/remote/viewers.rs)

### 机器动作和 argv

| 入口 | 传输及可见结果 |
| --- | --- |
| 从 `~/.ssh/config` 选 Host，或输入 `user@host`、端口、`ssh://` | 在 Engine 宿主读取用户 OpenSSH Host 与 Include 的具体别名，按 `machine.add {target, name?, session?, temporary}` 原样传递目标。缺 OpenSSH 时提示宿主依赖，仍可使用自定义命令。 |
| 自定义传输 | `machine.add {via, name, session?, temporary}`。需要打开官方终端时，通过 `terminal.run.argv` 传入绝对路径的 HC、`machine add`、`--name`、可选 `--session` 和 `--temp`，以及两个相邻参数 `--via` 和完整命令字符串。 |
| 需人工确认的添加和恢复 | 官方 `hc machine add` 或 `hc machine login -- <machine>` 运行于本机可见终端；用户在终端里办理提示，终端结束后自动刷新。Windows SSH 提示走密钥或 ssh-agent。 |
| 协议重连与更新 | 重连调用 `machine.connect` 并显示 Core 结果，更新先显示影响，再用可见终端运行 `hc machine update -- <machine>`。终端更新过程中由 HC 管理远端进程。重命名和移除分别调用 `machine.rename`、`machine.rm`，移除保留远端终端。 |
| Linux / macOS 的 `--via` | Huhu 不拼 shell 行，单个命令参数由 HC 上游交给宿主 sh；远端行作为末尾参数传入。Linux 两个隔离 Core 实测了带空格、中文及引号的路径和参数。 |
| Windows 的 `--via` | Huhu 仍传单个命令参数。HC 用 CommandLineToArgvW 拆出程序和参数，附加远端行，随后直接启动程序。Windows/macOS 运行和包内验证由用户自测。 |

复刻官方动作与别名枚举，界面使用 Huhu 的 Dialog、Button 和 TerminalView。[herdr-app 添加机器](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/machine-add/main.js) · [官方机器动作](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/cli/machine.rs) · [Windows 参数](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/platform/windows_exec.rs)

### Lead 验收入口

[`tests/e2e/agents/homecli-machines.spec.ts`](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts) 提供两项待 Lead 执行的 Electron 操作。默认使用开发入口，可设置 `HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT` 使用 Linux x64 候选制品：

- 「homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端」
- 「homecli 区分机器协议重连和可见的官方登录终端」

真实 SSH 主机/密钥、物理远程 HC machine、Windows/macOS 与发布打包 **未验证（用户自测）**。Linux 桌面 E2E 本次由 Lead 执行。

### 已运行验证

Linux x64，所有命令使用共享锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock`，Node 24.22.1。运行证据按本票保存。

| 验证命令（共享锁后的参数） | 结果 |
| --- | --- |
| `volta run --node 24.22.1 pnpm exec vitest run packages/herdr-client/test/frames.test.ts` | 15 项通过，含逐字节分包、同块握手与首帧、UTF-8、拒绝 framed、订阅缺口及旧连接事件。 |
| `HUHU_TEST_HOMECLI_HC=$(command -v hc)` 后执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/hc-machines.test.ts` | 6 项通过。假 Core 覆盖三类添加、OpenSSH Include、可见维护命令与协议重连、三台目标非文本字节往返、缺 SSH、原地址/PID 核对。真实 HC 0.1.22 在两个隔离本机 Core 间运行官方可见 `machine add --via`，转发脚本采集参数原文，通过借用连接两次附着同一目标和进程。两个 Core 最后均回收。 |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/terminal-bridge.test.ts` | 2 项通过，覆盖单控制者、观察者和跨帧中继断流后的输入失效。 |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/waiting-inflight.test.ts`、`plugins/agent-cli/test/waiting.test.ts`、`packages/herdr-client/test/herdr-core.test.ts`，逐文件执行 | 分别 1、4、3 项通过。 |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/tool-exposure.test.ts` | 12 项通过，覆盖既有 Agent HTTP/MCP/CLI 目录和授权行为。 |
| 分别以 `HUHU_HERDR_BIN` 指向宿主 0.1.22 与现仓 0.1.19 二进制，执行 `volta run --node 24.22.1 pnpm exec vitest run packages/herdr-client/test/attach.live.test.ts -t '输入回显、resize、程序退出时收到 CLOSE'` | 两个版本各 1 项通过。洪流压力用例在本票验证范围外。 |
| `volta run --node 24.22.1 pnpm --filter <包名> run typecheck`，按 `@huhu/herdr-client`、`@huhu/plugin-agent-cli`、`@huhu/engine` 依次执行 | 三包均退出 0。 |

合计 45 项定向或本机真实 HC 验证通过。静态复核 homecli 和 herdr-client 生产代码中无 SSH 插件导入和 `ssh.*` 调用。原始日志位于 [02-remote-transport](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/02-remote-transport/)。

### 独立审查补充

实施提交 `9766177a5a2dab558253644653ca2cef7f2fcd2f`。固定 HC 的 `machine.add` 在需要密码、验证码等交互时返回 `needs_login`。首次指纹待确认时，SSH 会给出带主机密钥校验特征的 `unreachable`。两类响应均显示「在终端中继续」，经同一请求标识引导用户进入可见的官方 `hc machine add`。普通 SSH 连接超时仍呈现失败。 [冻结 Core 的 SSH 错误分类](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/machines.rs)

Linux 持锁运行 `HUHU_TEST_HOMECLI_HC=$(command -v hc) volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/hc-machines.test.ts`，6 项通过。夹具覆盖两类交互响应、出错后可见终端的官方命令参数及普通超时，也复跑了真实 HC 0.1.22 两套隔离本机 Core 间的 `--via` 转发和附着。候选的 `@huhu/plugin-agent-cli`、`@huhu/engine` 包级类型检查均退出 0。

新用例「homecli 添加机器遇到需要登录或首次指纹时可在可见终端继续」待 Lead 执行。真实 SSH/密钥、物理远程机器及 Windows/macOS **未验证（用户自测）**。 [E2E spec](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts) · [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/05-native-history/)

## Lead 验收

**通过**（2026-11-30，Lead t23z）在整合检出 main@261f75b9 运行 `tests/e2e/agents/homecli-machines.spec.ts` 两例通过（e2e-2-16）；本机两套隔离 HC Core 与真实 HC 0.1.22 附着单测已由实施者运行。物理远程 HC machine 与真实 SSH 为未验证（用户自测）。
