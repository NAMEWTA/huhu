import { createHash, randomUUID } from "node:crypto";
import {
  HuhuError,
  errors,
  isWorkbenchCaller,
  isAutomationPlanEvent,
  stablePrincipal,
  mcpSessionSubject,
  CapabilityIntentKeySchema,
  type Caller,
  type CapabilityOperationLookup,
  type CapabilityRequest,
  type CapabilityResult,
  type McpSessionPrincipal,
  type McpSessionIdentity,
  type ToolAccessSnapshot,
  type HuhuEvent,
  type PluginRuntimeState,
} from "@huhu/contracts";
import { versionOf } from "@huhu/vault";
import type { CapabilityContext, CapabilityDefinition, CapabilityRegistry } from "./capabilities/define.js";
import { activeSshManagementGrant, toolResourceIds, toolSelection } from "./exposure.js";
import type { GatewayAudit } from "./gateway-audit.js";
import { canonicalJson, IdempotencyStore } from "./idempotency.js";
import {
  bindKnowledgeResources,
  knowledgeSurface,
  noteSaveVersion,
  type KnowledgeAccessGate,
  type KnowledgeActor,
  type KnowledgeBinding,
} from "./knowledge-access.js";
import type { OperationReceipts } from "./operation-receipts.js";
import { permissionsAllow } from "./permissions.js";

export interface DispatcherDeps {
  registry: CapabilityRegistry;
  /** 插件是否已启用。 */
  isPluginEnabled(plugin: string): boolean;
  isAwaitingActivation?(plugin: string): boolean;
  activateOnDemand?(plugin: string): Promise<PluginRuntimeState>;
  /** 来自当前 Vault 的工具开放策略。 */
  toolAccess(): ToolAccessSnapshot;
  sshManagementHostIds?(): readonly string[];
  /** plugin:<id> 已授予的权限。 */
  grantedPermissions(pluginId: string): readonly string[];
  /** 插件来源：内置插件与第三方插件的授权规则不同（见 permissionsAllow）。 */
  pluginOrigin(pluginId: string): "builtin" | "external";
  idempotency: IdempotencyStore;
  readOnly?: boolean;
  operations?: { ledger: OperationReceipts; vaultInstance: string };
  knowledgeAccess?: KnowledgeAccessGate;
  audit: GatewayAudit;
  log?: (level: "error" | "warn", msg: string, extra?: Record<string, unknown>) => void;
  defaultTimeoutMs?: number;
  now?: () => number;
}

const NEEDS_IDEMPOTENCY = new Set(["write", "execute"]);

type Invocation = {
  readDefinition?: CapabilityDefinition;
  verifySearch?: (guard: ReturnType<KnowledgeAccessGate["guard"]>) => boolean;
  caller: Caller;
  subject: string;
  session?: McpSessionIdentity | undefined;
  recovered?: true;
  taskScoped?: true;
  forwarder?: CapabilityDefinition | undefined;
  commandContext?: CapabilityContext;
  delegatedBy?: CapabilityContext["delegatedBy"];
  automation?: AutomationInvocation;
};
type ActiveContext = Invocation & { def: CapabilityDefinition; request: CapabilityRequest };
type CapabilityContract = Omit<CapabilityDefinition, "handler">;

type AutomationPhase = "preflight" | "execute" | "inspect";
type AutomationCommandSpec = {
  pluginId: string;
  actionId: string;
  vaultInstance: string;
  capability: string;
  revision: string;
  phase: AutomationPhase;
  signal: AbortSignal;
  assertCurrent(): void;
};
type AutomationCommand = Readonly<AutomationCommandSpec> & { readonly def: CapabilityDefinition };
type AutomationInvocation = { command: AutomationCommand; assertAdmissible?: () => void };
type AutomationRetry = "first-claim" | "resume-paused" | "blocked";

const intentDigest = (value: unknown) => createHash("sha256").update(canonicalJson(value)).digest("hex");

function completedDesktopNoteDeletion(
  actor: KnowledgeActor,
  capability: string,
  binding: KnowledgeBinding | undefined,
  data: unknown,
): boolean {
  if (
    capability !== "notes.delete" ||
    actor.caller !== "desktop" ||
    actor.subject !== "desktop" ||
    !binding?.managedDelete
  )
    return false;
  const path = binding.paths[0];
  const receipt = data as { status?: string; path?: string } | null | undefined;
  return path !== undefined && receipt?.status === "removed" && receipt.path === path;
}

/** 所有能力调用的唯一入口（interfaces.md §1 的 8 步）。 */
export class Dispatcher {
  private closing = false;
  /** 进行中的幂等调用，合并同 key 并发。 */
  private readonly inflight = new Map<string, Promise<CapabilityResult<unknown>>>();
  private readonly inflightHash = new Map<string, string>();
  private readonly contexts = new WeakMap<CapabilityContext, ActiveContext>();
  private readonly activeOperation = new Map<string, Promise<CapabilityResult<unknown>>>();
  private readonly automationCommands = new WeakSet<AutomationCommand>();

  constructor(private readonly d: DispatcherDeps) {}

  /** 进入关闭流程：此后的写/执行类调用返回 ENGINE_CLOSING。 */
  beginClose(): void {
    this.closing = true;
  }

  discover(caller: Caller): CapabilityContract[] {
    const policy = isWorkbenchCaller(caller) || caller.startsWith("plugin:") ? undefined : this.d.toolAccess();
    if (policy?.state === "error") return [];
    const awaitingActivation = new Map<string, boolean>();
    return this.d.registry
      .knownNames()
      .sort((a, b) => a.localeCompare(b))
      .flatMap((name) => {
        const owner = this.d.registry.knownPlugin(name)!;
        let def: CapabilityContract | undefined;
        if (this.d.isPluginEnabled(owner)) {
          def = this.d.registry.get(name);
        } else {
          if (!awaitingActivation.has(owner))
            awaitingActivation.set(owner, this.d.isAwaitingActivation?.(owner) === true);
          if (awaitingActivation.get(owner)) def = this.d.registry.getDescriptor(name);
        }
        if (!def || (this.closing && def.scope !== "read") || this.authorize(caller, def, policy)) return [];
        return [def];
      });
  }

