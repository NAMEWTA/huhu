import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import {
  AutomationObjectRefSchema,
  PlanCreateInputSchema,
  PlanDetailSchema,
  PlanDraftSchema,
  PlanHistoryInputSchema,
  PlanListInputSchema,
  PlanOperationInputSchema,
  PlanOwnerSchema,
  PlanOperationSchema,
  PlanPrincipalSchema,
  PlanRestoreDefaultsInputSchema,
  PlanUpdateInputSchema,
  errors,
  isWorkbenchCaller,
  stablePrincipal,
  type ActionDefinition,
  type AutomationObjectRef,
  type BuiltinPlanDefinition,
  type Caller,
  type Occurrence,
  type Plan,
  type PlanAvailability,
  type PlanDefaults,
  type PlanDraft,
  type PlanMutationError,
  type PlanMutationResultSchema,
  type PlanOperation,
  type PlanOperationInput,
  type PlanOwner,
  type PlanPrincipal,
  type PluginReasonCode,
} from "@huhu/contracts";
import type { CapabilityContext, HuhuApi, ScopedServiceBinding, VaultServices } from "@huhu/kernel";
import { directoryInstance, machineId } from "@huhu/vault";
import { z } from "zod";
import { ActionRegistry, type RegisteredAutomationAction } from "./action-registry.js";
import { nextPlanSlot, previewPlanSchedule } from "./clock.js";
import { PlanDatabase } from "./plan-database.js";
import { automationDigest as digest, historyCursor, insertOccurrence, occupiedPlan, readHistoryPage } from "./plan-journal.js";
import { declaredFields, fieldError, getField } from "./policy-fields.js";
import { getBuiltinPlan, getPlan, hasRetiredSourceObject, insertPlan, latestPlanOccurrence, readIntent, readPlanOccurrence, readPlanPage, replacePlan, saveIntent, type CurrentPlanSources, type PlanRecord } from "./plan-records.js";
import {
  canReadPlan,
  canReplayPlanMutation,
  computePolicy,
  describeAction,
  planSourceAvailability,
  resolvePlanConfiguration,
  validatePlanDraft,
  validatePlanOperation,
  validatePlanRestoreDefaults,
  validatePlanUpdate,
  type PlanPolicyInput,
  type PolicyPrincipal,
} from "./policy.js";

type UserOperation = Exclude<PlanOperation, "runNow">;
type Mutation = z.infer<typeof PlanMutationResultSchema>;
type Operation = "createUser" | PlanOperation;
type Detail = z.infer<typeof PlanDetailSchema>;
type ListInput = z.infer<typeof PlanListInputSchema>;
type BuiltinPlan = Extract<Plan, { managementKind: "builtin" }>;
type UserPlan = Extract<Plan, { managementKind: "user" }>;
type PlanCaller = Pick<CapabilityContext, "caller" | "subject" | "signal" | "assertCapabilityCurrent" | "delegatedBy">;

const denied = (error: PlanMutationError): Mutation => ({ outcome: "not-accepted", error });
const ready = { state: "ready" } as const;
const blocked = (reason: Extract<PlanAvailability, { state: "blocked" }>["reason"]): PlanAvailability => ({ state: "blocked", reason });
const cursorSchema = z.tuple([z.string(), z.iso.datetime(), z.string()]);
const summaryOf = ({ createdVia: _entry, action: _action, policy: _policy, ...summary }: Detail) => summary;
const isExternal = (principal: PolicyPrincipal) => ["cli", "mcp", "http"].includes(principal.identity[1]);

export interface PlanServiceOptions {
  now?: () => Date;
  timeZone?: () => string;
  sourceReason?: (plugin: string) => PluginReasonCode | undefined;
  activeConnections?: () => readonly string[];
  /** Trusted host mapping for device- and connection-bound user actions. */
  userOwner?: (action: ActionDefinition, draft: PlanDraft) => PlanOwner;
  /** Live grants for capabilities beyond the one authorized by the current invocation. */
  callerGrants?: (caller: PlanCaller) => PolicyPrincipal["permissions"];
  /** Actions whose production execution has moved to the new scheduler. */
  canSchedule?: (actionId: string) => boolean;
}

interface CallerAccess {
  principal: PolicyPrincipal;
  signal: AbortSignal;
  assertCurrent(): void;
}

/** Owns plan writes. The SQL port is retained inside the Automations assembly for the scheduler. */
export class PlanService {
  readonly registry: ActionRegistry;
  readonly database: PlanDatabase;
  private readonly instance: string;
  private readonly machine = machineId();
  readonly now: () => Date;
  readonly timeZone: () => string;

