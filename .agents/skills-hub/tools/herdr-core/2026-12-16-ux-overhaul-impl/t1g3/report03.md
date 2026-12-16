# 票 09 受控派发与会话定位实施回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g3（Windows 全局 herdr-core，codex-impl-c）
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g3\report03.md
- 业务票据 — .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/09-codex.md
- 业务验收报告 — 尚无，由外部 Lead 在整合验证后登记。
- 执行结果 — done，实施交回，待 Lead 验收

## 成果与运行指针

工作目录为 D:\Document\code\huhu，基线为 93ad02760b728577cff26bc57c62679968165d89。共享工作树保留未提交修改。合入时请纳入新增的 plugins/homecli/src/engine/controlled-provider.ts 和票 06 已创建、本票更新的 plugins/tasks/src/ui/execution-targets.ts。未改 manifest、业务票据、apps/engine/src/boot.ts、任务插件 index.ts 或 contracts 的原生历史枚举。

- 任务编辑器用 tasks.dispatch.targets 返回的新建、现有和历史候选。引擎沿用该能力的下游 homecli.workspaces.targets 和原任务目录授权，按目标及冻结配置核验。四个提供者均可表达受控新建。拒绝原因集中在 plugins/homecli/src/shared/catalog.ts 的 dispatchTargetReason，编辑器与 Tasks 调度共用。已冻结目标变化时保留原绑定，明确未写且忙时等待资源，首写后未知只重查原回执。
- 桌面保留显式助手路径，默认传打包或开发助手。Home CLI 的 resolveCodexOptions 优先使用传入配置和显式环境值，缺项时使用内置助手、当前设置下 detector.locate 的路径和受控根内 codex-home。没有传根时使用 Vault 的 stateDir/homecli/codex-dispatch。私有目录检查路径重叠、真实路径和权限，不导入个人配置或登录凭据。Windows 仍要求原生 .exe。
- Codex 普通只读新建解析 codex-cli 三段版本，最低 0.170.0，探测 app-server 的 stdio 入口，助手核验文件指纹、启动握手和原生线程。原有 Windows/Linux 签名构建的 SHA-256 限制继续保护 nativeChoiceBridge，工作区写入及真实原生恢复仍要求已核验的 Linux 构建和相应审批。助手可签名报告配置变化、程序变化及握手失败。工具清单、finalAdmission、租约和落盘后首次写入的顺序保留。
- launchNew 沿用请求标识复核创建回执，WorkspaceLayoutService.projectControlled 在现有布局中查重、追加标签、冲突重读，不操作前台焦点。按仓库票 06 的真实格式识别 space-task 后直接接 32 位十六进制串。临时入口只显示本机受控会话，未写入常用 Space。桌面会话列表按 sessionId、provider、进程代际关联已受理的原任务，支持无 Core 等待通知时返回。标签关闭与任务停止在同一运行内复用已保存的 stopId，保持工具所有者隔离，不修改待办完成状态。

## 票 10、11、12 驱动接入

在 plugins/homecli/src/engine/controlled-provider.ts 实现 ControlledProviderDriver。现有 CodexDispatch 为样例。index.ts 的 registerControlledProviders([codex, ...(opts.controlledProviders ?? [])]) 返回 Map<AgentId, ControlledProviderDriver>，拒绝重复提供者和重复 adapterId。后续适配器分别实现 claude、pi、agy，并在该登记处汇总实例，或由 HomecliOptions.controlledProviders 注入。登记后自动生成 native 调度项，SessionsService 与原生回执轮询共享同一注册表。

