import { HuhuError, type TaskExecutionProfile } from "@huhu/contracts";
import type { HerdrClient } from "@huhu/herdr-client";
import type { CodexHistoryReceipt } from "./history/codex-fork.js";
import type { AgentId } from "../shared/catalog.js";
import type { ShellName } from "../shared/shell.js";
import type { HistoryLaunch, ResolvedLaunch, ResolveInput } from "./launch.js";
import { launchHash, type LaunchReceipt, type Terminal, type identifyCore } from "./launch-binding.js";
import type { SpaceStore } from "./spaces.js";
import type { InputOwnership } from "./input-ownership.js";
import type { ControlledProviderDriver, TaskMcpDispatch } from "./controlled-provider.js";
import type { DeviceDispatchBudget } from "@huhu/vault";
import type { registerAgentEnvironments, AgentEnvironmentSelection } from "./launch-environment.js";

export interface SessionRecord {
  id: string;
  spaceId: string;
  provider: AgentId | "shell";
  model: string | null;
  state: "launching" | "running" | "exited" | "failed" | "unknown";
  /** state=exited：程序的退出码（拿不到为 null）与结束时间。 */
  exitCode?: number | null;
  exitedAt?: string;
  requestId: string;
  launchReceipt?: LaunchReceipt;
  historyLaunch?: {
    history: NonNullable<LaunchInput["history"]>;
    spaceRevision: number;
    selection: string;
    cwd: string;
    checkoutRoot?: string;
    codex?: CodexHistoryReceipt;
    dispatch?: { id: string; configurationId: string };
  };
  controlled?: AgentId;
  writableDispatch?: true;
  dispatchOwned?: true;
  terminalId: string | null;
  name: string;
  cwd: string;
  createdAt: string;
  /** 由历史恢复启动时记录 provider 原生会话 id。 */
  nativeSessionId?: string;
  /** Exact local history reference when the session was opened from a record. */
  historyId?: string;
  /** 终端命令会话（automations 的 terminal 动作）：显示用，不含环境变量。 */
  command?: string;
  /** 变更审查意见（随会话记录保存）。 */
  reviewComments?: ReviewComment[];
  /** 程序经 OSC 7501 上报 blocked（等人工）的状态；`n` 是第几次进入 blocked，发生标识 = `<会话 id>:<n>`，重连、重启 Engine 不会重复处理。 */
  waiting?: WaitingInfo;
  error?: string;
}

export type OnSessionCreated = (session: SessionRecord) => void;

export function publicSession({
  launchReceipt: _launchReceipt,
  historyLaunch: _historyLaunch,
  controlled: _controlled,
  writableDispatch: _writableDispatch,
  dispatchOwned: _dispatchOwned,
  ...session
}: SessionRecord): Omit<
  SessionRecord,
  "launchReceipt" | "historyLaunch" | "controlled" | "writableDispatch" | "dispatchOwned"
> {
  if (!session.waiting) return session;
  const { ownerDispatchId: _, ...waiting } = session.waiting;
  return { ...session, waiting };
}

export function sessionGeneration(session: SessionRecord): string | undefined {
  const attempt = session.launchReceipt?.attempt;
  return attempt?.binding && launchHash({ attemptId: attempt.id, core: attempt.core, process: attempt.binding });
}

export interface ReviewComment {
  id: string;
  path: string;
  side: "old" | "new";
  line: number;
  text: string;
  createdAt: string;
  sentAt: string | null;
  /** 正在发送：崩溃后停留在这个状态说明“是否已送达未知”，需要用户明确选择再发。 */
  sending?: boolean;
}