  constructor(
    private readonly vault: Pick<VaultServices, "vaultId" | "files">,
    private readonly options: PlanServiceOptions = {},
  ) {
    const physical = directoryInstance(vault.files.root);
    this.instance = physical ? JSON.stringify([vault.vaultId, ...physical]) : vault.vaultId;
    this.now = options.now ?? (() => new Date());
    this.timeZone = options.timeZone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    this.database = new PlanDatabase(vault.files);
    this.registry = new ActionRegistry(vault.vaultId);
  }

  provide(api: HuhuApi): () => void | Promise<void> {
    return this.registry.provide(api, (binding) => ({
      ensureBuiltin: (id, object) => this.ensureBuiltin(binding, id, object),
      retireBuiltin: (id, object) => this.retireBuiltin(binding, id, object),
      runNow: (input) => this.runFromSource(binding, input),
    }));
  }

  private access(caller: PlanCaller, operation: "read" | "preview" | Operation): CallerAccess {
    const assertCurrent = () => {
      caller.signal.throwIfAborted();
      caller.assertCapabilityCurrent?.();
    };
    assertCurrent();
    const identity = PlanPrincipalSchema.safeParse([this.instance, ...stablePrincipal(caller.caller as Caller, caller.subject ?? "")]);
    if (!identity.success || (identity.data[1] !== "desktop" && !identity.data[1].startsWith("plugin:") && !caller.subject)) {
      throw errors.permissionDenied("计划调用主体");
    }
    const permissions = new Set<PolicyPrincipal["permissions"][number]>(["read", operation]);
    const additional = isWorkbenchCaller(caller.caller) && !caller.delegatedBy ? (["preview", "createUser", ...PlanOperationSchema.options] as const) : (this.options.callerGrants?.(caller) ?? []);
    for (const grant of additional) permissions.add(grant);
    const principal: PolicyPrincipal = {
      identity: identity.data,
      vaultId: this.vault.vaultId,
      vaultReadOnly: this.database.readOnly,
      permissions: [...permissions],
      ...(caller.delegatedBy && { actingPlugin: caller.delegatedBy.pluginId }),
    };
    if (caller.delegatedBy && caller.delegatedBy.vaultInstance !== this.instance) throw errors.permissionDenied("计划调用主体");
    return { principal, signal: caller.signal, assertCurrent };
  }

  private sourcePrincipal(binding: ScopedServiceBinding): PolicyPrincipal {
    return {
      identity: [this.instance, `plugin:${binding.consumer.pluginId}`, binding.consumer.pluginId],
      vaultId: this.vault.vaultId,
      vaultReadOnly: this.database.readOnly,
      permissions: ["read"],
      actingPlugin: binding.consumer.pluginId,
    };
  }

  private actionFor(plan: Plan): RegisteredAutomationAction | undefined {
    const action = this.registry.getAction(plan.actionId);
    return action?.pluginId === plan.source.plugin ? action : undefined;
  }

  private definitionFor(plan: Plan): BuiltinPlanDefinition | null {
    return plan.managementKind === "builtin" ? (this.registry.getBuiltin(plan.definitionId) ?? null) : null;
  }

  private ownerAvailability(owner: PlanOwner): PlanAvailability {
    if (owner.vaultId !== this.vault.vaultId || (owner.scope !== "vault" && owner.machineId !== this.machine)) return blocked("foreign-owner");
    if (owner.scope === "connection" && !this.options.activeConnections?.().includes(owner.connectionId)) return blocked("connection-unavailable");
    return ready;
  }

  executionScope() {
    return { instance: this.instance, machine: this.machine, connections: this.options.activeConnections?.() ?? [] };
  }

  schedulerPrincipal(): PlanPrincipal {
    return [this.instance, "scheduler", "automations"];
  }

  executionPlan(database: DatabaseSync, record: PlanRecord) {
    const action = this.actionFor(record.plan);
    const availability = this.availability(database, record, action, this.definitionFor(record.plan));
    const configuration = action && availability.state === "ready" ? resolvePlanConfiguration(record.plan, action.definition) : null;
    return { action, availability, configuration };
  }

  recoveryAction(plan: Plan, occurrence: Occurrence, owner: PlanOwner) {
    if (this.database.readOnly || this.ownerAvailability(owner).state !== "ready" || !isDeepStrictEqual(owner, plan.owner) || planSourceAvailability(this.options.sourceReason?.(plan.source.plugin)).state !== "ready") return undefined;
    const action = this.actionFor(plan);
    return action?.definition.version === occurrence.actionVersion ? action : undefined;
  }

