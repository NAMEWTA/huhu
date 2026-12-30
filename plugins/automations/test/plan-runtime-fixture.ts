import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  OccurrenceDetailSchema,
  PlanHistoryPageSchema,
  PlanMutationResultSchema,
  PluginManifestSchema,
  type ActionDefinition,
  type BuiltinPlanDefinition,
  type Caller,
  type Occurrence,
  type PlanRef,
  type PlanSchedule,
} from "@huhu/contracts";
import {
  CapabilityRegistry,
  createHuhuContext,
  Dispatcher,
  EventBus,
  GatewayAudit,
  IdempotencyStore,
  PluginManager,
  type VaultServices,
} from "@huhu/kernel";
import { Vault, VaultFiles } from "@huhu/vault";
import { afterEach, expect, vi } from "vitest";
import extensionManifest from "../../../tests/fixtures/automation-action/extension/huhu-plugin.json";
import {
  AUTOMATIONS_HOST_SERVICE,
  type AutomationPlanHost,
  type RegisteredAutomationHandlers,
} from "../src/engine/action-registry.js";
import { planManagementDescriptors } from "../src/engine/plan-management.js";
import { applyPlanRuntime, type PlanRuntimeOptions } from "../src/engine/plan-runtime.js";
import type { PlanScheduler } from "../src/engine/plan-scheduler.js";
import type { VerifyPlanObject } from "../src/engine/policy.js";
import { ScheduleGate } from "../src/engine/schedule-gate.js";

const base = "2026-12-06T01:00:00.000Z";
export const baseTime = Date.parse(base);
export const minute = 60_000;
export const first = { kind: "fixture-object", id: "first" };
export const second = { ...first, id: "second" };
export const everyMinute: PlanSchedule = { kind: "interval", every: 1, unit: "minutes" };
export const extension = PluginManifestSchema.parse(extensionManifest);
const fixtureDefinition = extension.contributes.automationActions![0]!.definition;
export const builtinAction = {
  ...fixtureDefinition,
  actionId: "fixture.record",
  externalUse: "write",
  triggers: ["once", "interval", "calendar", "cron"],
} satisfies ActionDefinition;
export const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

export function directory() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-plan-runtime-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const manifest = (id: string) =>
  PluginManifestSchema.parse({
    id,
    title: id,
    description: "",
    origin: "builtin",
    version: "1.0.0",
    defaultEnabled: true,
  });
export const request = (plan: PlanRef, intentId = randomUUID()) => ({
  planId: plan.planId,
  expectedRevision: plan.revision,
  intentId,
});
export const completedReceipt = (occurrence: Occurrence) =>
  ({ state: "completed", operationRef: occurrence.operationRef, domainRef: null, safeSummary: "Recorded" }) as const;
const handlers = () => ({
  preflight: vi.fn<RegisteredAutomationHandlers["preflight"]>(async () => ({ kind: "ready", safeSummary: "Ready" })),
  execute: vi.fn<RegisteredAutomationHandlers["execute"]>(async (_input, { occurrence }) =>
    completedReceipt(occurrence),
  ),
  inspect: vi.fn<NonNullable<RegisteredAutomationHandlers["inspect"]>>(async () => ({
    kind: "unknown",
    reason: "not-yet-visible",
  })),
  verifyObject: vi.fn<VerifyPlanObject>((_, object) =>
    object.id === first.id || object.id === second.id ? "allowed" : "not-owned",
  ),
});
type HandlerFixture = ReturnType<typeof handlers>;

