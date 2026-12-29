import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { DatabaseSync } from "node:sqlite";
import {
  AutomationObjectRefSchema,
  errors,
  type Plan,
  type PlanOwner,
  type PlanRef,
  type PlanAvailability,
  type PlanDefaults,
  type PlanDetailSchema,
  type BuiltinPlanDefinition,
  type BuiltinPlanChange,
  type AutomationSourceCaller,
  type AutomationObjectRef,
  type AutomationPlanHost,
  type OwnedAutomationPlan,
  type OwnedOccurrenceFilter,
} from "@huhu/contracts";
import type { ScopedServiceBinding } from "@huhu/kernel";
import type { z } from "zod";
import type { ActionRegistry, RegisteredAutomationAction } from "./action-registry.js";
import type { PlanDatabase } from "./plan-database.js";
import { automationDigest as digest, journalEntry, updateOccurrence } from "./plan-journal.js";
import {
  getBuiltinPlan,
  getPlan,
  readPlanPage,
  readPlanOccurrence,
  replacePlan,
  insertPlan,
  type CurrentPlanSources,
  type PlanRecord,
} from "./plan-records.js";
import { resolvePlanConfiguration, type PolicyPrincipal } from "./policy.js";

type Detail = z.infer<typeof PlanDetailSchema>;
type BuiltinPlan = Extract<Plan, { managementKind: "builtin" }>;

interface ScopedPlanPorts {
  vaultId: string;
  machine: string;
  instance: string;
  database: PlanDatabase;
  registry: ActionRegistry;
  now(): Date;
  actionFor(plan: Plan): RegisteredAutomationAction | undefined;
  project(database: DatabaseSync, record: PlanRecord, principal: PolicyPrincipal): Detail;
  sourcePrincipal(binding: ScopedServiceBinding): PolicyPrincipal;
  currentSources(principal: PolicyPrincipal): CurrentPlanSources;
  ownerAvailability(owner: PlanOwner): PlanAvailability;
  schedule(plan: Plan, configuration: PlanDefaults | null, now: Date): PlanRecord;
  snapshot(action: RegisteredAutomationAction, existing?: Plan): Plan["actionSnapshot"];
  objectParametersValid(
    action: RegisteredAutomationAction,
    params: PlanDefaults["params"],
    principal: PolicyPrincipal,
  ): Promise<boolean>;
}

/** Built-in consumers retain their original scoped lifecycle, optimistic
 * revision checks, and durable store. This never creates a second scheduler. */
export class ScopedPlanManagement {
  constructor(private readonly d: ScopedPlanPorts) {}
  private builtinOwner(definition: BuiltinPlanDefinition): { owner: PlanOwner; scopeKey: string } {
    const vaultId = this.d.vaultId;
    const vault: PlanOwner = { scope: "vault", vaultId };
    const device: PlanOwner = { scope: "device", vaultId, machineId: this.d.machine };
    const scope = definition.instanceScope === "device" ? device : vault;
    return { owner: definition.deviceOwner ? device : scope, scopeKey: digest([this.d.instance, scope]) };
  }

  assertSourceAction(binding: ScopedServiceBinding, actionId: string) {
    binding.assertActive();
    const action = this.d.registry.getAction(actionId);
    if (binding.consumer.origin !== "builtin" || action?.pluginId !== binding.consumer.pluginId)
      throw errors.permissionDenied(actionId);
    return action;
  }

  private projectSource(
    database: DatabaseSync,
    record: PlanRecord,
    binding: ScopedServiceBinding,
  ): OwnedAutomationPlan {
    const action = this.d.actionFor(record.plan);
    return {
      detail: this.d.project(database, record, this.d.sourcePrincipal(binding)),
      configuration: action ? resolvePlanConfiguration(record.plan, action.definition) : null,
    };
  }

