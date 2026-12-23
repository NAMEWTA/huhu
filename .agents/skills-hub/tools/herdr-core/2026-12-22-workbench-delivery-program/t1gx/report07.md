# t1gx · task07 · A13 真实终端跨四槽

在 Windows 原机 `wt-slot-2` 的 `feat/a13-ws-subscribe-first-and-keepalive` 提交 `c698df8ca646542d6def1300505802f6c1b8316b`，父提交 `eed244da0a2af09efc97d5152aa196acbee66446`。仅新增 `tests/e2e/workflows/keepalive-terminals.spec.ts`。已核对暂存清单，`git diff --check` 与 `git diff --cached --check` 均通过，提交后工作区干净。产品与已有测试未改，未合并或推送。

## 新增场景

**A13 桌面四个非终端槽满员后打开第五页，HomeCLI 与 SSH 原连接仍可交互**

- 在同一临时资料库中通过 HomeCLI 新建本机 Shell，SSH 用 `ssh.hosts.configure` 配置 `127.0.0.1` 动态端口，凭据列表为空。通过界面连接、比对 `startFakeSsh` 指纹、仅本次信任，输入本轮随机口令。使用真实终端组件和 Engine 能力。嵌套 `finally` 先调用桌面清理函数关闭应用、回收独立 Core 与临时资料库，再关闭回环服务。桌面启动或清理抛错仍会调用服务关闭。
- 依次点击任务、知识库、插件中心和工作台，检查顶层非终端槽精确包含这四页。第五页打开设置并进入日期时间，检查时区控件可见、任务页已被淘汰且仍为四槽。回到两端后再次检查槽位集合。
- 两条连接建立后、四槽满员时、第五页操作后和返回两端后，核对原 xterm 节点、终端 open、会话 ID 和运行状态。用 `homecli.sessions.list` 对照终端地址，用 `ssh.shells.list`、`ssh.connections.status` 对照 Shell 与连接 ID。记录两个终端 WebSocket 的建立和关闭事件，要求仅各建立一次，SSH 服务端只接收一条连接且未关闭。回到原分栏后检查活动状态，复读 Shell 进程号，SSH 从首次 `ECHO:A` 到新输入的 `ECHO:Z`。

## 查重和复用

`workflows/keepalive-lru-settle.spec.ts` 的真实桌面场景只含非终端页，四个受保护槽结算使用 AppShell 夹具。`shell.spec.ts` 的 ACC-AG-04 和 `workflows/p7-sessions.spec.ts` 的 U10 分别覆盖单次模块往返。未找到同时保持两条真实会话并完成四槽到第五页路径的用例。

沿用上述文件的导航、槽位、进程与连接观察方法，复用 `helpers/launch.ts`、`helpers/homecli-tools.ts`、`knowledge/session-slow-bridge.ts`、`ssh/workbench.ts`。终端节点、输入及能力回读参考 `agents/homecli-terminal-canvas.spec.ts`、`ssh/lifecycle.spec.ts`，WebSocket 观察参考 `ssh/remaining.spec.ts`。界面行为已按 Modern Web Guidance 核对。

## 未验边界与 Lead 运行清单

按单只写 spec，未启动桌面、Shell、SSH 服务，未运行任何项目验证、截图或构建。连接连续性、交互与清理结果均待实跑。本例覆盖普通四槽满员后的 LRU 淘汰，四草稿保护结算仍由原夹具覆盖，不据此声称已在真实桌面验证四草稿结算。

请 Lead 在具备桌面产物与 HomeCLI Core 的 Windows 隔离桌面，按全机资源门槛和单验证名额运行 `pnpm e2e tests/e2e/workflows/keepalive-terminals.spec.ts --workers=1`。