export async function open(
  root = directory(),
  options: Partial<PlanRuntimeOptions> & {
    at?: number;
    action?: ActionDefinition;
    builtinPluginId?: string;
    callbacks?: HandlerFixture;
    external?: boolean;
    commandRevision?: string;
    builtin?: BuiltinPlanDefinition;
    readOnly?: boolean;
  } = {},
) {
  const vault = await Vault.open(root, options.readOnly ? { readOnly: true } : { create: true });
  if (vault.stateDir !== path.join(root, ".huhu"))
    cleanups.push(() => rmSync(path.dirname(vault.stateDir), { recursive: true, force: true }));
  const capabilities = new CapabilityRegistry();
  capabilities.declareDescriptors("automations", Object.values(planManagementDescriptors));
  const events = new EventBus(() => vault.id);
  const ctx = createHuhuContext({
    registry: capabilities,
    events,
    vault: { files: vault.files, vaultId: vault.id, stateDir: vault.stateDir } as VaultServices,
    call: async () => null,
  });
  const manager = new PluginManager(ctx.root, ctx.facade, events, {
    selection: () => ({ source: "user", enabled: true }),
  });
  const dispatcher = new Dispatcher({
    registry: capabilities,
    readOnly: vault.readOnly,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (id) => manager.isEnabled(id),
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: () => [],
    pluginOrigin: (id) => manager.originOf(id),
  });
  const callbacks = options.callbacks ?? handlers();
  const action = options.action ?? (options.external ? fixtureDefinition : builtinAction);
  const source = options.external ? extension : manifest(options.builtinPluginId ?? "fixture");
  const failures: unknown[] = [];
  let time = options.at ?? baseTime;
  let zone = "UTC";
  const now = () => new Date(time);
  const gate = new ScheduleGate(new VaultFiles(vault.stateDir, undefined, vault.readOnly), now);
  let runtime!: PlanScheduler;
  let scoped!: AutomationPlanHost;
  manager.register({
    manifest: manifest("automations"),
    apply(context, api) {
      runtime = applyPlanRuntime(context, api, {
        gate,
        actionIds: () => [action.actionId],
        now,
        timeZone: () => zone,
        autostart: false,
        reconciliationMs: 1000,
        onError: (error) => failures.push(error),
        ...options,
      });
    },
  });
  if (options.external) manager.register({ manifest: manifest("notes"), apply() {} });
  manager.register({
    manifest: source,
    grantedPermissions: () => ["automations.register"],
    apply(_, api) {
      api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (host) => {
        host.registerAction(action, {
          ...callbacks,
          ...(options.external && { commandRevision: options.commandRevision ?? "fixture:1.0.0" }),
        });
        if (options.builtin) host.registerBuiltin(options.builtin);
        scoped = host;
      });
    },
  });
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await manager.disposeAll();
    await vault.close();
  };
  cleanups.push(close);
  expect(await manager.enable("automations")).toBe("active");
  if (options.external) await manager.enable("notes");
  expect(await manager.enable(source.id)).toBe("active");
  await vi.waitFor(() => expect(runtime.plans.registry.getAction(action.actionId)).toBeDefined());

  const call = async (capability: string, input: unknown, caller: Caller = "desktop", subject: string = caller) => {
    const outcome = await dispatcher.call(
      caller,
      { capability: `automations.plans.${capability}`, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
      undefined,
      subject,
    );
    if (!outcome.ok) throw Object.assign(new Error(outcome.error.message), outcome.error);
    return outcome.data;
  };
  const draft = (trigger: PlanSchedule, target = first) => ({
    actionId: action.actionId,
    target,
    trigger,
    params: {},
    intent: "enabled",
  });
  return {
    vault,
    gate,
    runtime,
    callbacks,
    failures,
    call,
    draft,
    close,
    manager,
    source,
    get scoped() {
      return scoped;
    },
    set(at: number, timeZone = zone) {
      time = at;
      zone = timeZone;
    },
    async tick(times = 1) {
      for (let index = 0; index < times; index += 1) await runtime.tick();
      expect(failures).toEqual([]);
    },
    async create(trigger = everyMinute, target = first) {
      const result = PlanMutationResultSchema.parse(
        await call("createUser", { ...draft(trigger, target), intentId: randomUUID() }),
      );
      if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
      return result.plan;
    },
    async run(input: ReturnType<typeof request>, caller: Caller = "desktop", subject: string = caller) {
      return PlanMutationResultSchema.parse(await call("runNow", input, caller, subject));
    },
    async history(planId?: string) {
      return PlanHistoryPageSchema.parse(await call("history", { limit: 100, ...(planId && { planId }) })).occurrences;
    },
    async detail(occurrenceId: string) {
      return OccurrenceDetailSchema.parse(await call("readOccurrence", { occurrenceId }));
    },
  };
}

export function admitted(result: ReturnType<typeof PlanMutationResultSchema.parse>) {
  if (result.outcome !== "admitted") throw new Error(JSON.stringify(result));
  return result.occurrence;
}