  capabilityDescription(name: string) {
    const descriptor = this.d.registry.getDescriptor(name);
    return descriptor && { title: descriptor.title, description: descriptor.description };
  }

  supportsDurableIntent(def: CapabilityContract): boolean {
    return (
      (def.idempotency === "durable" || def.commandInvocation === "forward") &&
      this.d.operations?.ledger.available === true
    );
  }

  async call(
    caller: Caller,
    req: CapabilityRequest,
    signal: AbortSignal = new AbortController().signal,
    principal: string | McpSessionPrincipal = caller,
  ): Promise<CapabilityResult<unknown>> {
    if (typeof principal !== "string" && (principal.signal.aborted || principal.identity.caller !== caller))
      return this.fail(errors.permissionDenied("MCP 会话已关闭"));
    const session = typeof principal === "string" ? undefined : principal.identity;
    const subject = typeof principal === "string" ? principal : mcpSessionSubject(principal.identity);
    const lifetime = typeof principal === "string" ? signal : AbortSignal.any([signal, principal.signal]);
    return this.dispatch(
      {
        caller,
        subject,
        session,
        ...(typeof principal !== "string" && principal.recovered && { recovered: true }),
        ...(typeof principal !== "string" && principal.taskTools && { taskScoped: true }),
      },
      req,
      lifetime,
    );
  }

  private async dispatch(
    invocation: Invocation,
    req: CapabilityRequest,
    signal: AbortSignal,
  ): Promise<CapabilityResult<unknown>> {
    if (signal.aborted) return this.cancelled();
    const { caller } = invocation;
    const started = (this.d.now ?? Date.now)();
    const raw = await this.run(invocation, req, signal);
    const def = this.d.registry.get(req.capability);
    const projected = this.projectKnowledge(
      invocation,
      req.capability,
      bindKnowledgeResources(req.capability, req.input, def?.scope !== "read"),
      raw,
    );
    const result = this.deliverRead(invocation, invocation.readDefinition, projected);
    if (!isWorkbenchCaller(caller) && !caller.startsWith("plugin:")) {
      try {
        this.d.audit.add({
          at: new Date(started).toISOString(),
          entry: caller,
          capability: req.capability,
          code: result.ok ? "OK" : result.error.code,
          ms: (this.d.now ?? Date.now)() - started,
        });
      } catch (e) {
        this.d.log?.("warn", "网关审计写入失败", { error: String(e) });
      }
    }
    return result;
  }

  private fail(e: HuhuError): CapabilityResult<never> {
    return { ok: false, error: e.toJSON() };
  }

  filterKnowledgeEvent(caller: Caller, event: HuhuEvent, subject: string = caller): HuhuEvent | null {
    if (
      isAutomationPlanEvent(event.type, event.payload) &&
      (!isWorkbenchCaller(caller) || !this.d.isPluginEnabled("automations"))
    )
      return null;
    const actor = { caller, subject };
    if (this.d.knowledgeAccess?.allowsEvent(actor, event.type, event.payload) === false) return null;
    if (caller !== "desktop" && event.type === "vault.fileChanged" && this.d.knowledgeAccess?.guard(actor).active) {
      const { noteIndex: _delta, ...payload } = event.payload as Record<string, unknown>;
      return { ...event, payload } as HuhuEvent;
    }
    return event;
  }

  private projectKnowledge(
    actor: KnowledgeActor & Pick<Invocation, "verifySearch">,
    capability: string,
    binding: KnowledgeBinding | undefined,
    result: CapabilityResult<unknown>,
    executing = false,
  ): CapabilityResult<unknown> {
    const knowledge = this.d.knowledgeAccess;
    if (!knowledge || !knowledgeSurface(capability)) return result;
    const guard = knowledge.guard(actor, executing);
    try {
      if (result.ok && capability === "vault.search" && actor.verifySearch && !actor.verifySearch(guard))
        return this.fail(errors.notFound("资料不存在或不可访问"));
      if (!guard.active) return result;
      if (result.ok && completedDesktopNoteDeletion(actor, capability, binding, result.data)) return result;
      if (result.ok) return { ...result, data: knowledge.project(actor, capability, binding, result.data, executing) };
      guard.assert(binding);
      const authorizedRevision =
        capability === "knowledge.read" && result.error.details?.["reason"] === "REVISION_UNAVAILABLE";
      return result.error.code === "NOT_FOUND" && !authorizedRevision
        ? this.fail(errors.notFound("资料不存在或不可访问"))
        : result;
    } catch (error) {
      return this.fail(error instanceof HuhuError ? error : errors.notFound("资料不存在或不可访问"));
    }
  }

  private cancelled(operationId?: string): CapabilityResult<never> {
    return this.fail(
      new HuhuError("INVALID_INPUT", "调用在执行前已取消", {
        details: { outcome: "not-accepted", ...(operationId && { operationId }) },
      }),
    );
  }

  private operationOwner(caller: Caller, subject: string): string {
    return JSON.stringify([this.d.operations?.vaultInstance, ...stablePrincipal(caller, subject)]);
  }

