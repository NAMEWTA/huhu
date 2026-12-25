import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  HuhuError,
  errors,
  newId,
  type ExecutionBinding,
  type TaskFinalAnswerAdmission,
  type TaskExecutionProfile,
} from "@huhu/contracts";
import { HerdrError, type CoreHello, type HerdrClient } from "@huhu/herdr-client";
import {
  claudeHistoryChild,
  codexHistoryChild,
  historyProfileKey,
  isValidNativeId,
  isWithin,
  nativeHistoryCandidates,
  nativeHistorySourceMatches,
} from "./history/scanner.js";
import {
  prepareCodexHistory,
  readCodexHistoryReceipt,
  stageCodexHistory,
  type CodexHistoryReceipt,
} from "./history/codex-fork.js";
import { agentById, type AgentId } from "../shared/catalog.js";
import { shellCommand, shellProgram, type ShellName } from "../shared/shell.js";
import type { HistoryLaunch, ResolvedLaunch, ResolveInput } from "./launch.js";
import {
  hasLaunchLabels,
  identifyCore,
  interruptTerminal,
  launchHash,
  launchLabels,
  processBinding,
  sameCore,
  sameProcess,
  type LaunchReceipt,
  type ProcessBinding,
  type Terminal,
} from "./launch-binding.js";
import type { SpaceStore } from "./spaces.js";
import { verifyLocalCheckout } from "./project-worktrees.js";
import type { InputOwnership } from "./input-ownership.js";
import type { ControlledPlan, ControlledProviderDriver, TaskMcpDispatch } from "./controlled-provider.js";
import type { DeviceDispatchBudget } from "@huhu/vault";
import type { NativeAnswer, NativeAnswerStatus } from "./native-answer.js";
import type { NativeStop, NativeStopStatus } from "./native-stop.js";
import {
  mergeLaunchEnvironment,
  type registerAgentEnvironments,
  type AgentEnvironmentSelection,
} from "./launch-environment.js";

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

const MAX_COMMENTS = 200;
// Core 0.1.19 on Windows fails at 259 UTF-16 code units, including with an extended path.
const MAX_WINDOWS_CORE_CWD = 258;
const localDrivePath = (directory: string): string =>
  process.platform === "win32" ? directory.replace(/^\\\\\?\\(?=[a-z]:\\)/i, "") : directory;
const hasControl = (s: string): boolean => {
  for (const ch of s) {
    const n = ch.codePointAt(0) as number;
    if (n < 0x20 || (n >= 0x7f && n <= 0x9f)) return true;
  }
  return false;
};
/** 写进终端的路径：只保留字母数字（含中文等）和 . _ - / @ + ~ 空格，其余一律换成 _（文件名里的 ; $ ` | 等不能被 shell 解释）。 */
const safePath = (p: string): string => Array.from(p, (ch) => (/[\p{L}\p{N}._\-/@+~ ]/u.test(ch) ? ch : "_")).join("");
/** C0、DEL 与 C1 控制字符（如 U+009B）都不进终端：替换成空格并压缩空白。 */
const noControl = (s: string): string =>
  Array.from(s, (ch) => {
    const c = ch.codePointAt(0) as number;
    return c < 0x20 || (c >= 0x7f && c <= 0x9f) ? " " : ch;
  })
    .join("")
    .replace(/\s+/g, " ")
    .trim();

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

type TerminalSnapshot =
  | { kind: "available"; client: HerdrClient; core: Awaited<ReturnType<typeof identifyCore>>; terminals: Terminal[] }
  | { kind: "absent" | "unavailable" };
type LaunchIntent = { literalHash: string; resolvedHash: string | null };
type LaunchIndexIdentity = Pick<LaunchReceipt, "vaultId" | "machineId" | "intentHash" | "literalIntentHash"> & {
  requestId: string;
};
type LaunchIndex = LaunchIndexIdentity & { executionHash: string; sessionId: string };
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

/** 交互会话：先持久化记录，再 terminal.run；响应丢失时按 huhu.launch 标签找回，绝不重复 run。 */
export class SessionsService {
  constructor(private readonly d: SessionsDeps) {}

  private retainedDispatches() {
    return this.list().filter(({ controlled, dispatchOwned }) => controlled || dispatchOwned);
  }

  dispatchRetained(): number {
    return this.retainedDispatches().filter(
      ({ state }) => state === "launching" || state === "running" || state === "unknown",
    ).length;
  }

  private syncRetainedDispatches(): boolean {
    const budget = this.d.dispatchBudget;
    if (!budget) return true;
    const retained = new Set<string>();
    const released = new Set<string>();
    for (const { requestId, state } of this.retainedDispatches()) {
      if (["launching", "running", "unknown"].includes(state)) retained.add(requestId);
      else released.add(requestId);
    }
    return budget.sync("retained", retained, released);
  }

  async reconcileDispatchResources(): Promise<void> {
    if (this.d.dispatchBudget?.status("retained").limit == null) return;
    await this.reconcile();
    this.syncRetainedDispatches();
  }

