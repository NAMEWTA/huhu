# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- terminal_address — `t1g5`
- task — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g5\report03.md`
- 业务验收报告 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/11-pi.md`，由 Lead 登记
- 执行结果 — done（限定范围实施交回，待 Lead 验收）

## 成果与运行指针

工作目录 `D:\Document\code\huhu`，基线 `93ad02760b728577cff26bc57c62679968165d89`。已复核 topic、manifest 中 `t1g5 / task03.md / active`、HC_TERMINAL_ID 及 `hc get t1g5` 的 codex-impl-e 身份。下列三个文件在共享工作区均为新增、未暂存，未提交。观察结果随本回执交回。

- `plugins/homecli/src/engine/pi-dispatch.ts` 实现 ControlledProviderDriver 全部要求的方法，提供 `PiDispatchOptions`、`resolvePiOptions` 和 `PiDispatch`。标识为 `pi`、`pi-rpc-v1`，只开放 new 和 existing，拒绝历史恢复、工作区写审批、任务 MCP 和额外启动参数或环境。沿用 NativeAnswerIntents、执行绑定、签名回执确认及 Tasks 识别的终态代码。
- `plugins/homecli/src/engine/pi-dispatch-helper.cjs` 为零外部依赖的 Node 助手，兼作 Pi 显式加载的单选工具扩展。禁用内置工具、扩展发现及 MCP，要求工具列表只有 huhu_ask_user。控制端使用命名管道或 Unix socket，绑定启动尝试、Core 地址、PID、进程代际和完整执行身份。控制文件和通道响应使用 HMAC。终端只投影带序号的文本事件，不转发原始 RPC。
- `plugins/homecli/test/pi-dispatch.test.ts` 新增 17 个参数展开后的夹具用例，覆盖能力拒绝、启动前配置变化、签名篡改、首次受理与续轮、排队或孤立 ACK、错号与输入不符、写后未知、重复提问与回答、复用旧请求号、等待中关闭、代际隔离、停止及结果竞态、原生会话变化和无更新。

### Lead 接入

`index.ts` 的 detector、settingsStore 和 codex 初始化后，可按下列签名把 pi 放进同一个注册表。与其他并行驱动合并时各保留一个实例。

```ts
import { PiDispatch, resolvePiOptions } from "./pi-dispatch.js";

const pi = new PiDispatch(
  resolvePiOptions(
    { root: path.join(api.vault.stateDir, "homecli", "pi-dispatch") },
    () => detector.locate("pi", settingsStore.get())?.path,
  ),
  () => settingsStore.get(),
);
const drivers = registerControlledProviders([codex, pi, ...(opts.controlledProviders ?? [])]);
```

- 构造签名为 `new PiDispatch(options: PiDispatchOptions, settings: () => AgentSettingsFile)`。解析器为 `resolvePiOptions(options: PiDispatchOptions, locate: () => string | undefined): PiDispatchOptions`。root 必填，binary、nodeBin、helper、home 及本地协议夹具用的 fixtureArgs 可选。
- 请将助手打包为可直接读取和由 Node 执行的独立文件，默认与引擎模块同目录，或用 `HUHU_PI_DISPATCH_HELPER` 指向解包后的绝对路径。其余覆盖项为 `HUHU_PI_DISPATCH_BIN`、`HUHU_NODE_BIN` 和 `HUHU_PI_DISPATCH_HOME`。Windows 识别托管版 Pi 和 npm 的 cmd/ps1 脚本并解析实际 Node 入口，也支持直接指定可执行程序或 Node 脚本。未知包装脚本拒绝启动，不经 shell。
- home 必须是 root 内独立子目录，默认 pi-agent，与 pi-controls、pi-sessions 及用户全局 Pi 目录隔离。实机需单独为该受控目录配置可用模型和授权。未复制用户授权，也不透传用户的密钥环境变量。POSIX 检查所有者和权限，Windows 检查路径、链接和访问权限，未独立审计 NTFS ACL。

### 协议判据与已执行检查

按本机已安装 Pi 1.10.0 的 `dist/modes/rpc/rpc-mode.js`、`dist/core/agent-session.js`、`pi-agent-core/dist/agent-loop.js` 及 CLI 参数实现核对。运行时以帮助参数、工具握手和实际事件为准。启动前核验 RPC、目录与隔离选项，原生线程就绪后才允许写入。

Pi 的回合事件没有独立的 RPC 请求号。助手在同一进程只允许一个在途提示，先用 get_state 核准会话，持久化写入意图，要求同号 prompt 返回 started，再观察 agent_start、turn_start 和输入摘要相同的用户消息。以线程、关联请求及消息时间生成 nativeTurnId，queued、handled、单独 ACK 均不签发受理凭据。

问题限定为当前工具调用匹配的单选请求。回答须经对应 tool_execution_end 确认消费，断线保留未知且不重发。停止写入意图与终态分开，abort ACK 不作终态。以 agent_settled 和同一会话空闲复核结算，只有匹配的停止意图、写入记录与中断终态才归为用户停止。

- `node --check plugins/homecli/src/engine/pi-dispatch-helper.cjs` 通过。
- 用 TypeScript createSourceFile 解析两个 TS 文件和内嵌夹具 JS，语法诊断均为零。仅做语法解析，未执行夹具。
- 三个文件均已用 oxfmt 定向排版。未修改入口、打包配置、共享驱动、其他提供者、业务票据和 E2E 文件。

### 未运行的验证

以下由 Lead 按资源约束串行执行，均未记为通过。

```powershell
pnpm exec vitest run plugins/homecli/test/pi-dispatch.test.ts
pnpm exec vitest run plugins/homecli/test/waiting-inflight.test.ts
pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'Pi 任务受理与停止归属同一代际'
```

未运行类型检查、lint、构建、打包、真实 Pi 会话、全量套件、视觉截图或跨平台实机矩阵。尚未证明实际安装包内助手及显式扩展加载、真实模型授权、Windows/macOS/Linux 下的受理、问答、停止、单标签及结果回链可用。

## 阻碍与接续

限定文件范围内无待写项。按 task03 分工，Lead 负责注册、打包、补齐上述 E2E 用例、领域说明和业务验收记录，安排三系统实机及视觉验证。协议映射依据本机源码，尚待真实运行证据。控制文件和任务侧终态沿用现有契约，部分共享终态代码仍带 codex 前缀，不授予 Codex 特权。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 定向单测验证：`plugins/homecli/test/pi-dispatch.test.ts`（17/17）全部通过。
- 接续登记：由 Lead 在 `plugins/homecli/src/engine/index.ts`、桌面/服务端打包配置与 `p7-sessions.spec.ts` 统一注册与收口；三平台实机矩阵与未运行项记入 `evidence.md`。