  readOperation(
    caller: Caller,
    principal: string | McpSessionPrincipal,
    lookup: CapabilityOperationLookup,
  ): CapabilityResult<unknown> {
    if (typeof principal !== "string" && (principal.signal.aborted || principal.identity.caller !== caller))
      return this.fail(errors.permissionDenied("MCP 会话已关闭"));
    const subject = typeof principal === "string" ? principal : mcpSessionSubject(principal.identity);
    const entry = this.d.operations?.ledger.lookup(this.operationOwner(caller, subject), lookup);
    const def = entry && this.d.registry.get(entry.capability);
    if (!entry || !def || !this.d.isPluginEnabled(def.plugin)) return this.fail(errors.notFound("调用操作"));
    const denied = this.authorize(caller, def) ?? this.commandDependencies(caller, def);
    if (denied) return this.fail(denied);
    const actor = { caller, subject, ...(typeof principal !== "string" && { session: principal.identity }) };
    const knowledge = this.d.knowledgeAccess?.guard(actor);
    if (knowledge?.active && knowledgeSurface(entry.capability)) {
      if (!entry.knowledge) return this.fail(errors.notFound("资料不存在或不可访问"));
      try {
        knowledge.assert(entry.knowledge);
      } catch (error) {
        return this.fail(error instanceof HuhuError ? error : errors.notFound("资料不存在或不可访问"));
      }
    }
    const { operationId, capability } = entry;
    const stored = entry.phase === "accepted" ? undefined : entry.result;
    const output = stored?.ok ? this.projectOutput(def, stored, operationId) : stored;
    const result = output && this.projectKnowledge(actor, capability, entry.knowledge, output);
    const state = this.activeOperation.has(operationId)
      ? "accepted"
      : entry.phase === "accepted"
        ? "unknown"
        : stored?.ok && !result?.ok
          ? "invalid-output"
          : entry.phase;
    return { ok: true, opId: operationId, data: { operationId, capability, state, ...(result && { result }) } };
  }

  private projectOutput(
    def: CapabilityDefinition,
    result: Extract<CapabilityResult<unknown>, { ok: true }>,
    operationId?: string,
  ): CapabilityResult<unknown> {
    try {
      const parsed = def.output.safeParse(result.data);
      if (parsed.success) return { ...result, data: parsed.data };
    } catch {
      // A throwing custom schema is handled the same way as a rejected output.
    }
    const correlationId = randomUUID();
    const verification = "invalid-output";
    this.d.log?.("error", `能力 ${def.name} 的输出不符合公开契约`, {
      correlationId,
      ...(operationId && { operationId }),
    });
    if (def.scope !== "read") return this.uncertain(operationId, { correlationId, verification });
    return this.fail(new HuhuError("INTERNAL", "调用输出不符合公开契约", { details: { correlationId, verification } }));
  }

  private uncertain(operationId?: string, extra?: Record<string, unknown>) {
    return this.fail(
      new HuhuError("INTERNAL", "调用结果待核实", {
        retryable: false,
        details: { ...extra, ...(operationId && { operationId }), outcome: "unknown" },
      }),
    );
  }

  private replayRecovered(
    def: CapabilityDefinition,
    actor: KnowledgeActor,
    owner: string,
    intentKey: string,
    input: unknown,
  ): CapabilityResult<unknown> {
    const entry = this.d.operations?.ledger.lookup(owner, { capability: def.name, intentKey });
    if (!entry) return this.uncertain();
    if (entry.input !== intentDigest(input)) return this.fail(errors.idempotencyMismatch());
    if (entry.phase === "accepted" || entry.phase === "paused") return this.uncertain(entry.operationId);
    const result = entry.result.ok ? this.projectOutput(def, entry.result, entry.operationId) : entry.result;
    return this.projectKnowledge(actor, def.name, entry.knowledge, result);
  }

  private async durable(
    def: CapabilityDefinition,
    claim: { owner: string; capability: string; key: string; input: unknown; knowledge?: KnowledgeBinding },
    signal: AbortSignal,
    execute: (operationId: string) => Promise<CapabilityResult<unknown>>,
    mode: "ordinary" | "command" | "step" = "ordinary",
  ): Promise<CapabilityResult<unknown>> {
    const ledger = this.d.operations?.ledger;
    if (this.d.readOnly) return this.fail(errors.readOnlyVault());
    if (!ledger) return this.fail(errors.invalidInput("此能力需要可写的持久操作记录"));
    if (signal.aborted) return this.cancelled();
    try {
      const { entry, mismatch, fresh } = ledger.claim(
        claim.owner,
        claim.capability,
        claim.key,
        claim.input,
        undefined,
        claim.knowledge,
      );
      const { operationId } = entry;
      if (mismatch) return this.fail(errors.idempotencyMismatch());
      if (!fresh && entry.knowledge?.stamp !== claim.knowledge?.stamp)
        return this.fail(errors.notFound("资料不存在或不可访问"));
      const processing = this.activeOperation.get(operationId);
      if (processing) return processing;
      if (entry.phase === "accepted" && !fresh) return this.uncertain(operationId);
      if (entry.phase !== "accepted" && (entry.phase !== "paused" || mode === "ordinary")) {
        return entry.result.ok ? this.projectOutput(def, entry.result, operationId) : entry.result;
      }
      const admitted = entry.phase === "accepted" ? entry : ledger.resume(entry);
      const task = Promise.resolve().then(async () => {
        if (signal.aborted) return ledger.complete(admitted, "failed", this.cancelled(operationId)).result;
        const executed = await execute(operationId);
        if (!executed.ok) {
          const failure = { ...executed.error, details: { ...executed.error.details, operationId } };
          if (executed.error.details?.["verification"] === "invalid-output") {
            return ledger.complete(admitted, "invalid-output", this.uncertain(operationId, failure.details)).result;
          }
          const outcome = executed.error.details?.["outcome"];
          const known =
            outcome !== "unknown" &&
            failure.code !== "INTERNAL" &&
            (mode !== "step" || failure.code !== "WRITE_PARTIAL" || outcome === "not-accepted");
          const pause =
            known &&
            mode !== "ordinary" &&
            (executed.error.details?.["extensionStep"] === "not-admitted" || outcome === "not-accepted");

          return ledger.complete(
            admitted,
            pause ? "paused" : known ? "failed" : "unknown",
            known ? { ok: false, error: failure } : this.uncertain(operationId, failure.details),
          ).result;
        }
        return ledger.complete(admitted, "completed", { ...executed, opId: operationId }).result;
      });
      this.activeOperation.set(operationId, task);
      try {
        return await task;
      } finally {
        this.activeOperation.delete(operationId);
      }
    } catch (error) {
      return this.fail(
        error instanceof HuhuError
          ? error
          : new HuhuError("INTERNAL", "无法核实持久操作", { retryable: false, details: { outcome: "unknown" } }),
      );
    }
  }

