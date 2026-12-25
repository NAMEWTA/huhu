import { HuhuError, errors, type ExecutionBinding, type TaskFinalAnswerAdmission } from "@huhu/contracts";
import type { CoreHello, HerdrClient } from "@huhu/herdr-client";
import { claudeHistoryChild, codexHistoryChild } from "./history/scanner.js";
import { readCodexHistoryReceipt } from "./history/codex-fork.js";
import type { AgentId } from "../shared/catalog.js";
import {
  hasLaunchLabels,
  identifyCore,
  launchHash,
  launchLabels,
  processBinding,
  sameCore,
  sameProcess,
  type LaunchReceipt,
  type ProcessBinding,
  type Terminal,
} from "./launch-binding.js";
import type { NativeAnswer, NativeAnswerStatus } from "./native-answer.js";
import type { NativeStop, NativeStopStatus } from "./native-stop.js";
import {
  localDrivePath,
  sessionGeneration,
  unknownSessionLaunch,
  type LaunchInput,
  type OnSessionCreated,
  type ProgramStatus,
  type ReviewComment,
  type SessionRecord,
  type SessionsDeps,
  type WaitingInfo,
  type TerminalSnapshot,
} from "./session-record.js";
import { SessionStore, type LaunchIndex } from "./session-store.js";
import { SessionLauncher } from "./session-launcher.js";
import { SessionAnnotations } from "./session-annotations.js";
import { SessionTerminalIo } from "./session-terminal-io.js";

export { publicSession, sessionGeneration } from "./session-record.js";
export type {
  SessionRecord,
  OnSessionCreated,
  ReviewComment,
  WaitingInfo,
  ProgramStatus,
  LaunchInput,
  SessionsDeps,
} from "./session-record.js";

/** One facade for session launch, durable state and host/process ownership. */
export class SessionsService {
  private readonly store: SessionStore;
  private readonly launcher: SessionLauncher;
  private readonly annotations: SessionAnnotations;
  private readonly io: SessionTerminalIo;

  constructor(private readonly d: SessionsDeps) {
    this.store = new SessionStore(d);
    this.launcher = new SessionLauncher(
      d,
      this.store,
      {
        findLaunch: (session, signal) => this.findLaunch(session, signal),
        confirmNotCreated: (session, receipt, stage, message, cause) =>
          this.confirmNotCreated(session, receipt, stage, message, cause),
        verifyTerminal: (session, terminal) => this.verifyTerminal(session, terminal),
        bind: (session, terminal, binding) => this.bind(session, terminal, binding),
      },
      () => this.syncRetainedDispatches(),
    );
    this.io = new SessionTerminalIo(d, this.store, {
      snapshot: (observer, ownOnly) => this.snapshot(observer, ownOnly),
      verifyTerminal: (session, terminal) => this.verifyTerminal(session, terminal),
      verifiedTerminal: (session, observer) => this.verifiedTerminal(session, observer),
    });
    this.annotations = new SessionAnnotations(d, this.store, (session) => this.io.terminalClient(session));
  }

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

  private save(session: SessionRecord): void {
    this.store.save(session);
  }

  recordedLaunch(requestId: string, index?: LaunchIndex): SessionRecord | undefined {
    return this.store.recordedLaunch(requestId, index);
  }

  list(spaceId?: string): SessionRecord[] {
    return this.store.list(spaceId);
  }

  find(id: string): SessionRecord | undefined {
    return this.store.find(id);
  }

  get(id: string): SessionRecord {
    return this.store.get(id);
  }