  async verifyExecutionObjects(action: RegisteredAutomationAction, input: { target: AutomationObjectRef; params: PlanDefaults["params"] }, principal: PlanPrincipal): Promise<boolean> {
    const identity: PolicyPrincipal = { identity: principal, vaultId: this.vault.vaultId, vaultReadOnly: false, permissions: ["read"] };
    const selector = action.definition.selectors.find(({ selectorId }) => selectorId === action.definition.targetSelectorId)!;
    return (await action.verifyObject(selector, input.target, identity)) === "allowed" && (await this.objectParametersValid(action, input.params, identity));
  }

  private availability(database: DatabaseSync, record: PlanRecord, action: RegisteredAutomationAction | undefined, definition: BuiltinPlanDefinition | null): PlanAvailability {
    const { plan } = record;
    if (this.database.readOnly) return blocked("read-only");
    const owner = this.ownerAvailability(plan.owner);
    if (owner.state === "blocked") return owner;
    const source = planSourceAvailability(this.options.sourceReason?.(plan.source.plugin));
    if (source.state === "blocked") return source;
    if (!action || (action.origin === "external" && this.options.canSchedule?.(plan.actionId) && !action.commandRevision)) return blocked("plugin-disabled");
    if (hasRetiredSourceObject(database, plan)) return blocked("target-unavailable");
    if (record.state === "blocked" || action.definition.version !== plan.actionSnapshot.version || (plan.managementKind === "builtin" && definition?.version !== plan.definitionVersion)) return blocked("needs-adjustment");
    return ready;
  }

  private policyInput(database: DatabaseSync, record: PlanRecord, principal: PolicyPrincipal, action = this.actionFor(record.plan)): PlanPolicyInput {
    const definition = this.definitionFor(record.plan);
    return { plan: record.plan, action: action?.definition ?? null, definition, principal, availability: this.availability(database, record, action, definition) };
  }

  private project(database: DatabaseSync, record: PlanRecord, principal: PolicyPrincipal): Detail {
    const input = this.policyInput(database, record, principal);
    const { plan, availability } = input;
    const { planId, revision, source, owner, target, actionId, intent, managementKind, createdVia } = plan;
    const state = record.state === "retired" ? "retired" : availability.state === "blocked" ? "blocked" : record.state;
    const policy = computePolicy(plan, input.action, input.definition, principal, availability);
    const trigger = plan.managementKind === "builtin" ? plan.definitionSnapshot.defaults.trigger : plan.trigger;
    const scheduleKind = policy.fieldValues["trigger.kind"]?.safeValue ?? policy.fixedFields.find(({ path }) => path === "trigger.kind")?.safeValue ?? trigger.kind;
    const labels = { once: "一次性", interval: "间隔", calendar: "日历", cron: "Cron" };
    const scheduleSummary = labels[scheduleKind as keyof typeof labels] ?? "计划";
    return {
      planId,
      revision,
      source,
      owner,
      target,
      actionId,
      intent,
      managementKind,
      createdVia,
      title: plan.actionSnapshot.title,
      action: plan.actionSnapshot,
      availability,
      state,
      policy,
      scheduleSummary,
      nextAt: state === "scheduled" ? record.nextAt : null,
      lastOccurrence: latestPlanOccurrence(database, planId),
    };
  }

  private assertObjectActive(action: RegisteredAutomationAction, access: CallerAccess): void {
    access.assertCurrent();
    action.assertCurrent();
    if (planSourceAvailability(this.options.sourceReason?.(action.pluginId)).state === "blocked") throw errors.pluginDisabled(action.pluginId);
  }

  private currentSources(principal: PolicyPrincipal): CurrentPlanSources {
    const actor = principal.identity[1];
    const actingPlugin = principal.actingPlugin ?? (actor.startsWith("plugin:") ? actor.slice("plugin:".length) : null);
    if (principal.actingPlugin && actor.startsWith("plugin:") && principal.actingPlugin !== actor.slice("plugin:".length)) throw errors.permissionDenied("计划来源");
    const actions = this.registry.listActions();
    return {
      instance: this.instance,
      machineId: this.machine,
      actingPlugin,
      external: isExternal(principal),
      readOnly: this.database.readOnly,
      actions: actions
        .filter(
          ({ pluginId, definition, origin, commandRevision }) =>
            planSourceAvailability(this.options.sourceReason?.(pluginId)).state === "ready" && (origin === "builtin" || !this.options.canSchedule?.(definition.actionId) || commandRevision !== null),
        )
        .map(({ definition }) => [definition.actionId, definition.version]),
      definitions: this.registry.listBuiltinVersions(),
      connections: this.options.activeConnections?.() ?? [],
      externalDenied: actions.filter(({ definition }) => definition.externalUse === "none").map(({ definition }) => definition.actionId),
    };
  }