  private sourceBuiltins(binding: ScopedServiceBinding, definitionId: string): OwnedAutomationPlan[] {
    const { definition } = this.d.registry.builtinFor(binding, definitionId);
    const { owner, scopeKey } = this.builtinOwner(definition);
    return (
      this.d.database.read((database) =>
        database
          .prepare(`
      SELECT plan_id FROM plans WHERE vault_instance = ? AND source_plugin = ? AND management_kind = 'builtin'
        AND definition_id = ? AND scope_key = ? AND state <> 'retired' ORDER BY plan_id
    `)
          .all(this.d.instance, binding.consumer.pluginId, definitionId, scopeKey)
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
    const { definition } = this.d.registry.builtinFor(binding, definitionId);
    return (
      this.d.database.read((database) => {
        const record = getBuiltinPlan(database, definitionId, this.builtinOwner(definition).scopeKey, object);
        return record && !record.plan.retiredAt ? this.projectSource(database, record, binding) : null;
      }) ?? null
    );
  }

  readSourceUser(
    binding: ScopedServiceBinding,
    actionId: string,
    object: AutomationObjectRef,
  ): OwnedAutomationPlan | null {
    this.assertSourceAction(binding, actionId);
    return (
      this.d.database.read((database) => {
        const [record] = readPlanPage(
          database,
          { actionId, sourceObject: object, managementKind: "user", limit: 1 },
          undefined,
          this.d.currentSources(this.d.sourcePrincipal(binding)),
        );
        return record ? this.projectSource(database, record, binding) : null;
      }) ?? null
    );
  }

  configureSourceBuiltins(
    binding: ScopedServiceBinding,
    updates: readonly BuiltinPlanChange[],
    caller: Pick<AutomationSourceCaller, "signal" | "assertCapabilityCurrent">,
  ): void {
    this.d.database.write((database) => {
      const now = this.d.now();
      for (const { planId, revision, intent, every } of updates) {
        caller.signal.throwIfAborted();
        caller.assertCapabilityCurrent?.();
        const stored = getPlan(database, planId);
        if (!stored || stored.plan.managementKind !== "builtin" || stored.plan.retiredAt)
          throw errors.notFound("内置计划");
        const { plan } = stored;
        if (plan.revision !== revision) throw errors.versionConflict(plan.revision);
        const action = this.assertSourceAction(binding, plan.actionId);
        const { definition } = this.d.registry.builtinFor(binding, plan.definitionId);
        if (this.d.ownerAvailability(plan.owner).state !== "ready") throw errors.permissionDenied("调度设备");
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
          this.d.schedule({ ...next, revision: randomUUID(), updatedAt: now.toISOString() }, configuration, now),
        );
      }
    });
  }

  sourceOccurrences(
    binding: ScopedServiceBinding,
    ids: readonly string[],
    filter?: OwnedOccurrenceFilter,
  ): ReturnType<AutomationPlanHost["occurrences"]> {
    for (const id of ids) this.assertSourceAction(binding, id);
    return (
      this.d.database.read((database) => {
        // Apply ownership and exact lookup before the history cap, including during recovery.
        const args = [this.d.instance, binding.consumer.pluginId, JSON.stringify(ids)];
        let match = "";
        if (filter && "planId" in filter) {
          match = "AND o.plan_id = ?";
          args.push(filter.planId);
        } else if (filter && "pairs" in filter) {
          match = `AND (o.occurrence_id, o.plan_id) IN (
            SELECT value ->> '$.occurrenceId', value ->> '$.planId' FROM json_each(?)
          )`;
          args.push(JSON.stringify(filter.pairs));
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

  cancelSourceOccurrence(binding: ScopedServiceBinding, id: string): boolean {
    return this.d.database.write((database) => {
      const entry = journalEntry(database, id);
      const occurrence = entry?.occurrence;
      const plan = occurrence && getPlan(database, occurrence.plan.planId)?.plan;
      if (!occurrence || !plan || occurrence.phase !== "claimed" || occurrence.state !== "waiting") return false;
      this.assertSourceAction(binding, plan.actionId);
      return updateOccurrence(database, occurrence, { ...occurrence, state: "cancelled", reason: "source-cancelled" });
    });
  }

  builtinOperations(
    binding: ScopedServiceBinding,
  ): Pick<AutomationPlanHost, "ensureBuiltin" | "ensureBuiltins" | "retireBuiltin" | "builtins" | "builtin"> {
    return {
      ensureBuiltin: async (definitionId, object) =>
        (await this.ensureBuiltins(binding, [{ definitionId, object }]))[0]!,
      ensureBuiltins: (targets) => this.ensureBuiltins(binding, targets),
      retireBuiltin: (id, object) => this.retireBuiltin(binding, id, object),
      builtins: (id) => this.sourceBuiltins(binding, id),
      builtin: (id, object) => this.readBuiltin(binding, id, object),
    };
  }

  private async ensureBuiltins(
    binding: ScopedServiceBinding,
    inputs: Parameters<AutomationPlanHost["ensureBuiltins"]>[0],
  ) {
    if (this.d.database.readOnly) throw errors.readOnlyVault();
    if (!inputs.length) throw errors.invalidInput("内置计划不能为空");
    const seen = new Set<string>();
    const targets = inputs.map(({ definitionId: id, object: raw }) => {
      const object = AutomationObjectRefSchema.parse(raw);
      const key = JSON.stringify([id, object.kind, object.id]);
      if (seen.has(key)) throw errors.invalidInput("同一内置计划对象不能重复登记");
      seen.add(key);
      const registration = this.d.registry.builtinFor(binding, id);
      return { id, object, ...registration, ...this.builtinOwner(registration.definition) };
    });
    const principal = this.d.sourcePrincipal(binding);
    for (const { id, action, object, assertCurrent } of targets) {
      assertCurrent();
      const selector = action.definition.selectors.find(
        ({ selectorId }) => selectorId === action.definition.targetSelectorId,
      )!;
      if ((await action.verifyObject(selector, object, principal)) !== "allowed") throw errors.permissionDenied(id);
    }
    // All object checks may await. Never keep a database transaction open across them.
    for (;;) {
      for (const target of targets) target.assertCurrent();
      const prior =
        this.d.database.read((db) =>
          targets.map(
            ({ id, scopeKey, object }) => getBuiltinPlan(db, id, scopeKey, object)?.plan as BuiltinPlan | undefined,
          ),
        ) ?? [];
      const refs: PlanRef[] = [];
      const writes: ((db: DatabaseSync) => void)[] = [];
      for (const [index, { id, action, definition, object, owner, scopeKey, assertCurrent }] of targets.entries()) {
        assertCurrent();
        const old = prior[index];
        if (old && old.actionId !== action.definition.actionId) throw errors.permissionDenied(id);
        if (old && !isDeepStrictEqual(old.owner, owner)) {
          if (
            definition.deviceOwner &&
            old.owner.scope === "device" &&
            old.owner.vaultId === owner.vaultId &&
            !old.retiredAt
          ) {
            refs.push({ planId: old.planId, revision: old.revision });
            continue;
          }
          throw errors.permissionDenied(id);
        }
        const sameDefinition = old?.definitionVersion === definition.version;
        if (old && sameDefinition && !isDeepStrictEqual(old.definitionSnapshot, definition))
          throw errors.invalidInput("同一版本的内置定义内容发生变化");
        if (old && !old.retiredAt && sameDefinition && old.actionSnapshot.version === action.definition.version) {
          refs.push({ planId: old.planId, revision: old.revision });
          continue;
        }
        const stamp = this.d.now().toISOString();
        const plan: BuiltinPlan = {
          managementKind: "builtin",
          planId: old?.planId ?? randomUUID(),
          revision: randomUUID(),
          owner,
          scopeKey,
          source: { plugin: action.pluginId, object },
          actionId: action.definition.actionId,
          target: object,
          actionSnapshot: this.d.snapshot(action, old),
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
        if (configuration && !(await this.d.objectParametersValid(action, configuration.params, principal))) {
          if (!old) throw errors.permissionDenied(id);
          configuration = null;
        }
        refs.push({ planId: plan.planId, revision: plan.revision });
        writes.push((db) => {
          const record = this.d.schedule(plan, configuration, this.d.now());
          if (old) replacePlan(db, old.revision, record);
          else insertPlan(db, record);
        });
      }
      if (!writes.length) return refs;
      for (const target of targets) target.assertCurrent();
      const saved = this.d.database.write((db) => {
        // Verify the whole snapshot, including unchanged members, before the first write.
        for (const [index, { id, scopeKey, object, assertCurrent }] of targets.entries()) {
          assertCurrent();
          if (getBuiltinPlan(db, id, scopeKey, object)?.plan.revision !== prior[index]?.revision) return false;
        }
        for (const write of writes) write(db);
        return true;
      });
      if (saved) return refs;
    }
  }

  private retireBuiltin(binding: ScopedServiceBinding, id: string, rawObject: AutomationObjectRef) {
    if (this.d.database.readOnly) throw errors.readOnlyVault();
    const object = AutomationObjectRefSchema.parse(rawObject);
    const { definition, action, assertCurrent } = this.d.registry.builtinFor(binding, id);
    const selector = action.definition.selectors.find(
      ({ selectorId }) => selectorId === action.definition.targetSelectorId,
    )!;
    if (object.kind !== selector.kind) throw errors.permissionDenied(id);
    const { owner, scopeKey } = this.builtinOwner(definition);
    if (!this.d.database.read((database) => getBuiltinPlan(database, definition.definitionId, scopeKey, object)))
      return null;
    return this.d.database.write((database) => {
      assertCurrent();
      const stored = getBuiltinPlan(database, definition.definitionId, scopeKey, object);
      if (!stored) return null;
      const plan = stored.plan;
      if (plan.source.plugin !== binding.consumer.pluginId || !isDeepStrictEqual(plan.owner, owner))
        throw errors.permissionDenied(id);
      if (plan.retiredAt) return { planId: plan.planId, revision: plan.revision };
      const now = this.d.now().toISOString();
      const retired = { ...plan, revision: randomUUID(), updatedAt: now, retiredAt: now };
      replacePlan(database, plan.revision, this.d.schedule(retired, null, new Date(now)));
      return { planId: retired.planId, revision: retired.revision };
    });
  }
}