  /** Forward an already authenticated proxy request through the specific command's Dispatcher entry. */
  forwardCommand(context: CapabilityContext, capability: string, input: unknown): Promise<CapabilityResult<unknown>> {
    const prior = this.contexts.get(context);
    if (!prior || prior.def.commandInvocation !== "forward")
      return Promise.resolve(this.fail(errors.permissionDenied(capability)));
    if (context.signal.aborted) return Promise.resolve(this.cancelled());
    const command =
      this.d.registry.get(capability)?.commandInvocation ??
      this.d.registry.getDescriptor(capability)?.commandInvocation;
    if (typeof command !== "object") return Promise.resolve(this.fail(errors.capabilityNotFound(capability)));
    return this.dispatch({ ...prior, forwarder: prior.def }, { ...prior.request, capability, input }, context.signal);
  }

  /** The installed host binds an automation phase to its actual registered handler. */
  bindAutomationCommand(spec: AutomationCommandSpec): AutomationCommand {
    const def = this.d.registry.get(spec.capability);
    if (
      !def ||
      def.plugin !== spec.pluginId ||
      this.d.pluginOrigin(spec.pluginId) !== "external" ||
      typeof def.commandInvocation !== "object" ||
      def.commandInvocation.revision !== spec.revision ||
      (spec.phase !== "execute" && def.scope !== "read")
    )
      throw errors.permissionDenied(spec.capability);
    const command = Object.freeze({ ...spec, def });
    this.automationCommands.add(command);
    return command;
  }

  private automationActor(command: AutomationCommand): Pick<Invocation, "caller" | "subject"> {
    return { caller: `plugin:${command.pluginId}`, subject: `automation:${command.actionId}` };
  }

  callAutomationAction(
    command: AutomationCommand,
    input: unknown,
    signal: AbortSignal,
    assertAdmissible?: () => void,
  ): Promise<CapabilityResult<unknown>> {
    const authority: AutomationInvocation = { command, ...(assertAdmissible && { assertAdmissible }) };
    const denied = this.automationAuthorization(authority, command.def);
    if (denied) return Promise.resolve(this.fail(denied));
    const ref = (input as { operationRef?: unknown } | undefined)?.operationRef;
    if (command.def.scope === "write" && (typeof ref !== "string" || ref.length === 0))
      return Promise.resolve(this.fail(errors.invalidInput("动作写命令需要原发生引用")));
    const intentKey = command.def.scope === "write" ? this.automationKey(ref as string) : undefined;
    return this.dispatch(
      { ...this.automationActor(command), automation: authority },
      { capability: command.capability, requestId: randomUUID(), input, ...(intentKey && { intentKey }) },
      AbortSignal.any([signal, command.signal]),
    );
  }

  automationRetry(command: AutomationCommand, input: { operationRef: string }, signal: AbortSignal): AutomationRetry {
    if (signal.aborted || command.phase !== "execute" || this.automationAuthorization({ command }, command.def))
      return "blocked";
    const parsed = command.def.input.safeParse(input);
    if (!parsed.success) return "blocked";
    if (command.def.scope === "read") return "first-claim";
    const operations = this.d.operations;
    if (!operations?.ledger.available || operations.vaultInstance !== command.vaultInstance) return "blocked";
    const { caller, subject } = this.automationActor(command);
    const entry = operations.ledger.lookup(this.operationOwner(caller, subject), {
      capability: command.capability,
      intentKey: this.automationKey(input.operationRef),
    });
    if (!entry) return "first-claim";
    return entry.phase === "paused" && entry.input === intentDigest([command.revision, parsed.data])
      ? "resume-paused"
      : "blocked";
  }

  private automationKey(operationRef: string): string {
    return intentDigest(["automation", operationRef]);
  }

  private automationAuthorization(
    { command, assertAdmissible }: AutomationInvocation,
    def: CapabilityContract,
  ): HuhuError | null {
    if (
      !this.automationCommands.has(command) ||
      command.signal.aborted ||
      command.def !== def ||
      this.closing ||
      this.d.readOnly ||
      this.d.operations?.vaultInstance !== command.vaultInstance ||
      this.d.registry.get(command.capability) !== command.def ||
      typeof def.commandInvocation !== "object" ||
      def.commandInvocation.revision !== command.revision ||
      !this.d.isPluginEnabled(command.pluginId) ||
      this.d.pluginOrigin(command.pluginId) !== "external" ||
      !this.d.grantedPermissions(command.pluginId).includes("automations.register")
    )
      return errors.permissionDenied(def.name);
    try {
      command.assertCurrent();
      assertAdmissible?.();
      return null;
    } catch (error) {
      return error instanceof HuhuError ? error : errors.permissionDenied(def.name);
    }
  }

