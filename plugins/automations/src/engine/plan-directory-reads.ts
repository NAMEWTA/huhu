import {
  DOMAIN_AUTOMATION_ACTIONS,
  PlanListInputSchema,
  PlanHistoryInputSchema,
  errors,
  isWorkbenchCaller,
  type Plan,
  type PlanDetailSchema,
} from "@huhu/contracts";
import type { DatabaseSync } from "node:sqlite";
import type { CapabilityContext } from "@huhu/kernel";
import { z } from "zod";
import type { PlanDatabase } from "./plan-database.js";
import type { ActionRegistry, RegisteredAutomationAction } from "./action-registry.js";
import { automationDigest as digest, historyCursor, readHistoryPage } from "./plan-journal.js";
import {
  getPlan,
  readHomeCounts,
  readPlanOccurrence,
  readPlanPage,
  readPlanSources,
  type CurrentPlanSources,
  type PlanRecord,
} from "./plan-records.js";
import { canReadPlan, describeAction, type PolicyPrincipal } from "./policy.js";
import { planDisplayTitle, isConsolidationPlan } from "./plan-title.js";

type PlanCaller = Pick<
  CapabilityContext,
  "caller" | "subject" | "signal" | "assertCapabilityCurrent" | "delegatedBy" | "knowledge" | "currentKnowledge"
>;
type Detail = z.infer<typeof PlanDetailSchema>;
type ListInput = z.infer<typeof PlanListInputSchema>;
const cursorSchema = z.tuple([z.string(), z.iso.datetime(), z.string()]);
export const summaryOf = ({ createdVia: _entry, action: _action, policy: _policy, ...summary }: Detail) => summary;

interface QueryPorts {
  database: PlanDatabase;
  registry: ActionRegistry;
  vaultId: string;
  access(caller: PlanCaller): { principal: PolicyPrincipal };
  currentSources(principal: PolicyPrincipal): CurrentPlanSources;
  project(database: DatabaseSync, record: PlanRecord, principal: PolicyPrincipal): Detail;
  actionFor(plan: Plan): RegisteredAutomationAction | undefined;
  scheduleState(): { paused: boolean; changedAt: string | null } | undefined;
}

/** Owns the caller-bound read directory. No independent authorization, store
 * or scheduler: all identity and policy come from the owning PlanService. */
export class PlanDirectoryReads {
  constructor(private readonly d: QueryPorts) {}
  actions(caller: PlanCaller) {
    if (!isWorkbenchCaller(caller.caller)) throw errors.permissionDenied("查看工作台动作目录");
    const { principal } = this.d.access(caller);
    const sources = this.d.currentSources(principal);
    const actions = sources.actions.flatMap(([id]) => {
      const action = this.d.registry.getAction(id);
      if (!action || (sources.actingPlugin && sources.actingPlugin !== action.pluginId)) return [];
      return [describeAction(action.definition, action.pluginId, principal)];
    });
    return { actions };
  }

  summary(caller: PlanCaller) {
    if (!isWorkbenchCaller(caller.caller)) throw errors.permissionDenied("查看工作台计划摘要");
    const { principal } = this.d.access(caller);
    const sources = this.d.currentSources(principal);
    const dynamicActions = this.d.registry
      .listActions()
      .filter((action) => action.availability || action.definition.actionId === DOMAIN_AUTOMATION_ACTIONS.terminal)
      .map((action) => action.definition.actionId);
    const gate = this.d.scheduleState() ?? { paused: false, changedAt: null };
    return (
      this.d.database.read((db) => {
        const { enabled, blocked, nextId } = readHomeCounts(db, sources, dynamicActions, gate, this.d.vaultId);
        const next = nextId && getPlan(db, nextId);
        return { enabled, blocked, next: next ? summaryOf(this.d.project(db, next, principal)) : null };
      }) ?? { enabled: 0, blocked: 0, next: null }
    );
  }

  list(caller: PlanCaller, raw: ListInput) {
    const { principal } = this.d.access(caller);
    const input = PlanListInputSchema.parse(raw);
    const { limit, cursor, ...filters } = input;
    const sources = this.d.currentSources(principal);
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
    const canRead = (plan: Plan) => canReadPlan(plan, principal, this.d.actionFor(plan)?.definition);
    const emptySources = input.includeSources ? { sources: [] } : {};
    return (
      this.d.database.read((database) => {
        const records = readPlanPage(database, input, key, sources);
        const details = records
          .slice(0, limit)
          .filter((record) => canRead(record.plan))
          .map((record) => this.d.project(database, record, principal));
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
        return {
          plans,
          nextCursor,
          permissions,
          ...(input.includeSources && {
            sources: readPlanSources(database, sources, principal.vaultId, input.state === "retired", canRead),
          }),
        };
      }) ?? { plans: [], nextCursor: null, permissions: [], ...emptySources }
    );
  }

  read(caller: PlanCaller, planId: string): Detail | null {
    const { principal } = this.d.access(caller);
    return (
      this.d.database.read((database) => {
        const record = getPlan(database, planId);
        return record && canReadPlan(record.plan, principal, this.d.actionFor(record.plan)?.definition)
          ? this.d.project(database, record, principal)
          : null;
      }) ?? null
    );
  }

  readOccurrence(caller: PlanCaller, occurrenceId: string) {
    const { principal } = this.d.access(caller);
    return (
      this.d.database.read((database) => {
        const entry = readPlanOccurrence(database, occurrenceId);
        if (!entry) return null;
        const record = getPlan(database, entry.occurrence.plan.planId);
        return record && canReadPlan(record.plan, principal, this.d.actionFor(record.plan)?.definition) ? entry : null;
      }) ?? null
    );
  }

  history(caller: PlanCaller, raw: unknown) {
    const { principal } = this.d.access(caller);
    const sources = this.d.currentSources(principal);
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
      this.d.database.read((database) => {
        const page = readHistoryPage(database, sources, input.planId, cursor, input.limit, input.actionId);
        const nextCursor = page.next
          ? Buffer.from(JSON.stringify([key, page.next.upper, page.next.at, page.next.id])).toString("base64url")
          : null;
        const ids = new Set(page.occurrences.map(({ plan }) => plan.planId));
        if (input.planId) ids.add(input.planId);
        const planTitles = [...ids].flatMap((planId) => {
          const record = getPlan(database, planId);
          if (!record || !canReadPlan(record.plan, principal, this.d.actionFor(record.plan)?.definition)) return [];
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
}