  private file(id: string): string {
    return path.join(this.d.dir, `${id}.json`);
  }
  private save(s: SessionRecord): void {
    this.d.signal?.throwIfAborted();
    mkdirSync(this.d.dir, { recursive: true });
    const tmp = `${this.file(s.id)}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(s, null, 2), { flush: true });
    renameSync(tmp, this.file(s.id)); // 原子替换：崩溃时不会留下写到一半的记录（“发送中”标记依赖它）
    if (s.spaceId.startsWith("space-task") && (s.state === "exited" || s.state === "failed"))
      this.d.onTaskDirectoryExit?.();
  }

  private requestFile(requestId: string): string {
    return path.join(path.dirname(this.d.dir), "launch-requests", launchHash(requestId) + ".json");
  }

  private readSessionFile(name: string): SessionRecord {
    const session = JSON.parse(readFileSync(path.join(this.d.dir, name), "utf8")) as SessionRecord | null;
    if (
      !session ||
      typeof session.id !== "string" ||
      name !== session.id + ".json" ||
      typeof session.requestId !== "string" ||
      typeof session.createdAt !== "string"
    ) {
      throw new Error("Session file has no verifiable identity");
    }
    return session;
  }

  private recordLaunchRequest(
    session: SessionRecord,
    { vaultId, machineId, intentHash, executionHash, literalIntentHash }: LaunchReceipt,
  ): void {
    const file = this.requestFile(session.requestId);
    if (existsSync(file)) {
      if (this.recordedLaunch(session.requestId)?.id !== session.id)
        throw this.unknown(session, "launch_receipt_unavailable");
      return;
    }
    mkdirSync(path.dirname(file), { recursive: true });
    const index: LaunchIndex = {
      vaultId,
      machineId,
      intentHash,
      executionHash,
      ...(literalIntentHash ? { literalIntentHash } : {}),
      requestId: session.requestId,
      sessionId: session.id,
    };
    // The request remains recognizable even if its session file is later interrupted, damaged or removed.
    try {
      writeFileSync(file, JSON.stringify(index), { flag: "wx", flush: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw this.unknown(session, "launch_receipt_unavailable");
      throw error;
    }
  }

  private readRequestIndex(requestId: string): LaunchIndex | undefined {
    let contents: string;
    try {
      contents = readFileSync(this.requestFile(requestId), "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw this.unknown({ requestId }, "launch_receipt_unavailable");
    }
    try {
      const index = JSON.parse(contents) as LaunchIndex;
      if (
        index.requestId !== requestId ||
        index.vaultId !== this.d.vaultId ||
        index.machineId !== this.d.spaces.machineId ||
        !/^sess-[a-z0-9-]+$/i.test(index.sessionId)
      )
        throw new Error("Launch index has no verifiable identity");
      return index;
    } catch {
      throw this.unknown({ requestId }, "launch_receipt_unavailable");
    }
  }

  recordedLaunch(requestId: string, index = this.readRequestIndex(requestId)): SessionRecord | undefined {
    const unavailable = (id?: string) =>
      this.unknown({ requestId, ...(id ? { id } : {}) }, "launch_receipt_unavailable");
    if (index) {
      const id = index.sessionId;
      try {
        const session = this.readSessionFile(id + ".json");
        const receipt = session.launchReceipt;
        if (
          session.requestId !== requestId ||
          !receipt ||
          receipt.vaultId !== index.vaultId ||
          receipt.machineId !== index.machineId ||
          receipt.intentHash !== index.intentHash ||
          receipt.executionHash !== index.executionHash ||
          (index.literalIntentHash !== undefined && receipt.literalIntentHash !== index.literalIntentHash)
        )
          throw unavailable(id);
        return session;
      } catch {
        throw unavailable(id);
      }
    }

    // Before the index existed, a damaged file could contain the very request being retried.
    const files = this.sessionFiles();
    let match: SessionRecord | undefined;
    let unreadable = false;
    for (const file of files) {
      let session: SessionRecord;
      try {
        session = this.readSessionFile(file);
      } catch {
        unreadable = true;
        continue;
      }
      if (session.requestId !== requestId) continue;
      if (match || (session.launchReceipt && !this.localReceipt(session.launchReceipt))) throw unavailable();
      match = session;
    }
    if (unreadable && !match?.launchReceipt?.attempt) throw unavailable(match?.id);
    return match;
  }

  private sessionFiles(): string[] {
    try {
      return readdirSync(this.d.dir).filter((name) => name.endsWith(".json"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  private localReceipt(receipt: LaunchReceipt): boolean {
    return receipt.vaultId === this.d.vaultId && receipt.machineId === this.d.spaces.machineId;
  }

  private localSessionFile(name: string): SessionRecord | undefined {
    let session: SessionRecord;
    try {
      session = this.readSessionFile(name);
    } catch {
      return undefined;
    }
    if (!session.launchReceipt || this.localReceipt(session.launchReceipt)) return session;
  }

  list(spaceId?: string): SessionRecord[] {
    const sessions: SessionRecord[] = [];
    for (const name of this.sessionFiles()) {
      const session = this.localSessionFile(name);
      if (session && (!spaceId || session.spaceId === spaceId)) sessions.push(session);
    }
    return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  listWithHistoryIdentities(spaceId?: string): SessionRecord[] {
    return this.list(spaceId).map((session) => {
      const binding = session.launchReceipt?.attempt?.binding;
      if (session.state !== "running" || !binding) return session;
      // The history receipt may arrive after Core has already bound the terminal.
      const history = this.confirmNativeHistory(session, binding);
      if (!history) return session;
      const confirmed = { ...session, ...history };
      this.save(confirmed);
      this.d.onHistoryIdentityConfirmed?.(confirmed.id);
      return confirmed;
    });
  }

  find(id: string): SessionRecord | undefined {
    const name = `${id}.json`;
    if (this.sessionFiles().includes(name)) return this.localSessionFile(name);
  }

  get(id: string): SessionRecord {
    const s = this.find(id);
    if (!s) throw errors.notFound("会话不存在");
    return s;
  }

  private readonly inflight = new Map<
    string,
    {
      intent: LaunchIntent;
      executionHash: string | undefined;
      signal: AbortSignal | undefined;
      result: Promise<SessionRecord>;
    }
  >();

  private launchIntent(
    { requestId: _requestId, env: _env, cwd, ...intent }: LaunchInput,
    preparedCwd?: string,
  ): LaunchIntent {
    const literal = cwd && path.isAbsolute(cwd) ? localDrivePath(path.normalize(cwd)) : cwd;
    const literalHash = launchHash({ ...intent, cwd: literal });
    if (preparedCwd !== undefined) return { literalHash, resolvedHash: launchHash({ ...intent, cwd: preparedCwd }) };
    if (cwd && path.isAbsolute(cwd)) {
      try {
        return { literalHash, resolvedHash: launchHash({ ...intent, cwd: localDrivePath(realpathSync(cwd)) }) };
      } catch {
        return { literalHash, resolvedHash: null };
      }
    }
    return { literalHash, resolvedHash: literalHash };
  }

  async launch(input: LaunchInput, callerSignal?: AbortSignal, onCreated?: OnSessionCreated): Promise<SessionRecord> {
    const signal =
      callerSignal && this.d.signal ? AbortSignal.any([callerSignal, this.d.signal]) : (callerSignal ?? this.d.signal);
    signal?.throwIfAborted();
    // Replayed requests can return their receipt without preparing a new launch.
    if (input.controlled && (input.env !== undefined || input.environment !== undefined))
      this.rejectDispatchEnvironment();
    const intent = this.launchIntent(input);
    const previous = this.recordedLaunch(input.requestId);
    if (previous) this.verifyIntent(previous, intent);
    if (previous?.launchReceipt?.attempt && (input.history || input.workspaceIntent))
      return this.doLaunch(input, intent, undefined, undefined, signal);

    const canTrackPi =
      input.provider === "pi" &&
      !input.controlled &&
      !input.environment &&
      !input.history &&
      !input.resumeSessionId &&
      !input.expectedConfigurationId;
    const newPiId = canTrackPi ? `huhu-${launchHash([this.d.vaultId, input.spaceId, input.requestId])}` : undefined;
    const trackPi = !previous || previous.nativeSessionId === newPiId ? newPiId : undefined;
    let prepared: Awaited<ReturnType<SessionsService["prepareLaunch"]>> | undefined;
    let environmentHash: string | undefined;
    try {
      prepared = await this.prepareLaunch(input, trackPi, undefined, signal);
      if (previous?.launchReceipt?.attempt && trackPi && prepared.nativeSessionId !== trackPi) {
        // The original process is still authoritative when the current Pi probe cannot reconstruct its command.
        prepared = undefined;
      }
      if (prepared && input.environment && !previous?.launchReceipt?.attempt) {
        environmentHash = this.prepareEnvironment(input, input.environment, prepared).hash;
      }
    } catch (error) {
      // A sent operation remains queryable even when its old directory or executable is gone.
      if (!previous?.launchReceipt?.attempt) throw error;
    }
    signal?.throwIfAborted();
    if (
      prepared &&
      input.cwd !== undefined &&
      this.launchIntent(input, prepared.cwd).resolvedHash !== intent.resolvedHash
    ) {
      throw new HuhuError("VERSION_CONFLICT", "预检期间工作目录发生变化，请重新选择");
    }
    const executionHash =
      input.environment && previous?.launchReceipt?.attempt
        ? undefined
        : prepared && (environmentHash ?? this.configurationId(prepared));
    if (input.expectedConfigurationId && (prepared?.env || input.environment)) this.rejectDispatchEnvironment();
    if (input.expectedConfigurationId && executionHash && input.expectedConfigurationId !== executionHash) {
      throw new HuhuError("VERSION_CONFLICT", "已冻结的启动配置发生变化", {
        details: { reason: "launch_configuration_changed" },
      });
    }
    const running = this.inflight.get(input.requestId);
    if (running) {
      const sameIntent =
        intent.resolvedHash === null
          ? running.intent.literalHash === intent.literalHash
          : running.intent.resolvedHash === intent.resolvedHash;
      if (!sameIntent || (executionHash && running.executionHash && executionHash !== running.executionHash))
        throw errors.idempotencyMismatch();
      if (!running.signal?.aborted) return running.result;
    }
    const reserved = input.expectedConfigurationId !== undefined && !previous?.launchReceipt?.attempt;
    if (
      reserved &&
      this.d.dispatchBudget &&
      (!this.syncRetainedDispatches() || !this.d.dispatchBudget.claim("retained", input.requestId))
    ) {
      throw new HuhuError("RUN_UNKNOWN", "本机保留进程已达上限，请关闭不用的会话", {
        details: { reason: "retained_process_limit" },
      });
    }
    let createdId: string | undefined;
    const result = this.doLaunch(input, intent, executionHash, prepared, signal, (id) => {
      createdId = id;
    }).finally(() => {
      if (this.inflight.get(input.requestId)?.result === result) this.inflight.delete(input.requestId);
    });
    this.inflight.set(input.requestId, { intent, executionHash, result, signal });
    const session = await result;
    if (session.id === createdId) onCreated?.(session);
    return session;
  }

  private launchDirectory(root: string, cwd: string | undefined): string {
    if (cwd === undefined) return root;
    if (path.isAbsolute(cwd)) {
      try {
        const explicit = realpathSync(cwd);
        if (isWithin(localDrivePath(realpathSync(root)), localDrivePath(explicit)) && statSync(explicit).isDirectory())
          return explicit;
      } catch {
        // 不存在或不可访问。
      }
    }
    throw errors.invalidInput("启动目录必须是 Space 内现有的绝对目录");
  }

  private async prepareLaunch(
    input: Omit<LaunchInput, "requestId">,
    newPiId?: string,
    historyCandidates?: ReadonlyMap<string, string | null>,
    signal = this.d.signal,
  ) {
    const space = this.d.spaces.validateForLaunch(input.spaceId, input.spaceRevision);
    if (
      space.id.startsWith("space-task") &&
      (input.profile === "workspace-write" || input.checkoutRoot || (input.cwd && input.cwd !== space.root))
    ) {
      throw errors.permissionDenied("临时目录仅允许在原目录只读执行");
    }
    // cmd.exe 把盘符的扩展路径当作 UNC。常规长度的本机路径可用普通盘符形式启动。
    if (!input.history && input.checkoutRoot && input.cwd !== undefined && input.cwd !== input.checkoutRoot)
      throw errors.invalidInput("启动目录与所选工作树不一致");
    const checkout = input.checkoutRoot
      ? (await verifyLocalCheckout(space.root, input.checkoutRoot, signal)).root
      : space.root;
    const directory = this.launchDirectory(checkout, input.cwd);
    const cwd = localDrivePath(directory);
    if (process.platform === "win32" && cwd.length > MAX_WINDOWS_CORE_CWD) {
      throw new HuhuError("INVALID_INPUT", "Windows 上的 Herdr Core 无法在此长度的工作目录中启动，请选择较短的目录", {
        details: { stage: "cwd", reason: "windows_cwd_too_long", maxLength: MAX_WINDOWS_CORE_CWD },
      });
    }
    if (input.resumeSessionId !== undefined && !isValidNativeId(input.resumeSessionId))
      throw errors.invalidInput("会话 id 无效");
    let argv: string[] | undefined;
    let env: Record<string, string> | undefined;
    let nativeSessionId: string | undefined;
    let controlled: ControlledPlan | undefined;
    let codexHistory: ReturnType<typeof prepareCodexHistory> | undefined;
    const history = input.history;
    if (history && !this.currentHistorySource(input, cwd, historyCandidates))
      throw errors.notFound("原生会话来源已变化或标识不唯一，请重新选择");
    if (input.profile === "workspace-write" && !input.controlled)
      throw errors.permissionDenied("当前 Provider 不支持受控工作区写入");
    if (input.controlled) {
      const driver = this.d.drivers?.get(input.controlled);
      if (
        !driver ||
        input.provider !== driver.provider ||
        !driver.modes.includes(history ? "resume" : "new") ||
        (input.provider !== "codex" && (input.profile === "workspace-write" || input.taskMcp || history)) ||
        input.prompt !== undefined ||
        input.resumeSessionId !== undefined ||
        input.command !== undefined ||
        input.env !== undefined ||
        input.environment ||
        (history && (!input.resumeDispatchId || history.mode !== "resume"))
      )
        throw errors.invalidInput("受控会话启动来源无效");
      const approval = input.profile === "workspace-write" ? this.d.spaces.dispatchWriteApproval(space) : undefined;
      if (input.profile === "workspace-write" && (!approval || cwd !== approval.root || history)) {
        throw new HuhuError("PERMISSION_DENIED", "当前工作区版本尚未批准 Agent 写入", {
          details: { reason: "workspace_write_approval_required" },
        });
      }
      controlled = await driver.prepare(input, approval);
    } else if (input.template) {
      if (input.provider !== "shell" || input.environment || input.command !== undefined)
        throw errors.invalidInput("HC 模板的启动方式无效");
      argv = [input.template];
    } else if (input.command !== undefined) {
      if (input.provider !== "shell") throw errors.invalidInput("command 只能与终端（shell）一起用");
      argv = shellCommand(input.shell ?? "default", input.command);
      if (input.env && Object.keys(input.env).length > 0) env = input.env;
    } else if (input.provider === "shell" && input.shell && input.shell !== "default") {
      argv = [shellProgram(input.shell)];
    } else if (input.provider !== "shell") {
      const r = await this.d.resolve({
        agentId: input.provider,
        mode: "interactive",
        model: input.model,
        effort: input.effort,
        fast: input.fast,
        prompt: input.prompt,
        args: input.args,
        resume: input.resumeSessionId,
        history: input.history,
        newPiId,
      });
      argv = [r.command, ...r.argv];
      env = Object.keys(r.env).length > 0 ? r.env : undefined;
      nativeSessionId = r.nativeSessionId;
      if (history && (input.provider === "claude" || input.provider === "codex" || input.provider === "agy")) {
        if (env?.[historyProfileKey(input.provider)] !== history.profile)
          throw errors.invalidInput("原生历史资料目录未绑定");
        if (input.provider === "codex") {
          if (!this.d.codexHistoryRuntime || !history.file || !history.profile)
            throw errors.invalidInput("本机 Codex 历史启动程序不可用");
          codexHistory = prepareCodexHistory(
            argv,
            { file: history.file, profile: history.profile, nativeId: history.nativeId, cwd, mode: history.mode },
            this.d.codexHistoryRuntime,
          );
        }
      }
    }
    return { space, cwd, checkoutRoot: localDrivePath(checkout), argv, env, controlled, nativeSessionId, codexHistory };
  }

  private currentHistorySource(
    input: Pick<LaunchInput, "provider" | "history">,
    cwd: string,
    candidates?: ReadonlyMap<string, string | null>,
  ): boolean {
    const { provider, history } = input;
    if (!history?.file || (provider !== "pi" && provider !== "claude" && provider !== "codex" && provider !== "agy"))
      return false;
    if (provider !== "pi" && (!history.profile || !history.sourceCwd || localDrivePath(history.sourceCwd) !== cwd))
      return false;
    const source = {
      provider,
      file: history.file,
      nativeSessionId: history.nativeId,
      historyId: history.sourceId,
      revision: history.revision,
      cwd: history.sourceCwd ?? cwd,
    };
    if (provider === "claude" && history.mode === "fork") {
      const candidates = nativeHistoryCandidates(provider, history.profile!);
      return (
        !!candidates &&
        !!history.forkId &&
        !candidates.has(history.forkId.toLowerCase()) &&
        nativeHistorySourceMatches(source, history.profile, candidates)
      );
    }
    return nativeHistorySourceMatches(source, history.profile, candidates);
  }

  private prepareEnvironment(
    input: LaunchInput,
    selection: AgentEnvironmentSelection,
    prepared: Awaited<ReturnType<SessionsService["prepareLaunch"]>>,
  ) {
    if (!this.d.environmentProfile || input.controlled || input.command !== undefined || input.env !== undefined)
      throw errors.invalidInput("当前启动方式无法使用启动环境");
    const profile = this.d.environmentProfile(selection, input.provider);
    const env = mergeLaunchEnvironment(
      prepared.env,
      Object.fromEntries(profile.ordinary.map(({ name, value }) => [name, value])),
    );
    return {
      env,
      hash: launchHash({
        selection,
        provider: input.provider,
        cwd: prepared.cwd,
        argv: prepared.argv,
        names: Object.keys(env).sort(),
      }),
    };
  }

  /** 已保存配置的会话预览。Core 默认 shell 由 Core 配置选择。 */
  async preview(
    input: Omit<LaunchInput, "requestId" | "env" | "resumeSessionId">,
  ): Promise<{ machineId: string; cwd: string; command: string | null; argv: string[] }> {
    const { space, cwd, argv } = await this.prepareLaunch(input);
    const [command, ...args] = argv ?? [];
    return { machineId: space.machineId, cwd, command: command ?? null, argv: args };
  }

  async freezeLaunch(
    input: Omit<LaunchInput, "requestId">,
    historyCandidates?: ReadonlyMap<string, string | null>,
  ): Promise<string> {
    const prepared = await this.prepareLaunch(input, undefined, historyCandidates);
    if (prepared.env) this.rejectDispatchEnvironment();
    return this.configurationId(prepared);
  }

  private rejectDispatchEnvironment(): never {
    throw errors.invalidInput("受控派遣暂不支持额外环境变量", { reason: "dispatch_environment_unavailable" });
  }

  private configurationId(prepared: Awaited<ReturnType<SessionsService["prepareLaunch"]>>): string {
    const controlled = prepared.controlled;
    const { dispatchId: _dispatchId, ...source } = controlled?.resume ?? {};
    return launchHash({
      machineId: prepared.space.machineId,
      ...(prepared.space.id.startsWith("space-task") && {
        taskSpace: [prepared.space.id, prepared.space.revision, "read-only"],
      }),
      cwd: prepared.cwd,
      argv: prepared.argv,
      controlled: controlled?.resume ? { ...controlled, resume: source } : controlled,
      envNames: Object.keys(prepared.env ?? {}).sort(),
    });
  }

  private unknown(session: { requestId: string; id?: string }, reason: string): HuhuError {
    return new HuhuError("RUN_UNKNOWN", "启动结果待核实，请用原启动请求重查", {
      retryable: true,
      details: { stage: "run", reason, requestId: session.requestId, ...(session.id ? { sessionId: session.id } : {}) },
    });
  }

  private verifyIntent(session: SessionRecord, intent: LaunchIntent, executionHash?: string): LaunchReceipt {
    const receipt = session.launchReceipt;
    if (!receipt) throw this.unknown(session, "legacy_record");
    const sameIntent =
      intent.resolvedHash === null
        ? receipt.attempt && receipt.literalIntentHash === intent.literalHash
        : receipt.intentHash === intent.resolvedHash;
    if (!sameIntent || (executionHash && receipt.executionHash !== executionHash)) throw errors.idempotencyMismatch();
    return receipt;
  }

  private async doLaunch(
    input: LaunchInput,
    intent: LaunchIntent,
    executionHash: string | undefined,
    prepared: Awaited<ReturnType<SessionsService["prepareLaunch"]>> | undefined,
    signal: AbortSignal | undefined,
    onRecordCreated?: (id: string) => void,
  ): Promise<SessionRecord> {
    const previous = this.recordedLaunch(input.requestId);
    const priorReceipt = previous && this.verifyIntent(previous, intent, executionHash);
    if (previous && priorReceipt?.attempt) {
      this.recordLaunchRequest(previous, priorReceipt);
      if (previous.state === "exited") return previous;
      return this.findLaunch(previous, signal);
    }
    if (!prepared || !executionHash || !intent.resolvedHash) throw errors.invalidInput("启动配置不可用");

    const { space, cwd, controlled, codexHistory } = prepared;
    let { env } = prepared;
    this.d.spaces.validateForLaunch(space.id, input.spaceRevision);
    let { argv } = prepared;
    const receipt: LaunchReceipt = priorReceipt ?? {
      vaultId: this.d.vaultId,
      machineId: space.machineId,
      intentHash: intent.resolvedHash,
      literalIntentHash: intent.literalHash,
      executionHash,
      argvHash: argv && !input.template ? launchHash(argv) : null,
      checkoutRoot: prepared.checkoutRoot,
    };
    const history = input.history;
    const nativeSessionId = history
      ? history.mode === "resume" && (input.provider !== "codex" || input.resumeDispatchId)
        ? history.nativeId
        : history.mode === "fork" && input.provider === "pi"
          ? history.forkId
          : undefined
      : (prepared.nativeSessionId ?? input.resumeSessionId);
    const session: SessionRecord = previous ?? {
      id: newId("cap").replace(/^cap-/, "sess-"),
      spaceId: space.id,
      provider: input.provider,
      model: input.model ?? null,
      state: "launching",
      requestId: input.requestId,
      terminalId: null,
      name:
        input.name ??
        input.template ??
        (input.command !== undefined
          ? "命令：" + input.command.replace(/\s+/g, " ").slice(0, 40)
          : input.provider === "shell"
            ? "终端"
            : (agentById(input.provider)?.displayName ?? input.provider)),
      ...(input.command !== undefined ? { command: input.command } : {}),
      cwd,
      createdAt: this.d.now().toISOString(),
      ...(nativeSessionId ? { nativeSessionId } : {}),
      ...(history?.mode === "resume" && nativeSessionId ? { historyId: history.sourceId } : {}),
      ...(input.controlled ? { controlled: input.controlled } : {}),
      ...(input.profile === "workspace-write" && { writableDispatch: true as const }),
      ...(input.expectedConfigurationId && { dispatchOwned: true as const }),
      launchReceipt: receipt,
    };
    this.recordLaunchRequest(session, receipt);
    this.save(session);
    // A retry can confirm a launch, but only this call can report creating the record.
    if (!previous) onRecordCreated?.(session.id);
    let client: HerdrClient;
    let core: Awaited<ReturnType<typeof identifyCore>>;
    try {
      client = await this.d.core();
      signal?.throwIfAborted();
      core = await identifyCore(client);
    } catch (error) {
      signal?.throwIfAborted();
      const current = this.currentLaunch(session, intent, executionHash);
      if (current.launchReceipt?.attempt) return this.findLaunch(current, signal);
      const cause = error instanceof Error ? error.message : String(error);
      throw this.confirmNotCreated(current, receipt, "connect", "连接 Herdr Core 失败，启动请求尚未发送", cause);
    }
    signal?.throwIfAborted();
    if (input.environment) {
      try {
        const currentPlan = this.prepareEnvironment(input, input.environment, prepared);
        if (currentPlan.hash !== executionHash) throw new HuhuError("VERSION_CONFLICT", "启动环境已变化，请重新选择");
        env = Object.keys(currentPlan.env).length ? currentPlan.env : undefined;
        signal?.throwIfAborted();
      } catch (error) {
        const current = this.currentLaunch(session, intent, executionHash);
        if (current.launchReceipt?.attempt) return this.findLaunch(current, signal);
        this.save({ ...current, state: "failed", error: "启动环境未通过提交前复核，启动请求尚未发送。" });
        throw error;
      }
    }
    if (input.template) {
      const { templates } = await client.call<{ templates: { name: string; error?: string }[] }>(
        "templates.list",
        {},
        signal,
      );
      if (!templates.some(({ name, error }) => name === input.template && !error))
        throw errors.notFound("所选目标的 HC 模板不可用");
    }
    if (input.checkoutRoot) {
      try {
        await verifyLocalCheckout(space.root, input.checkoutRoot, signal);
      } catch {
        const current = this.currentLaunch(session, intent, executionHash);
        if (current.launchReceipt?.attempt) return this.findLaunch(current, signal);
        throw this.confirmNotCreated(current, receipt, "run", "所选工作树已移动或变化，启动请求尚未发送");
      }
    }
    // The Vault writer makes this read, claim and synchronous RPC submission a single turn.
    // Another service may have claimed the same request while this connection was opening.
    const current = this.currentLaunch(session, intent, executionHash);
    if (current.launchReceipt?.attempt) return this.findLaunch(current, signal);
    this.d.spaces.validateForLaunch(space.id, input.spaceRevision);
    if (history) {
      try {
        if (
          localDrivePath(this.launchDirectory(prepared.checkoutRoot, cwd)) !== cwd ||
          !this.currentHistorySource(input, cwd)
        )
          throw errors.invalidInput("原生会话来源已变化");
      } catch {
        throw this.confirmNotCreated(current, receipt, "run", "原生会话来源已变化，启动请求尚未发送");
      }
    }
    const attempt = { id: randomUUID(), core };
    if (controlled) {
      argv = this.d.drivers!.get(input.controlled!)!.start(
        controlled,
        {
          vaultId: receipt.vaultId,
          machineId: receipt.machineId,
          sessionId: session.id,
          attempt: attempt.id,
          coreId: core.id,
        },
        input.taskMcp,
      );
    }
    let codexHistoryStage: ReturnType<typeof stageCodexHistory> | undefined;
    if (codexHistory) {
      try {
        codexHistoryStage = stageCodexHistory(codexHistory, this.d.dir, attempt.id);
      } catch {
        throw this.confirmNotCreated(current, receipt, "run", "无法保存 Codex 历史回执，启动请求尚未发送");
      }
    }
    if (codexHistoryStage) argv = codexHistoryStage.argv;
    const historyLaunch =
      history && (input.historySelection !== undefined || input.provider !== "pi")
        ? {
            history,
            spaceRevision: input.spaceRevision,
            selection: input.historySelection ?? "",
            cwd: input.cwd ?? cwd,
            ...(input.checkoutRoot && { checkoutRoot: input.checkoutRoot }),
            ...(codexHistoryStage && { codex: codexHistoryStage.receipt }),
            ...(input.resumeDispatchId &&
              input.expectedConfigurationId && {
                dispatch: { id: input.resumeDispatchId, configurationId: input.expectedConfigurationId },
              }),
          }
        : undefined;
    let pending: SessionRecord = {
      ...current,
      state: "launching",
      ...(historyLaunch && { historyLaunch }),
      launchReceipt: { ...receipt, ...((controlled || codexHistoryStage) && { argvHash: launchHash(argv) }), attempt },
    };
    delete pending.error;
    this.save(pending);
    let terminal: Terminal | undefined;
    let rejectedBeforeCreation = false;
    try {
      const terminalEnv = controlled
        ? { ELECTRON_RUN_AS_NODE: "1" }
        : codexHistoryStage
          ? { ...env, ELECTRON_RUN_AS_NODE: "1", NODE_OPTIONS: "", NODE_PATH: "" }
          : env;
      terminal = await client.call<Terminal>("terminal.run", {
        ...(argv ? { argv } : {}),
        cwd,
        ...(terminalEnv ? { env: terminalEnv } : {}),
        labels: launchLabels(this.d.vaultId, pending),
        name: session.id,
      });
    } catch (error) {
      // JSON-RPC parameter rejection happens before terminal.run. spawn_failed also covers holder timeouts.
      rejectedBeforeCreation =
        error instanceof HerdrError && error.rpc.code === -32602 && error.kind === "invalid_params";
    }
    if (signal?.aborted) {
      throw this.unknown(pending, "launch_scope_ended");
    }
    pending = this.currentLaunch(pending, intent, executionHash);
    if (pending.launchReceipt?.attempt?.id !== attempt.id) throw this.unknown(pending, "attempt_changed");
    if (pending.launchReceipt.attempt.binding && (pending.state === "running" || pending.state === "exited"))
      return pending;
    if (rejectedBeforeCreation) {
      throw this.confirmNotCreated(pending, receipt, "run", "Herdr Core 拒绝了启动参数，未创建终端");
    }
    const binding = terminal && this.verifyTerminal(pending, terminal);
    if (terminal && binding) return this.bind(pending, terminal, binding);
    if (terminal?.address && hasLaunchLabels(terminal, launchLabels(this.d.vaultId, pending))) {
      pending.launchReceipt = { ...pending.launchReceipt!, attempt: { ...attempt, addressHint: terminal.address } };
      this.save(pending);
    }

    return this.findLaunch(pending, signal);
  }

  private currentLaunch(
    session: SessionRecord,
    intent: LaunchIntent,
    executionHash: string | undefined,
  ): SessionRecord {
    const current = this.recordedLaunch(session.requestId);
    if (current?.id !== session.id) throw this.unknown(session, "launch_receipt_unavailable");
    this.verifyIntent(current, intent, executionHash);
    return current;
  }

  async recover(id: string, signal: AbortSignal): Promise<SessionRecord> {
    const session = this.get(id);
    const origin = this.recordedLaunch(session.requestId);
    if (origin?.id !== id || !origin.launchReceipt || !origin.launchReceipt.attempt)
      throw errors.invalidInput("没有可核对的原启动请求");
    return this.findLaunch(origin, signal);
  }

  async inspectPromptLaunch(operationRef: string, signal: AbortSignal) {
    const record = this.recordedLaunch("plan-prompt-" + operationRef);
    if (!record || record.state === "failed" || record.state === "exited") return record;
    if (!record.launchReceipt?.attempt) return record;
    return this.recover(record.id, signal);
  }

  hasLaunchAttempt(requestId: string): boolean {
    return this.recordedLaunch(requestId)?.launchReceipt?.attempt !== undefined;
  }

  hasWorkspaceLaunchAttempt(spaceId: string, requestId: string): boolean {
    const index = this.readRequestIndex(requestId);
    if (!index) return false;
    const record = this.recordedLaunch(requestId, index);
    if (record?.spaceId !== spaceId) throw errors.idempotencyMismatch();
    return record.launchReceipt?.attempt !== undefined;
  }

  historyLaunchReplay(requestId: string, selection: string): LaunchInput | undefined {
    const session = this.recordedLaunch(requestId);
    const frozen = session?.historyLaunch;
    if (!session?.launchReceipt?.attempt || !frozen) return undefined;
    if (frozen.selection !== selection) throw errors.invalidInput("requestId 已用于另一条历史启动请求");
    return {
      requestId,
      spaceId: session.spaceId,
      spaceRevision: frozen.spaceRevision,
      provider: session.provider,
      cwd: frozen.cwd,
      ...(frozen.checkoutRoot && { checkoutRoot: frozen.checkoutRoot }),
      history: frozen.history,
      historySelection: selection,
      ...(frozen.dispatch && {
        controlled: "codex",
        resumeDispatchId: frozen.dispatch.id,
        expectedConfigurationId: frozen.dispatch.configurationId,
      }),
    };
  }

  resumeOwner(sessionId: string): string | undefined {
    try {
      const session = this.readSessionFile(sessionId + ".json");
      if (session.launchReceipt && this.localReceipt(session.launchReceipt)) return session.historyLaunch?.dispatch?.id;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  resumeWriterBusy(session: SessionRecord): boolean {
    const owner = this.executionOwner(session);
    return (
      session.state === "exited" &&
      !!session.historyLaunch?.dispatch &&
      !!owner &&
      this.d.drivers?.get("codex")?.resumeWriterBusy?.(this.d.vaultId, this.d.spaces.machineId, owner) === true
    );
  }

  async observeHistorySessions(records: SessionRecord[]): Promise<SessionRecord[]> {
    if (!records.some((session) => session.state !== "exited" && session.launchReceipt?.attempt)) return records;
    const snapshot = await this.snapshot();
    if (snapshot.kind !== "available") return records;
    return records.map((session) => {
      const attempt = session.launchReceipt?.attempt;
      if (!attempt || session.state === "exited" || !sameCore(attempt.core, snapshot.core)) return session;
      const labels = launchLabels(this.d.vaultId, session);
      const candidates = snapshot.terminals.filter((terminal) => hasLaunchLabels(terminal, labels));
      const terminal = candidates.length === 1 ? candidates[0] : undefined;
      if (terminal?.state !== "finished" || (attempt.addressHint && terminal.address !== attempt.addressHint))
        return session;
      const verified = this.verifyTerminal(session, terminal);
      if (!verified || (attempt.binding && !sameProcess(attempt.binding, verified))) return session;
      return { ...session, state: "exited" };
    });
  }

  async releaseAbandonedResumes(abandoned: (dispatchId: string) => boolean): Promise<void> {
    for (const session of this.list()) {
      const dispatchId = session.historyLaunch?.dispatch?.id;
      if (!dispatchId || !["launching", "running", "unknown"].includes(session.state)) continue;
      try {
        if (!abandoned(dispatchId)) continue;
        const current = await this.findLaunch(session, this.d.signal);
        if (
          current.state === "running" &&
          current.historyLaunch?.dispatch?.id === dispatchId &&
          abandoned(dispatchId)
        ) {
          const generation = sessionGeneration(current);
          if (generation) await this.kill(current.id, generation);
        }
      } catch {
        // The original Core generation must be verified on the next poll.
      }
    }
  }

  private async findLaunch(session: SessionRecord, signal: AbortSignal | undefined): Promise<SessionRecord> {
    if (session.state === "exited") return session;
    const snapshot = await this.snapshot();
    if (signal?.aborted) throw this.unknown(session, "launch_scope_ended");
    const current = this.recordedLaunch(session.requestId);
    const attempt = session.launchReceipt?.attempt;
    if (current?.id !== session.id || current.launchReceipt?.attempt?.id !== attempt?.id)
      throw this.unknown(session, "attempt_changed");
    if (current.state === "exited") return current;
    if (launchHash(current.launchReceipt?.attempt) !== launchHash(attempt)) {
      if (current.state === "running" && current.launchReceipt?.attempt?.binding) return current;
      throw this.unknown(current, current.launchReceipt?.attempt?.issue ?? "attempt_changed");
    }
    const updated = this.applySnapshot(current, snapshot);
    if (updated.state === "failed") throw errors.invalidInput(updated.error ?? "终端未启动");
    if (snapshot.kind === "unavailable") throw this.unknown(updated, "snapshot_unavailable");
    if (updated.state === "running" || updated.state === "exited") return updated;
    throw this.unknown(updated, updated.launchReceipt?.attempt?.issue ?? "snapshot_unavailable");
  }

  private confirmNotCreated(
    session: SessionRecord,
    receipt: LaunchReceipt,
    stage: "connect" | "run",
    message: string,
    cause?: string,
  ): HuhuError {
    this.save({ ...session, state: "failed", launchReceipt: receipt, error: message });
    return new HuhuError("HERDR_UNAVAILABLE", message, {
      details: {
        stage,
        reason: "confirmed_not_created",
        requestId: session.requestId,
        sessionId: session.id,
        ...(cause ? { cause } : {}),
      },
    });
  }

  private matchesTerminal(session: SessionRecord, terminal: Terminal): boolean {
    const receipt = session.launchReceipt;
    if (!receipt || !hasLaunchLabels(terminal, launchLabels(this.d.vaultId, session))) return false;
    if (!terminal.cwd || localDrivePath(terminal.cwd) !== session.cwd) return false;
    return (
      receipt.argvHash === null || (Array.isArray(terminal.argv) && launchHash(terminal.argv) === receipt.argvHash)
    );
  }

  private verifyTerminal(session: SessionRecord, terminal: Terminal): ProcessBinding | null {
    return this.matchesTerminal(session, terminal) ? processBinding(terminal) : null;
  }

  private bind(session: SessionRecord, terminal: Terminal, binding: ProcessBinding): SessionRecord {
    const finished = terminal.state === "finished";
    const history = this.confirmNativeHistory(session, binding);
    if (session.state === "running" && !finished && !history) return session;
    const receipt = session.launchReceipt!;
    const attempt = receipt.attempt!;
    const next: SessionRecord = {
      ...session,
      ...history,
      terminalId: binding.address,
      state: finished ? "exited" : "running",
      launchReceipt: { ...receipt, attempt: { id: attempt.id, core: attempt.core, binding } },
      ...(finished
        ? {
            exitCode: terminal.exit_code ?? null,
            exitedAt: terminal.finished_ms ? new Date(terminal.finished_ms).toISOString() : this.d.now().toISOString(),
          }
        : {}),
    };
    delete next.error;
    this.save(next);
    if (history) this.d.onHistoryIdentityConfirmed?.(next.id);
    return next;
  }

  private confirmNativeHistory(
    session: SessionRecord,
    binding: ProcessBinding,
  ): Pick<SessionRecord, "nativeSessionId" | "historyId"> | undefined {
    const frozen = session.historyLaunch;
    const history = frozen?.history;
    const attempt = session.launchReceipt?.attempt;
    if (session.nativeSessionId || !history || !attempt || !history.profile || !history.file) return undefined;
    if (session.provider === "claude" && history.mode === "fork" && history.forkId) {
      const historyId = claudeHistoryChild(history.profile, history.forkId, session.cwd);
      if (historyId) return { nativeSessionId: history.forkId, historyId };
    } else if (session.provider === "codex" && frozen?.codex) {
      const child = readCodexHistoryReceipt(frozen.codex, attempt.id, binding, {
        nativeId: history.nativeId,
        file: history.file,
        profile: history.profile,
        cwd: session.cwd,
        mode: history.mode,
      });
      if (child && history.mode === "resume") return { nativeSessionId: child.id, historyId: history.sourceId };
      const historyId = child && codexHistoryChild(child.file, child.id, session.cwd);
      if (child && historyId) return { nativeSessionId: child.id, historyId };
    }
    return undefined;
  }

  private markUnknown(session: SessionRecord, issue: string): SessionRecord {
    const receipt = session.launchReceipt!;
    if (session.state === "unknown" && receipt.attempt?.issue === issue) return session;
    const next: SessionRecord = {
      ...session,
      state: "unknown",
      terminalId: null,
      launchReceipt: { ...receipt, attempt: { ...receipt.attempt!, issue } },
    };
    this.save(next);
    return next;
  }

  private async snapshot(observer?: HerdrClient, ownOnly = true): Promise<TerminalSnapshot> {
    if (this.d.signal?.aborted) return { kind: "unavailable" };
    try {
      const client = observer ?? (this.d.peekCore ? await this.d.peekCore() : await this.d.core());
      if (client === "absent") return { kind: "absent" };
      if (!client) return { kind: "unavailable" };
      this.d.signal?.throwIfAborted();
      const core = await identifyCore(client);
      const { terminals } = await client.call<{ terminals: Terminal[] }>("terminal.list", {
        all: true,
        ...(ownOnly && { labels: { "huhu.vault": this.d.vaultId } }),
      });
      return Array.isArray(terminals) ? { kind: "available", client, core, terminals } : { kind: "unavailable" };
    } catch {
      return { kind: "unavailable" };
    }
  }

  private applySnapshot(session: SessionRecord, snapshot: TerminalSnapshot): SessionRecord {
    const attempt = session.launchReceipt?.attempt;
    if (!attempt) return session;
    if (snapshot.kind !== "available") {
      if (snapshot.kind === "unavailable" && attempt.binding) return session;
      return this.markUnknown(session, snapshot.kind === "absent" ? "core_absent" : "snapshot_unavailable");
    }
    if (!sameCore(attempt.core, snapshot.core)) return this.markUnknown(session, "core_changed");
    const labels = launchLabels(this.d.vaultId, session);
    const candidates = snapshot.terminals.filter((terminal) => hasLaunchLabels(terminal, labels));
    if (candidates.length > 1) return this.markUnknown(session, "multiple_matches");
    const candidate = candidates[0];
    if (!candidate) return this.markUnknown(session, attempt.binding ? "binding_lost" : "no_match");
    if (attempt.addressHint && candidate.address !== attempt.addressHint)
      return this.markUnknown(session, "binding_lost");
    if (candidate.reason === "spawn_pending") return this.markUnknown(session, "spawn_pending");
    const binding = this.verifyTerminal(session, candidate);
    if (!binding) return this.markUnknown(session, "process_unverified");
    if (attempt.binding && !sameProcess(attempt.binding, binding)) return this.markUnknown(session, "binding_lost");
    return this.bind(session, candidate, binding);
  }

  private async verifiedTerminal(
    session: SessionRecord,
    observer?: HerdrClient,
  ): Promise<{ client: HerdrClient; terminal: Terminal }> {
    const attempt = session.launchReceipt?.attempt;
    if (observer && !attempt?.binding) throw this.unknown(session, "process_unverified");
    const snapshot = await this.snapshot(observer);
    if (snapshot.kind !== "available") throw this.unknown(session, "snapshot_unavailable");
    if (attempt && !sameCore(attempt.core, snapshot.core)) throw this.unknown(session, "core_changed");
    const labels = launchLabels(this.d.vaultId, session);
    const candidates = snapshot.terminals.filter((terminal) => hasLaunchLabels(terminal, labels));
    const terminal = candidates.length === 1 ? candidates[0] : undefined;
    if (!terminal || terminal.address !== session.terminalId) throw this.unknown(session, "binding_lost");
    if (attempt?.binding) {
      const binding = this.verifyTerminal(session, terminal);
      if (!binding || !sameProcess(attempt.binding, binding)) throw this.unknown(session, "binding_lost");
    }
    return { client: snapshot.client, terminal };
  }

  terminalAttachment(session: SessionRecord, signal?: AbortSignal) {
    const attempt = session.launchReceipt?.attempt;
    if (!attempt?.binding || attempt.binding.address !== session.terminalId)
      throw this.unknown(session, "process_unverified");
    const expected = attempt.binding;
    const verifyTerminal = (raw: unknown) => {
      const terminal = raw && typeof raw === "object" ? this.verifyTerminal(session, raw as Terminal) : null;
      if (!terminal || !sameProcess(expected, terminal)) throw this.unknown(session, "binding_lost");
    };
    return {
      verify: async (client: HerdrClient, hello: CoreHello) => {
        if (!sameCore(attempt.core, { id: hello.core.id, generation: hello.generation }))
          throw this.unknown(session, "core_changed");
        verifyTerminal(await client.call("terminal.get", { terminal: expected.address }, signal));
      },
      verifyTerminal,
    };
  }

  async takeover(client: HerdrClient, session: SessionRecord, signal: AbortSignal) {
    const binding = session.launchReceipt!.attempt!.binding!;
    session.cwd = localDrivePath(session.cwd);
    await client.call(
      "terminal.label",
      { terminal: binding.address, labels: launchLabels(this.d.vaultId, session) },
      signal,
    );
    const raw = await client.call<Terminal>("terminal.get", { terminal: binding.address }, signal);
    const actual = this.verifyTerminal(session, raw);
    if (!actual || !sameProcess(actual, binding) || raw.state !== "live")
      throw errors.versionConflict("外部进程已变化");
    this.save(session);
    return { sessionId: session.id, generation: sessionGeneration(session)! };
  }

  recordWorkspaceExit(id: string, generation: string, terminal: Terminal) {
    const record = this.get(id);
    const binding = record.launchReceipt?.attempt?.binding;
    if (
      !binding ||
      sessionGeneration(record) !== generation ||
      terminal.address !== binding.address ||
      terminal.created_ms !== binding.createdMs ||
      terminal.state !== "finished" ||
      (terminal.pid != null && terminal.pid !== binding.pid) ||
      !this.matchesTerminal(record, terminal)
    )
      return;
    if (record.state !== "exited") this.bind(record, terminal, binding);
  }

  /** Read a single live Core snapshot for a workspace close or placement preview. */
  async workspaceTerminalFacts(spaceId: string) {
    const records = this.list(spaceId);
    const snapshot = records.some((record) => record.terminalId && record.state !== "exited")
      ? await this.snapshot(undefined, false)
      : null;
    const available = snapshot?.kind === "available" && snapshot.terminals.length <= 4096 ? snapshot : null;
    const terminals = new Map(available?.terminals.map((terminal) => [terminal.address, terminal]));
    const roots = new Map(
      records.map((record) => {
        const attempt = record.launchReceipt?.attempt;
        const terminal = record.terminalId ? terminals.get(record.terminalId) : undefined;
        const process =
          available &&
          terminal &&
          attempt?.binding &&
          sameCore(attempt.core, available.core) &&
          this.verifyTerminal(
            record,
            terminal.state === "finished" && terminal.pid == null
              ? { ...terminal, pid: attempt.binding.pid }
              : terminal,
          );
        return [
          record.id,
          {
            record,
            terminal: process && attempt?.binding && sameProcess(attempt.binding, process) ? terminal : undefined,
            generation: sessionGeneration(record),
          },
        ] as const;
      }),
    );
    return { client: available?.client, terminals, roots };
  }

  workspaceControl(id: string, controlId?: string): "manual" | "task" | "observer" {
    const record = this.list().find((session) => session.id === id);
    const ownership = this.d.inputOwnership;
    if (!record) return "observer";
    if (record.controlled || record.dispatchOwned || ownership?.hasTask(id)) return "task";
    return ownership?.allowsWorkspaceControl(id, controlId) !== false ? "manual" : "observer";
  }

  workspaceChildControlled(address: string, controls?: Record<string, string>) {
    return this.list().some(
      (record) => record.terminalId === address && this.workspaceControl(record.id, controls?.[record.id]) !== "manual",
    );
  }

  private async terminalClient(session: SessionRecord, observer?: HerdrClient): Promise<HerdrClient> {
    const { client } = await this.verifiedTerminal(session, observer);
    this.d.signal?.throwIfAborted();
    return client;
  }

  async observeStatus(id: string): Promise<"running" | "waiting_input" | "completed" | "failed" | "unknown"> {
    const session = this.list().find((record) => record.id === id);
    if (!session) return "unknown";
    if (session.state === "failed") return "failed";
    if (session.state === "exited" && !session.error && session.exitedAt)
      return session.exitCode ? "failed" : "completed";
    const current = await this.verifiedTerminal(session).catch(() => null);
    if (!current) return "unknown";
    const { terminal } = current;
    if (terminal.state === "finished" || terminal.finished_ms != null)
      return terminal.exit_code ? "failed" : "completed";
    if (terminal.state !== "live") return "unknown";
    return this.get(id).waiting?.active ? "waiting_input" : "running";
  }

  startupFailure(id: string) {
    const session = this.list().find((item) => item.id === id);
    if (!session?.controlled || session.provider !== session.controlled) return null;
    const owner = this.executionOwner(session);
    return owner
      ? (this.d.drivers?.get(session.controlled)?.startupFailure?.(this.d.vaultId, this.d.spaces.machineId, owner) ??
          null)
      : null;
  }

  async executionSession(
    id: string,
    observer?: HerdrClient,
  ): Promise<{
    binding: ExecutionBinding["sessionBinding"];
    finished: boolean;
    spaceId: string;
    nativeExisting?: boolean;
  } | null> {
    const session = this.list().find((item) => item.id === id);
    if (!session?.terminalId || session.provider === "shell") return null;
    const owner = this.executionOwner(session);
    if (!owner) return null;
    const verified = await this.verifiedTerminal(session, observer).catch(() => null);
    if (!verified) return null;
    const machineId = this.d.spaces.machineId;
    const thread = session.controlled
      ? this.d.drivers?.get(session.controlled)?.thread(this.d.vaultId, machineId, owner)
      : null;
    if (session.controlled && !thread) return null;
    const resumed = session.historyLaunch;
    if (
      resumed?.dispatch &&
      (!thread?.history ||
        thread.history.historyId !== resumed.history.sourceId ||
        thread.history.revision !== resumed.history.revision ||
        thread.threadId !== resumed.history.nativeId)
    )
      return null;
    return {
      spaceId: session.spaceId,
      finished: verified.terminal.state === "finished" || verified.terminal.finished_ms != null,
      ...(thread && { nativeExisting: thread.canContinue && !session.writableDispatch }),
      binding: {
        machineId,
        sessionId: session.id,
        coreId: owner.coreId,
        coreAddress: owner.address,
        processGeneration: owner.generation,
        provider: session.provider,
        nativeSessionId: thread?.threadId ?? null,
      },
    };
  }

  private executionOwner(session: SessionRecord) {
    const attempt = session.launchReceipt?.attempt;
    if (!attempt?.binding) return null;
    return {
      id: session.id,
      coreId: attempt.core.id,
      attempt: attempt.id,
      ...attempt.binding,
      generation: sessionGeneration(session)!,
    };
  }

  private matchesExecution(
    owner: NonNullable<ReturnType<SessionsService["executionOwner"]>>,
    { vaultId, sessionBinding: binding }: ExecutionBinding,
  ): boolean {
    return (
      vaultId === this.d.vaultId &&
      binding.machineId === this.d.spaces.machineId &&
      owner.generation === binding.processGeneration &&
      owner.address === binding.coreAddress &&
      owner.coreId === binding.coreId
    );
  }

  private nativeOwner(execution: ExecutionBinding) {
    const session = this.list().find(({ id }) => id === execution.sessionBinding.sessionId);
    if (
      !session?.controlled ||
      session.controlled !== execution.sessionBinding.provider ||
      session.provider !== session.controlled ||
      this.recordedLaunch(session.requestId)?.id !== session.id
    )
      return null;
    const owner = this.executionOwner(session);
    if (!owner || !this.matchesExecution(owner, execution)) return null;
    return owner;
  }

  private driver(execution: ExecutionBinding) {
    return this.d.drivers?.get(execution.sessionBinding.provider as AgentId);
  }

  nativeEvidence(execution: ExecutionBinding) {
    const owner = this.nativeOwner(execution);
    if (!owner) return null;
    return this.driver(execution)?.reconcile(execution, owner) ?? null;
  }

  nativeReports(
    execution: ExecutionBinding,
    inputSha256: string,
    resultMode: "allow_no_update" | undefined,
    stopIntent: () => string | null,
  ) {
    const owner = this.nativeOwner(execution);
    return owner
      ? (this.driver(execution)?.readPendingReports(execution, owner, inputSha256, resultMode, stopIntent) ?? [])
      : [];
  }

  async answerNative(
    input: NativeAnswer,
    send: boolean,
    signal: AbortSignal,
    ownsInput: () => boolean,
    finalAdmission: TaskFinalAnswerAdmission | undefined,
  ): Promise<NativeAnswerStatus> {
    const { execution } = input;
    const driver = this.driver(execution);
    if (!driver) return "unsupported";
    const owner = this.nativeOwner(execution);
    const { answerIntents } = driver;
    const persisted = (): NativeAnswerStatus | null => {
      const intent = answerIntents.lookup(input);
      if (intent === "occupied") return "stale";
      if (intent === "original") return owner && driver.answerAccepted(input, owner) ? "accepted" : "unknown";
      return null;
    };
    const prior = persisted();
    if (prior) return prior;
    if (!owner) return "stale";

    const { sessionId } = execution.sessionBinding;
    const session = this.list().find(({ id }) => id === sessionId);
    if (!session || session.state === "exited" || !ownsInput() || driver.reconcile(execution, owner)?.finished)
      return "stale";
    const verifyOriginal = async () => {
      try {
        const { terminal } = await this.verifiedTerminal(session);
        return terminal.state === "finished" ||
          terminal.finished_ms != null ||
          !this.nativeOwner(execution) ||
          !ownsInput()
          ? "stale"
          : "live";
      } catch (error) {
        const reason = error instanceof HuhuError && error.details?.reason;
        return reason === "core_changed" || reason === "binding_lost" ? "stale" : "unknown";
      }
    };
    if (session.state !== "running") return (await verifyOriginal()) === "stale" ? "stale" : "unknown";
    const inspect = await driver.answer(input, owner, signal);
    if (!inspect) {
      const verification = await verifyOriginal();
      signal.throwIfAborted();
      return persisted() ?? (verification === "stale" ? "stale" : "unknown");
    }
    let observed: NativeAnswerStatus;
    try {
      const verification = await verifyOriginal();
      signal.throwIfAborted();
      if (verification !== "live") return persisted() ?? verification;
      observed = await inspect.exchange("inspect");
    } finally {
      inspect.close();
    }
    const afterInspect = persisted();
    if (afterInspect) return afterInspect;
    signal.throwIfAborted();
    if (observed !== "not_sent" || !send) return observed === "accepted" ? "unknown" : observed;

    const submit = await driver.answer(input, owner, signal);
    if (!submit) return persisted() ?? "unknown";
    try {
      const verification = await verifyOriginal();
      signal.throwIfAborted();
      if (verification !== "live") return persisted() ?? verification;
      // There is no await between the Vault intent and the first possible socket write.
      if (!finalAdmission?.(input)) return "stale";
      if (!answerIntents.claim(input)) return persisted() ?? "unknown";
      const result = await submit.exchange("submit");
      if (driver.answerAccepted(input, owner)) return "accepted";
      return result === "stale" || result === "unsupported" ? result : "unknown";
    } finally {
      submit.close();
    }
  }

  async stopNative(
    input: NativeStop,
    send: boolean,
    signal: AbortSignal,
    control: { inputSha256: string; intent(): string | null; ownsInput(): boolean; claim(): boolean },
  ): Promise<NativeStopStatus> {
    const { execution, stopId } = input;
    const driver = this.driver(execution);
    if (!driver) return "unsupported";
    const owner = this.nativeOwner(execution);
    const original = () => {
      const evidence = owner && driver.reconcile(execution, owner);
      return evidence?.proof.inputSha256 === control.inputSha256 ? evidence : null;
    };
    const persisted = (): NativeStopStatus | null => {
      const id = control.intent();
      const evidence = original();
      if (evidence?.terminalStatus === "completed" || evidence?.terminalStatus === "failed") return "completed";
      if (id !== null && id !== stopId) return "stale";
      if (id === stopId) {
        if (
          owner &&
          evidence?.terminalStatus === "interrupted" &&
          evidence.proof.nativeTurnId &&
          driver.stopWritten(input, owner, evidence.proof.nativeTurnId)
        )
          return "stopped";
        return "unknown";
      }
      if (evidence?.terminalStatus === "interrupted") return "stale";
      return evidence?.finished ? "unknown" : null;
    };
    const prior = persisted();
    if (prior) return prior;
    const session = this.list().find(({ id }) => id === execution.sessionBinding.sessionId);
    if (!owner || session?.state !== "running" || !control.ownsInput()) return "stale";
    if (!original()) return "unknown";

    const channel = await driver.stop(input, owner, signal);
    try {
      const verified = await this.verifiedTerminal(session).catch((error: unknown) => {
        return error instanceof HuhuError &&
          (error.details?.reason === "core_changed" || error.details?.reason === "binding_lost")
          ? "stale"
          : "unknown";
      });
      signal.throwIfAborted();
      const latest = persisted();
      if (latest) return latest;
      if (typeof verified === "string") return verified;
      if (
        verified.terminal.state === "finished" ||
        verified.terminal.finished_ms != null ||
        !this.nativeOwner(execution) ||
        !control.ownsInput()
      )
        return "stale";
      if (!channel) return "unknown";
      // Hold the claim durably before the first possible socket write, with no await between them.
      if (send && !control.claim()) return persisted() ?? "unknown";
      const result = await channel.exchange(send ? "submit" : "inspect");
      return (
        persisted() ??
        (!send && (result === "not_sent" || result === "stale" || result === "unsupported") ? result : "unknown")
      );
    } finally {
      channel?.close();
    }
  }

  async writeExecutionInput(
    execution: ExecutionBinding,
    text: string,
    signal: AbortSignal,
    claim: () => boolean,
    resultMode?: "allow_no_update",
  ): Promise<"core_written" | "not_sent" | "unknown" | "busy"> {
    signal.throwIfAborted();
    const { sessionBinding: binding } = execution;
    const previous = this.list().find(({ id }) => id === binding.sessionId);
    if (!previous) return "not_sent";
    const priorOwner = this.executionOwner(previous);
    if (
      !priorOwner ||
      !this.matchesExecution(priorOwner, execution) ||
      !!previous.controlled !== !!binding.nativeSessionId
    )
      return "not_sent";
    const channel = previous.controlled && (await this.driver(execution)?.submit(execution, priorOwner, signal));
    if (previous.controlled && !channel) return "not_sent";
    let nativeSubmitted = false;
    try {
      const verified = await this.verifiedTerminal(previous).catch(() => null);
      signal.throwIfAborted();
      if (!verified || verified.terminal.state === "finished" || verified.terminal.finished_ms != null)
        return "not_sent";
      const session = this.list().find(({ id }) => id === binding.sessionId);
      if (
        session?.state !== "running" ||
        session.provider !== binding.provider ||
        session.controlled !== previous.controlled ||
        session.terminalId !== binding.coreAddress
      )
        return "not_sent";
      const owner = this.executionOwner(session);
      if (!owner || !this.matchesExecution(owner, execution)) return "not_sent";
      // Claim and submit in one synchronous turn after verifying the original process.
      if (session.historyLaunch?.dispatch?.id === execution.dispatchId) {
        const driver = this.driver(execution);
        if (!driver?.assertResumeConfiguration) return "not_sent";
        driver.assertResumeConfiguration(execution, owner);
      } else if (channel) this.driver(execution)?.assertConfiguration?.(execution, owner);
      if (!claim()) return "busy";
      try {
        if (channel) {
          channel.submit(text, resultMode);
          nativeSubmitted = true;
          return "unknown";
        }
        await verified.client.call("terminal.send", { terminal: binding.coreAddress, text });
        return "core_written";
      } catch {
        return "unknown";
      }
    } finally {
      if (channel && !nativeSubmitted) channel.close();
    }
  }

  reviewInputPending(id: string): boolean {
    return this.find(id)?.reviewComments?.some((comment) => comment.sending) ?? false;
  }

  private async controlTerminal(
    session: SessionRecord,
    method: "terminal.interrupt" | "terminal.kill",
    generation?: string,
    controlId?: string,
  ): Promise<void> {
    if (!session.terminalId) throw errors.invalidInput("会话没有终端");
    if (generation !== undefined && sessionGeneration(session) !== generation)
      throw new HuhuError("VERSION_CONFLICT", "会话进程代次已变化");
    if (this.d.inputOwnership?.hasTask(session.id)) throw errors.invalidInput("该会话由任务持有输入权");
    const client = await this.terminalClient(session);
    this.d.signal?.throwIfAborted();
    if (this.d.inputOwnership?.hasTask(session.id)) throw errors.invalidInput("该会话由任务持有输入权");
    if (controlId !== undefined && this.workspaceControl(session.id, controlId) !== "manual")
      throw errors.permissionDenied("原终端的输入控制权已变化");
    if (generation !== undefined && sessionGeneration(this.get(session.id)) !== generation)
      throw new HuhuError("VERSION_CONFLICT", "会话进程代次已变化");
    const release = generation === undefined ? undefined : this.d.inputOwnership?.take(session.id, "manual");
    if (generation !== undefined && this.d.inputOwnership && !release)
      throw errors.invalidInput("该会话的输入权当前已被占用");
    try {
      if (method === "terminal.interrupt") await interruptTerminal(client, session.terminalId);
      else await client.call(method, { terminal: session.terminalId });
    } finally {
      release?.();
    }
  }

  async output(id: string, lines = 200, observer?: HerdrClient): Promise<{ text: string; complete: boolean }> {
    const s = this.get(id);
    if (!s.terminalId) throw errors.invalidInput("会话没有终端");
    const r = await (
      await this.terminalClient(s, observer)
    ).call<{ text?: string; screen?: string; history?: string }>("terminal.read", {
      terminal: s.terminalId,
      lines: Math.min(Math.max(lines, 1), 2000),
    });
    const text = r.text ?? [r.history, r.screen].filter(Boolean).join("\n");
    return { text, complete: true };
  }

  async interrupt(id: string, generation?: string, controlId?: string): Promise<void> {
    await this.controlTerminal(this.get(id), "terminal.interrupt", generation, controlId);
  }

  async kill(id: string, generation?: string): Promise<void> {
    await this.controlTerminal(this.get(id), "terminal.kill", generation);
  }

  private lastReconcile = 0;

  /**
   * 用只读快照查回未确定的启动，并核对已绑定进程的退出。2 秒内只查一次。
   */
  async reconcile(): Promise<void> {
    const mine = this.list().filter(
      (x) =>
        !this.inflight.has(x.requestId) &&
        ((x.state === "running" && x.terminalId) ||
          (x.launchReceipt?.attempt && (x.state === "launching" || x.state === "unknown"))),
    );
    if (mine.length === 0 || Date.now() - this.lastReconcile < 2000) return;
    this.lastReconcile = Date.now();
    const snapshot = await this.snapshot();
    for (const sess of mine) {
      if (this.inflight.has(sess.requestId)) continue;
      try {
        const current = this.get(sess.id);
        if (
          current.state !== sess.state ||
          current.terminalId !== sess.terminalId ||
          current.launchReceipt?.attempt?.id !== sess.launchReceipt?.attempt?.id
        )
          continue;
        if (current.launchReceipt) {
          this.applySnapshot(current, snapshot);
          continue;
        }
        if (snapshot.kind === "unavailable") continue;
        const t =
          snapshot.kind === "available"
            ? snapshot.terminals.find(
                (x) => x.address === current.terminalId && hasLaunchLabels(x, launchLabels(this.d.vaultId, current)),
              )
            : undefined;
        if (t && t.state !== "finished" && t.finished_ms == null) continue;
        const at = t?.finished_ms ? new Date(t.finished_ms).toISOString() : this.d.now().toISOString();
        if (t) this.save({ ...current, state: "exited", exitCode: t.exit_code ?? null, exitedAt: at });
        else this.save({ ...current, state: "unknown", error: "无法核对原终端是否已退出" });
      } catch {
        /* 单条记录读写失败不影响其他会话和列表 */
      }
    }
  }

  // ---- 等人工（Herdr 状态订阅）----

  /** 终端对应的运行中会话（核对 huhu.session 标签由调用方负责）。 */
  byTerminal(terminalId: string, sessionLabel?: string): SessionRecord | null {
    return (
      this.list().find(
        (x) => x.terminalId === terminalId && x.state === "running" && (!sessionLabel || x.id === sessionLabel),
      ) ?? null
    );
  }

  /** 应用一条程序状态：返回是否发生了“进入 blocked”或“离开 blocked”。同一次 blocked 重复到达（重连、快照）不产生新的发生标识。 */
  applyStatus(
    sessionId: string,
    status: ProgramStatus | null,
  ): { session: SessionRecord; transition: "blocked" | "cleared" | null } {
    const sess = this.get(sessionId);
    const w = sess.waiting;
    if (status?.state === "blocked") {
      if (w?.active) {
        const next = { ...w, kind: status.kind ?? null, msg: status.msg ?? null, app: status.app ?? w.app };
        if (JSON.stringify(next) !== JSON.stringify(w)) this.save({ ...sess, waiting: next });
        return { session: this.get(sessionId), transition: null };
      }
      this.save({
        ...sess,
        waiting: {
          n: (w?.n ?? 0) + 1,
          active: true,
          kind: status.kind ?? null,
          msg: status.msg ?? null,
          app: status.app ?? null,
          since: this.d.now().toISOString(),
          ...(w?.taskId ? { taskId: w.taskId } : {}),
          ...(w?.handled !== undefined ? { handled: w.handled } : {}),
        },
      });
      return { session: this.get(sessionId), transition: "blocked" };
    }
    if (w?.active) {
      this.save({ ...sess, waiting: { ...w, active: false } });
      return { session: this.get(sessionId), transition: "cleared" };
    }
    return { session: sess, transition: null };
  }

  /** 终端结束：未解除的等待标为过期。 */
  expireWaiting(sessionId: string): boolean {
    const sess = this.get(sessionId);
    if (!sess.waiting?.active) return false;
    this.save({ ...sess, waiting: { ...sess.waiting, active: false, expired: true } });
    return true;
  }

  markWaitingHandled(sessionId: string, n: number): void {
    const sess = this.get(sessionId);
    if (sess.waiting?.n === n && sess.waiting.handled !== n)
      this.save({ ...sess, waiting: { ...sess.waiting, handled: n } });
  }

  setWaitingTask(sessionId: string, taskId: string): void {
    const sess = this.get(sessionId);
    if (sess.waiting && sess.waiting.taskId !== taskId) this.save({ ...sess, waiting: { ...sess.waiting, taskId } });
  }

  setWaitingTaskRun(sessionId: string, occurrence: number, taskRun: NonNullable<WaitingInfo["taskRun"]>): boolean {
    const session = this.get(sessionId);
    const waiting = session.waiting;
    if (!waiting?.active || waiting.n !== occurrence) return false;
    if (waiting.taskRun?.taskId === taskRun.taskId && waiting.taskRun.runId === taskRun.runId) return false;
    this.save({ ...session, waiting: { ...waiting, taskRun } });
    return true;
  }

  pinWaitingOwner(sessionId: string, occurrence: number, dispatchId: string): boolean {
    const session = this.get(sessionId);
    const waiting = session.waiting;
    if (!waiting?.active || waiting.n !== occurrence) return false;
    if (waiting.ownerDispatchId) return waiting.ownerDispatchId === dispatchId;
    this.save({ ...session, waiting: { ...waiting, ownerDispatchId: dispatchId } });
    return true;
  }

  // ---- 变更审查意见 ----

  comments(id: string): ReviewComment[] {
    return this.get(id).reviewComments ?? [];
  }

  addComment(id: string, c: { path: string; side: "old" | "new"; line: number; text: string }): ReviewComment {
    const s = this.get(id);
    const text = noControl(c.text);
    if (!text) throw errors.invalidInput("意见不能为空");
    if (text.length > 2000) throw errors.invalidInput("意见最多 2000 个字");
    if (
      !c.path ||
      hasControl(c.path) ||
      c.path.startsWith("/") ||
      c.path.split("/").includes("..") ||
      c.path.length > 1000
    )
      throw errors.invalidInput("文件路径无效");
    if (!Number.isInteger(c.line) || c.line < 1 || c.line > 10_000_000) throw errors.invalidInput("行号无效");
    const list = s.reviewComments ?? [];
    if (list.length >= MAX_COMMENTS) throw errors.invalidInput(`每个会话最多 ${MAX_COMMENTS} 条意见，请先删除已发送的`);
    const comment: ReviewComment = {
      id: newId("cap").replace(/^cap-/, "rc-"),
      path: c.path,
      side: c.side,
      line: c.line,
      text,
      createdAt: this.d.now().toISOString(),
      sentAt: null,
    };
    this.save({ ...s, reviewComments: [...list, comment] });
    return comment;
  }

  deleteComment(id: string, commentId: string): void {
    const s = this.get(id);
    const list = s.reviewComments ?? [];
    const comment = list.find((x) => x.id === commentId);
    if (!comment) throw errors.notFound("意见不存在");
    this.save({ ...s, reviewComments: list.filter((x) => x.id !== commentId) });
    if (comment.sending) this.d.inputOwnership?.notifyReviewRecovered(id);
  }

  private sending = new Set<string>();

  /** 把意见整理成一段文本写入会话输入（terminal.send，会自动回车提交）；dryRun 只返回将要发送的文本。成功后才标记已发送。 */
  async sendComments(
    id: string,
    ids?: string[],
    dryRun = false,
    generation?: string,
    controlId?: string,
  ): Promise<{ sent: number; text: string }> {
    const s = this.get(id);
    if (!dryRun && s.controlled) throw errors.invalidInput("受控 Codex 会话只支持任务原生输入");
    if (!dryRun && (s.state !== "running" || !s.terminalId))
      throw errors.invalidInput("会话没有在运行：恢复会话后再发送");
    if (this.sending.has(id)) throw errors.invalidInput("正在发送上一批意见，请稍候");
    const all = s.reviewComments ?? [];
    // 显式指定时也只允许“未发送”的（含发送状态未知的）；已确认发送过的不能再发
    const chosen = ids
      ? all.filter((c) => ids.includes(c.id) && c.sentAt === null && (generation === undefined || !c.sending))
      : all.filter((c) => c.sentAt === null && !c.sending);
    if (generation !== undefined && ids && chosen.length !== new Set(ids).size)
      throw errors.invalidInput("审查意见已发送、状态待核实或不属于这个会话");
    if (chosen.length === 0) throw errors.invalidInput("没有待发送的意见");
    const text = [
      "请根据以下审查意见继续工作：",
      ...chosen.map((c) => `${safePath(c.path)}:${c.side === "new" ? "新" : "旧"}${c.line} — ${c.text}`),
    ].join("\n");
    if (dryRun) return { sent: 0, text };
    const release = this.d.inputOwnership?.take(id, "review", controlId, {
      recovering: chosen.every((comment) => comment.sending),
    });
    if (this.d.inputOwnership && !release) throw errors.invalidInput("该会话的输入权当前已被占用");
    this.sending.add(id);
    try {
      const client = await this.terminalClient(s);
      if (generation !== undefined) {
        const latest = this.get(id);
        if (sessionGeneration(latest) !== generation || launchHash(latest.reviewComments ?? []) !== launchHash(all))
          throw errors.versionConflict(launchHash(latest));
      }
      const mark = (patch: (c: ReviewComment) => ReviewComment) => {
        const cur = this.get(id);
        this.save({
          ...cur,
          reviewComments: (cur.reviewComments ?? []).map((c) => (chosen.some((x) => x.id === c.id) ? patch(c) : c)),
        });
      };
      const clear = (c: ReviewComment): ReviewComment => {
        const { sending: _s, ...rest } = c;
        return rest;
      };
      // 先落盘“发送中”：发送期间崩溃时，重启后能看出这批意见送达状态未知，而不是静默重发
      mark((c) => ({ ...c, sending: true }));
      try {
        await client.call("terminal.send", { terminal: s.terminalId, text });
      } catch (e) {
        if (e instanceof HerdrError) {
          mark(clear); // Core 明确拒绝了：没有送达
          const msg = `${e.message} ${e.kind ?? ""}`;
          if (/not.?found|unknown terminal|no such terminal|no terminal|has finished|finished/i.test(msg))
            throw errors.invalidInput("会话的终端已经结束：恢复会话后再发送");
          throw e;
        }
        // 超时或连接中断：请求可能已经送达。保留“发送中”，由用户确认后再决定是否重发
        throw new HuhuError(
          "INTERNAL",
          "发送结果未知（连接中断或超时）：这批意见标记为“发送状态未知”，确认终端里没有收到后再重发",
          { retryable: false },
        );
      }
      const at = this.d.now().toISOString();
      mark((c) => ({ ...clear(c), sentAt: at }));
      return { sent: chosen.length, text };
    } finally {
      this.sending.delete(id);
      release?.();
    }
  }

  rename(id: string, name: string): SessionRecord {
    if (!name.trim()) throw errors.invalidInput("名称必填");
    const next = { ...this.get(id), name: name.trim() };
    this.save(next);
    return next;
  }
}