  private commandAuthorization(invocation: Invocation, def: CapabilityDefinition): HuhuError | null {
    const { caller, forwarder, automation } = invocation;
    return (
      (forwarder && this.currentAuthorization(caller, forwarder)) ||
      (automation ? this.automationAuthorization(automation, def) : this.currentAuthorization(caller, def))
    );
  }

  private assertCurrent(invocation: Invocation, def: CapabilityDefinition) {
    const { caller, subject, commandContext, automation } = invocation;
    if (commandContext) this.assertCommandCurrent(commandContext);
    const denied =
      this.commandAuthorization(commandContext ? { caller, subject } : invocation, def) ||
      this.commandDependencies(caller, def, automation);
    if (denied) throw denied;
  }

  // 工具选择、插件实例或委派链可以在读取期间改变。已经产生的写入有自己的回执语义。
  private deliverRead(
    invocation: Invocation,
    def: CapabilityDefinition | undefined,
    result: CapabilityResult<unknown>,
  ) {
    if (!result.ok || def?.scope !== "read") return result;
    try {
      this.assertCurrent(invocation, def);
      return result;
    } catch (error) {
      return this.fail(error instanceof HuhuError ? error : errors.permissionDenied(def.name));
    }
  }

  private currentAuthorization(caller: Caller, def: CapabilityDefinition): HuhuError | null {
    if (!this.d.isPluginEnabled(def.plugin)) return errors.pluginDisabled(def.plugin);
    if (this.d.registry.get(def.name) !== def) return errors.capabilityNotFound(def.name);
    return this.authorize(caller, def);
  }

  private targetDenial(
    caller: Caller,
    command: CapabilityContract,
    target: CapabilityDefinition | undefined,
    name: string,
  ): HuhuError | null {
    if (
      !target?.exposable ||
      target.desktopOnly ||
      target.commandInvocation ||
      target.resourceGuarded ||
      (command.scope === "read" && target.scope !== "read") ||
      !permissionsAllow(this.d.grantedPermissions(command.plugin), name, target.scope)
    ) {
      return errors.permissionDenied(name);
    }
    return this.currentAuthorization(caller, target);
  }

  private commandDependencies(
    caller: Caller,
    def: CapabilityContract,
    automation?: AutomationInvocation,
  ): HuhuError | null {
    if (typeof def.commandInvocation !== "object") return null;
    for (const name of def.commandInvocation.dependencies) {
      const target = this.d.registry.get(name);
      if (automation && def.scope === "read" && (target ?? this.d.registry.getDescriptor(name))?.scope !== "read")
        continue;
      const denied = this.targetDenial(caller, def, target, name);
      if (denied) return denied;
    }
    return null;
  }

  assertCommandCurrent(context: CapabilityContext): void {
    const prior = this.contexts.get(context);
    if (!prior || typeof prior.def.commandInvocation !== "object" || context.signal.aborted)
      throw errors.permissionDenied("扩展命令已结束");
    const { caller, def, automation } = prior;
    const denied = this.commandAuthorization(prior, def) || this.commandDependencies(caller, def, automation);
    if (denied)
      throw new HuhuError(denied.code, denied.message, {
        details: { ...denied.details, extensionStep: "not-admitted" },
      });
  }

  /** Child IPC only supplies arguments and a step name. The active command context owns all authority. */
  async invokeCommandStep(
    context: CapabilityContext,
    name: string,
    input: unknown,
    step: unknown,
    { signal, vaultInstance }: { signal: AbortSignal; vaultInstance: string },
  ): Promise<CapabilityResult<unknown>> {
    const prior = this.contexts.get(context);
    const reject = (error: HuhuError) =>
      this.fail(
        new HuhuError(error.code, error.message, {
          retryable: error.retryable,
          details: { ...error.details, extensionStep: "not-admitted" },
        }),
      );
    if (!prior || this.closing) return reject(errors.permissionDenied(name));
    signal = AbortSignal.any([context.signal, signal]);
    if (signal.aborted) return this.cancelled();
    const { caller, def, automation, ...parent } = prior;
    if (typeof def.commandInvocation !== "object" || !def.commandInvocation.dependencies.includes(name))
      return reject(errors.permissionDenied(name));
    const target = this.d.registry.get(name);
    const denied =
      (automation && automation.command.vaultInstance !== vaultInstance
        ? errors.permissionDenied(name)
        : this.commandAuthorization(prior, def)) || this.targetDenial(caller, def, target, name);
    if (denied || !target) return reject(denied ?? errors.permissionDenied(name));
    const parsed = target.input.safeParse(input);
    if (!parsed.success) return this.fail(errors.invalidInput("子调用输入不符合要求", parsed.error.issues));
    const { parentOperationId } = context;
    const req = { capability: name, requestId: randomUUID(), input: parsed.data };
    // A desktop command has the user's authorization to run, but its child has only
    // the external grant. This also prevents workbench-only input variants.
    const actor = isWorkbenchCaller(caller) ? (`plugin:${def.plugin}` as const) : caller;
    const delegated: Invocation = {
      ...parent,
      caller: actor,
      commandContext: context,
      delegatedBy: { pluginId: def.plugin, command: def.name, caller, subject: prior.subject, vaultInstance },
    };
    const knowledge = bindKnowledgeResources(target.name, parsed.data, target.scope !== "read");
    const deliver = (result: CapabilityResult<unknown>) =>
      this.deliverRead(delegated, target, this.projectKnowledge(delegated, target.name, knowledge, result));
    if (target.scope === "read" && step === undefined)
      return deliver(await this.execute(target, delegated, req, parsed.data, signal, parentOperationId));
    const slot = CapabilityIntentKeySchema.safeParse(step);
    if (!parentOperationId || !slot.success)
      return this.fail(errors.invalidInput("持久步骤需要写入命令的父意图和稳定的步骤标识"));
    const key = intentDigest([parentOperationId, slot.data]);
    const owner = JSON.stringify(["extension-step", this.d.operations?.vaultInstance, parentOperationId]);
    // 步骤名仍由原账本校验输入。只读排名的本次授权证明不能从回执或并发调用继承。
    let executedHere = false;
    const execute = () => {
      executedHere = true;
      return this.execute(target, delegated, { ...req, idempotencyKey: key }, parsed.data, signal, parentOperationId);
    };
    const result = await this.durable(
      target,
      { owner, capability: def.name, key, input: [target.name, parsed.data], ...(knowledge && { knowledge }) },
      signal,
      execute,
      "step",
    );
    if (result.ok && !executedHere && target.scope === "read" && target.name === "vault.search")
      return deliver(await execute());
    return deliver(result);
  }