  list(caller: PlanCaller, raw: ListInput) {
    const { principal } = this.access(caller, "read");
    const input = PlanListInputSchema.parse(raw);
    const { limit, cursor, ...filters } = input;
    const sources = this.currentSources(principal);
    const filterKey = digest([principal.identity, sources.actingPlugin, filters]);
    let key: { at: string; id: string } | undefined;
    if (cursor) {
      try {
        const [filter, at, id] = cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString()));
        if (filter !== filterKey) throw new Error("Cursor filter changed");
        key = { at, id };
      } catch {
        throw errors.invalidInput("计划列表游标无效");
      }
    }
    return (
      this.database.read((database) => {
        const records = readPlanPage(database, input, key, sources);
        const plans = records.slice(0, limit).map((record) => summaryOf(this.project(database, record, principal)));
        const last = records[limit - 1]?.plan;
        const nextCursor = records.length > limit && last ? Buffer.from(JSON.stringify([filterKey, last.createdAt, last.planId])).toString("base64url") : null;
        return { plans, nextCursor };
      }) ?? { plans: [], nextCursor: null }
    );
  }

  read(caller: PlanCaller, planId: string): Detail | null {
    const { principal } = this.access(caller, "read");
    return (
      this.database.read((database) => {
        const record = getPlan(database, planId);
        return record && canReadPlan(record.plan, principal, this.actionFor(record.plan)?.definition) ? this.project(database, record, principal) : null;
      }) ?? null
    );
  }

  readOccurrence(caller: PlanCaller, occurrenceId: string) {
    const { principal } = this.access(caller, "read");
    return (
      this.database.read((database) => {
        const entry = readPlanOccurrence(database, occurrenceId);
        if (!entry) return null;
        const record = getPlan(database, entry.occurrence.plan.planId);
        return record && canReadPlan(record.plan, principal, this.actionFor(record.plan)?.definition) ? entry : null;
      }) ?? null
    );
  }

  history(caller: PlanCaller, raw: unknown) {
    const { principal } = this.access(caller, "read");
    const sources = this.currentSources(principal);
    const input = PlanHistoryInputSchema.parse(raw);
    const key = digest([principal.identity, sources.actingPlugin, input.planId ?? null]);
    let cursor: { upper: number; at: string; id: string } | undefined;
    if (input.cursor) {
      try {
        const [hash, upper, at, id] = historyCursor.parse(JSON.parse(Buffer.from(input.cursor, "base64url").toString()));
        if (hash !== key) throw new Error("Cursor filter changed");
        cursor = { upper, at, id };
      } catch {
        throw errors.invalidInput("计划历史游标无效");
      }
    }
    return (
      this.database.read((database) => {
        const page = readHistoryPage(database, sources, input.planId, cursor, input.limit);
        const nextCursor = page.next ? Buffer.from(JSON.stringify([key, page.next.upper, page.next.at, page.next.id])).toString("base64url") : null;
        return { occurrences: page.occurrences, nextCursor };
      }) ?? { occurrences: [], nextCursor: null }
    );
  }

  runNow(caller: PlanCaller, raw: unknown): Mutation {
    const request = PlanOperationInputSchema.safeParse(raw);
    if (!request.success) return denied({ kind: "invalid" });
    return this.enqueueManual(this.access(caller, "runNow"), request.data);
  }

  private runFromSource(binding: ScopedServiceBinding, raw: PlanOperationInput): Mutation {
    binding.assertActive();
    if (binding.consumer.origin !== "builtin") return denied({ kind: "forbidden" });
    const request = PlanOperationInputSchema.safeParse(raw);
    if (!request.success) return denied({ kind: "invalid" });
    return this.enqueueManual(
      {
        principal: { ...this.sourcePrincipal(binding), permissions: ["read", "runNow"], trustedBuiltinRun: true },
        signal: binding.signal,
        assertCurrent: () => binding.assertActive(),
      },
      request.data,
    );
  }

  private enqueueManual(access: CallerAccess, payload: PlanOperationInput): Mutation {
    if (this.database.readOnly) return denied({ kind: "read-only" });
    const receipt = this.mutationReceipt(access, "runNow", payload.intentId, payload);
    if (!this.database.read((db) => receipt.read(db) ?? getPlan(db, payload.planId))) return denied({ kind: "not-found" });
    return this.database.write((db) => {
      const prior = receipt.read(db);
      if (prior) return prior;
      const record = getPlan(db, payload.planId);
      if (!record) return denied({ kind: "not-found" });
      const checked = validatePlanOperation(this.policyInput(db, record, access.principal), "runNow", payload);
      if (!checked.ok) return denied(checked.error);
      const { action, configuration } = this.executionPlan(db, record);
      if (!action || !configuration || !this.options.canSchedule?.(record.plan.actionId) || occupiedPlan(db, record.plan.planId)) return denied({ kind: "unavailable" });
      this.assertObjectActive(action, access);
      const occurrence = insertOccurrence(db, record.plan, configuration, action.commandRevision, [...access.principal.identity], { trigger: "manual", intentId: payload.intentId }, this.timeZone(), this.now().getTime());
      if (!occurrence) return denied({ kind: "intent-conflict" });
      return receipt.admit(db, occurrence);
    });
  }

  async preview(caller: PlanCaller, raw: unknown) {
    const access = this.access(caller, "preview");
    const request = PlanDraftSchema.parse(raw);
    const action = this.registry.getAction(request.actionId);
    if (!action) throw errors.invalidInput("计划动作不可用");
    this.assertObjectActive(action, access);
    const checked = await validatePlanDraft(action.definition, access.principal, ready, "preview", request, action.verifyObject);
    if (!checked.ok) throw errors.invalidInput("无法预览计划", checked.error);
    this.assertObjectActive(action, access);
    const now = this.now();
    const owner = this.userOwner(action.definition, checked.value);
    const plan = this.makeUser(access.principal, checked.value, action, owner, now);
    const ownerAvailability = this.ownerAvailability(owner);
    if (ownerAvailability.state !== "ready" || this.database.read((database) => hasRetiredSourceObject(database, plan))) throw errors.permissionDenied("计划目标");
    const preflight = await action.handlers.preflight({ target: plan.target, params: plan.params }, { principal: plan.createdBy, signal: access.signal });
    this.assertObjectActive(action, access);
    // Preview can describe a read-only Vault, but never changes it.
    const availability = this.database.readOnly ? blocked("read-only") : ready;
    return previewPlanSchedule(plan.trigger, now, {
      target: plan.target,
      safeSummary: preflight.kind === "ready" ? preflight.safeSummary : preflight.reason,
      timeZone: this.timeZone(),
      missed: action.definition.missed.default,
      policy: computePolicy(plan, action.definition, null, access.principal, availability),
    });
  }

  async createUser(caller: PlanCaller, raw: unknown): Promise<Mutation> {
    const request = PlanCreateInputSchema.safeParse(raw);
    if (!request.success) return denied({ kind: "invalid" });
    const access = this.access(caller, "createUser");
    if (this.database.readOnly) return denied({ kind: "read-only" });
    const { intentId, ...draft } = request.data;
    const replay = this.mutationReceipt(access, "createUser", intentId, draft);
    const prior = this.database.read(replay.read);
    if (prior) return prior;
    const action = this.registry.getAction(draft.actionId);
    if (!action) return denied({ kind: "unavailable" });
    this.assertObjectActive(action, access);
    const checked = await validatePlanDraft(action.definition, access.principal, ready, "createUser", draft, action.verifyObject);
    if (!checked.ok) return denied(checked.error);
    const owner = this.userOwner(action.definition, checked.value);
    if (this.ownerAvailability(owner).state !== "ready") return denied({ kind: "unavailable" });

    return this.database.write((database) => {
      const duplicate = replay.read(database);
      if (duplicate) return duplicate;
      this.assertObjectActive(action, access);
      if (!isDeepStrictEqual(owner, this.userOwner(action.definition, checked.value)) || this.ownerAvailability(owner).state !== "ready") {
        return denied({ kind: "unavailable" });
      }
      const now = this.now();
      const { trigger, intent } = checked.value;
      if (intent === "enabled" && trigger.kind === "once" && !nextPlanSlot(trigger, this.timeZone(), now)) {
        return denied({ kind: "field-validation", fields: [fieldError("trigger.at", "out-of-range")] });
      }
      const plan = this.makeUser(access.principal, checked.value, action, owner, now);
      if (hasRetiredSourceObject(database, plan)) return denied({ kind: "unavailable" });
      const record = this.schedule(plan, checked.value, now);
      insertPlan(database, record);
      return replay.save(database, record);
    });
  }

  async mutate(caller: PlanCaller, operation: UserOperation, raw: unknown): Promise<Mutation> {
    const schema = operation === "update" ? PlanUpdateInputSchema : operation === "restoreDefaults" ? PlanRestoreDefaultsInputSchema : PlanOperationInputSchema;
    const request = schema.safeParse(raw);
    if (!request.success) return denied({ kind: "invalid" });
    const access = this.access(caller, operation);
    if (this.database.readOnly) return denied({ kind: "read-only" });
    const payload = request.data;
    const replay = this.mutationReceipt(access, operation, payload.intentId, payload);
    const initial = this.database.read((database) => {
      const prior = replay.read(database);
      if (prior) return { prior };
      const record = getPlan(database, payload.planId);
      if (!record) return undefined;
      const action = this.actionFor(record.plan);
      return { input: this.policyInput(database, record, access.principal, action), action };
    });
    if (!initial) return denied({ kind: "not-found" });
    if ("prior" in initial) return initial.prior;
    const { input, action } = initial;
    const verifyObject = action?.verifyObject ?? (() => "forbidden" as const);
    const prepared =
      operation === "update" ? await validatePlanUpdate(input, raw, verifyObject) : operation === "restoreDefaults" ? await validatePlanRestoreDefaults(input, raw, verifyObject) : validatePlanOperation(input, operation, payload);
    if (!prepared.ok) return denied(prepared.error);
    if (action && (operation === "update" || operation === "restoreDefaults" || operation === "resume")) {
      const selector = action.definition.selectors.find(({ selectorId }) => selectorId === action.definition.targetSelectorId)!;
      const verdict = await action.verifyObject(selector, input.plan.target, access.principal);
      if (verdict !== "allowed") return denied({ kind: "field-validation", fields: [fieldError("target", verdict)] });
    }
    const plan = { ...input.plan };
    if (prepared.value) {
      if (plan.managementKind === "builtin") plan.overrides = prepared.value.overrides!;
      else Object.assign(plan, prepared.value.configuration);
      if (action) plan.actionSnapshot = this.snapshot(action, plan);
    }
    let configuration = action ? resolvePlanConfiguration(plan, action.definition) : null;
    if (action && configuration && (prepared.value || operation === "resume") && !(await this.objectParametersValid(action, configuration.params, access.principal))) {
      if (operation === "resume") return denied({ kind: "unavailable" });
      configuration = null;
    }

    return this.database.write((database) => {
      const duplicate = replay.read(database);
      if (duplicate) return duplicate;
      const stored = getPlan(database, payload.planId);
      if (!stored || !canReadPlan(stored.plan, access.principal, this.actionFor(stored.plan)?.definition)) return denied({ kind: "not-found" });
      if (stored.plan.revision !== payload.expectedRevision) return denied({ kind: "revision-conflict", currentRevision: stored.plan.revision });
      const current = this.actionFor(stored.plan);
      const refreshed = this.access(caller, operation);
      if (!isDeepStrictEqual(refreshed.principal.permissions, access.principal.permissions)) return denied({ kind: "forbidden" });
      const latest = this.policyInput(database, stored, refreshed.principal, current);
      if (operation !== "delete" && (current?.signal !== action?.signal || !isDeepStrictEqual(latest.availability, input.availability) || !isDeepStrictEqual(latest.definition, input.definition))) {
        return denied({ kind: "unavailable" });
      }
      if (!computePolicy(latest.plan, latest.action, latest.definition, latest.principal, latest.availability).allowedOperations.includes(operation)) {
        return denied({ kind: "forbidden" });
      }
      if (operation !== "delete" && current) this.assertObjectActive(current, access);
      const now = this.now();
      if (operation === "delete") plan.retiredAt = now.toISOString();
      if (operation === "pause" || operation === "resume") plan.intent = operation === "pause" ? "paused" : "enabled";
      const currentTrigger = current && resolvePlanConfiguration(input.plan, current.definition)?.trigger;
      const nextTrigger = configuration?.trigger;
      if (plan.intent === "enabled" && nextTrigger?.kind === "once" && (operation === "resume" || (operation === "update" && !isDeepStrictEqual(currentTrigger, nextTrigger))) && !nextPlanSlot(nextTrigger, this.timeZone(), now))
        return denied({ kind: "field-validation", fields: [fieldError("trigger.at", "out-of-range")] });
      const replacement = this.schedule({ ...plan, updatedAt: now.toISOString(), revision: randomUUID() }, configuration, now);
      // Edits to parameters do not rearm an exhausted once trigger or advance an unaffected interval.
      if ((operation === "update" || operation === "restoreDefaults") && stored.state !== "blocked" && replacement.state === "scheduled" && current && isDeepStrictEqual(currentTrigger, nextTrigger)) {
        replacement.nextAt = stored.nextAt;
        replacement.slotKey = stored.slotKey;
        replacement.scheduleZone = stored.scheduleZone;
        replacement.suspended = stored.suspended;
        replacement.state = stored.state;
      }
      replacePlan(database, payload.expectedRevision, replacement);
      return replay.save(database, replacement);
    });
  }

  private mutationReceipt(access: CallerAccess, operation: Operation, intentId: string, payload: unknown) {
    const principal = JSON.stringify(access.principal.identity);
    const hash = digest([operation, access.principal.actingPlugin ?? null, payload]);
    return {
      read: (database: DatabaseSync): Mutation | undefined => {
        access.assertCurrent();
        const prior = readIntent(database, principal, intentId);
        if (!prior) return undefined;
        const record = getPlan(database, prior.planId);
        if (!record || !canReplayPlanMutation(this.policyInput(database, record, access.principal), operation)) return denied({ kind: "forbidden" });
        return prior.digest === hash ? prior.result : denied({ kind: "intent-conflict" });
      },
      save: (database: DatabaseSync, record: PlanRecord): Mutation => {
        access.assertCurrent();
        return saveIntent(database, principal, intentId, hash, { outcome: "completed", plan: summaryOf(this.project(database, record, access.principal)) });
      },
      admit: (database: DatabaseSync, occurrence: Occurrence): Mutation => {
        access.assertCurrent();
        return saveIntent(database, principal, intentId, hash, { outcome: "admitted", occurrence });
      },
    };
  }

  private userOwner(action: ActionDefinition, draft: PlanDraft): PlanOwner {
    return PlanOwnerSchema.parse(this.options.userOwner?.(action, draft) ?? { scope: "vault", vaultId: this.vault.vaultId });
  }

  private makeUser(principal: PolicyPrincipal, draft: PlanDraft, action: RegisteredAutomationAction, owner: PlanOwner, now: Date): UserPlan {
    const actor = principal.identity[1];
    return {
      ...draft,
      managementKind: "user",
      planId: randomUUID(),
      revision: randomUUID(),
      source: { plugin: action.pluginId, object: draft.target },
      owner,
      createdVia: actor === "cli" || actor === "mcp" || actor === "http" ? actor : principal.actingPlugin ? "source" : "centre",
      createdBy: [...principal.identity],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      retiredAt: null,
      actionSnapshot: describeAction(action.definition, action.pluginId),
    };
  }

  private snapshot(action: RegisteredAutomationAction, existing?: Plan) {
    const snapshot = describeAction(action.definition, action.pluginId);
    const previous = new Map(existing?.actionSnapshot.fields.map((field) => [field.path, field]));
    snapshot.fields = snapshot.fields.map((field) => {
      if (!previous.get(field.path)?.sensitive || field.sensitive) return field;
      if (field.kind !== "enum") return { ...field, sensitive: true };
      const { choices: _choices, ...rest } = field;
      return { ...rest, sensitive: true };
    });
    if (existing?.managementKind === "builtin") {
      const declared = new Set(snapshot.fields.map(({ path }) => path));
      for (const path of Object.keys(existing.overrides)) {
        const old = previous.get(path);
        if (old && !declared.has(path)) snapshot.fields.push(old);
      }
    }
    return snapshot;
  }

  private schedule(plan: Plan, configuration: PlanDefaults | null, now: Date): PlanRecord {
    const inactive = { plan, nextAt: null, slotKey: null, scheduleZone: null, suspended: false };
    if (plan.retiredAt) return { ...inactive, state: "retired" };
    if (!configuration) return { ...inactive, state: "blocked" };
    if (plan.intent === "paused") return { ...inactive, state: "paused" };
    const zone = this.timeZone();
    const slot = nextPlanSlot(configuration.trigger, zone, now);
    const scheduleZone = configuration.trigger.kind === "calendar" || configuration.trigger.kind === "cron" ? zone : null;
    return { ...inactive, nextAt: slot?.scheduledFor ?? null, slotKey: slot?.slotKey ?? null, scheduleZone, state: slot ? "scheduled" : "finished" };
  }

  private async objectParametersValid(action: RegisteredAutomationAction, params: PlanDefaults["params"], principal: PolicyPrincipal): Promise<boolean> {
    for (const field of declaredFields(action.definition).values()) {
      if (field.kind !== "object") continue;
      const value = getField(params, field.path.slice("params.".length));
      if (value === undefined || value === null) continue;
      const reference = AutomationObjectRefSchema.parse(value);
      const selector = action.definition.selectors.find(({ selectorId }) => selectorId === field.selectorId)!;
      if ((await action.verifyObject(selector, reference, principal)) !== "allowed") return false;
    }
    return true;
  }

  private builtinOwner(definition: BuiltinPlanDefinition): { owner: PlanOwner; scopeKey: string } {
    const vaultId = this.vault.vaultId;
    const vault: PlanOwner = { scope: "vault", vaultId };
    const device: PlanOwner = { scope: "device", vaultId, machineId: this.machine };
    const scope = definition.instanceScope === "device" ? device : vault;
    return { owner: definition.deviceOwner ? device : scope, scopeKey: digest([this.instance, scope]) };
  }

  private async ensureBuiltin(binding: ScopedServiceBinding, id: string, rawObject: AutomationObjectRef) {
    if (this.database.readOnly) throw errors.readOnlyVault();
    const object = AutomationObjectRefSchema.parse(rawObject);
    const { definition, action, assertCurrent } = this.registry.builtinFor(binding, id);
    const principal = this.sourcePrincipal(binding);
    const selector = action.definition.selectors.find(({ selectorId }) => selectorId === action.definition.targetSelectorId)!;
    const verdict = await action.verifyObject(selector, object, principal);
    if (verdict !== "allowed") throw errors.permissionDenied(id);
    const { owner, scopeKey } = this.builtinOwner(definition);
    for (;;) {
      assertCurrent();
      const stored = this.database.read((database) => getBuiltinPlan(database, definition.definitionId, scopeKey, object));
      const old = stored?.plan as BuiltinPlan | undefined;
      if (old && old.actionId !== action.definition.actionId) throw errors.permissionDenied(id);
      if (old && !isDeepStrictEqual(old.owner, owner)) {
        if (definition.deviceOwner && old.owner.scope === "device" && old.owner.vaultId === owner.vaultId && !old.retiredAt) return { planId: old.planId, revision: old.revision };
        throw errors.permissionDenied(id);
      }
      const sameDefinition = old?.definitionVersion === definition.version;
      if (old && sameDefinition && !isDeepStrictEqual(old.definitionSnapshot, definition)) throw errors.invalidInput("同一版本的内置定义内容发生变化");
      if (old && !old.retiredAt && sameDefinition && old.actionSnapshot.version === action.definition.version) {
        return { planId: old.planId, revision: old.revision };
      }
      const stamp = this.now().toISOString();
      const plan: BuiltinPlan = {
        managementKind: "builtin",
        planId: old?.planId ?? randomUUID(),
        revision: randomUUID(),
        owner,
        scopeKey,
        source: { plugin: action.pluginId, object },
        actionId: action.definition.actionId,
        target: object,
        actionSnapshot: this.snapshot(action, old),
        intent: old?.intent ?? "enabled",
        overrides: old?.overrides ?? {},
        createdVia: "builtin-ensure",
        createdBy: old?.createdBy ?? [...principal.identity],
        createdAt: old?.createdAt ?? stamp,
        updatedAt: stamp,
        retiredAt: null,
        definitionId: definition.definitionId,
        definitionVersion: definition.version,
        definitionSnapshot: definition,
      };
      let configuration = resolvePlanConfiguration(plan, action.definition);
      if (configuration && !(await this.objectParametersValid(action, configuration.params, principal))) {
        if (!old) throw errors.permissionDenied(id);
        configuration = null;
      }
      assertCurrent();
      const saved = this.database.write((database) => {
        assertCurrent();
        const current = getBuiltinPlan(database, definition.definitionId, scopeKey, object);
        if (current?.plan.revision !== old?.revision) return false;
        const record = this.schedule(plan, configuration, this.now());
        if (old) replacePlan(database, old.revision, record);
        else insertPlan(database, record);
        return true;
      });
      // A competing ensure or user edit changed the snapshot during the object check.
      if (saved) return { planId: plan.planId, revision: plan.revision };
    }
  }

  private retireBuiltin(binding: ScopedServiceBinding, id: string, rawObject: AutomationObjectRef) {
    if (this.database.readOnly) throw errors.readOnlyVault();
    const object = AutomationObjectRefSchema.parse(rawObject);
    const { definition, action, assertCurrent } = this.registry.builtinFor(binding, id);
    const selector = action.definition.selectors.find(({ selectorId }) => selectorId === action.definition.targetSelectorId)!;
    if (object.kind !== selector.kind) throw errors.permissionDenied(id);
    const { owner, scopeKey } = this.builtinOwner(definition);
    if (!this.database.read((database) => getBuiltinPlan(database, definition.definitionId, scopeKey, object))) return null;
    return this.database.write((database) => {
      assertCurrent();
      const stored = getBuiltinPlan(database, definition.definitionId, scopeKey, object);
      if (!stored) return null;
      const plan = stored.plan;
      if (plan.source.plugin !== binding.consumer.pluginId || !isDeepStrictEqual(plan.owner, owner)) throw errors.permissionDenied(id);
      if (plan.retiredAt) return { planId: plan.planId, revision: plan.revision };
      const now = this.now().toISOString();
      const retired = { ...plan, revision: randomUUID(), updatedAt: now, retiredAt: now };
      replacePlan(database, plan.revision, this.schedule(retired, null, new Date(now)));
      return { planId: retired.planId, revision: retired.revision };
    });
  }

  close(): void {
    this.database.close();
  }
}
