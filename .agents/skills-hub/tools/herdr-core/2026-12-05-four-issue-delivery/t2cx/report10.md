# #21 / 04 公开工作台能力与 WebSocket 入口

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task10.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task10.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report10.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md`，由 Lead 更新
- 执行结果 — `done`，本次授权的公开适配器与独立回归已完成

## 成果与运行指针

主检出 `/home/wta/projects/huhu`，沿用 `20bef4a254c8857fe856b4a1fddae156aba695ae` 的 WebSession HTTP、`eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c` 的来源判断及 `29a6a8502f373479f039bbea2b05e2d8521805f7` 的 Key 存储。只运行受控回环通信和合成资料。 [04 原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)

- `createPublicCapabilityHttpHandler({ dispatcher, tokens, webSessions })` 直接挂到公开 Router 的 `handlers.capabilities`，接收已核对的 ingress。使用现有 `registerCapabilityHttp` 处理 call、目录和回执查询。会话 cookie 传实际 `web:<sessionId>`、Key ID 及撤销信号。Bearer 只接收 TokenTable 中的 `http` Tool principal，混用 cookie 与 Authorization 返回 400。CLI 的 HTTP 和 HTTPS 回归均改走此入口，已有 Tool 持久回执保持可查。原 `public-host-http.test.ts` 的迁入位置已告知 Lead，文件仍由 t2cy 持有。 [HTTP 适配器](../../../../../../packages/kernel/src/server/public-workbench.ts#L19) · [CLI 调用点](../../../../../../apps/cli/test/public-engine.test.ts#L163) · [原 Kernel 夹具](../../../../../../packages/kernel/test/public-host-http.test.ts)
- `attachPublicWorkbenchStreams(server, { generation, hostStatus, webSessions, events, knowledgeAccess, terminal })` 每个公开绑定代次调用一次，与该代的 session store 一起关闭。用实际 Host 和 Origin 判定及 Web cookie 准入。事件按会话信号分配 journal，实时与重放均用认证的 caller、Key subject、signal 核对当前知识权限；重放投影失效时请求重新同步。当前 `boot.ts` 已有的 `KnowledgeAccessGate` 可直接传入。缺少该输入时拒绝事件 upgrade。旧私有监听继续使用桌面认证和原桥接方式。 [公开 WS 入口](../../../../../../packages/kernel/src/server/public-workbench.ts#L57) · [共享事件实现](../../../../../../packages/kernel/src/server/ws-workbench.ts#L56) · [实际知识权限对象](../../../../../../apps/engine/src/boot.ts#L350)
- 公开终端要求 `terminal.ownerOf(terminalId, viewer)` 提供当前资源的所有者，caller 和 subject 必须与认证会话同时匹配。upgrade 前和实际桥接前都会检查，桥还收到当前会话信号。回环用例使用合成终端所有者和合成字节，验证同 Key 的另一会话、subject 不匹配及缺失资源均不能进入桥，所属会话正常附着。注销清退自身事件、终端和在途请求，撤销 Key 清退其会话而保留另一 Key 的连接，公开代次关闭保留私有事件流。 [终端授权接口](../../../../../../packages/kernel/src/server/public-workbench.ts#L42) · [生命周期与权限用例](../../../../../../packages/kernel/test/public-workbench.test.ts#L331)

五个文件分别经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行运行，最终均退出 0，共 141 项通过。

| 测试文件 | 通过 | 日志 |
| --- | ---: | --- |
| `packages/kernel/test/public-workbench.test.ts` | 4 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-workbench.test.ts.1796479373513167537.log) |
| `apps/cli/test/public-engine.test.ts` | 6 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_cli_test_public-engine.test.ts.1796479292257612717.log) |
| `packages/kernel/test/server.test.ts` | 21 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_server.test.ts.1796479319837442269.log) |
| `packages/kernel/test/public-host-http.test.ts` | 9 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-http.test.ts.1796479324168125969.log) |
| `packages/kernel/test/kernel-exposure.test.ts` | 101 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796479329327551822.log) |

## 阻碍与接续

真实终端所有者仍需各业务入口交接。SSH 的 `ssh.shells.open` 工作台分支只向 `openWorkbenchShell` 传主机、尺寸和信号，`ShellRec` 与 `attachShell` 缺少 Web caller/subject。Homecli 的 `SessionRecord` 与 `createTerminalBridge` 也没有此所有者字段。旧 `boot.ts` 只按终端 ID 前缀选择桥，无法充当所有者证明。合入真实所有者前，公开代次省略 `terminal`，或令缺少证明的 `ownerOf` 返回空。完整邀请切换、boot 注入及根导出由 Lead 按现有依赖和 P1 交接。适配器已传真实 Key subject，Web 跨登录的稳定回执归属仍由共享 Dispatcher 接续，当前 `operationOwner` 仍包含运行时 caller。 [SSH 开启入口](../../../../../../plugins/ssh/src/engine/index.ts#L1194) · [SSH 记录](../../../../../../plugins/ssh/src/engine/manager.ts#L150) · [SSH 查看入口](../../../../../../plugins/ssh/src/engine/manager.ts#L1321) · [Homecli 记录](../../../../../../plugins/homecli/src/engine/sessions.ts#L24) · [Homecli 桥](../../../../../../plugins/homecli/src/engine/terminal-bridge.ts#L132) · [旧 Engine 桥](../../../../../../apps/engine/src/boot.ts#L749) · [Dispatcher 归属](../../../../../../packages/kernel/src/dispatcher.ts#L178)

### 未运行的验证

未运行类型检查、Lint、构建、全量单测或 E2E。本分项未添加 E2E spec。真实 SSH/Homecli 公开终端、boot 整合及完整公开 Host 组合旅程仍按原票交由 Lead 验收。

## Lead 验收

适配器、WS 与 CLI 回归已合入 `8dbebdf9e09c35617f36b5351f7f8dcdb9916027`。两个 Kernel 夹具改为直接调用生产适配器。SSH 与 Homecli 的实际终端所有者缺口交两个插件写者补齐，Engine 启动等待原顺序。
