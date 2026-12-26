import { isDeepStrictEqual } from "node:util";
import type { Context } from "@huhu/cordis";
import { bindCapability, type HuhuApi, type WebSessionGeneration } from "@huhu/kernel";
import { isAgentTool, vaultWorkspaceDirectory } from "./tool-access.js";
import {
  errors,
  HuhuError,
  isWorkbenchCaller,
  HcObservationTarget,
  type TaskFinalDispatchAdmission,
  type TaskFinalAnswerAdmission,
} from "@huhu/contracts";
import { machineId } from "@huhu/vault";
import path from "node:path";
import { mainAgentDescriptors } from "./capabilities.js";
import { HerdrCore } from "./herdr-core.js";
import { NativeHistory } from "./history/evidence-window.js";
import { historyFiles } from "./history/host-files.js";
import { registerNativeHistory } from "./history/history-capabilities.js";
import { PinStore } from "./pins.js";
import { AgentDetector, probeHistory, supportsPiHistory } from "./detect.js";
import { resolveAgentLaunch } from "./launch.js";
import { AgentSettingsStore } from "./settings.js";
import type { AgentSettingsFile } from "../shared/settings.js";
import { WaitingWatcher } from "./waiting.js";
import { SessionsService } from "./sessions.js";
import { createTerminalBridge } from "./terminal-bridge.js";
import { createPublicTerminalAccess } from "./public-terminal-access.js";
import type { SpaceStore } from "./spaces.js";
import { AgentDispatch, type DispatchProvider } from "./dispatch.js";
import { AgentDispatchStore, type DispatchLookup } from "./dispatch-store.js";
import { registerDispatch } from "./dispatch-capabilities.js";
import { RemoteTaskDispatch } from "./remote-task-dispatch.js";
import { InputOwnership } from "./input-ownership.js";
import { agentById, type AgentId } from "../shared/catalog.js";
import { registerControlledProviders, type ControlledProviderDriver } from "./controlled-provider.js";
import { CodexDispatch, resolveCodexOptions, type CodexDispatchOptions } from "./codex-dispatch.js";
import { ClaudeDispatch, resolveClaudeOptions, type ClaudeDispatchOptions } from "./claude-dispatch.js";
import { PiDispatch, resolvePiOptions, type PiDispatchOptions } from "./pi-dispatch.js";
import { AgyDispatch, resolveAgyOptions, type AgyDispatchOptions } from "./agy-dispatch.js";
import { ExecutionReceipts, pollExecutionReceipts } from "./execution-receipts.js";
import { registerAgentEnvironments } from "./launch-environment.js";
import { createHomecliTerminal } from "./homecli-terminal.js";
import { launchHash } from "./launch-binding.js";
import { registerWorkspaceLayout } from "./workspace-layout.js";
import {
  agentCoreOptions,
  openWorkspaceSpaces,
  readWorkspacePackage,
  workspaceDocumentName,
} from "./workspace-package.js";
import { spaceCanLaunch } from "../shared/space.js";
import { registerWorkspaceFiles } from "./workspace-files.js";
import { registerWorkspaceWorktrees } from "./workspace-worktrees.js";
import { localGit, localWorktreeDirectory, registrationProject } from "./project-worktrees.js";
import { ExternalSessionOwnership } from "./external-session-ownership.js";
import { registerWorkbenchAgents } from "./workbench-agents.js";
import { registerWorkbenchChanges } from "./workbench-changes.js";
import { registerWorkbenchTemplates } from "./workbench-templates.js";
import { registerWorkbenchTransfer } from "./workbench-transfer.js";
import { HcHostRuntime } from "./hc-host-runtime.js";
import { TargetWorkspaces } from "./target-workspaces.js";
import { registerTargetWorkspaces } from "./target-workspace-capabilities.js";
import { registerHostRuntime } from "./host-runtime-capabilities.js";
import { HcMachines } from "./hc-machines.js";
import { HcMachineUpdates } from "./hc-machine-updates.js";
import { registerHcMachines } from "./machine-capabilities.js";
import { createLocalHistoryActions, historySupportMessage } from "./local-history-actions.js";
import { registerLocalHistoryCapabilities } from "./local-history-capabilities.js";
import { createSessionCapabilityAccess, registerSessionCapabilities } from "./session-capabilities.js";
import { registerReviewCapabilities } from "./review-capabilities.js";