  resumeOwner(sessionId: string): string | undefined {
    return this.store.resumeOwner(sessionId);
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

  launch(input: LaunchInput, callerSignal?: AbortSignal, onCreated?: OnSessionCreated): Promise<SessionRecord> {
    return this.launcher.launch(input, callerSignal, onCreated);
  }

  /** 已保存配置的会话预览。Core 默认 shell 由 Core 配置选择。 */
  preview(
    input: Omit<LaunchInput, "requestId" | "env" | "resumeSessionId">,
  ): Promise<{ machineId: string; cwd: string; command: string | null; argv: string[] }> {
    return this.launcher.preview(input);
  }

  freezeLaunch(
    input: Omit<LaunchInput, "requestId">,
    historyCandidates?: ReadonlyMap<string, string | null>,
  ): Promise<string> {
    return this.launcher.freezeLaunch(input, historyCandidates);
  }

  recover(id: string, signal: AbortSignal): Promise<SessionRecord> {
    return this.launcher.recover(id, signal);
  }

  inspectPromptLaunch(operationRef: string, signal: AbortSignal) {
    return this.launcher.inspectPromptLaunch(operationRef, signal);
  }

  hasLaunchAttempt(requestId: string): boolean {
    return this.launcher.hasLaunchAttempt(requestId);
  }

  hasWorkspaceLaunchAttempt(spaceId: string, requestId: string): boolean {
    return this.launcher.hasWorkspaceLaunchAttempt(spaceId, requestId);
  }

  historyLaunchReplay(requestId: string, selection: string): LaunchInput | undefined {
    return this.launcher.historyLaunchReplay(requestId, selection);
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
    if (signal?.aborted) throw unknownSessionLaunch(session, "launch_scope_ended");
    const current = this.recordedLaunch(session.requestId);
    const attempt = session.launchReceipt?.attempt;
    if (current?.id !== session.id || current.launchReceipt?.attempt?.id !== attempt?.id)
      throw unknownSessionLaunch(session, "attempt_changed");
    if (current.state === "exited") return current;
    if (launchHash(current.launchReceipt?.attempt) !== launchHash(attempt)) {
      if (current.state === "running" && current.launchReceipt?.attempt?.binding) return current;
      throw unknownSessionLaunch(current, current.launchReceipt?.attempt?.issue ?? "attempt_changed");
    }
    const updated = this.applySnapshot(current, snapshot);
    if (updated.state === "failed") throw errors.invalidInput(updated.error ?? "终端未启动");
    if (snapshot.kind === "unavailable") throw unknownSessionLaunch(updated, "snapshot_unavailable");
    if (updated.state === "running" || updated.state === "exited") return updated;
    throw unknownSessionLaunch(updated, updated.launchReceipt?.attempt?.issue ?? "snapshot_unavailable");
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
    if (observer && !attempt?.binding) throw unknownSessionLaunch(session, "process_unverified");
    const snapshot = await this.snapshot(observer);
    if (snapshot.kind !== "available") throw unknownSessionLaunch(session, "snapshot_unavailable");
    if (attempt && !sameCore(attempt.core, snapshot.core)) throw unknownSessionLaunch(session, "core_changed");
    const labels = launchLabels(this.d.vaultId, session);
    const candidates = snapshot.terminals.filter((terminal) => hasLaunchLabels(terminal, labels));
    const terminal = candidates.length === 1 ? candidates[0] : undefined;
    if (!terminal || terminal.address !== session.terminalId) throw unknownSessionLaunch(session, "binding_lost");
    if (attempt?.binding) {
      const binding = this.verifyTerminal(session, terminal);
      if (!binding || !sameProcess(attempt.binding, binding)) throw unknownSessionLaunch(session, "binding_lost");
    }
    return { client: snapshot.client, terminal };
  }

  terminalAttachment(session: SessionRecord, signal?: AbortSignal) {
    const attempt = session.launchReceipt?.attempt;
    if (!attempt?.binding || attempt.binding.address !== session.terminalId)
      throw unknownSessionLaunch(session, "process_unverified");
    const expected = attempt.binding;
    const verifyTerminal = (raw: unknown) => {
      const terminal = raw && typeof raw === "object" ? this.verifyTerminal(session, raw as Terminal) : null;
      if (!terminal || !sameProcess(expected, terminal)) throw unknownSessionLaunch(session, "binding_lost");
    };
    return {
      verify: async (client: HerdrClient, hello: CoreHello) => {
        if (!sameCore(attempt.core, { id: hello.core.id, generation: hello.generation }))
          throw unknownSessionLaunch(session, "core_changed");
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

  private lastReconcile = 0;

  /**
   * 用只读快照查回未确定的启动，并核对已绑定进程的退出。2 秒内只查一次。
   */
  async reconcile(): Promise<void> {
    const mine = this.list().filter(
      (x) =>
        !this.launcher.hasInflight(x.requestId) &&
        ((x.state === "running" && x.terminalId) ||
          (x.launchReceipt?.attempt && (x.state === "launching" || x.state === "unknown"))),
    );
    if (mine.length === 0 || Date.now() - this.lastReconcile < 2000) return;
    this.lastReconcile = Date.now();
    const snapshot = await this.snapshot();
    for (const sess of mine) {
      if (this.launcher.hasInflight(sess.requestId)) continue;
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

  workspaceTerminalFacts(spaceId: string) {
    return this.io.workspaceTerminalFacts(spaceId);
  }

  workspaceControl(id: string, controlId?: string): "manual" | "task" | "observer" {
    return this.io.workspaceControl(id, controlId);
  }

  workspaceChildControlled(address: string, controls?: Record<string, string>) {
    return this.io.workspaceChildControlled(address, controls);
  }

  observeStatus(id: string): Promise<"running" | "waiting_input" | "completed" | "failed" | "unknown"> {
    return this.io.observeStatus(id);
  }

  output(id: string, lines = 200, observer?: HerdrClient): Promise<{ text: string; complete: boolean }> {
    return this.io.output(id, lines, observer);
  }

  interrupt(id: string, generation?: string, controlId?: string): Promise<void> {
    return this.io.interrupt(id, generation, controlId);
  }

  kill(id: string, generation?: string): Promise<void> {
    return this.io.kill(id, generation);
  }

  byTerminal(terminalId: string, sessionLabel?: string): SessionRecord | null {
    return this.annotations.byTerminal(terminalId, sessionLabel);
  }

  applyStatus(
    sessionId: string,
    status: ProgramStatus | null,
  ): { session: SessionRecord; transition: "blocked" | "cleared" | null } {
    return this.annotations.applyStatus(sessionId, status);
  }

  expireWaiting(sessionId: string): boolean {
    return this.annotations.expireWaiting(sessionId);
  }

  markWaitingHandled(sessionId: string, n: number): void {
    this.annotations.markWaitingHandled(sessionId, n);
  }

  setWaitingTask(sessionId: string, taskId: string): void {
    this.annotations.setWaitingTask(sessionId, taskId);
  }

  setWaitingTaskRun(sessionId: string, occurrence: number, taskRun: NonNullable<WaitingInfo["taskRun"]>): boolean {
    return this.annotations.setWaitingTaskRun(sessionId, occurrence, taskRun);
  }

  pinWaitingOwner(sessionId: string, occurrence: number, dispatchId: string): boolean {
    return this.annotations.pinWaitingOwner(sessionId, occurrence, dispatchId);
  }

  comments(id: string): ReviewComment[] {
    return this.annotations.comments(id);
  }

  addComment(id: string, comment: { path: string; side: "old" | "new"; line: number; text: string }): ReviewComment {
    return this.annotations.addComment(id, comment);
  }

  deleteComment(id: string, commentId: string): void {
    this.annotations.deleteComment(id, commentId);
  }

  sendComments(
    id: string,
    ids?: string[],
    dryRun = false,
    generation?: string,
    controlId?: string,
  ): Promise<{ sent: number; text: string }> {
    return this.annotations.sendComments(id, ids, dryRun, generation, controlId);
  }

  rename(id: string, name: string): SessionRecord {
    return this.annotations.rename(id, name);
  }
}