  private async run(
    invocation: Invocation,
    req: CapabilityRequest,
    signal: AbortSignal,
  ): Promise<CapabilityResult<unknown>> {
    const { caller, subject, forwarder, automation } = invocation;
    const plugin = this.d.registry.knownPlugin(req.capability);
    if (!plugin) return this.fail(errors.capabilityNotFound(req.capability));
    const alreadyActive = this.d.isPluginEnabled(plugin);
    const declaration =
      !alreadyActive && this.d.isAwaitingActivation?.(plugin) && this.d.registry.getDescriptor(req.capability);
    if (!alreadyActive && !declaration) return this.fail(errors.pluginDisabled(plugin));
    const contract = declaration || this.d.registry.get(req.capability);
    if (!contract) return this.handlerMissing(req.capability, plugin);

    const denied =
      (forwarder && this.currentAuthorization(caller, forwarder)) ||
      (automation ? this.automationAuthorization(automation, contract) : this.authorize(caller, contract)) ||
      this.commandDependencies(caller, contract, automation);
    if (denied) return this.fail(denied);

    if (this.closing && contract.scope !== "read") return this.fail(errors.engineClosing());

    const parsed = contract.input.safeParse(req.input);
    if (signal.aborted) return this.cancelled();
    if (!parsed.success) return this.fail(errors.invalidInput("输入不符合要求", parsed.error.issues));
    const resources = bindKnowledgeResources(contract.name, parsed.data, contract.scope !== "read");
    const guard = this.d.knowledgeAccess?.guard(invocation);
    const knowledge =
      resources && guard && ((resources.purpose === "export" && guard.active) || contract.name.startsWith("memory."))
        ? { ...resources, stamp: resources.purpose === "export" ? guard.stamp : guard.policyStamp }
        : resources;
    try {
      guard?.assert(knowledge);
    } catch (error) {
      return this.fail(error instanceof HuhuError ? error : errors.notFound("资料不存在或不可访问"));
    }
    if (
      contract.externalIntentRequired &&
      req.intentKey === undefined &&
      !isWorkbenchCaller(caller) &&
      !caller.startsWith("plugin:")
    ) {
      return this.fail(
        errors.invalidInput(
          '此能力的外部调用必须提供稳定意图键：CLI 使用 --intent-key，MCP 使用 _meta["huhu.dev/intent-key"]',
        ),
      );
    }
    if (declaration) {
      if (this.d.readOnly && contract.scope !== "read") return this.fail(errors.readOnlyVault());
      if (invocation.recovered && (contract.scope !== "read" || req.intentKey !== undefined)) return this.uncertain();
      if (req.intentKey !== undefined && contract.commandInvocation !== "forward" && contract.idempotency !== "durable")
        return this.fail(errors.invalidInput("此能力未启用通用持久意图，请使用业务入口的操作标识"));
      if (NEEDS_IDEMPOTENCY.has(contract.scope) && req.idempotencyKey === undefined && req.intentKey === undefined)
        return this.fail(errors.invalidInput("写入与执行类能力必须提供 idempotencyKey"));
      // 激活由多个调用共享。只结束本次等待，未受理的调用不能在激活完成后继续写入。
      if (signal.aborted) return this.cancelled();
      let cancel!: () => void;
      const cancelled = new Promise<undefined>((resolve) => {
        cancel = () => resolve(undefined);
      });
      signal.addEventListener("abort", cancel, { once: true });
      let runtime: PluginRuntimeState | undefined;
      try {
        runtime = await Promise.race([this.d.activateOnDemand?.(plugin), cancelled]);
      } finally {
        signal.removeEventListener("abort", cancel);
      }
      if (signal.aborted) return this.cancelled();
      if (runtime !== "active") return this.fail(errors.pluginDisabled(plugin));
    }
    const def = this.d.registry.get(req.capability);
    if (!this.d.isPluginEnabled(plugin)) return this.fail(errors.pluginDisabled(plugin));
    if (!def) return this.handlerMissing(req.capability, plugin);
    if (declaration) {
      if (this.d.registry.getDescriptor(req.capability) !== declaration)
        return this.fail(errors.capabilityNotFound(req.capability));
      const currentDenial =
        (forwarder && this.currentAuthorization(caller, forwarder)) ||
        this.currentAuthorization(caller, def) ||
        this.commandDependencies(caller, def);
      if (currentDenial) return this.fail(currentDenial);
      if (this.closing && def.scope !== "read") return this.fail(errors.engineClosing());
    }
    if (def.scope === "read") invocation.readDefinition = def;
    else delete invocation.readDefinition;
    const command = typeof def.commandInvocation === "object" ? def.commandInvocation : undefined;
    if (
      invocation.recovered &&
      def.commandInvocation !== "forward" &&
      (def.scope !== "read" || req.intentKey !== undefined)
    ) {
      if (def.idempotency !== "durable" || req.intentKey === undefined) return this.uncertain();
      return this.replayRecovered(
        def,
        invocation,
        this.operationOwner(caller, subject),
        req.intentKey,
        command ? [command.revision, parsed.data] : parsed.data,
      );
    }
    if (def.commandInvocation !== "forward" && (req.intentKey !== undefined || (command && def.scope === "write"))) {
      if (def.idempotency !== "durable")
        return this.fail(errors.invalidInput("此能力未启用通用持久意图，请使用业务入口的操作标识"));
      const key = req.intentKey ?? (req.idempotencyKey && intentDigest(["invocation", req.idempotencyKey]));
      if (!key) return this.fail(errors.invalidInput("写入命令需要意图键"));
      const claim = {
        owner: this.operationOwner(caller, subject),
        capability: def.name,
        key,
        input: command ? [command.revision, parsed.data] : parsed.data,
        ...(knowledge && { knowledge }),
      };
      return this.durable(
        def,
        claim,
        signal,
        (operationId) => this.execute(def, invocation, req, parsed.data, signal, operationId),
        command ? "command" : "ordinary",
      );
    }

    if (!NEEDS_IDEMPOTENCY.has(def.scope)) return this.execute(def, invocation, req, parsed.data, signal);
    if (req.idempotencyKey === undefined)
      return this.fail(errors.invalidInput("写入与执行类能力必须提供 idempotencyKey"));
    const key = req.idempotencyKey;

    if (def.idempotency === "handler" || def.resourceGuarded)
      return this.execute(def, invocation, req, parsed.data, signal);
    const owner = caller.startsWith("web:")
      ? this.operationOwner(caller, subject)
      : subject === caller
        ? caller
        : JSON.stringify(stablePrincipal(caller, subject));
    const flightKey = `${owner}|${def.name}|${key}`;
    const running = this.inflight.get(flightKey);
    if (running) {
      const sameInput = IdempotencyStore.hashInput(req.input) === this.inflightHash.get(flightKey);
      const again = await running;
      return sameInput ? again : this.fail(errors.idempotencyMismatch());
    }
    const hit = this.d.idempotency.lookup(owner, def.name, key, req.input);
    if (hit.hit) {
      if (hit.mismatch) return this.fail(errors.idempotencyMismatch());
      return hit.result.ok ? this.projectOutput(def, hit.result) : hit.result;
    }
    if (owner !== caller && this.d.idempotency.lookup(caller, def.name, key, req.input).hit) {
      return this.fail(
        new HuhuError("INTERNAL", "旧调用结果缺少可核实的持有者", {
          retryable: false,
          details: { outcome: "unknown" },
        }),
      );
    }

    if (signal.aborted) return this.cancelled();
    const store = this.d.idempotency;
    let acceptance: CapabilityResult<never>;
    try {
      acceptance = store.accept(owner, def.name, key, req.input);
    } catch (error) {
      this.d.log?.("error", "幂等受理记录写入失败", { error: String(error) });
      return this.fail(
        new HuhuError("INTERNAL", "无法保存调用受理记录", { retryable: false, details: { outcome: "not-accepted" } }),
      );
    }
    const p = (async () => {
      const result = await this.execute(def, invocation, req, parsed.data, signal);
      try {
        if (!result.ok && (result.error.retryable || result.error.details?.["outcome"] === "not-accepted"))
          store.release(owner, def.name, key, req.input);
        else store.record(owner, def.name, key, req.input, result);
        return result;
      } catch (error) {
        this.d.log?.("error", "幂等结果记录写入失败", { error: String(error) });
        return acceptance;
      }
    })();
    this.inflightHash.set(flightKey, IdempotencyStore.hashInput(req.input));
    this.inflight.set(flightKey, p);
    try {
      return await p;
    } finally {
      this.inflight.delete(flightKey);
      this.inflightHash.delete(flightKey);
    }
  }