| 成员 | 签名与责任 |
| --- | --- |
| provider / adapterId / modes / answerIntents | AgentId、稳定的协议标识、只读模式数组、各驱动隔离的 NativeAnswerIntents。仅声明真实可用的模式。 |
| checkCapabilities / prepare | checkCapabilities(input: ControlledInput) → Promise<ControlledCapabilities>。prepare(input, approval?: WriteApproval) → Promise<ControlledPlan>，内部核验能力。计划参与冻结哈希，勿放入密钥或随机值。 |
| start / thread | start(plan, identity: ControlledIdentity, taskMcp?) → string[]，返回 Core 的 argv。thread(vaultId, machineId, session: BoundSession) → { threadId, canContinue, history? } 或 null。可选 startupFailure 同参，返回已验证的拒绝码或 null。 |
| submit | submit(execution, session, signal) → Promise<通道或 null>。仅建连，通道提供 submit(input, resultMode?) 与 close()。由 Sessions 完成代际复核、写入意图持久化后调用。 |
| answer / stop | (input, session, signal) → Promise<通道或 null>。通道提供 exchange("inspect" 或 "submit")、close()。另实现 answerAccepted(input, session)、stopWritten(input, session, turnId) 的持久证据核验。 |
| reconcile | (execution, session) → { proof, finished, terminalStatus? } 或 null。受理证明须匹配整份 ExecutionBinding、inputSha256、nativeSessionId 和 nativeTurnId。 |
| readPendingReports | (execution, session, inputSha256, resultMode, stopIntent) → Iterable<PendingReport>。每项含 receipt 及 acknowledge(ack)，沿用 ExecutionReceipts 轮询与确认。 |
| 可选复核 | assertConfiguration、assertResumeConfiguration、resumeWriterBusy。现阶段新驱动不自动获得 Codex 专属的任务 MCP、写入、历史恢复或远端能力。 |

## 检查记录

- 交回前核对 HC_TERMINAL_ID、hc get t1g3、topic.md、manifest.tsv，当前条目为 task03.md active。
- 仅做静态检查。限定路径 git diff --check、助手 node --check 通过，TypeScript createSourceFile 解析本轮 23 个 TS/TSX 文件无语法诊断。未据此断言类型或运行行为通过。
- 更新下列三份定向测试，并同步 sessions.test.ts、native-receipts.live.test.ts、native-stop.live.test.ts 的驱动注入与通道桩。覆盖发现、版本边界、拒绝码、冻结与未知、驱动路由、投影冲突和停止键复用。命名 E2E 复用隔离的 withTaskCodex 夹具，检查前台保持、两次往返、同一会话、单次模型请求与停止。

## 未运行的验证

task03 明确交由 Lead 串行执行。未运行单测、E2E、类型检查、lint、构建、打包、视觉截图或真实 Codex。未启动服务、额外 worker 或 worktree，未提交。

```powershell
pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts
pnpm exec vitest run plugins/homecli/test/remote-task-dispatch.test.ts
pnpm exec vitest run plugins/homecli/test/launch-reconcile.test.ts
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'Codex 受理后定位与任务返回同一会话'
```

## 阻碍与接续

- 无实施阻碍。三平台真实受理、问答、断线重查、结果、停止及 MCP 撤销待实机验证。默认私有目录不带账号，实测需在隔离目录内单独配置。命名 E2E 的现有夹具要求 Linux、受控 Codex 和 HC，不能替代 Windows/macOS 验收。视觉与键盘矩阵同样未验。
- Claude、Pi、AGY 本票只接入候选和驱动契约，未注册实际适配器时保持不可受理。远端仍按已有远端 Codex 桥接能力判断。
- 授权范围外的 tests/e2e/workflows/task-journey.spec.ts 仍有旧的通用拒绝码及首次定位进入未放置预览的断言，需 Lead 整合时同步。领域说明 agent-launch.md 和业务票据验收登记也未修改。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 定向单测验证：`plugins/tasks/test/agent-dispatch-executor.test.ts`（4/4）、`plugins/homecli/test/remote-task-dispatch.test.ts`（1/1）、`plugins/homecli/test/launch-reconcile.test.ts`（27/27）全部通过。
- 接续登记：已按 `ControlledProviderDriver` 接口并行派发票 10（Claude）、票 11（Pi）、票 12（AGY）驱动与助手，完成后由 Lead 统一在 `index.ts` 与桌面/服务端打包入口注册；范围外 E2E 与 `agent-launch.md` 纳入收口批次更新。
