import { randomUUID } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import path from "node:path";
import { HuhuError, errors, newId } from "@huhu/contracts";
import { HerdrError, type HerdrClient } from "@huhu/herdr-client";
import {
  historyProfileKey,
  isValidNativeId,
  isWithin,
  nativeHistoryCandidates,
  nativeHistorySourceMatches,
} from "./history/scanner.js";
import { prepareCodexHistory, stageCodexHistory } from "./history/codex-fork.js";
import { agentById } from "../shared/catalog.js";
import { shellCommand, shellProgram } from "../shared/shell.js";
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
import type { ControlledPlan } from "./controlled-provider.js";
import { mergeLaunchEnvironment, type AgentEnvironmentSelection } from "./launch-environment.js";
import {
  localDrivePath,
  unknownSessionLaunch,
  type LaunchInput,
  type OnSessionCreated,
  type SessionRecord,
  type SessionsDeps,
} from "./session-record.js";
import type { SessionStore } from "./session-store.js";

// Core 0.1.19 on Windows fails at 259 UTF-16 code units, including with an extended path.
const MAX_WINDOWS_CORE_CWD = 258;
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
    if (input.controlled && (input.env !== undefined || input.environment !== undefined))
      this.rejectDispatchEnvironment();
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
    let prepared: Awaited<ReturnType<SessionLauncher["prepareLaunch"]>> | undefined;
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
    prepared: Awaited<ReturnType<SessionLauncher["prepareLaunch"]>>,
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

  private configurationId(prepared: Awaited<ReturnType<SessionLauncher["prepareLaunch"]>>): string {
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
    prepared: Awaited<ReturnType<SessionLauncher["prepareLaunch"]>> | undefined,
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
        const currentPlan = this.prepareEnvironment(input, input.environment, prepared);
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
        if (
          localDrivePath(this.launchDirectory(prepared.checkoutRoot, cwd)) !== cwd ||
          !this.currentHistorySource(input, cwd)
        )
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
