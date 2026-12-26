import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import path from "node:path";
import { HuhuError, errors, newId } from "@huhu/contracts";
import { HerdrError, type HerdrClient } from "@huhu/herdr-client";
import { stageCodexHistory } from "./history/codex-fork.js";
import { agentById } from "../shared/catalog.js";
import {
  hasLaunchLabels,
  identifyCore,
  launchHash,
  launchLabels,
  type LaunchReceipt,
  type ProcessBinding,
  type Terminal,
} from "./launch-binding.js";
import { verifyLocalCheckout } from "./project-worktrees.js";
import {
  localDrivePath,
  unknownSessionLaunch,
  type LaunchInput,
  type OnSessionCreated,
  type SessionRecord,
  type SessionsDeps,
} from "./session-record.js";
import type { SessionStore } from "./session-store.js";
import {
  launchDirectory,
  prepareLaunch,
  currentHistorySource,
  prepareEnvironment,
  configurationId,
  rejectDispatchEnvironment,
} from "./session-launch-preparation.js";

type LaunchIntent = { literalHash: string; resolvedHash: string | null };

/** Terminal reconciliation remains with the existing progress / process owner. */
interface LaunchTerminalPort {
  findLaunch(session: SessionRecord, signal: AbortSignal | undefined): Promise<SessionRecord>;
  confirmNotCreated(
    session: SessionRecord,
    receipt: LaunchReceipt,
    stage: "connect" | "run",
    message: string,
    cause?: string,
  ): HuhuError;
  verifyTerminal(session: SessionRecord, terminal: Terminal): ProcessBinding | null;
  bind(session: SessionRecord, terminal: Terminal, binding: ProcessBinding): SessionRecord;
}

/** One existing launch transaction owner per SessionsService; never duplicate an accepted request. */
export class SessionLauncher {
  constructor(
    private readonly d: SessionsDeps,
    private readonly store: SessionStore,
    private readonly terminal: LaunchTerminalPort,
    private readonly syncRetainedDispatches: () => boolean,
  ) {}

