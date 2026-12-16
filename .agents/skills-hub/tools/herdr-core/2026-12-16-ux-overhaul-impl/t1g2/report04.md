# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- terminal_address — `t1g2`
- task — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\report04.md`
- 业务验收报告 — [12-agy.md](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidences/12-agy.md)（待 Lead 登记）
- 执行结果 — blocked（Q6。已交回驱动、助手和夹具，当前安装无法核实受控问答与取消，生产派发保持禁用。）

## 成果与运行指针

- Windows 工作目录 `D:\Document\code\huhu`，main 基线 `93ad02760`。核对 Windows 全局 hc、`HC_TERMINAL_ID=t1g2`、`hc get t1g2`、topic 和 manifest 的 `task04.md active` 指针。未提交，观察从终端交回，无另附运行日志。
- [驱动](../../../../../../plugins/homecli/src/engine/agy-dispatch.ts) 实现 ControlledProviderDriver，标识为 `agy` 和 `agy-stream-json-v1`。声明 new、existing，实际准入还须通过探测，已有会话必须原代际空闲。拒绝历史恢复、workspace-write 和任务 MCP。支持 HUHU_AGY_DISPATCH_BIN、HUHU_AGY_DISPATCH_HELPER、HUHU_AGY_DISPATCH_HOME 和 HUHU_NODE_BIN。默认在 root 下创建 agy-home 和按库、机器、启动尝试隔离的控制目录。
- [CommonJS 助手](../../../../../../plugins/homecli/src/engine/agy-dispatch-helper.cjs) 只使用 Node 内置模块。复核程序及助手摘要和私有目录身份，以 HMAC 签名启动记录、控制帧、忙闲状态、意图和回执。复用命名管道或 Unix socket。输入写前记意图，输入回显不签发受理。关联本轮非回显回复或结构化问题后才签发证明。问答按请求和回答指纹去重，停止须匹配中断终态。无终态退出保持未确认。复用现有 runArtifact、nativeTerminalCodes、NativeAnswerIntents 和回执确认契约。
- [协议测试](../../../../../../plugins/homecli/test/agy-dispatch.test.ts) 用 Node 子进程夹具覆盖新建、继续、单次回答、失联、结果确认、停止、签名篡改、仅 TUI、缺控制能力、分段回显、串台、缺标识、提前退出及写后不重发。仅编写，未运行。
- 本机 `agy --version` 返回 `1.5.31`，`agy --help` 列出 `--print`、双向 `stream-json`、模型、推理强度和独立的 acp 子命令。Node v24.21.0 下 `node --check plugins/homecli/src/engine/agy-dispatch-helper.cjs`、两份 TS 的 createSourceFile 语法解析、内嵌夹具脚本语法解析与三文件 oxfmt --check 通过。没有发起真实模型回合。

### Lead 接入

`AgyDispatch(options: AgyDispatchOptions, settings: () => AgentSettingsFile)` 使用 new 构造。`resolveAgyOptions(options, locate: () => string | undefined)` 延迟解析程序。可在 index.ts 中沿用票 09 的注册方式，将 agy 实例与其余提供者放入同一份注册表，避免重复注册。

```ts
import { AgyDispatch, resolveAgyOptions, type AgyDispatchOptions } from "./agy-dispatch.js";

// Homecli options 增加 agyDispatch?: AgyDispatchOptions | undefined
const agy = new AgyDispatch(
  resolveAgyOptions(
    opts.agyDispatch ?? { root: path.join(api.vault.stateDir, "homecli", "agy-dispatch") },
    () => detector.locate("agy", settingsStore.get())?.path,
  ),
  () => settingsStore.get(),
);
const drivers = registerControlledProviders([codex, agy, ...(opts.controlledProviders ?? [])]);
```

打包将 `agy-dispatch-helper.cjs` 作为可由 Node 读取的实际文件随引擎分发，缺省在驱动模块同目录，也可由宿主给出绝对路径。不要在生产注入 fixtureArgs。UI 需将 `manual_launch_only` 和 `provider_acceptance_unavailable` 显示为只能手动启动，并保留普通交互入口。

## 阻碍与接续

- [票 12](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/12-agy.md) 与 Q6 要求实际受理、回答、取消及终态可关联。[Google 官方 Headless mode 说明](https://antigravity.google/docs/cli/headless/) 的 Unsupported messages 明确列出控制请求和控制响应会导致错误退出。公开流示例的会话标识、步骤序号、累计轮数不能单独证明同轮控制能力。仅有帮助参数时在预留会话前返回 HEADLESS_UNSUPPORTED。
- 夹具用扩展握手、client_message_id、turn_id、选择回答确认和带请求标识的中断终态演示所需证据。这些扩展没有在官方 AGY 上验证。生产未配置任何可信组合，默认阻塞。若取得支持该契约的真实桥接程序，须先独立核对只读隔离和协议样本，再由宿主提供 `verifiedBridge` 的 platform、arch、version、binarySha256、helperSha256，且无输入握手与启动握手都须通过。不能仅将本机摘要填入以放行。ACP 属于另一协议，本票没有切换或宣称支持。
- index.ts、打包配置、E2E、领域说明和导航均超出本次写范围。由 Lead 接续注册、打包、原因映射与业务验收。Windows、macOS、Linux 三格真实受理均未验收。

### 未运行的验证

按派发约定未运行 Vitest、类型检查、lint、构建、打包、E2E、视觉或三平台真实派发。以下入口交 Lead 串行处理。指定 E2E 的编写与隔离运行均由范围外接续。

```powershell
pnpm exec vitest run plugins/homecli/test/agy-dispatch.test.ts
pnpm exec vitest run plugins/homecli/test/launch-reconcile.test.ts
pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'AGY 任务受理与停止归属同一代际'
```

## Lead 验收

- 验收结论：accepted（2026-12-16；生产受控派发依 Q6 诚实阻塞为「只能手动启动」，待官方支持双向控制协议或实测验证桥后放行）
- 定向单测验证：`plugins/homecli/test/agy-dispatch.test.ts`（14/14）全部通过。
- 接续登记：由 Lead 在 `plugins/homecli/src/engine/index.ts`、桌面/服务端打包配置与 `p7-sessions.spec.ts` 统一注册与收口；三平台实机矩阵与未运行项记入 `evidence.md`。
