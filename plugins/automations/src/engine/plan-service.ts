import { planDisplayTitle, isConsolidationPlan } from "./plan-title.js";
import { projectedScheduleSummary } from "../shared/schedule-summary.js";
import { isFocusPlan, changeFocus } from "./focus-plan.js";
import type { FocusDeadlinePort } from "@huhu/kernel";
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import {
  DOMAIN_AUTOMATION_ACTIONS,
  AutomationObjectRefSchema,
  PlanCreateInputSchema,
  PlanDetailSchema,
  PlanSchema,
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
  type BuiltinPlanChange,
  type AutomationPlanHost,
  type AutomationSourceCaller,
  type AutomationSourceUpdate,
  type OwnedAutomationPlan,
  type OwnedOccurrenceFilter,
  type PlanParams,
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
import type { PlanChange } from "./plan-changes.js";
import { ActionRegistry, type RegisteredAutomationAction } from "./action-registry.js";
import { nextPlanSlot, previewPlanSchedule } from "./clock.js";
import { PlanDatabase } from "./plan-database.js";
import {
  automationDigest as digest,
  historyCursor,
  insertOccurrence,
  journalEntry,
  occupiedPlan,
  readHistoryPage,
  updateOccurrence,
} from "./plan-journal.js";
import { declaredFields, fieldError, getField } from "./policy-fields.js";
import {
  getBuiltinPlan,
  getPlan,
  hasRetiredSourceObject,
  insertPlan,
  latestPlanOccurrence,
  readHomeCounts,
  readIntent,
  readPlanOccurrence,
  readPlanPage,
  replacePlan,
  saveIntent,
  type CurrentPlanSources,
  type PlanRecord,
} from "./plan-records.js";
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
type PlanCaller = Pick<
  CapabilityContext,
  "caller" | "subject" | "signal" | "assertCapabilityCurrent" | "delegatedBy" | "knowledge" | "currentKnowledge"
>;

const denied = (error: PlanMutationError): Mutation => ({ outcome: "not-accepted", error });
const ready = { state: "ready" } as const;
const blocked = (reason: Extract<PlanAvailability, { state: "blocked" }>["reason"]): PlanAvailability => ({
  state: "blocked",
  reason,
});
const cursorSchema = z.tuple([z.string(), z.iso.datetime(), z.string()]);
const summaryOf = ({ createdVia: _entry, action: _action, policy: _policy, ...summary }: Detail) => summary;
const isExternal = (principal: PolicyPrincipal) => ["cli", "mcp", "http"].includes(principal.identity[1]);

export interface PlanServiceOptions {
  focusDeadline?: FocusDeadlinePort;
  scheduleState?: () => { paused: boolean; changedAt: string | null };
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
  fixedTerminalAvailability?: (plan: Plan) => PlanAvailability;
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
    publish?: (change: PlanChange) => void,
  ) {
    const physical = directoryInstance(vault.files.root);
    this.instance = physical ? JSON.stringify([vault.vaultId, ...physical]) : vault.vaultId;
    this.now = options.now ?? (() => new Date());
    this.timeZone = options.timeZone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    this.registry = new ActionRegistry(vault.vaultId);
    this.database = new PlanDatabase(
      vault.files,
      (stored) => {
        const plan = PlanSchema.parse(JSON.parse(stored));
        return this.domainAvailability(plan, this.actionFor(plan)).state === "blocked";
      },
      publish && { instance: this.instance, vaultId: vault.vaultId, publish },
    );
  }

  provide(api: HuhuApi, wake?: (ref: { planId: string; revision: string }) => void): () => void | Promise<void> {
    return this.registry.provide(api, (binding) => ({
      ensureBuiltin: (id, object) => this.ensureBuiltin(binding, id, object),
      retireBuiltin: (id, object) => this.retireBuiltin(binding, id, object),
      runNow: (input, params) => this.runFromSource(binding, input, params),
      builtins: (id) => this.sourceBuiltins(binding, id),
      builtin: (id, object) => this.readBuiltin(binding, id, object),
      userPlan: (id, object) => this.readSourceUser(binding, id, object),
      createUser: (input, caller) => {
        this.assertSourceAction(binding, input.actionId);
        return this.createUser(caller, input);
      },
      updateUser: (input, caller, options) => this.mutate(caller, "update", input, { binding, options }),
      configureBuiltins: (updates, caller) => this.configureSourceBuiltins(binding, updates, caller),
      occurrences: (ids, filter) => this.sourceOccurrences(binding, ids, filter),
      cancelOccurrence: (id) => this.cancelSourceOccurrence(binding, id),
      wake: (ref) => {
        const plan = this.database.read((db) => getPlan(db, ref.planId)?.plan);
        if (!plan || plan.revision !== ref.revision) return;
        this.assertSourceAction(binding, plan.actionId);
        wake?.(ref);
      },
    }));
  }

  private access(caller: PlanCaller, operation: "read" | "preview" | Operation): CallerAccess {
    const assertCurrent = () => {
      caller.signal.throwIfAborted();
      caller.assertCapabilityCurrent?.();
    };
    assertCurrent();
    const identity = PlanPrincipalSchema.safeParse([
      this.instance,
      ...stablePrincipal(caller.caller as Caller, caller.subject ?? ""),
    ]);
    if (
      !identity.success ||
      (identity.data[1] !== "desktop" && !identity.data[1].startsWith("plugin:") && !caller.subject)
    ) {
      throw errors.permissionDenied("计划调用主体");
    }
    const permissions = new Set<PolicyPrincipal["permissions"][number]>(["read", operation]);
    const additional =
      isWorkbenchCaller(caller.caller) && !caller.delegatedBy
        ? (["preview", "createUser", ...PlanOperationSchema.options] as const)
        : (this.options.callerGrants?.(caller) ?? []);
    for (const grant of additional) permissions.add(grant);
    const principal: PolicyPrincipal = {
      identity: identity.data,
      vaultId: this.vault.vaultId,
      vaultReadOnly: this.database.readOnly,
      permissions: [...permissions],
      ...(caller.delegatedBy && { actingPlugin: caller.delegatedBy.pluginId }),
    };
    if (caller.delegatedBy && caller.delegatedBy.vaultInstance !== this.instance)
      throw errors.permissionDenied("计划调用主体");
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
    return action?.pluginId === (isFocusPlan(plan) ? "automations" : plan.source.plugin) ? action : undefined;
  }

  private definitionFor(plan: Plan): BuiltinPlanDefinition | null {
    return plan.managementKind === "builtin" ? (this.registry.getBuiltin(plan.definitionId) ?? null) : null;
  }

  private ownerAvailability(owner: PlanOwner): PlanAvailability {
    if (owner.vaultId !== this.vault.vaultId || (owner.scope !== "vault" && owner.machineId !== this.machine))
      return blocked("foreign-owner");
    if (owner.scope === "connection" && !this.options.activeConnections?.().includes(owner.connectionId))
      return blocked("connection-unavailable");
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
    const configuration =
      action && availability.state === "ready" ? resolvePlanConfiguration(record.plan, action.definition) : null;
    return { action, availability, configuration };
  }

  recoveryAction(plan: Plan, occurrence: Occurrence, owner: PlanOwner) {
    if (
      this.database.readOnly ||
      this.ownerAvailability(owner).state !== "ready" ||
      !isDeepStrictEqual(owner, plan.owner) ||
      planSourceAvailability(this.options.sourceReason?.(plan.source.plugin)).state !== "ready"
    )
      return undefined;
    const action = this.actionFor(plan);
    return action?.definition.version === occurrence.actionVersion ? action : undefined;
  }

  async verifyExecutionObjects(
    action: RegisteredAutomationAction,
    input: { target: AutomationObjectRef; params: PlanDefaults["params"] },
    principal: PlanPrincipal,
  ): Promise<boolean> {
    const identity: PolicyPrincipal = {
      identity: principal,
      vaultId: this.vault.vaultId,
      vaultReadOnly: false,
      permissions: ["read"],
    };
    const selector = action.definition.selectors.find(
      ({ selectorId }) => selectorId === action.definition.targetSelectorId,
    )!;
    return (
      (await action.verifyObject(selector, input.target, identity)) === "allowed" &&
      (await this.objectParametersValid(action, input.params, identity))
    );
  }

  private availability(
    database: DatabaseSync,
    record: PlanRecord,
    action: RegisteredAutomationAction | undefined,
    definition: BuiltinPlanDefinition | null,
  ): PlanAvailability {
    const { plan } = record;
    if (this.database.readOnly) return blocked("read-only");
    const owner = this.ownerAvailability(plan.owner);
    if (owner.state === "blocked") return owner;
    const source = planSourceAvailability(this.options.sourceReason?.(plan.source.plugin));
    if (source.state === "blocked") return source;
    if (
      !action ||
      (action.origin === "external" && this.options.canSchedule?.(plan.actionId) && !action.commandRevision)
    )
      return blocked("plugin-disabled");
    if (hasRetiredSourceObject(database, plan)) return blocked("target-unavailable");
    if (
      record.state === "blocked" ||
      action.definition.version !== plan.actionSnapshot.version ||
      (plan.managementKind === "builtin" && definition?.version !== plan.definitionVersion)
    )
      return blocked("needs-adjustment");
    return this.domainAvailability(plan, action);
  }

  fixedTerminalPlan(planId: string): Plan | undefined {
    const plan = this.database.read((db) => getPlan(db, planId)?.plan);
    if (
      plan &&
      plan.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal &&
      !plan.retiredAt &&
      plan.createdBy[0] === this.instance &&
      this.ownerAvailability(plan.owner).state === "ready"
    )
      return plan;
  }

  private domainAvailability(plan: Plan, action: RegisteredAutomationAction | undefined): PlanAvailability {
    if (plan.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal)
      return this.options.fixedTerminalAvailability?.(plan) ?? blocked("needs-adjustment");
    if (action?.availability) {
      const configuration = resolvePlanConfiguration(plan, action.definition);
      if (configuration) return action.availability({ target: plan.target, params: configuration.params });
    }
    return ready;
  }

  private policyInput(
    database: DatabaseSync,
    record: PlanRecord,
    principal: PolicyPrincipal,
    action = this.actionFor(record.plan),
  ): PlanPolicyInput {
    const definition = this.definitionFor(record.plan);
    let policyAction = action?.definition ?? null;
    if (policyAction && isFocusPlan(record.plan)) {
      const current = this.options.focusDeadline?.current();
      if (current?.planId !== record.plan.planId) policyAction = { ...policyAction, operations: [] };
      else if (current.state === "completed") policyAction = { ...policyAction, operations: ["delete"] };
      else if (current.state === "skipped") policyAction = { ...policyAction, operations: ["update", "delete"] };
    }
    return {
      plan: record.plan,
      action: policyAction,
      definition,
      principal,
      availability: this.availability(database, record, action, definition),
    };
  }

  private project(database: DatabaseSync, record: PlanRecord, principal: PolicyPrincipal): Detail {
    const input = this.policyInput(database, record, principal);
    const { plan, availability } = input;
    const { planId, revision, source, owner, target, actionId, intent, managementKind, createdVia } = plan;
    const state = record.state === "retired" ? "retired" : availability.state === "blocked" ? "blocked" : record.state;
    const policy = computePolicy(plan, input.action, input.definition, principal, availability);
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
      title: planDisplayTitle(plan),
      action: plan.actionSnapshot,
      availability,
      state,
      policy,
      scheduleSummary: projectedScheduleSummary(policy, this.timeZone()),
      nextAt: state === "scheduled" ? record.nextAt : null,
      lastOccurrence: latestPlanOccurrence(database, planId),
    };
  }

  private assertObjectActive(action: RegisteredAutomationAction, access: CallerAccess): void {
    access.assertCurrent();
    action.assertCurrent();
    if (planSourceAvailability(this.options.sourceReason?.(action.pluginId)).state === "blocked")
      throw errors.pluginDisabled(action.pluginId);
  }

  private currentSources(principal: PolicyPrincipal): CurrentPlanSources {
    const actor = principal.identity[1];
    const actingPlugin = principal.actingPlugin ?? (actor.startsWith("plugin:") ? actor.slice("plugin:".length) : null);
    if (
      principal.actingPlugin &&
      actor.startsWith("plugin:") &&
      principal.actingPlugin !== actor.slice("plugin:".length)
    )
      throw errors.permissionDenied("计划来源");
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
            planSourceAvailability(this.options.sourceReason?.(pluginId)).state === "ready" &&
            (origin === "builtin" || !this.options.canSchedule?.(definition.actionId) || commandRevision !== null),
        )
        .map(({ definition }) => [definition.actionId, definition.version]),
      definitions: this.registry.listBuiltinVersions(),
      connections: this.options.activeConnections?.() ?? [],
      externalDenied: actions
        .filter(({ definition }) => definition.externalUse === "none")
        .map(({ definition }) => definition.actionId),
    };
  }

  actions(caller: PlanCaller) {
    if (!isWorkbenchCaller(caller.caller)) throw errors.permissionDenied("查看工作台动作目录");
    const { principal } = this.access(caller, "read");
    const sources = this.currentSources(principal);
    const actions = sources.actions.flatMap(([id]) => {
      const action = this.registry.getAction(id);
      if (!action || (sources.actingPlugin && sources.actingPlugin !== action.pluginId)) return [];
      return [describeAction(action.definition, action.pluginId, principal)];
    });
    return { actions };
  }

  summary(caller: PlanCaller) {
    if (!isWorkbenchCaller(caller.caller)) throw errors.permissionDenied("查看工作台计划摘要");
    const { principal } = this.access(caller, "read");
    const sources = this.currentSources(principal);
    const dynamicActions = this.registry
      .listActions()
      .filter((action) => action.availability || action.definition.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal)
      .map((action) => action.definition.actionId);
    const gate = this.options.scheduleState?.() ?? { paused: false, changedAt: null };
    return (
      this.database.read((db) => {
        const { enabled, blocked, nextId } = readHomeCounts(db, sources, dynamicActions, gate, this.vault.vaultId);
        const next = nextId && getPlan(db, nextId);
        return { enabled, blocked, next: next ? summaryOf(this.project(db, next, principal)) : null };
      }) ?? { enabled: 0, blocked: 0, next: null }
    );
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
        const details = records
          .slice(0, limit)
          .filter((record) => canReadPlan(record.plan, principal, this.actionFor(record.plan)?.definition))
          .map((record) => this.project(database, record, principal));
        const plans = details.map(summaryOf);
        const permissions = details.map(({ planId, revision, policy }) => ({
          planId,
          revision,
          allowedOperations: policy.allowedOperations,
        }));
        const last = records[limit - 1]?.plan;
        const nextCursor =
          records.length > limit && last
            ? Buffer.from(JSON.stringify([filterKey, last.createdAt, last.planId])).toString("base64url")
            : null;
        return { plans, nextCursor, permissions };
      }) ?? { plans: [], nextCursor: null, permissions: [] }
    );
  }

  read(caller: PlanCaller, planId: string): Detail | null {
    const { principal } = this.access(caller, "read");
    return (
      this.database.read((database) => {
        const record = getPlan(database, planId);
        return record && canReadPlan(record.plan, principal, this.actionFor(record.plan)?.definition)
          ? this.project(database, record, principal)
          : null;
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
    const key = digest([principal.identity, sources.actingPlugin, input.planId ?? null, input.actionId ?? null]);
    let cursor: { upper: number; at: string; id: string } | undefined;
    if (input.cursor) {
      try {
        const [hash, upper, at, id] = historyCursor.parse(
          JSON.parse(Buffer.from(input.cursor, "base64url").toString()),
        );
        if (hash !== key) throw new Error("Cursor filter changed");
        cursor = { upper, at, id };
      } catch {
        throw errors.invalidInput("计划历史游标无效");
      }
    }
    return (
      this.database.read((database) => {
        const page = readHistoryPage(database, sources, input.planId, cursor, input.limit, input.actionId);
        const nextCursor = page.next
          ? Buffer.from(JSON.stringify([key, page.next.upper, page.next.at, page.next.id])).toString("base64url")
          : null;
        const ids = new Set(page.occurrences.map(({ plan }) => plan.planId));
        if (input.planId) ids.add(input.planId);
        const planTitles = [...ids].flatMap((planId) => {
          const record = getPlan(database, planId);
          if (!record || !canReadPlan(record.plan, principal, this.actionFor(record.plan)?.definition)) return [];
          return [
            { planId, title: planDisplayTitle(record.plan), knowledgeConsolidation: isConsolidationPlan(record.plan) },
          ];
        });
        const visible = new Set(planTitles.map(({ planId }) => planId));
        const occurrences = page.occurrences.filter(({ plan }) => visible.has(plan.planId));
        return { occurrences, nextCursor, planTitles };
      }) ?? { occurrences: [], nextCursor: null, planTitles: [] }
    );
  }

  runNow(caller: PlanCaller, raw: unknown): Mutation {
    const request = PlanOperationInputSchema.safeParse(raw);
    if (!request.success) return denied({ kind: "invalid" });
    return this.enqueueManual(this.access(caller, "runNow"), request.data);
  }

  private runFromSource(binding: ScopedServiceBinding, raw: PlanOperationInput, params?: PlanParams): Mutation {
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
      params,
    );
  }

  private enqueueManual(access: CallerAccess, payload: PlanOperationInput, params?: PlanParams): Mutation {
    if (this.database.readOnly) return denied({ kind: "read-only" });
    const receipt = this.mutationReceipt(
      access,
      "runNow",
      payload.intentId,
      params === undefined ? payload : { ...payload, params },
    );
    if (!this.database.read((db) => receipt.read(db) ?? getPlan(db, payload.planId)))
      return denied({ kind: "not-found" });
    return this.database.write((db) => {
      const prior = receipt.read(db);
      if (prior) return prior;
      const record = getPlan(db, payload.planId);
      if (!record) return denied({ kind: "not-found" });
      const checked = validatePlanOperation(this.policyInput(db, record, access.principal), "runNow", payload);
      if (!checked.ok) return denied(checked.error);
      const { action, configuration } = this.executionPlan(db, record);
      if (
        !action ||
        !configuration ||
        !this.options.canSchedule?.(record.plan.actionId) ||
        occupiedPlan(db, record.plan.planId)
      )
        return denied({ kind: "unavailable" });
      this.assertObjectActive(action, access);
      const selected = params === undefined ? configuration : { ...configuration, params };
      const operationRef = action.operationRef?.({ target: record.plan.target, params: selected.params });
      const occurrence = insertOccurrence(
        db,
        record.plan,
        selected,
        action.commandRevision,
        [...access.principal.identity],
        { trigger: "manual", intentId: payload.intentId },
        this.timeZone(),
        this.now().getTime(),
        undefined,
        false,
        false,
        operationRef,
      );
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
    const checked = await validatePlanDraft(
      action.definition,
      access.principal,
      ready,
      "preview",
      request,
      action.verifyObject,
    );
    if (!checked.ok) throw errors.invalidInput("无法预览计划", checked.error);
    const fields = action.validatePlan?.({ ...checked.value, operation: "preview" }) ?? [];
    if (fields.length) throw errors.invalidInput("无法预览计划", { kind: "field-validation", fields });
    this.assertObjectActive(action, access);
    const now = this.now();
    const owner = this.userOwner(action.definition, checked.value);
    const plan = this.makeUser(access.principal, checked.value, action, owner, now);
    const ownerAvailability = this.ownerAvailability(owner);
    if (ownerAvailability.state !== "ready" || this.database.read((database) => hasRetiredSourceObject(database, plan)))
      throw errors.permissionDenied("计划目标");
    const workbench = action.origin === "builtin" && isWorkbenchCaller(caller.caller) && !caller.delegatedBy;
    const knowledge = workbench ? (caller.currentKnowledge?.() ?? caller.knowledge) : undefined;
    const preflight = await action.handlers.preflight(
      { target: plan.target, params: plan.params },
      {
        principal: plan.createdBy,
        signal: access.signal,
        ...(workbench && {
          workbenchPreview: {
            canRead: (path: string) => !knowledge?.active || knowledge.allowPath(path),
            // A blocker may name a different task that the caller cannot read.
            includeReasonDetail: !knowledge?.active,
          },
        }),
      },
    );
    this.assertObjectActive(action, access);
    // Preview can describe a read-only Vault, but never changes it.
    const availability = this.database.readOnly ? blocked("read-only") : ready;
    const preview = previewPlanSchedule(plan.trigger, now, {
      target: plan.target,
      safeSummary: preflight.kind === "ready" ? preflight.safeSummary : preflight.reason,
      timeZone: this.timeZone(),
      missed: action.missedPolicy(checked.value),
      policy: computePolicy(plan, action.definition, null, access.principal, availability),
    });
    if (
      workbench &&
      preflight.details &&
      (!caller.currentKnowledge || caller.currentKnowledge().stamp === knowledge?.stamp)
    )
      preview.details = preflight.details;
    return preview;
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
    const checked = await validatePlanDraft(
      action.definition,
      access.principal,
      ready,
      "createUser",
      draft,
      action.verifyObject,
    );
    if (!checked.ok) return denied(checked.error);
    const owner = this.userOwner(action.definition, checked.value);
    if (this.ownerAvailability(owner).state !== "ready") return denied({ kind: "unavailable" });

    return this.database.write((database) => {
      const duplicate = replay.read(database);
      if (duplicate) return duplicate;
      this.assertObjectActive(action, access);
      if (
        !isDeepStrictEqual(owner, this.userOwner(action.definition, checked.value)) ||
        this.ownerAvailability(owner).state !== "ready"
      ) {
        return denied({ kind: "unavailable" });
      }
      const now = this.now();
      const fields = action.validatePlan?.({ ...checked.value, operation: "create" }) ?? [];
      if (fields.length) return denied({ kind: "field-validation", fields });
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

  async mutate(
    caller: PlanCaller,
    operation: UserOperation,
    raw: unknown,
    source?: { binding: ScopedServiceBinding; options: AutomationSourceUpdate | undefined },
  ): Promise<Mutation> {
    const schema =
      operation === "update"
        ? PlanUpdateInputSchema
        : operation === "restoreDefaults"
          ? PlanRestoreDefaultsInputSchema
          : PlanOperationInputSchema;
    const request = schema.safeParse(raw);
    if (!request.success) return denied({ kind: "invalid" });
    const access = this.access(caller, operation);
    if (this.database.readOnly) return denied({ kind: "read-only" });
    const payload = request.data;
    const checkSource = (plan: Plan) => {
      if (!source) return;
      if (plan.managementKind !== "user") throw errors.permissionDenied("来源用户计划");
      const action = this.assertSourceAction(source.binding, plan.actionId);
      if (plan.source.plugin !== action.pluginId) throw errors.permissionDenied("计划来源");
      if (source.options?.expectedTarget && !isDeepStrictEqual(source.options.expectedTarget, plan.target))
        throw errors.permissionDenied("计划目标");
      for (const field of source.options?.confirmedFields ?? []) {
        const draft = plan.actionId === "mail.draft.send" && field === "params.confirmedRevision";
        const calendar =
          plan.actionId === "ledger.recurring.generate" &&
          plan.target.kind === "ledger-recurring" &&
          ["trigger.startOn", "trigger.frequency", "trigger.dayOfMonth", "trigger.weekdays"].includes(field);
        if (
          (!draft && !calendar) ||
          !source.options?.expectedTarget ||
          this.ownerAvailability(plan.owner).state !== "ready"
        )
          throw errors.permissionDenied(field);
      }
    };
    const confirmedFields = new Set(source?.options?.confirmedFields ?? []);
    const replay = this.mutationReceipt(
      access,
      operation,
      payload.intentId,
      source ? [payload, source.binding.consumer.pluginId, source.options ?? null] : payload,
    );
    const initial = this.database.read((database) => {
      const record = getPlan(database, payload.planId);
      if (source && record) checkSource(record.plan);
      const prior = replay.read(database);
      if (prior) return { prior };
      if (!record) return undefined;
      const action = this.actionFor(record.plan);
      return { input: { ...this.policyInput(database, record, access.principal, action), confirmedFields }, action };
    });
    if (!initial) return denied({ kind: "not-found" });
    if ("prior" in initial) return initial.prior;
    const { input, action } = initial;
    const verifyObject = action?.verifyObject ?? (() => "forbidden" as const);
    const prepared =
      operation === "update"
        ? await validatePlanUpdate(input, raw, verifyObject)
        : operation === "restoreDefaults"
          ? await validatePlanRestoreDefaults(input, raw, verifyObject)
          : validatePlanOperation(input, operation, payload);
    if (!prepared.ok) return denied(prepared.error);
    if (action && (operation === "update" || operation === "restoreDefaults" || operation === "resume")) {
      const selector = action.definition.selectors.find(
        ({ selectorId }) => selectorId === action.definition.targetSelectorId,
      )!;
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
    if (
      action &&
      configuration &&
      (prepared.value || operation === "resume") &&
      !(await this.objectParametersValid(action, configuration.params, access.principal))
    ) {
      if (operation === "resume") return denied({ kind: "unavailable" });
      configuration = null;
    }

    return this.database.write((database) => {
      const duplicate = replay.read(database);
      if (duplicate) return duplicate;
      const stored = getPlan(database, payload.planId);
      if (!stored || !canReadPlan(stored.plan, access.principal, this.actionFor(stored.plan)?.definition))
        return denied({ kind: "not-found" });
      if (stored.plan.revision !== payload.expectedRevision)
        return denied({ kind: "revision-conflict", currentRevision: stored.plan.revision });
      checkSource(stored.plan);
      const current = this.actionFor(stored.plan);
      const refreshed = this.access(caller, operation);
      if (!isDeepStrictEqual(refreshed.principal, access.principal)) return denied({ kind: "forbidden" });
      const latest = this.policyInput(database, stored, refreshed.principal, current);
      if (
        operation !== "delete" &&
        (current?.signal !== action?.signal ||
          !isDeepStrictEqual(latest.availability, input.availability) ||
          !isDeepStrictEqual(latest.definition, input.definition))
      ) {
        return denied({ kind: "unavailable" });
      }
      // A source-only edit can consist entirely of fields hidden from the workbench editor.
      // validatePlanUpdate has checked the source grant, changed fields and revision above.
      const sourceEdit = operation === "update" && confirmedFields.size > 0;
      if (
        !sourceEdit &&
        !computePolicy(
          latest.plan,
          latest.action,
          latest.definition,
          latest.principal,
          latest.availability,
        ).allowedOperations.includes(operation)
      ) {
        return denied({ kind: "forbidden" });
      }
      if (operation !== "delete" && current) this.assertObjectActive(current, access);
      if (configuration && (operation === "update" || operation === "restoreDefaults" || operation === "resume")) {
        const fields = current?.validatePlan?.({ target: plan.target, ...configuration, operation }) ?? [];
        if (fields.length) return denied({ kind: "field-validation", fields });
      }
      const now = this.now();
      if (operation === "delete") plan.retiredAt = now.toISOString();
      if (operation === "pause" || operation === "resume") plan.intent = operation === "pause" ? "paused" : "enabled";
      const currentTrigger = current && resolvePlanConfiguration(input.plan, current.definition)?.trigger;
      const nextTrigger = configuration?.trigger;
      if (
        !(isFocusPlan(plan) && operation === "resume") &&
        plan.intent === "enabled" &&
        nextTrigger?.kind === "once" &&
        (operation === "resume" || (operation === "update" && !isDeepStrictEqual(currentTrigger, nextTrigger))) &&
        !nextPlanSlot(nextTrigger, this.timeZone(), now)
      )
        return denied({ kind: "field-validation", fields: [fieldError("trigger.at", "out-of-range")] });
      if (
        sourceEdit &&
        plan.actionId === "ledger.recurring.generate" &&
        stored.nextAt &&
        Date.parse(stored.nextAt) <= now.getTime() &&
        !isDeepStrictEqual(currentTrigger, nextTrigger)
      ) {
        // The scheduler must record due business dates before replacing their calendar.
        return denied({ kind: "unavailable" });
      }
      if (isFocusPlan(plan)) {
        if (!this.options.focusDeadline) return denied({ kind: "unavailable" });
        const replacement = changeFocus(this.options.focusDeadline, plan, operation, payload.intentId);
        replacePlan(database, payload.expectedRevision, replacement);
        return replay.save(database, replacement);
      }
      // A disabled source cannot resolve live fields. Pausing preserves the stored user configuration.
      if (operation === "pause" && !current && plan.managementKind === "user")
        configuration = { trigger: plan.trigger, params: plan.params };
      const replacement = this.schedule(
        { ...plan, updatedAt: now.toISOString(), revision: randomUUID() },
        configuration,
        now,
      );
      // Edits to parameters do not rearm an exhausted once trigger or advance an unaffected interval.
      if (
        (operation === "update" || operation === "restoreDefaults") &&
        stored.state !== "blocked" &&
        replacement.state === "scheduled" &&
        current &&
        isDeepStrictEqual(currentTrigger, nextTrigger)
      ) {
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
        if (!record || !canReplayPlanMutation(this.policyInput(database, record, access.principal), operation))
          return denied({ kind: "forbidden" });
        return prior.digest === hash ? prior.result : denied({ kind: "intent-conflict" });
      },
      save: (database: DatabaseSync, record: PlanRecord): Mutation => {
        access.assertCurrent();
        return saveIntent(database, principal, intentId, hash, {
          outcome: "completed",
          plan: summaryOf(this.project(database, record, access.principal)),
        });
      },
      admit: (database: DatabaseSync, occurrence: Occurrence): Mutation => {
        access.assertCurrent();
        return saveIntent(database, principal, intentId, hash, { outcome: "admitted", occurrence });
      },
    };
  }

  private userOwner(action: ActionDefinition, draft: PlanDraft): PlanOwner {
    return PlanOwnerSchema.parse(
      this.options.userOwner?.(action, draft) ?? { scope: "vault", vaultId: this.vault.vaultId },
    );
  }

  private makeUser(
    principal: PolicyPrincipal,
    draft: PlanDraft,
    action: RegisteredAutomationAction,
    owner: PlanOwner,
    now: Date,
  ): UserPlan {
    const actor = principal.identity[1];
    return {
      ...draft,
      managementKind: "user",
      planId: randomUUID(),
      revision: randomUUID(),
      source: { plugin: action.pluginId, object: draft.target },
      owner,
      createdVia:
        actor === "cli" || actor === "mcp" || actor === "http" ? actor : principal.actingPlugin ? "source" : "centre",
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
    const scheduleZone =
      configuration.trigger.kind === "calendar" || configuration.trigger.kind === "cron" ? zone : null;
    return {
      ...inactive,
      nextAt: slot?.scheduledFor ?? null,
      slotKey: slot?.slotKey ?? null,
      scheduleZone,
      state: slot ? "scheduled" : "finished",
    };
  }

  private async objectParametersValid(
    action: RegisteredAutomationAction,
    params: PlanDefaults["params"],
    principal: PolicyPrincipal,
  ): Promise<boolean> {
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

  private assertSourceAction(binding: ScopedServiceBinding, actionId: string) {
    binding.assertActive();
    const action = this.registry.getAction(actionId);
    if (binding.consumer.origin !== "builtin" || action?.pluginId !== binding.consumer.pluginId)
      throw errors.permissionDenied(actionId);
    return action;
  }

  private projectSource(
    database: DatabaseSync,
    record: PlanRecord,
    binding: ScopedServiceBinding,
  ): OwnedAutomationPlan {
    const action = this.actionFor(record.plan);
    return {
      detail: this.project(database, record, this.sourcePrincipal(binding)),
      configuration: action ? resolvePlanConfiguration(record.plan, action.definition) : null,
    };
  }

  private sourceBuiltins(binding: ScopedServiceBinding, definitionId: string): OwnedAutomationPlan[] {
    const { definition } = this.registry.builtinFor(binding, definitionId);
    const { owner, scopeKey } = this.builtinOwner(definition);
    return (
      this.database.read((database) =>
        database
          .prepare(`
      SELECT plan_id FROM plans WHERE vault_instance = ? AND source_plugin = ? AND management_kind = 'builtin'
        AND definition_id = ? AND scope_key = ? AND state <> 'retired' ORDER BY plan_id
    `)
          .all(this.instance, binding.consumer.pluginId, definitionId, scopeKey)
          .flatMap((row) => {
            const record = getPlan(database, String(row["plan_id"]));
            return record && isDeepStrictEqual(record.plan.owner, owner)
              ? [this.projectSource(database, record, binding)]
              : [];
          }),
      ) ?? []
    );
  }

  private readBuiltin(
    binding: ScopedServiceBinding,
    definitionId: string,
    object: AutomationObjectRef,
  ): OwnedAutomationPlan | null {
    const { definition } = this.registry.builtinFor(binding, definitionId);
    return (
      this.database.read((database) => {
        const record = getBuiltinPlan(database, definitionId, this.builtinOwner(definition).scopeKey, object);
        return record && !record.plan.retiredAt ? this.projectSource(database, record, binding) : null;
      }) ?? null
    );
  }

  private readSourceUser(
    binding: ScopedServiceBinding,
    actionId: string,
    object: AutomationObjectRef,
  ): OwnedAutomationPlan | null {
    this.assertSourceAction(binding, actionId);
    return (
      this.database.read((database) => {
        const [record] = readPlanPage(
          database,
          { actionId, sourceObject: object, managementKind: "user", limit: 1 },
          undefined,
          this.currentSources(this.sourcePrincipal(binding)),
        );
        return record ? this.projectSource(database, record, binding) : null;
      }) ?? null
    );
  }

  private configureSourceBuiltins(
    binding: ScopedServiceBinding,
    updates: readonly BuiltinPlanChange[],
    caller: Pick<AutomationSourceCaller, "signal" | "assertCapabilityCurrent">,
  ): void {
    this.database.write((database) => {
      const now = this.now();
      for (const { planId, revision, intent, every } of updates) {
        caller.signal.throwIfAborted();
        caller.assertCapabilityCurrent?.();
        const stored = getPlan(database, planId);
        if (!stored || stored.plan.managementKind !== "builtin" || stored.plan.retiredAt)
          throw errors.notFound("内置计划");
        const { plan } = stored;
        if (plan.revision !== revision) throw errors.versionConflict(plan.revision);
        const action = this.assertSourceAction(binding, plan.actionId);
        const { definition } = this.registry.builtinFor(binding, plan.definitionId);
        if (this.ownerAvailability(plan.owner).state !== "ready") throw errors.permissionDenied("调度设备");
        if (
          intent !== undefined &&
          intent !== plan.intent &&
          !definition.operations.includes(intent === "enabled" ? "resume" : "pause")
        )
          throw errors.permissionDenied("计划启停");
        if (
          every !== undefined &&
          (!definition.operations.includes("update") || !definition.overridable.includes("trigger.every"))
        )
          throw errors.permissionDenied("计划间隔");
        const next = {
          ...plan,
          intent: intent ?? plan.intent,
          overrides: every === undefined ? plan.overrides : { ...plan.overrides, "trigger.every": every },
        };
        const configuration = resolvePlanConfiguration(next, action.definition);
        if (!configuration) throw errors.invalidInput("计划间隔无效");
        if (isDeepStrictEqual(plan, next)) continue;
        replacePlan(
          database,
          revision,
          this.schedule({ ...next, revision: randomUUID(), updatedAt: now.toISOString() }, configuration, now),
        );
      }
    });
  }

  private sourceOccurrences(
    binding: ScopedServiceBinding,
    ids: readonly string[],
    filter?: OwnedOccurrenceFilter,
  ): ReturnType<AutomationPlanHost["occurrences"]> {
    for (const id of ids) this.assertSourceAction(binding, id);
    return (
      this.database.read((database) => {
        // Apply ownership and exact lookup before the history cap, including during recovery.
        const args = [this.instance, binding.consumer.pluginId, JSON.stringify(ids)];
        let match = "";
        if (filter && "planId" in filter) {
          match = "AND o.plan_id = ?";
          args.push(filter.planId);
        } else if (filter && "occurrenceId" in filter) {
          match = "AND o.occurrence_id = ?";
          args.push(filter.occurrenceId);
        } else if (filter && "operationRef" in filter) {
          match = "AND o.operation_ref = ?";
          args.push(filter.operationRef);
        }
        const latest = filter && "planId" in filter && filter.latestCompletedBatch;
        const rows = database
          .prepare(`
        SELECT o.occurrence_id, p.action_id FROM occurrences o JOIN plans p USING (plan_id)
        WHERE p.vault_instance = ? AND p.source_plugin = ? AND p.action_id IN (SELECT value FROM json_each(?))
        ${match}
        ${
          latest
            ? `AND o.state IN ('completed', 'no-change') AND EXISTS (
          SELECT 1 FROM effects e WHERE e.occurrence_id = o.occurrence_id AND e.operation_ref = o.operation_ref
            AND json_extract(e.payload, '$.state') = 'completed' AND json_extract(e.payload, '$.batch.completedAt') IS NOT NULL
        )`
            : ""
        }
        ORDER BY ${latest ? "o.sequence DESC LIMIT 1" : "o.at DESC, o.occurrence_id DESC LIMIT 1000"}
      `)
          .all(...args);
        return rows.flatMap((row) => {
          const id = String(row["occurrence_id"]);
          const entry = journalEntry(database, id);
          const detail = readPlanOccurrence(database, id);
          return entry && detail
            ? [
                {
                  ...detail,
                  target: entry.frozen.target,
                  params: entry.frozen.params,
                  actionId: String(row["action_id"]),
                },
              ]
            : [];
        });
      }) ?? []
    );
  }

  private cancelSourceOccurrence(binding: ScopedServiceBinding, id: string): boolean {
    return this.database.write((database) => {
      const entry = journalEntry(database, id);
      const occurrence = entry?.occurrence;
      const plan = occurrence && getPlan(database, occurrence.plan.planId)?.plan;
      if (!occurrence || !plan || occurrence.phase !== "claimed" || occurrence.state !== "waiting") return false;
      this.assertSourceAction(binding, plan.actionId);
      return updateOccurrence(database, occurrence, { ...occurrence, state: "cancelled", reason: "source-cancelled" });
    });
  }

  private async ensureBuiltin(binding: ScopedServiceBinding, id: string, rawObject: AutomationObjectRef) {
    if (this.database.readOnly) throw errors.readOnlyVault();
    const object = AutomationObjectRefSchema.parse(rawObject);
    const { definition, action, assertCurrent } = this.registry.builtinFor(binding, id);
    const principal = this.sourcePrincipal(binding);
    const selector = action.definition.selectors.find(
      ({ selectorId }) => selectorId === action.definition.targetSelectorId,
    )!;
    const verdict = await action.verifyObject(selector, object, principal);
    if (verdict !== "allowed") throw errors.permissionDenied(id);
    const { owner, scopeKey } = this.builtinOwner(definition);
    for (;;) {
      assertCurrent();
      const stored = this.database.read((database) =>
        getBuiltinPlan(database, definition.definitionId, scopeKey, object),
      );
      const old = stored?.plan as BuiltinPlan | undefined;
      if (old && old.actionId !== action.definition.actionId) throw errors.permissionDenied(id);
      if (old && !isDeepStrictEqual(old.owner, owner)) {
        if (
          definition.deviceOwner &&
          old.owner.scope === "device" &&
          old.owner.vaultId === owner.vaultId &&
          !old.retiredAt
        )
          return { planId: old.planId, revision: old.revision };
        throw errors.permissionDenied(id);
      }
      const sameDefinition = old?.definitionVersion === definition.version;
      if (old && sameDefinition && !isDeepStrictEqual(old.definitionSnapshot, definition))
        throw errors.invalidInput("同一版本的内置定义内容发生变化");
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
        intent: old?.intent ?? definition.initialIntent ?? "enabled",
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
    const selector = action.definition.selectors.find(
      ({ selectorId }) => selectorId === action.definition.targetSelectorId,
    )!;
    if (object.kind !== selector.kind) throw errors.permissionDenied(id);
    const { owner, scopeKey } = this.builtinOwner(definition);
    if (!this.database.read((database) => getBuiltinPlan(database, definition.definitionId, scopeKey, object)))
      return null;
    return this.database.write((database) => {
      assertCurrent();
      const stored = getBuiltinPlan(database, definition.definitionId, scopeKey, object);
      if (!stored) return null;
      const plan = stored.plan;
      if (plan.source.plugin !== binding.consumer.pluginId || !isDeepStrictEqual(plan.owner, owner))
        throw errors.permissionDenied(id);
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
