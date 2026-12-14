# P04 按机器发现 Space，点击直达原终端

让用户从 Spaces 或 Agents 找到运行中的本机/远端会话，在主工作区输入，并可将派生目录显式保存为常用 Space。

- **规格范围**　§6 R5、R6，图 5、6，D06、D10、D11、D13，Q02、Q03、Q05。两处入口共用同一个机器、目录、进程归属结果。[R5 受控附着](../spec.md#r5) · [R6 归属与生命周期](../spec.md#r6)
- **直接依赖**　须取得 [P00](P00-prototype-confirmation.md) 的用户确认版本，包含 `ubuntu26 → huhu` 和 Agent 两条路径的主区承载、保存、退出与重连状态。[homecli 原型](../prototype/index.html#homecli) · [版本记录](../prototype-review.md)
- **独占实施范围**　homecli 的运行清单、Space 归属与保存、Agent DTO/能力、附着身份/租约、侧栏与画布、相应测试。沿用共享 TerminalView 与现有 WS 桥。仅实时 Agent 的预览/固定/已读属于清理范围。不更改 Vault 外的 Core 全局数据。[共享文件分工](../plan.md#ownership)

| 入口 | 责任与导航 |
| --- | --- |
| 机器与 Space | 从连接清单及全部活跃 hc 终端归组，使用目标系统的规范路径和最长祖先规则。持久化只走当前 Vault 的绑定和布局。[运行清单](../../../../../../../../plugins/homecli/src/engine/workbench-agents.ts#L221) · [SpaceStore](../../../../../../../../plugins/homecli/src/engine/spaces.ts) · [目标工作区](../../../../../../../../plugins/homecli/src/engine/target-workspaces.ts) · [Spaces 树](../../../../../../../../plugins/homecli/src/ui/WorkbenchSpaces.tsx) |
| 打开与输入 | `chooseAgent`、Space 选择处理和目标画布聚焦已有窗格或挂载临时 TerminalView。由 `HcMachines` 复核 Core/机器/进程代次，`terminal-bridge` 管理输入控制者和断连。[HomecliModule](../../../../../../../../plugins/homecli/src/ui/HomecliModule.tsx#L856) · [TargetWorkspaceCanvas](../../../../../../../../plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx) · [hc-machines.ts](../../../../../../../../plugins/homecli/src/engine/hc-machines.ts#L267) · [terminal-bridge.ts](../../../../../../../../plugins/homecli/src/engine/terminal-bridge.ts#L132) · [TerminalView](../../../../../../../../packages/ui/src/components/TerminalView.tsx) |
| 直接删除 | 删除 AgentPeek、样式、行标记与排序、`pinned/read/unread` 及对应标签动作，删除 `homecli.sessions.peek` / `homecli.sessions.agentMark` 及旧 `homecli.sessions.keepObserved` 观察接口/断言。核对能力注册和双方 schema，保留另有用途的历史会话收藏。[WorkbenchAgentTree](../../../../../../../../plugins/homecli/src/ui/WorkbenchAgentTree.tsx#L185) · [Agent 数据契约](../../../../../../../../plugins/homecli/src/shared/workbench-agents.ts) · [能力与标签](../../../../../../../../plugins/homecli/src/engine/workbench-agents.ts) |

## 验收清单

- [ ] 本机和 `ubuntu26` 各有同名目录。机器内先显示已保存的绑定 Space，匹配同机最长祖先，`app` 与 `apple` 不串。覆盖尾斜杠、POSIX 大小写、Windows 分隔符/盘根、同名异机、根目录、缺 cwd 和无 Agent 标签的运行中 hc 终端。
- [ ] 未匹配的多个终端按同机同 cwd 只派生一行，显示目录末段、完整路径和「运行中」。未主动保存时 Vault 无 Space 写入。点击顶部「保存为常用 Space」并确认后变为一个持久绑定，重试不重复，取消/失败可恢复。无 cwd 可在保存时补选目录。整个发现、打开、保存链无 `herdr-app` 文档或 `docs.json` 读写。
- [ ] 分别点击 Agents 的指定条目与有活跃会话的已保存/派生 Space，切对 Space/Tab/Pane。已入布局聚焦原窗格，未入布局立即在主区显示连接状态并挂载真实终端。回显来自所选原 PTY。切换、重复点击、同名异机与子项不串会话，主区无空白或只读卡。
- [ ] 同时开两个视图，仅有效租约控制者可写入/改尺寸，释放后可按已有规则接管。外部可用终端获校验后默认可输入。Core/机器不匹配、失效 generation 或越出调用者既有宿主授权时拒绝控制。按绑定 ID 复核后走本地或远端 `attachTerminal`，不能根据裸地址取得控制。
- [ ] 外部终端头部无一键 kill。关闭临时视图只 detach，重新打开仍是原进程。断线时停发输入、终端栏提供重连/移除。同代次可重连，地址复用拒绝旧附着。仅一个终端退出时派生行仍在。全部确认退出后其行消失，当前视图内联「终端已结束，可关闭或保存此目录为 Space」。已保存项在全部退出后依然可见。

## 验证入口

- **实施者定向单测**　仓库根依次以 `pnpm exec vitest run <单个文件>` 运行 [hc-machines.test.ts](../../../../../../../../plugins/homecli/test/hc-machines.test.ts)、[terminal-bridge.test.ts](../../../../../../../../plugins/homecli/test/terminal-bridge.test.ts) 和 [target-workspaces.test.ts:437](../../../../../../../../plugins/homecli/test/target-workspaces.test.ts#L437)。后者把 keep 只观察的预期改成身份匹配后可附着，保留旧代次拒绝和观察者无法借用控制证明的断言。更新 [workbench-tools.test.ts:12](../../../../../../../../plugins/homecli/test/workbench-tools.test.ts#L12) 的 pinned/unread 夹具及排序期望，单独运行该文件。用受控 Core 检查实际输入/关闭调用与 SpaceStore 写入次数。
- **Lead E2E**　替换 [homecli-machines.spec.ts:352](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts#L352) 的 Peek/固定/快照断言。补「P04 同目录派生保存与最后退出」「P04 外部终端交互、租约和代次重连」，运行 `pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '#19 09|P04' --workers=1`。使用隔离本机/远端路由夹具，记录原终端标识、无副作用输入的回显、detach 后存活及退出前后的列表。真实远端设备列入 P06 用户自测。

[本票验收报告](../evidences/P04-homecli-derived-spaces-live-terminal.md)
