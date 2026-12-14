# #21 / 04 Homecli 公开终端会话归属

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task11.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task11.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report11.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md`，由 Lead 更新
- 执行结果 — `done`，Homecli 插件实现和定向验证已完成

## 成果与运行指针

改动在主检出 `/home/wta/projects/huhu`，验证时 HEAD 为 `6d197a8f`，Homecli 的改动留在工作树供 Lead 验收。沿用 `8dbebdf9e09c35617f36b5351f7f8dcdb9916027` 的 Kernel 公开工作台接口及 `6d29cf13` 的 Web 会话查询。 [04 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)

- `SessionsService` 只把首次写入新会话记录且随后核实启动结果的通知交给实际创建者。普通启动、工作区启动以及受既有历史审批和代次检查的历史启动使用这个通知。已存在的启动记录、并发复用、列表、`sessions.recover` 和原始 Core 地址均无法取得归属。桌面专用受保护启动、模板和目标工作区继续使用既有能力限制。 [创建判定](../../../../../../plugins/homecli/src/engine/sessions.ts#L769) · [能力入口](../../../../../../plugins/homecli/src/engine/index.ts#L490) · [历史入口](../../../../../../plugins/homecli/src/engine/index.ts#L1028)
- `publicTerminalAccess:homecli` 使用当前 Vault 的 Web caller、Key subject 和完全相同的会话 `AbortSignal`，并核对运行中 Homecli session 的 Core 地址及进程代次。桥接时进一步用 Core 握手、`terminal.get` 及 attach 回包核对进程身份。注销清除该会话的公开归属，取消在途附着并释放终端控制，保留 Core 进程。公开与私有桥共用终端输入控制，私有 `terminalBridge:homecli` 仍可按三参数调用。归属存在于内存中，插件停用或公开监听代次关闭后须以活跃会话重新建立归属。 [归属实现](../../../../../../plugins/homecli/src/engine/public-terminal-access.ts#L17) · [共享桥](../../../../../../plugins/homecli/src/engine/terminal-bridge.ts#L133) · [Core 身份复核](../../../../../../plugins/homecli/src/engine/sessions.ts#L1441)
- 本机回归使用真实 `Vault`、Homecli 插件注册、Dispatcher、Web Key 登录和注销、公开能力 HTTP、公开 WS 与私有回环 WS。复用 `startHcMachineCore` 在本机通过 Herdr 帧协议模拟 `terminal.run`、布局文档、终端与附着。没有启动真实 herdr-core 可执行文件或实际 PTY，Core 进程存活、输出和输入以夹具状态及协议字节为证。确认同 Key 两次登录只有创建者可附着，列表、复用及 recover 未授予另一会话权限，原始 Core ID 及被替换的进程遭拒，注销后私有桌面收到原终端输出并可写入输入。 [用例](../../../../../../plugins/homecli/test/public-terminal-ownership.test.ts#L189) · [Core 夹具](../../../../../../plugins/homecli/test/fixtures/hc-machine-core.ts#L52)

每次用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 运行一份，三份均退出 0，共 27 项通过。

| 测试文件 | 通过 | 日志 |
| --- | ---: | --- |
| `plugins/homecli/test/public-terminal-ownership.test.ts` | 2 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_homecli_test_public-terminal-ownership.test.ts.1796480101705361121.log) |
| `plugins/homecli/test/terminal-bridge.test.ts` | 6 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_homecli_test_terminal-bridge.test.ts.1796480119535644513.log) |
| `plugins/homecli/test/launch-reconcile.test.ts` | 19 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_homecli_test_launch-reconcile.test.ts.1796480129478470073.log) |

## 阻碍与接续

插件侧无阻碍。Lead 在 `homecli.apply` 的现有 options 中传入 `webSessionPrincipal: (caller, subject) => activeGeneration?.principal(caller, subject) ?? null`，公开 WS 使用 `getService<PublicTerminalAccess>("publicTerminalAccess:homecli")` 提供 Homecli 的 `ownerOf` 和 `bridge`。公开代次结束时关闭相应 WebSessionGeneration。当前没有注入查询的装配会拒绝公开附着。生产 Boot 接线及进程外验收按原票进行。 [注入参数](../../../../../../plugins/homecli/src/engine/index.ts#L99) · [服务注册](../../../../../../plugins/homecli/src/engine/index.ts#L1136) · [验证用装配](../../../../../../plugins/homecli/test/public-terminal-ownership.test.ts#L91)

### 未运行的验证

未运行真实 herdr-core 或真实 PTY、生产 Boot 整合、类型检查、Lint、构建、全量单测或 E2E。未添加 E2E spec。历史启动的首次创建共用已验证判据，独立的真实历史恢复路径留待 Lead 按原票验收。

## Lead 验收

Homecli 实际业务记录与公开终端归属已合入 `afc5e122`。Lead 于 `29433cdb` 修正 fixture 读取代次的静态类型，Homecli、Kernel、Engine 包类型检查和独立 Linux 检出的公开终端两项用例通过。真实 Core 与产物接线另列在业务验收报告。