  hasInflight(requestId: string): boolean {
    return this.inflight.has(requestId);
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
    if (input.controlled && (input.env !== undefined || input.environment !== undefined)) rejectDispatchEnvironment();
    const intent = this.launchIntent(input);
    const previous = this.store.recordedLaunch(input.requestId);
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
    let prepared: Awaited<ReturnType<typeof prepareLaunch>> | undefined;
    let environmentHash: string | undefined;
    try {
      prepared = await prepareLaunch(this.d, input, trackPi, undefined, signal);
      if (previous?.launchReceipt?.attempt && trackPi && prepared.nativeSessionId !== trackPi) {
        // The original process is still authoritative when the current Pi probe cannot reconstruct its command.
        prepared = undefined;
      }
      if (prepared && input.environment && !previous?.launchReceipt?.attempt) {
        environmentHash = prepareEnvironment(this.d, input, input.environment, prepared).hash;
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
        : prepared && (environmentHash ?? configurationId(prepared));
    if (input.expectedConfigurationId && (prepared?.env || input.environment)) rejectDispatchEnvironment();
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

  /** 已保存配置的会话预览。Core 默认 shell 由 Core 配置选择。 */
  async preview(
    input: Omit<LaunchInput, "requestId" | "env" | "resumeSessionId">,
  ): Promise<{ machineId: string; cwd: string; command: string | null; argv: string[] }> {
    const { space, cwd, argv } = await prepareLaunch(this.d, input);
    const [command, ...args] = argv ?? [];
    return { machineId: space.machineId, cwd, command: command ?? null, argv: args };
  }

  async freezeLaunch(
    input: Omit<LaunchInput, "requestId">,
    historyCandidates?: ReadonlyMap<string, string | null>,
  ): Promise<string> {
    const prepared = await prepareLaunch(this.d, input, undefined, historyCandidates);
    if (prepared.env) rejectDispatchEnvironment();
    return configurationId(prepared);
  }

  private verifyIntent(session: SessionRecord, intent: LaunchIntent, executionHash?: string): LaunchReceipt {
    const receipt = session.launchReceipt;
    if (!receipt) throw unknownSessionLaunch(session, "legacy_record");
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
    prepared: Awaited<ReturnType<typeof prepareLaunch>> | undefined,
    signal: AbortSignal | undefined,
    onRecordCreated?: (id: string) => void,
  ): Promise<SessionRecord> {
    const previous = this.store.recordedLaunch(input.requestId);
    const priorReceipt = previous && this.verifyIntent(previous, intent, executionHash);
    if (previous && priorReceipt?.attempt) {
      this.store.recordLaunchRequest(previous, priorReceipt);
      if (previous.state === "exited") return previous;
      return this.terminal.findLaunch(previous, signal);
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
    this.store.recordLaunchRequest(session, receipt);
    this.store.save(session);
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
      if (current.launchReceipt?.attempt) return this.terminal.findLaunch(current, signal);
      const cause = error instanceof Error ? error.message : String(error);
      throw this.terminal.confirmNotCreated(
        current,
        receipt,
        "connect",
        "连接 Herdr Core 失败，启动请求尚未发送",
        cause,
      );
    }
    signal?.throwIfAborted();
    if (input.environment) {
      try {
        const currentPlan = prepareEnvironment(this.d, input, input.environment, prepared);
        if (currentPlan.hash !== executionHash) throw new HuhuError("VERSION_CONFLICT", "启动环境已变化，请重新选择");
        env = Object.keys(currentPlan.env).length ? currentPlan.env : undefined;
        signal?.throwIfAborted();
      } catch (error) {
        const current = this.currentLaunch(session, intent, executionHash);
        if (current.launchReceipt?.attempt) return this.terminal.findLaunch(current, signal);
        this.store.save({ ...current, state: "failed", error: "启动环境未通过提交前复核，启动请求尚未发送。" });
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
        if (current.launchReceipt?.attempt) return this.terminal.findLaunch(current, signal);
        throw this.terminal.confirmNotCreated(current, receipt, "run", "所选工作树已移动或变化，启动请求尚未发送");
      }
    }
    // The Vault writer makes this read, claim and synchronous RPC submission a single turn.
    // Another service may have claimed the same request while this connection was opening.
    const current = this.currentLaunch(session, intent, executionHash);
    if (current.launchReceipt?.attempt) return this.terminal.findLaunch(current, signal);
    this.d.spaces.validateForLaunch(space.id, input.spaceRevision);
    if (history) {
      try {
        if (localDrivePath(launchDirectory(prepared.checkoutRoot, cwd)) !== cwd || !currentHistorySource(input, cwd))
          throw errors.invalidInput("原生会话来源已变化");
      } catch {
        throw this.terminal.confirmNotCreated(current, receipt, "run", "原生会话来源已变化，启动请求尚未发送");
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
        throw this.terminal.confirmNotCreated(current, receipt, "run", "无法保存 Codex 历史回执，启动请求尚未发送");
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
    this.store.save(pending);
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
      throw unknownSessionLaunch(pending, "launch_scope_ended");
    }
    pending = this.currentLaunch(pending, intent, executionHash);
    if (pending.launchReceipt?.attempt?.id !== attempt.id) throw unknownSessionLaunch(pending, "attempt_changed");
    if (pending.launchReceipt.attempt.binding && (pending.state === "running" || pending.state === "exited"))
      return pending;
    if (rejectedBeforeCreation) {
      throw this.terminal.confirmNotCreated(pending, receipt, "run", "Herdr Core 拒绝了启动参数，未创建终端");
    }
    const binding = terminal && this.terminal.verifyTerminal(pending, terminal);
    if (terminal && binding) return this.terminal.bind(pending, terminal, binding);
    if (terminal?.address && hasLaunchLabels(terminal, launchLabels(this.d.vaultId, pending))) {
      pending.launchReceipt = { ...pending.launchReceipt!, attempt: { ...attempt, addressHint: terminal.address } };
      this.store.save(pending);
    }

    return this.terminal.findLaunch(pending, signal);
  }

  private currentLaunch(
    session: SessionRecord,
    intent: LaunchIntent,
    executionHash: string | undefined,
  ): SessionRecord {
    const current = this.store.recordedLaunch(session.requestId);
    if (current?.id !== session.id) throw unknownSessionLaunch(session, "launch_receipt_unavailable");
    this.verifyIntent(current, intent, executionHash);
    return current;
  }

  async recover(id: string, signal: AbortSignal): Promise<SessionRecord> {
    const session = this.store.get(id);
    const origin = this.store.recordedLaunch(session.requestId);
    if (origin?.id !== id || !origin.launchReceipt || !origin.launchReceipt.attempt)
      throw errors.invalidInput("没有可核对的原启动请求");
    return this.terminal.findLaunch(origin, signal);
  }

  async inspectPromptLaunch(operationRef: string, signal: AbortSignal) {
    const record = this.store.recordedLaunch("plan-prompt-" + operationRef);
    if (!record || record.state === "failed" || record.state === "exited") return record;
    if (!record.launchReceipt?.attempt) return record;
    return this.recover(record.id, signal);
  }

  hasLaunchAttempt(requestId: string): boolean {
    return this.store.recordedLaunch(requestId)?.launchReceipt?.attempt !== undefined;
  }

  hasWorkspaceLaunchAttempt(spaceId: string, requestId: string): boolean {
    const index = this.store.readRequestIndex(requestId);
    if (!index) return false;
    const record = this.store.recordedLaunch(requestId, index);
    if (record?.spaceId !== spaceId) throw errors.idempotencyMismatch();
    return record.launchReceipt?.attempt !== undefined;
  }

  historyLaunchReplay(requestId: string, selection: string): LaunchInput | undefined {
    const session = this.store.recordedLaunch(requestId);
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
}