export { agentToolDescriptors } from "./capabilities.js";
export { HerdrCore } from "./herdr-core.js";
export type { HomecliTerminalService } from "./homecli-terminal.js";
export { SessionsService } from "./sessions.js";
export { createTerminalBridge, type TerminalBridge } from "./terminal-bridge.js";
export { AgentDetector } from "./detect.js";
export { resolveAgentLaunch } from "./launch.js";
export { AgentSettingsStore } from "./settings.js";
export { SpaceStore } from "./spaces.js";
export {
  validateWorkspacePackage,
  workspacePackageCatalog,
  workspacePackagePath,
  workspacePackageSnapshot,
  workspaceSpaceDirectory,
} from "./workspace-package.js";
export { AgentDispatchTargetInfoSchema, AgentDispatchResponseSchema } from "./dispatch-capabilities.js";
export {
  DispatchInput as AgentDispatchInputSchema,
  DispatchTarget as AgentDispatchTargetSchema,
} from "./dispatch-store.js";
export {
  NativeStop as AgentNativeStopInputSchema,
  NativeStopStatus as AgentNativeStopStatusSchema,
} from "./native-stop.js";
export { nativeTerminalCodes } from "./codex-dispatch.js";

function summarizeSettings(settings: AgentSettingsFile): AgentSettingsFile {
  return {
    ...settings,
    agents: Object.fromEntries(
      Object.entries(settings.agents).map(([id, { command: _command, env: _env, args: _args, ...summary }]) => [
        id,
        summary,
      ]),
    ),
  };
}

export interface HomecliOptions {
  /** 历史扫描的 HOME 与环境（测试用；缺省为进程的真实值）。 */
  history?: { home?: string; env?: NodeJS.ProcessEnv };
  /** herdr-core 可执行文件；显式配置宿主上的 HC。 */
  herdrBin?: string;
  borrowedCore?: { endpoint: string; session?: string };
  /** Resolve a browser identity against the host's current listener generation. */
  webSessionPrincipal?: WebSessionGeneration["principal"];
  /** 站内通知（程序在会话里等人工时）。 */
  /** 测试用：缩短订阅的重连间隔。 */
  waitingBackoffMs?: { min: number; max: number };
  /** Engine-owned provider protocols. Omit a provider that cannot prove input acceptance. */
  controlledProviders?: readonly ControlledProviderDriver[];
  dispatchProviders?: Partial<Record<AgentId, DispatchProvider>>;
  codexDispatch?: CodexDispatchOptions | undefined;
  claudeDispatch?: ClaudeDispatchOptions | undefined;
  piDispatch?: PiDispatchOptions | undefined;
  agyDispatch?: AgyDispatchOptions | undefined;
  receiptCheckMs?: number;
  dispatchBudget?: import("@huhu/vault").DeviceDispatchBudget;
}

