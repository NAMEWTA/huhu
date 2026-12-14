# #21 04 SSH 工作台终端的会话归属回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task09.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report09.md`
- 原票 — [04-public-host-routing](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)
- 执行结果 — `done`。公开 WS 上游 `8dbebdf9e09c35617f36b5351f7f8dcdb9916027`，SSH 下载注册 `5c49f2b9`，本票验证时主检出基线 `32fed4b9f191849746508706aff3bb91c481fa83`，本票改动由 Lead 提交。

## 实现

- 正常 `ssh.shells.open` 直接使用已认证 Web caller 和 Key subject，从活动代次查回真实 principal。普通 Shell 成功开启后将该 principal 绑定到当前 Shell 记录。拨号或开壳期间发生取消时清退随后打开的 Shell。已有 Shell 的公开归属在其结束或原 Web principal 撤销时失效，已经建立的 SSH Shell 保有原生命周期。[工作台开壳入口](../../../../../../plugins/ssh/src/engine/index.ts) · [SSH Shell 记录](../../../../../../plugins/ssh/src/engine/manager.ts)
- SSH 作用域提供 `SSH_PUBLIC_TERMINAL_ACCESS`（服务名 `publicTerminalAccess:ssh`，类型 `PublicTerminalAccess`）。`ownerOf` 基于当前活着的普通 Shell 与原连接核对 caller、subject 和 signal，再复核工作台现有活动 principal。`bridge` 入桥前复检同一归属。桌面、快速连接和工具创建的 Shell 不产生公开 Web 归属。公开和私有入口共用同一终端桥控制状态，既有 `terminalBridge:ssh` 继续服务私有桌面，公开桥仅接入现有 Web 会话的附着能力。[终端桥](../../../../../../plugins/ssh/src/engine/terminal-bridge.ts)
- 修正 Lead 发现的 TS2352。回归夹具使用 `EVENT_PAYLOADS["ssh.hostKeyPrompt"]` 校验真实事件，并从匹配的当前连接快照取 `promptId` 供独立连接确认。已通知 Lead 重跑 SSH 包类型检查。[类型修正交接](ssh-types.md) · [夹具](../../../../../../plugins/ssh/test/browser-transfer.test.ts)

## 定向验证

通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行运行，50 项通过。

| 文件 | 通过 | 证据 |
| --- | ---: | --- |
| `plugins/ssh/test/browser-transfer.test.ts` | 8 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_browser-transfer.test.ts.1796480088023312922.log) |
| `plugins/ssh/test/manager.test.ts` | 37 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_manager.test.ts.1796480026478600986.log) |
| `plugins/ssh/test/terminal-runtime.test.ts` | 5 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_terminal-runtime.test.ts.1796480070547641109.log) |

真实 Dispatcher 开壳，经公开 WS 在受控回环 SSH 上收发。复验同一会话重连、同 Key 另一会话和错 subject／signal 的拒绝、会话注销按作用域清退、普通 Shell 保留、Shell 关闭后证明失效、独立连接开壳与注销竞态、同 Key 新会话开启新 Shell，以及桌面、工具、快速 Shell 的公开拒绝和私有桌面桥的真实输入返回。既有下载签发也用共享 principal 查找路径复测。[SSH 端口回归](../../../../../../plugins/ssh/test/browser-transfer.test.ts)

## Boot 装配与未运行项

- SSH `apply` 第五参的 `SshOptions.webPrincipal(caller, subject)` 解析当前公开绑定代次的 `WebSessionGeneration.principal(caller, subject)`；该查找同时供终端和下载使用。`browserDownload` 保留 `issue(download)`。SSH 启用后，通过 `getService<PublicTerminalAccess>(ssh.SSH_PUBLIC_TERMINAL_ACCESS)` 取得服务。交公开 `attachPublicWorkbenchStreams` 的 `terminal` 时，按终端类别在每次 `ownerOf`／`bridge` 调用读取当前 SSH 提供者，适配插件停用或重新启用。传入原样的 viewer，不构造另一个信号。既有私有 `terminalBridge:ssh` 维持原装配。
- 未运行包类型检查、全量单测、构建或 E2E。生产 boot 注入以及统一公开 Host 的浏览器终端验收由 Lead 完成。

## Lead 验收

普通 SSH Shell 归属与插件公开桥已在 `77066d22` 提交。Lead 修正测试从已激活插件读取 manager 的类型声明，`bea49522` 的 SSH 包类型检查通过。交接给生产 boot 时应传同代的 webPrincipal，并从当前 SSH 作用域取得 publicTerminalAccess:ssh。