  private handlerMissing(name: string, plugin: string) {
    return this.fail(
      new HuhuError("CAPABILITY_NOT_FOUND", `能力处理函数尚未注册：${name}`, {
        details: { reason: "handler-missing", plugin },
      }),
    );
  }

  private authorize(caller: Caller, def: CapabilityContract, policy?: ToolAccessSnapshot): HuhuError | null {
    if (isWorkbenchCaller(caller))
      return def.desktopOnly && caller !== "desktop" ? errors.permissionDenied(def.name) : null;
    if (caller.startsWith("plugin:")) {
      const id = caller.slice("plugin:".length);
      const origin = this.d.pluginOrigin(id);
      // 内置插件按权限组授权（内部能力不必 exposable）；第三方插件必须是 exposable 的能力，且只能是 read / write
      return (origin === "builtin" || def.exposable) &&
        permissionsAllow(this.d.grantedPermissions(id), def.name, def.scope, origin)
        ? null
        : errors.permissionDenied(def.name);
    }
    if (!def.exposable) return errors.capabilityNotExposed(def.name);
    const access = policy ?? this.d.toolAccess();
    if (access.state === "error")
      return new HuhuError("CAPABILITY_NOT_EXPOSED", "工具开放配置不可用", { details: { reason: access.reason } });
    return toolSelection(access, def.name) === true ? null : errors.capabilityNotExposed(def.name);
  }

