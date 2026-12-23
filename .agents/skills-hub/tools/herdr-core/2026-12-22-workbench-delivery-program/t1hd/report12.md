# A13 桌面补验独立复核 · t1hd · task12

**两份测试改动均可接收，未发现实质阻断。终端场景待跑，不能据此关闭 A13。**

| 范围 | 规格裁定 | 规范裁定 | 执行证据 |
| --- | --- | --- | --- |
| ACC-WB-06 及同例停用任务插件 | APPROVE。补齐常驻提醒的关闭入口，保留原操作、落盘和重启回读。 | APPROVE。只处理指定提醒，无强点、延时、跳过或弱化断言。 | Lead 的 Windows 隔离桌面定向复验 1/1 通过。 |
| HomeCLI 与 SSH 跨四槽、第五页 | APPROVE（测试设计）。覆盖普通四槽 LRU 与两个原终端的连续性和可交互性。 | APPROVE。复用临时库、桌面宿主、真实 Core 和回环夹具，有异常清理路径。 | 未运行，连接、交互与回收均待实证。 |

依据 A13 原票第二项、`../t1gx/task06.md`、`task07.md`。在 Windows 核对主检出身份、topic、manifest 与仓库规则，按 dev-review、zh-modern-web-guidance 的 search/retrieve 复核切页、隐藏内容与键盘焦点。固定 `wt-slot-2` 的 `0e0c38558..c698df8ca646542d6def1300505802f6c1b8316b`，其中 `eed244da0` 增加 11 行，`c698df8ca` 新增 164 行，仅这两份测试。以下行号按终点提交。

## 首页长流程

- 首败见主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/a13-r5-dashboard/out.log`。9 例中 8 过 1 败。原第 2746 行“添加”可用，info 浮层拦截指针 30 秒。旧日志未展示标题。经 `focus-plan.ts:120`、`reminder-deliveries.ts:533`、`boot.ts:264` 和 `ReminderToasts.tsx:21–34` 核对，到点先保存通知再发布事件，带 occurrence 的提醒常驻，“知道了”关闭浮层。
- `tests/e2e/shell.spec.ts:2703–2736` 用真实能力设置近时到点，先验完成次数、25:00 与开始按钮。只在含精确标题“专注完成”的 info 内点击“知道了”，等该浮层移除，再经铃铛确认通知仍在，Escape 收起面板。相邻目录 `a13-r6-acc/out.log` 记录 1 worker，场景 21.4 秒，整批 23.1 秒，1 过 0 败。只计这次定向复验。
- 第 2738–2772 行核暂停后 `focus.json` 的 running 为 false，添加习惯卡并保存，正常点击添加“喝水”并勾选。关闭应用后用同库重启，回读唯一习惯、勾选态与专注次数。随后隐藏专注卡，核对预览、保存反馈和 `widgets.json` 的 default-focus.hidden。原注释“重启后仍隐藏”超出断言范围，重启发生在隐藏之前。
- 第 2774–2789 行先确认 card-open 和插件实际渲染的 card-tasks 可见，再从插件中心切换 tasks 的“在此资料库启用”。回工作台核对 card-open、card-today、card-tasks 均消失且 card-open-status 显示“已停用”。证据覆盖界面停用反映，不外推到重启后插件选择、后台进程或工具授权。沿用原 finally 关闭应用并清临时库。

## 活跃终端跨页

- `tests/e2e/workflows/keepalive-terminals.spec.ts:45–114` 在同一临时库预置插件选择，从 HomeCLI 新建 Shell。仅用桌面能力配置 127.0.0.1 动态端口主机，凭据列表为空。实际从 SSH 目录连接，核指纹、仅本次信任、提交随机口令。`fake-server.ts:91–104,233–251,322–339` 接受真实 SSH 连接和交互 Shell，按收到的数据回显。未替换终端组件或能力。
- 第 9–14、134–156 行点击侧栏并等顶层活动页。先断言非终端恰为 tasks、notes、plugins、home，含当前 home。进入第五页 settings 操作日期时间并见时区控件，核对仅 tasks 被淘汰。返回两端后再核四页集合。此处是切页后检查，四槽全受草稿保护时的确认、拒绝还焦及保存结算仍属原 `keepalive-lru-settle.spec.ts` 夹具。
- 第 21–42、77–85、95–156 行在双端建连、满槽、第五页操作后和返回后四次比较原 xterm 节点、open 状态、会话 ID、本机终端地址与 SSH 连接 ID。通过 `homecli.sessions.list`、`ssh.shells.list`、`ssh.connections.status` 核对原 ID 和 running、connected。按 `TerminalView.tsx:420` 的会话路径监听 WebSocket，仅容许两次原始建立，任一关闭或再连都会改变事件序列。服务端另核仅接入一次且未关闭，可排除仅凭同 ID 重挂通过。
- 返回时核本机活动分栏和 SSH 聚焦分栏，聚焦 xterm 输入框后重读 PID，并验证远端从 ECHO:A 到新输入 ECHO:Z。非阻断细节是第 150 行 PID 用子串匹配，若新 PID 以旧数字开头，该项单独可能误判。可给数字加结束边界。另有节点、地址、会话与连接检查共同约束。
- 第 157–163 行嵌套 finally，桌面启动失败或关闭抛错仍调用服务关闭。`helpers/launch.ts:21–27,43–56,103–155` 处理应用、库作用域 Core 与临时库，Linux 按库清进程，其他平台按端点停 Core。Windows 删除重试后仍可能留目录，停 Core 抛错也可能中断删库。通过断言不能代替退出后现场核查。

**待验** 由 Lead 在具备桌面产物与 HomeCLI Core 的 Windows 隔离桌面，满足资源与单验证名额要求后，运行 `pnpm e2e tests/e2e/workflows/keepalive-terminals.spec.ts --workers=1`，核对“A13 桌面四个非终端槽满员后打开第五页，HomeCLI 与 SSH 原连接仍可交互”及退出后的 Electron、Shell、Core、监听端口和临时库。Windows 分支依赖 PowerShell 提示符与 `$PID`，其他平台假定 Shell 支持 `$$`。未取得 Linux、macOS 或 Web 实跑证据。

本轮仅静态审查与读取已有记录，未派发、启动验证或服务，无本轮失败、跳过或在跑项。只写本回执。