export interface WaitingInfo {
  n: number;
  /** 当前是否仍在等待。 */
  active: boolean;
  /** 终端结束时仍未解除：提示过期。 */
  expired?: boolean;
  kind: string | null;
  msg: string | null;
  app: string | null;
  since: string;
  /** 独立会话自动建立的 human 任务。 */
  taskId?: string;
  /** 本次等待发生所属的原任务与运行。 */
  taskRun?: { taskId: string; runId: string };
  /** 一旦看到归属，仅能核对本次等待的原派遣。 */
  ownerDispatchId?: string;
  /** 已完成通知 / 评论的最近一次发生（等于 n 表示这次已处理；不等说明上次处理失败，重连后重试）。 */
  handled?: number;
}
export interface ProgramStatus {
  state: string;
  kind?: string | null;
  msg?: string | null;
  app?: string | null;
}

export const localDrivePath = (directory: string): string =>
  process.platform === "win32" ? directory.replace(/^\\\\\?\\(?=[a-z]:\\)/i, "") : directory;

export interface LaunchInput {
  taskMcp?: TaskMcpDispatch;
  spaceId: string;
  spaceRevision: number;
  provider: AgentId | "shell";
  model?: string | undefined;
  effort?: string | undefined;
  fast?: boolean | undefined;
  prompt?: string | undefined;
  requestId: string;
  /** 分栏发起的启动只可使用首次接受的工作区操作重查。 */
  workspaceIntent?: string;
  name?: string | undefined;
  /** Only accepted through the desktop template capability. */
  template?: string | undefined;
  /** 恢复历史会话（仅内部调用：id 来自对历史的扫描结果，不由外部直接传入）。 */
  resumeSessionId?: string | undefined;
  history?: (HistoryLaunch & { sourceId: string; revision?: string; sourceCwd?: string }) | undefined;
  historySelection?: string;
  /** 显式 cwd 必须是 Space 范围内的现有绝对目录。 */
  cwd?: string | undefined;
  checkoutRoot?: string | undefined;
  args?: string[] | undefined;
  /** 终端命令（只与 provider=shell 一起用）：以 `argv = [shell, -c, command]` 运行，能拿到退出码。 */
  command?: string | undefined;
  shell?: ShellName | undefined;
  /** 由经过授权的 Engine 调用者解析，在目标子进程启动时使用。 */
  env?: Record<string, string> | undefined;
  expectedConfigurationId?: string;
  controlled?: AgentId;
  profile?: TaskExecutionProfile | undefined;
  resumeDispatchId?: string;
  environment?: AgentEnvironmentSelection | undefined;
}

export type TerminalSnapshot =
  | { kind: "available"; client: HerdrClient; core: Awaited<ReturnType<typeof identifyCore>>; terminals: Terminal[] }
  | { kind: "absent" | "unavailable" };

export interface SessionsDeps {
  dir: string;
  vaultId: string;
  spaces: SpaceStore;
  core(): Promise<HerdrClient>;
  /** 只读检查用：Core 在运行才返回客户端，不启动它（缺省退回 core()）。 */
  peekCore?(): Promise<HerdrClient | "absent" | null>;
  /** 合成启动命令（homecli 的 resolveAgentLaunch，已绑定当前 Vault 的设置与检测结果）。 */
  resolve(input: ResolveInput): Promise<ResolvedLaunch>;
  codexHistoryRuntime?: { node: string; helper: string };
  onHistoryIdentityConfirmed?(sessionId: string): void;
  onTaskDirectoryExit?(): void;
  now(): Date;
  inputOwnership?: InputOwnership;
  drivers?: ReadonlyMap<AgentId, ControlledProviderDriver>;
  environmentProfile?: ReturnType<typeof registerAgentEnvironments>;
  signal?: AbortSignal;
  dispatchBudget?: DeviceDispatchBudget;
}

export function unknownSessionLaunch(session: { requestId: string; id?: string }, reason: string): HuhuError {
  return new HuhuError("RUN_UNKNOWN", "启动结果待核实，请用原启动请求重查", {
    retryable: true,
    details: { stage: "run", reason, requestId: session.requestId, ...(session.id ? { sessionId: session.id } : {}) },
  });
}