export function apply(
  ctx: Context,
  api: HuhuApi,
  opts: HomecliOptions = {},
): { spaces: SpaceStore; detector: AgentDetector; sessions: SessionsService; core: HerdrCore } {
  const environmentProfile = registerAgentEnvironments(api);
  const root = api.vault.files.root;
  const spaces = openWorkspaceSpaces(api.vault.files);
  spaces.setTaskVault(api.vault.vaultId);
  spaces.ensureDefault(root); // 首次进入：默认以 Vault 根为目录的 Space
  registerWorkspaceFiles(api, spaces);
  const externalOwnership = new ExternalSessionOwnership();
  const refreshExternalOwnership = () => externalOwnership.invalidate();
  registerWorkspaceWorktrees(api, spaces, refreshExternalOwnership);
  registerWorkbenchChanges(api, spaces);
  const settingsStore = new AgentSettingsStore(path.join(api.vault.stateDir, "homecli", "agents.json"));
  const detector = new AgentDetector({ settings: () => settingsStore.get() });
  detector.snapshot();
  const dispatchOptions = resolveCodexOptions(
    opts.codexDispatch ?? { root: path.join(api.vault.stateDir, "homecli", "codex-dispatch") },
    () => detector.locate("codex", settingsStore.get())?.path,
  );
  const codex = new CodexDispatch(dispatchOptions, () => settingsStore.get());
  const claude = new ClaudeDispatch(
    resolveClaudeOptions(
      opts.claudeDispatch ?? { root: path.join(api.vault.stateDir, "homecli", "claude-dispatch") },
      () => detector.locate("claude", settingsStore.get())?.path,
    ),
    () => settingsStore.get(),
  );
  const pi = new PiDispatch(
    resolvePiOptions(
      opts.piDispatch ?? { root: path.join(api.vault.stateDir, "homecli", "pi-dispatch") },
      () => detector.locate("pi", settingsStore.get())?.path,
    ),
    () => settingsStore.get(),
  );
  const agy = new AgyDispatch(
    resolveAgyOptions(
      opts.agyDispatch ?? { root: path.join(api.vault.stateDir, "homecli", "agy-dispatch") },
      () => detector.locate("agy", settingsStore.get())?.path,
    ),
    () => settingsStore.get(),
  );
  const injected = new Set((opts.controlledProviders ?? []).map((driver) => driver.provider));
  const defaults = [codex, claude, pi, agy].filter((driver) => !injected.has(driver.provider));
  const drivers = registerControlledProviders([...defaults, ...(opts.controlledProviders ?? [])]);
  const codexHistoryRuntime = {
    node: process.env["HUHU_NODE_BIN"] ?? process.execPath,
    helper: process.env["HUHU_CODEX_DISPATCH_HELPER"] ?? path.join(import.meta.dirname, "codex-dispatch-helper.cjs"),
  };
  const resolve = async (input: Parameters<typeof resolveAgentLaunch>[1]) => {
    const settings = settingsStore.get();
    const locatedCommand = input.preview ? null : (detector.locate(input.agentId, settings)?.path ?? null);
    const resolved = resolveAgentLaunch({ settings, locatedCommand }, input);
    if (
      input.agentId === "pi" &&
      input.history &&
      !(await supportsPiHistory(resolved.command, input.history.mode, { ...process.env, ...resolved.env }))
    ) {
      throw errors.invalidInput(
        input.history.mode === "fork"
          ? "当前 Pi CLI 未报告创建分支所需的 --fork 和 --session-id"
          : "当前 Pi CLI 未报告恢复所需的 --session",
      );
    }
    if ((input.agentId === "claude" || input.agentId === "codex") && input.history) {
      const support = await probeHistory(input.agentId, resolved.command, { ...process.env, ...resolved.env });
      if (!support[input.history.mode])
        throw errors.invalidInput(historySupportMessage(input.agentId, input.history.mode));
    }
    if (
      resolved.nativeSessionId &&
      !(await supportsPiHistory(resolved.command, "new", { ...process.env, ...resolved.env }))
    ) {
      return resolveAgentLaunch({ settings, locatedCommand }, { ...input, newPiId: undefined });
    }
    return resolved;
  };
  const mid = machineId();
  const vaultId = api.vault.vaultId;
  const lifetime = new AbortController();
  const dispatchStore = new AgentDispatchStore(api.vault.stateDir, api.vault.files, { vaultId, machineId: mid });
  const resumeAbandoned = (dispatchId: string) => {
    const record = dispatchStore.read(dispatchId);
    return (
      record?.write === "not_sent" &&
      api.service<{ abandoned(key: DispatchLookup): boolean }>("taskResumeClaims")?.abandoned(record.key) === true
    );
  };
  const ownership = new InputOwnership(
    (id) => {
      const active = dispatchStore.owner(id);
      if (active) return active;
      const pending = sessions.resumeOwner(id);
      if (pending && (dispatchStore.read(pending)?.write ?? "not_sent") === "not_sent" && !resumeAbandoned(pending))
        return pending;
    },
    (id) => sessions.reviewInputPending(id),
  );
  const runtime = new HcHostRuntime(opts.herdrBin, lifetime.signal);
  const core = new HerdrCore({
    prepareExecutable: async () => (await runtime.prepare()).path,
    verify: (client) => runtime.handshake(client, lifetime.signal),
    ...agentCoreOptions(vaultId, api.vault.stateDir, opts.herdrBin),
    ...(opts.borrowedCore && {
      borrowedEndpoint: opts.borrowedCore.endpoint,
      ...(opts.borrowedCore.session && { session: opts.borrowedCore.session }),
    }),
    signal: lifetime.signal,
  });
  const documentName = workspaceDocumentName(core, vaultId);
  const machines = new HcMachines(core, {
    vaultId,
    deviceId: mid,
    stateDir: path.join(api.vault.stateDir, "runtime", mid, "homecli-terminals"),
    signal: lifetime.signal,
    readOnly: api.vault.files.readOnly,
  });
  registerHcMachines(api, machines, new HcMachineUpdates(core, runtime, machines, lifetime.signal));
  registerHostRuntime(api, runtime, core);
  const targetWorkspaces = new TargetWorkspaces(
    core,
    machines,
    spaces,
    api.vault.files,
    vaultId,
    (id) => readWorkspacePackage(api.vault.files)?.[id],
    (id, generation, spaceId) => remoteDispatch.workspaceStop(id, generation, spaceId),
  );
  ctx.effect(() => () => {
    const { code, message, details, recovery } = errors.pluginDisabled("homecli");
    lifetime.abort(
      new HuhuError(code, message, { ...(details && { details }), ...(recovery && { recovery }), retryable: true }),
    );
    core.dispose();
  });
  const publishSessionChanged = (id: string) =>
    api.events.publish("entity.changed", { kind: "homecli-session", id, op: "updated" });
  const sessions: SessionsService = new SessionsService({
    dir: path.join(api.vault.stateDir, "homecli", "sessions", "hc"),
    vaultId: api.vault.vaultId,
    spaces,
    core: () => core.ensure(),
    peekCore: () => core.peek(),
    resolve,
    now: () => new Date(),
    signal: lifetime.signal,
    inputOwnership: ownership,
    drivers,
    codexHistoryRuntime,
    onHistoryIdentityConfirmed: publishSessionChanged,
    onTaskDirectoryExit: () => api.service<() => void>("collectTaskDirectories")?.(),
    environmentProfile,
    ...(opts.dispatchBudget && { dispatchBudget: opts.dispatchBudget }),
  });
  const terminalBridge = createTerminalBridge({ sessions, core, machines, ownership, signal: lifetime.signal });
  const { onLaunch, ...publicTerminalAccess } = createPublicTerminalAccess({
    sessions,
    bridge: terminalBridge.attachForSession,
    principal: opts.webSessionPrincipal,
    vaultId,
    signal: lifetime.signal,
  });
  const providers: Partial<Record<AgentId, DispatchProvider>> = {};
  for (const driver of drivers.values())
    providers[driver.provider] = {
      id: driver.adapterId,
      modes: driver.modes,
      transport: "native",
      ...(driver === agy && agy.usesAcp && { acp: true }),
    };
  Object.assign(providers, opts.dispatchProviders);
  const finalAnswerAdmission: TaskFinalAnswerAdmission = (input) =>
    api.service<TaskFinalAnswerAdmission>("taskFinalAnswerAdmission")?.(input) === true;
  const finalAdmission: TaskFinalDispatchAdmission = (key) => {
    const authority = api.service<TaskFinalDispatchAdmission>("taskFinalDispatchAdmission");
    return authority ? authority(key) : "任务派发服务已停用";
  };
  const dispatch = new AgentDispatch({
    vaultId,
    readOnly: api.vault.files.readOnly,
    spaces,
    sessions,
    detector,
    ownership,
    store: dispatchStore,
    providers,
    projectControlled: async (spaceId, sessionId, requestId, signal) => {
      await workspaceLayout.projectControlled(spaceId, sessionId, requestId, signal);
      publishSessionChanged(sessionId);
    },
    resumeTargets: (space, snapshot) => historyActions.resumeTargets(space, snapshot),
    launchResume: (...args) => historyActions.launchDispatchResume(...args),
    resumeAbandoned,
    taskMcpAvailable: () => codex.taskMcpAvailable,
    finalAdmission,
    finalAnswerAdmission,
    signal: lifetime.signal,
  });
  const remoteDispatch = new RemoteTaskDispatch({
    files: api.vault.files,
    core,
    spaces,
    machines,
    vaultId,
    signal: lifetime.signal,
    finalAdmission,
    finalAnswerAdmission,
    ...(dispatchOptions.helper && { helper: dispatchOptions.helper }),
  });
  registerDispatch(api, dispatch, remoteDispatch);
  if (!api.vault.files.readOnly) {
    const receipts = new ExecutionReceipts(path.join(dispatchOptions.root, "agent-receipts"), {
      vaultId,
      machineId: mid,
    });
    ctx.effect(() =>
      pollExecutionReceipts(
        api,
        dispatchStore,
        sessions,
        receipts,
        lifetime.signal,
        opts.receiptCheckMs ?? 5_000,
        (execution) => dispatch.reconcileNative(execution),
        async () => {
          await sessions.releaseAbandonedResumes(resumeAbandoned);
          await sessions.reconcileDispatchResources();
          await remoteDispatch.drain(api, lifetime.signal);
        },
      ),
    );
  }

  // 会话里的程序经 OSC 7501 上报 blocked（等人工）：不用等进程退出，几秒内显示“需要你操作”
  const waiting = new WaitingWatcher({
    endpoint: core.endpoint,
    vaultId: api.vault.vaultId,
    sessions,
    ...(opts.waitingBackoffMs ? { backoffMs: opts.waitingBackoffMs } : {}),
    onChanged: publishSessionChanged,
    document: {
      name: documentName,
      changed: () =>
        api.events.publish("entity.changed", { kind: "homecli-workspace", id: documentName, op: "updated" }),
    },
    onBlocked: async (sess) => {
      lifetime.signal.throwIfAborted();
      const w = sess.waiting;
      if (!w) return;
      const dispatchId = dispatchStore.owner(sess.id);
      if (!dispatchId) {
        if (sess.controlled && !w.ownerDispatchId) throw new HuhuError("RUN_UNKNOWN", "受控会话的任务运行尚未核对");
        return;
      }
      if (!sessions.pinWaitingOwner(sess.id, w.n, dispatchId)) return;
      const execution = dispatchStore.read(dispatchId)?.execution;
      const current = await sessions.executionSession(sess.id);
      if (
        !execution ||
        !current ||
        current.finished ||
        launchHash(execution.sessionBinding) !== launchHash(current.binding) ||
        dispatchStore.owner(sess.id) !== dispatchId
      ) {
        throw new HuhuError("RUN_UNKNOWN", "无法核对等待信号的原会话与任务");
      }
      sessions.setWaitingTaskRun(sess.id, w.n, { taskId: execution.taskId, runId: execution.runId });
    },
  });
  api.provideScoped<import("@huhu/contracts").AutomationPromptSessions>("homecli.promptSessions", (binding) => {
    if (binding.consumer.pluginId !== "automations" || binding.consumer.origin !== "builtin")
      throw errors.permissionDenied("定时提示词");
    return {
      hasSpace: (spaceId) => spaceCanLaunch(spaces.list().find((space) => space.id === spaceId)),
      hasProvider: (provider) => detector.cached().some((entry) => entry.id === provider && entry.installed),
      async launch(spaceId, input, operationRef, signal) {
        binding.assertActive();
        api.vault.files.assertWritable();
        const space = spaces.get(spaceId);
        await sessions.launch(
          { spaceId, spaceRevision: space.revision, ...input, requestId: "plan-prompt-" + operationRef },
          AbortSignal.any([binding.signal, signal]),
        );
        waiting.poke();
      },
      async inspect(operationRef, signal) {
        const session = await sessions.inspectPromptLaunch(operationRef, AbortSignal.any([binding.signal, signal]));
        if (!session) return { kind: "confirmed-not-accepted", reason: "prompt-not-registered" };
        const state =
          session.state === "unknown" || session.state === "launching"
            ? "unknown"
            : session.state === "running"
              ? "accepted"
              : session.state === "failed" || session.exitCode
                ? "failed"
                : session.exitCode === 0
                  ? "completed"
                  : "unknown";
        return {
          kind: "accepted",
          effect: {
            state,
            operationRef,
            domainRef: { kind: "homecli-session", id: session.id },
            safeSummary: "定时提示词会话：" + session.state,
          },
        };
      },
    };
  });
  api.useService<import("@huhu/contracts").ActivityObservationRegistration>(
    "automations.activityPlans",
    (registration) =>
      api.useService<import("@huhu/contracts").AutomationPlanHost>("automations.host", (host) => {
        const target = (key: string) => {
          if (!key.startsWith("[")) return undefined;
          const [kind, id, coreId, machineId, processGeneration] = JSON.parse(key);
          return HcObservationTarget.parse({
            kind,
            id,
            coreId,
            machineId,
            ...(processGeneration && { processGeneration }),
          });
        };
        registration.register(host, {
          kind: "homecli-observation",
          async owns(key) {
            const hc = target(key);
            return hc
              ? (await machines.observationTargets()).some((row) => isDeepStrictEqual(row.target, hc))
              : !!sessions.find(key);
          },
          async read(key, _condition, signal) {
            const hc = target(key);
            return hc ? machines.observe(hc, signal) : sessions.observeStatus(key);
          },
        });
      }),
  );
  if (!api.vault.files.readOnly) waiting.start();
  ctx.effect(() => () => waiting.stop()); // 停用时关闭订阅连接；重新启用后 apply 再次运行，重连并用快照补齐期间的 blocked
  const workspaceLayout = registerWorkspaceLayout(api, {
    documentName,
    core: async () => {
      const client = await core.ensure();
      waiting.poke();
      return client;
    },
    readCore: async (start) => {
      const client = await core.workspaceConnection(start);
      if (client && start) waiting.poke();
      return client;
    },
    readRestored: () => readWorkspacePackage(api.vault.files),
    spaces,
    sessions,
    taskStop(id, generation) {
      const owner = dispatchStore.owner(id);
      const execution = owner && dispatchStore.read(owner)?.execution;
      if (
        !execution ||
        execution.sessionBinding.sessionId !== id ||
        execution.sessionBinding.processGeneration !== generation
      )
        return;
      const { taskId, dispatchId, runId } = execution;
      return { taskId, dispatchId, runId, stopId: launchHash([dispatchId, runId, generation]) };
    },
    readOnly: api.vault.files.readOnly,
    signal: lifetime.signal,
  });

  const writable = () => api.vault.files.assertWritable();
  const homecliTerminal = createHomecliTerminal(sessions, { assertWritable: writable, onLaunch: () => waiting.poke() });
  api.provide("homecliTerminal", homecliTerminal);
  const sessionAccess = createSessionCapabilityAccess({ sessions, spaces, writable });
  api.defineCapability(bindCapability(mainAgentDescriptors.spacesList, () => spaces.list()));
  api.defineCapability(
    bindCapability(
      mainAgentDescriptors.dispatchWriteApproval,
      ({ caller, signal }, { id, expectedRevision, allowed }) => {
        if (caller !== "desktop") throw errors.permissionDenied("需要在本机桌面批准工作区写入");
        signal.throwIfAborted();
        spaces.approveDispatchWrite(id, expectedRevision, allowed);
        return { allowed };
      },
    ),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.spacesSave, async ({ caller, signal }, i) => {
      const external = isAgentTool(caller);
      if (external && !i.id && i.expectedRevision !== undefined)
        throw errors.invalidInput("新建 Space 时不应指定已有版本");
      const existing = external && i.id ? spaces.get(i.id) : undefined;
      if (existing && existing.revision !== i.expectedRevision) throw errors.versionConflict(String(existing.revision));
      const directory =
        external && (!spaceCanLaunch(existing) || existing?.root !== i.root)
          ? vaultWorkspaceDirectory(root, i.root)
          : i.root;
      if (
        existing?.root !== directory &&
        existing &&
        sessions
          .list(existing.id)
          .some((s) => s.state === "running" || s.state === "launching" || s.state === "unknown")
      ) {
        throw errors.invalidInput("这个 Space 还有运行中或待核实的会话");
      }
      const canonical = spaces.localDirectory(directory);
      const project = await registrationProject(localGit(signal), canonical, path, localWorktreeDirectory, signal);
      if (external && project.root !== canonical) vaultWorkspaceDirectory(root, project.root);
      signal.throwIfAborted();
      const saved = spaces.save(
        {
          name: i.name,
          root: project.root,
          ...(i.id ? { id: i.id } : {}),
          ...(i.expectedRevision !== undefined ? { expectedRevision: i.expectedRevision } : {}),
        },
        !i.id,
      );
      return { ...saved, ...(project.worktree && { worktree: project.worktree }) };
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.spacesDelete, async ({ caller, signal }, i) => {
      writable();
      const external = isAgentTool(caller);
      if (!external) await sessions.reconcile();
      const active = caller === "desktop" && (await workbenchAgents.hasActiveSpace(i.id, signal));
      signal.throwIfAborted();
      const current = spaces.get(i.id);
      if ((external || i.expectedRevision !== undefined) && i.expectedRevision !== current.revision)
        throw errors.versionConflict(String(current.revision));
      if (
        active ||
        sessions.list(i.id).some((x) => x.state === "running" || x.state === "launching" || x.state === "unknown")
      ) {
        throw errors.invalidInput("这个 Space 还有运行中或待核实的会话，请先核对再删除");
      }
      spaces.delete(i.id);
      pins.clear(i.id);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.spaceVisibility, ({ caller }, { id, revision, hidden }) => {
      if (caller !== "desktop") spaces.get(id);
      return spaces.setHidden(id, revision, hidden);
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.catalogDetect, ({ caller }) => {
      const snapshot = detector.cached();
      if (isWorkbenchCaller(caller))
        return snapshot.map((entry) => ({
          ...entry,
          models: agentById(entry.id)?.options.models ?? [],
        }));
      return snapshot.map(({ id, displayName, installed, skipped, headless, detectedAt }) => ({
        id,
        displayName,
        installed,
        skipped,
        headless,
        detectedAt,
      }));
    }),
  );
  const catalogChanged = () =>
    api.events.publish("entity.changed", { kind: "homecli-catalog", id: "providers", op: "updated" });
  api.defineCapability(
    bindCapability(mainAgentDescriptors.catalogRefresh, async ({ caller }) => {
      if (!isWorkbenchCaller(caller)) throw errors.permissionDenied("刷新 Agent CLI 检测");
      const current = await detector.detect(true);
      catalogChanged();
      return current;
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.settingsGet, ({ caller }) => {
      const current = settingsStore.read();
      return isAgentTool(caller) ? { ...current, settings: summarizeSettings(current.settings) } : current;
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.settingsUpdate, ({ caller, parentOperationId }, i) => {
      writable();
      const external = isAgentTool(caller);
      if (external) {
        for (const [id, entry] of Object.entries(i.agents)) {
          if (!agentById(id)) throw errors.invalidInput("未知的 Agent 配置");
          if (
            entry.command?.trim() &&
            !detector.locate(id, { ...settingsStore.get(), agents: { [id]: { ...entry, enabled: true } } })
          ) {
            throw errors.invalidInput("本机找不到配置的 Agent 命令");
          }
        }
      }
      const out = settingsStore.write({ defaultAgent: i.defaultAgent, agents: i.agents }, i.expectedRevision);
      detector.invalidate(); // command / enabled 可能变了，旧检测结果不再可信
      detector.snapshot();
      catalogChanged();
      return external || parentOperationId ? summarizeSettings(out) : out;
    }),
  );
  api.defineCapability(
    bindCapability(mainAgentDescriptors.launchResolve, async ({ caller }, { session, agentId, mode, ...options }) => {
      const external = isAgentTool(caller);
      if (session) {
        if (agentId !== undefined || mode !== undefined || Object.keys(options).length)
          throw errors.invalidInput("请选择一种启动预览");
        if (!external) return sessions.preview(session);
        if (session.command !== undefined) throw errors.permissionDenied("自定义终端命令预览");
        const space = spaces.validateForLaunch(session.spaceId, session.spaceRevision);
        vaultWorkspaceDirectory(space.root, session.cwd ?? space.root);
        const view = await sessions.preview(session);
        return {
          ...view,
          argv: session.provider !== "shell" && settingsStore.get().agents[session.provider]?.args ? ["…"] : view.argv,
        };
      }
      if (!agentId || !mode) throw errors.invalidInput("请指定 Agent 和启动模式");
      const resolved = await resolve({ agentId, mode, ...options });
      if (!external) return resolved;
      const { env: _env, stdin: _stdin, ...view } = resolved;
      return {
        ...view,
        argv: (options.draft ?? settingsStore.get().agents[agentId])?.args ? ["…"] : view.argv,
        env: {},
      };
    }),
  );
  registerSessionCapabilities(api, {
    sessions,
    spaces,
    core,
    workspaceLayout,
    waiting,
    dispatchStore,
    homecliTerminal,
    onLaunch,
    writable,
    access: sessionAccess,
  });
  const spaceOf = (id: string) => {
    const sp = spaces.list().find((x) => x.id === id);
    if (!sp) throw errors.notFound("Space 不存在");
    if (!spaceCanLaunch(sp)) throw new HuhuError("SPACE_INVALID", "请先绑定 Space 工作目录");
    return sp;
  };
  const pins = new PinStore(path.join(api.vault.stateDir, "homecli", "pins.json"));
  const historyActions = createLocalHistoryActions({
    opts,
    files: api.vault.files,
    spaces,
    sessions,
    settingsStore,
    codex,
    codexHistoryRuntime,
    vaultId,
    mid,
    dispatchStore,
    resumeAbandoned,
    spaceOf,
    writable,
    launchKey: sessionAccess.launchKey,
    signal: lifetime.signal,
  });
  const { historyProjection } = historyActions;
  const nativeHistory = new NativeHistory(
    historyFiles({
      core,
      spaces,
      projection: historyProjection,
      vaultId,
      env: historyActions.historyScanEnvironment,
      ...(opts.history?.home && { home: opts.history.home }),
    }),
  );
  registerNativeHistory(api, nativeHistory, core, spaces, targetWorkspaces, pins);
  const workbenchAgents = registerWorkbenchAgents(
    api,
    sessions,
    spaces,
    core,
    machines,
    targetWorkspaces,
    externalOwnership,
  );
  registerTargetWorkspaces(api, targetWorkspaces, {
    worktreesChanged: refreshExternalOwnership,
    hasActiveSpace: workbenchAgents.hasActiveSpace,
  });
  registerWorkbenchTemplates(api, spaces, core, workspaceLayout);
  const terminalFiles = registerWorkbenchTransfer(api, sessions, spaces, core, machines, targetWorkspaces);
  if (!api.vault.files.readOnly)
    ctx.effect(() => {
      const reconcile = () => {
        void terminalFiles.drain(lifetime.signal).catch(() => undefined);
      };
      // oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer -- 重试清理断线目标上未完成的文件传输，随插件停用停止。
      const retry = setInterval(reconcile, 5_000);
      retry.unref();
      reconcile();
      return () => clearInterval(retry);
    });
  registerLocalHistoryCapabilities(api, {
    opts,
    actions: historyActions,
    spaces,
    sessions,
    detector,
    core,
    pins,
    workspaceLayout,
    onLaunch,
    spaceOf,
    writable,
    access: sessionAccess,
  });
  registerReviewCapabilities(api, { sessions, spaces, spaceOf, writable, access: sessionAccess });
  api.provide("homecli", {
    spaces,
    detector,
    core,
    dispatchRetained: () => sessions.dispatchRetained(),
    taskDirectoryLive: (id: string) =>
      sessions.list(id).some(({ state }) => state === "running" || state === "launching" || state === "unknown"),
  });
  api.provide("terminalBridge:homecli", terminalBridge);
  api.provide("publicTerminalAccess:homecli", publicTerminalAccess);
  return { spaces, detector, sessions, core };
}