  private async execute(
    def: CapabilityDefinition,
    invocation: Invocation,
    req: CapabilityRequest,
    input: unknown,
    outer: AbortSignal,
    parentOperationId?: string,
  ): Promise<CapabilityResult<unknown>> {
    if (outer.aborted) return this.cancelled(parentOperationId);
    const { caller, subject, session, delegatedBy } = invocation;
    const timeoutMs = def.timeoutMs ?? this.d.defaultTimeoutMs ?? 60_000;
    const ac = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    let interrupted = false;
    let cancel: (() => void) | undefined;
    const timeout = new Promise<never>((_, reject) => {
      const interrupt = (error: Error, reason: unknown) => {
        interrupted = true;
        reject(error);
        ac.abort(reason);
      };
      timer = setTimeout(() => {
        const error = new Error(`能力 ${def.name} 超时`);
        interrupt(error, error);
      }, timeoutMs);
      cancel = () => interrupt(new Error(`能力 ${def.name} 已取消`), outer.reason);
      outer.addEventListener("abort", cancel, { once: true });
    });
    timeout.catch(() => undefined); // 避免 handler 先完成时的未处理拒绝
    const knowledge = this.d.knowledgeAccess?.guard(invocation, true);
    const binding = bindKnowledgeResources(def.name, input, def.scope !== "read");
    const directSsh = def.plugin === "ssh" && !invocation.forwarder && !delegatedBy && !invocation.taskScoped;
    const sshSubject = !directSsh
      ? undefined
      : session
        ? `mcp:${session.credentialId}`
        : caller === "cli" && subject === "cli"
          ? "cli"
          : undefined;
    const sshManagementGrant = (policy = this.d.toolAccess()) =>
      sshSubject ? activeSshManagementGrant(policy, sshSubject, new Date(this.d.now?.() ?? Date.now())) : undefined;
    const context: CapabilityContext = {
      signal: ac.signal,
      caller,
      subject,
      requestId: req.requestId,
      toolResourceIds: (group) => {
        const policy = this.d.toolAccess();
        return group === "ssh.hosts" && sshManagementGrant(policy)
          ? (this.d.sshManagementHostIds?.() ?? [])
          : toolResourceIds(policy, group);
      },
      ...(sshSubject && { sshManagementGrant: () => sshManagementGrant() }),
      ...(knowledge?.active && { knowledge }),
      ...(knowledge &&
        def.name === "vault.search" && {
          bindSearchVisibility: (verify: NonNullable<Invocation["verifySearch"]>) => {
            invocation.verifySearch = verify;
          },
        }),
      ...(this.d.knowledgeAccess && { currentKnowledge: () => this.d.knowledgeAccess!.guard(invocation, true) }),
      assertCapabilityCurrent: () => {
        ac.signal.throwIfAborted();
        this.assertCurrent(invocation, def);
        this.d.knowledgeAccess?.guard(invocation, true).assert(binding);
      },
      ...(session && { session }),
      ...(delegatedBy && { delegatedBy }),
      ...(parentOperationId && { parentOperationId }),
      ...(req.idempotencyKey !== undefined && { idempotencyKey: req.idempotencyKey }),
      ...(req.intentKey !== undefined && { intentKey: req.intentKey }),
    };
    this.contexts.set(context, { ...invocation, def, request: req });
    try {
      if (outer.aborted) return this.cancelled(parentOperationId);
      try {
        context.assertCapabilityCurrent?.();
      } catch (error) {
        if (!(error instanceof HuhuError)) throw error;
        return this.fail(
          new HuhuError(error.code, error.message, {
            retryable: error.retryable,
            details: { ...error.details, outcome: "not-accepted" },
          }),
        );
      }
      const data = await Promise.race([Promise.resolve(def.handler(context, input)), timeout]);
      const domainReceipt =
        /^(?:memory\.(?:remember|propose|review|correct|forget)|memory\.core\.remove|memory\.skills\.(?:propose|update|review)|knowledge\.jobs\.(?:run|cancel)|knowledge\.sources\.(?:configure|ingest)|knowledge\.cite|knowledge\.restore\.approve)$/.test(
          def.name,
        );
      if (
        knowledge &&
        knowledgeSurface(def.name) &&
        !domainReceipt &&
        def.name !== "wiki.restore" &&
        !completedDesktopNoteDeletion(invocation, def.name, binding, data)
      ) {
        // Publishing a managed page changes its own revision. Only acknowledge the
        // exact bytes supplied by the owner. projectKnowledge rechecks the path.
        const current = this.d.knowledgeAccess?.guard(invocation, true);
        if (current?.stamp !== knowledge.stamp) {
          const text = (input as { text?: unknown } | undefined)?.text;
          if (
            !binding?.noteEdit ||
            caller !== "desktop" ||
            subject !== "desktop" ||
            current?.policyStamp !== knowledge.policyStamp ||
            current?.deletionEpoch !== knowledge.deletionEpoch ||
            typeof text !== "string" ||
            noteSaveVersion(data) !== versionOf(Buffer.from(text))
          )
            return this.fail(errors.notFound("资料不存在或不可访问"));
        }
      }
      return this.projectKnowledge(
        invocation,
        def.name,
        binding,
        this.projectOutput(def, { ok: true, data }, parentOperationId),
        true,
      );
    } catch (e) {
      if (!interrupted && e instanceof HuhuError) return this.fail(e);
      const correlationId = randomUUID();
      this.d.log?.("error", `能力 ${def.name} 失败`, {
        correlationId,
        error: e instanceof Error ? (e.stack ?? e.message) : String(e),
      });
      // 写入/执行类超时或取消后 handler 可能仍在完成副作用：结果未知，不可重试，也不自动重放
      if (interrupted && def.scope !== "read") {
        return this.fail(
          new HuhuError("INTERNAL", "调用被中断，结果未知", {
            retryable: false,
            details: { correlationId, outcome: "unknown" },
          }),
        );
      }
      return this.fail(errors.internal(correlationId));
    } finally {
      this.contexts.delete(context);
      if (timer) clearTimeout(timer);
      if (cancel) outer.removeEventListener("abort", cancel);
    }
  }
}
