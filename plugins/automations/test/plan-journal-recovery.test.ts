import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  AutomationPlanSummarySchema,
  OccurrenceDetailSchema,
  PlanHistoryPageSchema,
  PlanMutationResultSchema,
  PlanPreviewSchema,
  PluginManifestSchema,
  type ActionDefinition,
  type BuiltinPlanDefinition,
  type Caller,
  type Occurrence,
  type PlanMissedPolicy,
  type PlanRef,
  type PlanSchedule,
} from "@huhu/contracts";
import { CapabilityRegistry, createHuhuContext, Dispatcher, EventBus, GatewayAudit, IdempotencyStore, PluginManager, type VaultServices } from "@huhu/kernel";
import { AUTOMATION_DATABASE_PATH, machineId, Vault, VaultFiles } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import extensionManifest from "../../../tests/fixtures/automation-action/extension/huhu-plugin.json";
import { AUTOMATIONS_HOST_SERVICE, type AutomationPlanHost, type RegisteredAutomationHandlers } from "../src/engine/action-registry.js";
import { journalEntry } from "../src/engine/plan-journal.js";
import { planManagementDescriptors } from "../src/engine/plan-management.js";
import { applyPlanRuntime, type PlanRuntimeOptions } from "../src/engine/plan-runtime.js";
import type { PlanScheduler } from "../src/engine/plan-scheduler.js";
import type { VerifyPlanObject } from "../src/engine/policy.js";
import { ScheduleGate } from "../src/engine/schedule-gate.js";

const base = "2026-12-06T01:00:00.000Z";
const baseTime = Date.parse(base);
const minute = 60_000;
const first = { kind: "fixture-object", id: "first" };
const second = { ...first, id: "second" };
const everyMinute: PlanSchedule = { kind: "interval", every: 1, unit: "minutes" };
const extension = PluginManifestSchema.parse(extensionManifest);
const fixtureDefinition = extension.contributes.automationActions![0]!.definition;
const builtinAction = { ...fixtureDefinition, actionId: "fixture.record", externalUse: "write", triggers: ["once", "interval", "calendar", "cron"] } satisfies ActionDefinition;
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function directory() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-plan-runtime-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const manifest = (id: string) => PluginManifestSchema.parse({ id, title: id, description: "", origin: "builtin", version: "1.0.0", defaultEnabled: true });
const request = (plan: PlanRef, intentId = randomUUID()) => ({ planId: plan.planId, expectedRevision: plan.revision, intentId });
const completedReceipt = (occurrence: Occurrence) => ({ state: "completed", operationRef: occurrence.operationRef, domainRef: null, safeSummary: "Recorded" }) as const;
const handlers = () => ({
  preflight: vi.fn<RegisteredAutomationHandlers["preflight"]>(async () => ({ kind: "ready", safeSummary: "Ready" })),
  execute: vi.fn<RegisteredAutomationHandlers["execute"]>(async (_input, { occurrence }) => completedReceipt(occurrence)),
  inspect: vi.fn<NonNullable<RegisteredAutomationHandlers["inspect"]>>(async () => ({ kind: "unknown", reason: "not-yet-visible" })),
  verifyObject: vi.fn<VerifyPlanObject>((_, object) => (object.id === first.id || object.id === second.id ? "allowed" : "not-owned")),
});
type HandlerFixture = ReturnType<typeof handlers>;

async function open(
  root = directory(),
  options: Partial<PlanRuntimeOptions> & {
    at?: number;
    action?: ActionDefinition;
    callbacks?: HandlerFixture;
    external?: boolean;
    commandRevision?: string;
    builtin?: BuiltinPlanDefinition;
    readOnly?: boolean;
  } = {},
) {
  const vault = await Vault.open(root, options.readOnly ? { readOnly: true } : { create: true });
  if (vault.stateDir !== path.join(root, ".huhu")) cleanups.push(() => rmSync(path.dirname(vault.stateDir), { recursive: true, force: true }));
  const capabilities = new CapabilityRegistry();
  capabilities.declareDescriptors("automations", Object.values(planManagementDescriptors));
  const events = new EventBus(() => vault.id);
  const ctx = createHuhuContext({ registry: capabilities, events, vault: { files: vault.files, vaultId: vault.id, stateDir: vault.stateDir } as VaultServices, call: async () => null });
  const manager = new PluginManager(ctx.root, ctx.facade, events, { selection: () => ({ source: "user", enabled: true }) });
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
  const source = options.external ? extension : manifest("fixture");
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
        host.registerAction(action, { ...callbacks, ...(options.external && { commandRevision: options.commandRevision ?? "fixture:1.0.0" }) });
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
    const outcome = await dispatcher.call(caller, { capability: `automations.plans.${capability}`, input, requestId: randomUUID(), idempotencyKey: randomUUID() }, undefined, subject);
    if (!outcome.ok) throw Object.assign(new Error(outcome.error.message), outcome.error);
    return outcome.data;
  };
  const draft = (trigger: PlanSchedule, target = first) => ({ actionId: action.actionId, target, trigger, params: {}, intent: "enabled" });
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
      const result = PlanMutationResultSchema.parse(await call("createUser", { ...draft(trigger, target), intentId: randomUUID() }));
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

function admitted(result: ReturnType<typeof PlanMutationResultSchema.parse>) {
  if (result.outcome !== "admitted") throw new Error(JSON.stringify(result));
  return result.occurrence;
}

test("preview and persisted claims share millisecond boundaries, UTC cadence, DST fold and time-zone recalculation", async () => {
  const env = await open();
  const trigger = { kind: "once", at: "2026-12-06T01:01:00.0001Z" } as const;
  const preview = PlanPreviewSchema.parse(await env.call("preview", env.draft(trigger)));
  expect(preview.next).toEqual([trigger.at]);
  expect(existsSync(path.join(env.vault.root, AUTOMATION_DATABASE_PATH))).toBe(false);
  const plan = await env.create(trigger);
  env.set(baseTime + minute);
  await env.tick();
  expect(env.callbacks.execute).not.toHaveBeenCalled();
  env.set(baseTime + minute + 1);
  await Promise.all([env.runtime.tick(), env.runtime.tick()]);
  expect((await env.history(plan.planId)).map(({ timing }) => timing)).toEqual([{ trigger: "scheduled", scheduledFor: trigger.at, slotKey: trigger.at }]);
  expect(env.callbacks.execute).toHaveBeenCalledTimes(1);

  const fold = Date.parse("2027-11-07T04:00:00Z");
  const cron = { kind: "cron", expression: "30 1 * * *" } as const;
  env.set(fold, "America/New_York");
  const next = PlanPreviewSchema.parse(await env.call("preview", env.draft(cron)));
  expect(next.next[0]).toBe("2027-11-07T05:30:00.000Z");
  const clock = await env.create(cron);
  env.set(Date.parse(next.next[0]!));
  await env.tick();
  env.set(Date.parse("2027-11-07T06:30:00Z"));
  await env.tick();
  expect((await env.history(clock.planId)).map(({ timing }) => timing)).toEqual([{ trigger: "scheduled", scheduledFor: next.next[0], slotKey: "2027-11-07T01:30:00.000[America/New_York]" }]);
  env.set(Date.parse("2027-11-07T07:00:00Z"), "UTC");
  await env.tick();
  const listing = await env.call("read", { planId: clock.planId });
  expect(AutomationPlanSummarySchema.shape.nextAt.parse((listing as { nextAt: string }).nextAt)).toBe("2027-11-08T01:30:00.000Z");
  expect((await env.history(clock.planId))[0]?.effectiveZone).toBe("America/New_York");
});

test.each([
  [{ kind: "skip" }, []],
  [{ kind: "latest-within-grace", graceMinutes: 3 }, [10]],
  [{ kind: "bounded-window", windowMinutes: 3, limit: 2 }, [8, 9]],
] satisfies Array<[PlanMissedPolicy, number[]]>)("applies offline recovery policy %j without moving the anchored interval", async (policy, minutes) => {
  const root = directory();
  const action = { ...builtinAction, missed: { allowed: [policy], default: policy } };
  const original = await open(root, { action });
  const plan = await original.create();
  await original.close();
  const resumed = await open(root, { action, at: baseTime + 10.5 * minute });
  await resumed.tick(4);
  const sent = resumed.callbacks.execute.mock.calls.map(([, { occurrence }]) => occurrence.timing);
  expect(sent.map((entry) => entry.trigger === "scheduled" && (Date.parse(entry.scheduledFor) - baseTime) / minute)).toEqual(minutes);
  expect(await resumed.history(plan.planId)).toContainEqual(expect.objectContaining({ state: "missed" }));
  expect(await resumed.call("read", { planId: plan.planId })).toMatchObject({ nextAt: new Date(baseTime + 11 * minute).toISOString() });
});

test("manual intent is stable across sessions and restart, global pause fences automatic admissions, history pages seal their sequence", async () => {
  const root = directory();
  const env = await open(root, { principalCurrent: () => true });
  const plan = await env.create();
  await env.gate.set(true, env.gate.view().revision, new AbortController().signal);
  const intent = request(plan);
  const one = admitted(await env.run(intent, "web:s1", "key-a"));
  expect(admitted(await env.run(intent, "web:s2", "key-a"))).toEqual(one);
  expect(await env.run(intent, "web:s2", "key-b")).toMatchObject({ error: { kind: "unavailable" } });
  await env.tick();
  const other = admitted(await env.run(intent, "web:s2", "key-b"));
  await env.tick();
  expect(other.occurrenceId).not.toBe(one.occurrenceId);
  const firstPage = PlanHistoryPageSchema.parse(await env.call("history", { planId: plan.planId, limit: 1 }));
  const later = admitted(await env.run(request(plan)));
  await env.tick();
  const secondPage = PlanHistoryPageSchema.parse(await env.call("history", { planId: plan.planId, limit: 1, cursor: firstPage.nextCursor }));
  expect(firstPage.nextCursor).toBeTruthy();
  expect(secondPage.nextCursor).toBeNull();
  expect(new Set([firstPage.occurrences[0]?.occurrenceId, secondPage.occurrences[0]?.occurrenceId])).toEqual(new Set([one.occurrenceId, other.occurrenceId]));
  expect((await env.history(plan.planId)).map(({ occurrenceId }) => occurrenceId)).toContain(later.occurrenceId);
  expect(await env.call("read", { planId: plan.planId })).toMatchObject({ nextAt: new Date(baseTime + minute).toISOString() });

  env.set(baseTime + 10 * minute);
  await env.gate.set(false, env.gate.view().revision, new AbortController().signal);
  await env.tick();
  expect((await env.history(plan.planId)).every(({ timing }) => timing.trigger === "manual")).toBe(true);
  await env.close();
  const restarted = await open(root, { at: baseTime + 11 * minute, principalCurrent: () => true });
  expect(admitted(await restarted.run(intent, "web:s3", "key-a"))).toEqual(one);
  await restarted.tick();
  expect(restarted.callbacks.execute).toHaveBeenCalledTimes(1);
  expect(restarted.callbacks.execute.mock.calls[0]?.[1].occurrence.timing.trigger).toBe("scheduled");
});

test("a claimed occurrence is reopened with the same frozen input, and CAS cancels another claim during preflight", async () => {
  const root = directory();
  const env = await open(root);
  const plan = await env.create();
  const admission = admitted(await env.run(request(plan)));
  let entered!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  env.callbacks.preflight.mockImplementationOnce(() => new Promise(() => entered()));
  const waiting = env.runtime.tick();
  await started;
  await env.close();
  await waiting;

  const reopened = await open(root);
  await reopened.tick();
  const execution = reopened.callbacks.execute.mock.calls[0];
  expect(execution?.[1].occurrence).toMatchObject({ occurrenceId: admission.occurrenceId, operationRef: admission.operationRef, frozenInputRef: admission.frozenInputRef });
  expect(execution?.[0]).toEqual({ target: first, params: {} });
  const pending = admitted(await reopened.run(request(plan)));
  let release!: () => void;
  let checked!: () => void;
  const preflight = new Promise<void>((resolve) => {
    checked = resolve;
  });
  reopened.callbacks.preflight.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = () => resolve({ kind: "ready", safeSummary: "Race checked" });
        checked();
      }),
  );
  const tick = reopened.runtime.tick();
  await preflight;
  expect(await reopened.call("update", { ...request(plan), patch: { "trigger.every": 2 } })).toMatchObject({ outcome: "completed" });
  release();
  await tick;
  expect(reopened.callbacks.execute).toHaveBeenCalledTimes(1);
  expect((await reopened.detail(pending.occurrenceId)).occurrence).toMatchObject({ state: "cancelled", reason: "plan-revision-changed" });
});

test("a dispatched occurrence survives loss of acknowledgement; unknown preserves the original key and retries only after domain proof", async () => {
  const root = directory();
  const action = { ...builtinAction, redeliver: "idempotent" } as const;
  const env = await open(root, { action });
  const plan = await env.create();
  const admission = admitted(await env.run(request(plan)));
  env.callbacks.execute.mockImplementationOnce(async (_input, { occurrence }) => {
    expect(env.runtime.plans.database.read((db) => journalEntry(db, occurrence.occurrenceId))?.occurrence.phase).toBe("dispatched");
    throw new Error("response lost");
  });
  await env.tick();
  await env.close();

  const reopened = await open(root, { action, at: baseTime + 2000 });
  await reopened.tick();
  const original = await reopened.detail(admission.occurrenceId);
  expect(original.occurrence).toMatchObject({ operationRef: admission.operationRef, phase: "dispatched", state: "unknown" });
  expect(reopened.callbacks.execute).not.toHaveBeenCalled();
  expect(reopened.callbacks.inspect.mock.calls[0]?.[0]).toBe(admission.operationRef);
  reopened.callbacks.inspect.mockResolvedValue({ kind: "confirmed-not-accepted", reason: "no-domain-receipt" });
  reopened.set(baseTime + 4000);
  await reopened.tick();
  const retried = await reopened.detail(admission.occurrenceId);
  expect(retried.effects).toHaveLength(1);
  expect(reopened.callbacks.execute.mock.calls[0]?.[1].occurrence).toMatchObject({ occurrenceId: admission.occurrenceId, operationRef: admission.operationRef, actualAt: original.occurrence.actualAt });
  expect(retried.occurrence).toMatchObject({ phase: "acknowledged", state: "completed" });
});

test("a previously acknowledged effect is reconciled in place through retirement and repeated receipt lookup", async () => {
  const root = directory();
  const env = await open(root);
  const plan = await env.create();
  const once = admitted(await env.run(request(plan)));
  env.callbacks.execute.mockResolvedValue({ ...completedReceipt(once), state: "accepted" });
  await env.tick();
  expect(await env.call("delete", request(plan))).toMatchObject({ outcome: "completed" });
  expect((await env.detail(once.occurrenceId)).occurrence).toMatchObject({ phase: "acknowledged", state: "running" });
  await env.close();

  const resumed = await open(root, { at: baseTime + 1000 });
  resumed.callbacks.inspect.mockResolvedValue({ kind: "accepted", effect: completedReceipt(once) });
  await resumed.tick(3);
  expect(resumed.callbacks.execute).not.toHaveBeenCalled();
  expect(resumed.callbacks.inspect).toHaveBeenCalledTimes(1);
  expect(await resumed.detail(once.occurrenceId)).toMatchObject({ occurrence: { phase: "acknowledged", state: "completed" }, effects: [expect.objectContaining({ operationRef: once.operationRef, state: "completed" })] });
});

test.each(["blocked", "first-claim", "resume-paused", undefined] as const)("requires durable parent admission %s before externally redelivering", async (parent) => {
  const root = directory();
  const active = await open(root, { external: true });
  const plan = await active.create();
  const occurrence = admitted(await active.run(request(plan)));
  active.callbacks.execute.mockRejectedValue(new Error("external response uncertain"));
  await active.tick();
  await active.close();
  const authorize = parent === undefined ? undefined : vi.fn(async () => parent);
  const reopened = await open(root, { external: true, at: baseTime + 3000, ...(authorize && { authorizeExternalRetry: authorize }) });
  reopened.callbacks.inspect.mockResolvedValue({ kind: "confirmed-not-accepted", reason: "no-domain-receipt" });
  await reopened.tick();
  if (authorize) expect(authorize).toHaveBeenCalledWith(expect.objectContaining({ pluginId: extension.id, occurrence: expect.objectContaining({ operationRef: occurrence.operationRef }) }));
  const legal = parent === "first-claim" || parent === "resume-paused";
  expect(reopened.callbacks.execute).toHaveBeenCalledTimes(legal ? 1 : 0);
  expect((await reopened.detail(occurrence.occurrenceId)).occurrence.state).toBe(legal ? "completed" : "unknown");
});

test("read-only history uses the original database and never starts a scheduler or claims and delivers a pending occurrence", async () => {
  const root = directory();
  const env = await open(root);
  const plan = await env.create();
  const waiting = admitted(await env.run(request(plan)));
  await env.close();

  const file = path.join(root, AUTOMATION_DATABASE_PATH);
  const folder = path.dirname(file);
  const metadata = path.dirname(folder);
  const original = readFileSync(file);
  chmodSync(file, 0o444);
  chmodSync(folder, 0o555);
  chmodSync(metadata, 0o555);
  cleanups.push(() => {
    chmodSync(metadata, 0o755);
    chmodSync(folder, 0o755);
    chmodSync(file, 0o644);
  });
  const viewer = await open(root, { readOnly: true, at: baseTime + 3 * minute, autostart: true });
  await viewer.tick(2);
  expect(await viewer.history(plan.planId)).toEqual([waiting]);
  expect(await viewer.run(request(plan))).toMatchObject({ error: { kind: "read-only" } });
  expect(viewer.callbacks.execute).not.toHaveBeenCalled();
  expect(viewer.callbacks.inspect).not.toHaveBeenCalled();
  expect(readdirSync(viewer.vault.stateDir)).toEqual([]);
  expect(readdirSync(folder)).toEqual(["automations.sqlite"]);
  expect(readFileSync(file)).toEqual(original);
});

test.each(["skip", "coalesce"] as const)("the %s overlap policy keeps one sender per plan while another plan advances", async (overlap) => {
  const env = await open(directory(), { action: { ...builtinAction, overlap } });
  const busy = await env.create();
  const independent = await env.create(everyMinute, second);
  let release!: () => void;
  let entered!: () => void;
  const start = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let held = false;
  env.callbacks.execute.mockImplementation(async ({ target }, { occurrence }) => {
    if (target.id === first.id && !held) {
      held = true;
      await new Promise<void>((resolve) => {
        release = resolve;
        entered();
      });
    }
    return completedReceipt(occurrence);
  });
  env.set(baseTime + minute);
  const running = env.runtime.tick();
  await start;
  await vi.waitFor(async () => expect((await env.history(independent.planId))[0]?.state).toBe("completed"));
  env.set(baseTime + 2 * minute);
  await env.tick();
  env.set(baseTime + 3 * minute);
  await env.tick();
  expect(env.callbacks.execute.mock.calls.filter(([{ target }]) => target.id === first.id)).toHaveLength(1);
  expect((await env.history(independent.planId)).filter(({ state }) => state === "completed").length).toBeGreaterThanOrEqual(2);
  release();
  await running;
  await env.tick();
  const history = await env.history(busy.planId);
  expect(history.filter(({ state }) => state === "skipped")).toHaveLength(overlap === "coalesce" ? 1 : 2);
  expect(history.filter(({ state }) => state === "completed")).toHaveLength(overlap === "coalesce" ? 2 : 1);
  expect(env.failures).toEqual([]);
});

test("an explicit source suspension prevents catch-up after reactivation and preserves the anchored next slot", async () => {
  const policy = { kind: "latest-within-grace", graceMinutes: 20 } as const;
  const env = await open(directory(), { action: { ...builtinAction, missed: { allowed: [policy], default: policy } } });
  const plan = await env.create();
  const pending = admitted(await env.run(request(plan)));
  env.runtime.suspendSource(env.source.id);
  await env.manager.disable(env.source.id);
  env.set(baseTime + 5 * minute);
  await env.tick();
  expect(await env.call("read", { planId: plan.planId })).toMatchObject({ state: "blocked", availability: { reason: "plugin-disabled" } });
  expect(await env.manager.enable(env.source.id)).toBe("active");
  await vi.waitFor(() => expect(env.runtime.plans.registry.getAction(builtinAction.actionId)).toBeDefined());
  await env.tick();
  expect(env.callbacks.execute).not.toHaveBeenCalled();
  expect((await env.detail(pending.occurrenceId)).occurrence).toMatchObject({ state: "cancelled", reason: "plugin-disabled" });
  expect(await env.call("read", { planId: plan.planId })).toMatchObject({ nextAt: new Date(baseTime + 6 * minute).toISOString() });
  env.set(baseTime + 6 * minute);
  await env.tick();
  expect(env.callbacks.execute).toHaveBeenCalledTimes(1);
});

test("a changed external command revision cannot inspect or resend the previously dispatched occurrence", async () => {
  const root = directory();
  const old = await open(root, { external: true });
  const plan = await old.create();
  const occurrence = admitted(await old.run(request(plan)));
  old.callbacks.execute.mockRejectedValue(new Error("unconfirmed"));
  await old.tick();
  await old.close();
  const authorize = vi.fn(async () => "resume-paused" as const);
  const reopened = await open(root, { external: true, commandRevision: "fixture:2.0.0", at: baseTime + 2000, authorizeExternalRetry: authorize });
  await reopened.tick();
  expect(reopened.callbacks.inspect).not.toHaveBeenCalled();
  expect(reopened.callbacks.execute).not.toHaveBeenCalled();
  expect(authorize).not.toHaveBeenCalled();
  expect((await reopened.detail(occurrence.occurrenceId)).occurrence).toMatchObject({ state: "unknown", reason: "command-revision-changed", operationRef: occurrence.operationRef });
});

test("an inspection timeout or confirmed absence on an action forbidding redelivery keeps the occurrence uncertain", async () => {
  const env = await open(directory(), { action: { ...builtinAction, redeliver: "never" }, actionTimeoutMs: 20 });
  const plan = await env.create();
  const occurrence = admitted(await env.run(request(plan)));
  env.callbacks.execute.mockRejectedValue(new Error("unconfirmed"));
  await env.tick();
  env.callbacks.inspect.mockImplementationOnce(() => new Promise(() => undefined));
  env.set(baseTime + 2000);
  await env.tick();
  expect((await env.detail(occurrence.occurrenceId)).occurrence).toMatchObject({ state: "unknown", reason: "inspection-unconfirmed" });
  env.callbacks.inspect.mockResolvedValue({ kind: "confirmed-not-accepted", reason: "not-accepted" });
  env.set(baseTime + 4000);
  await env.tick();
  expect((await env.detail(occurrence.occurrenceId)).occurrence).toMatchObject({ state: "unknown", operationRef: occurrence.operationRef });
  expect(env.callbacks.execute).toHaveBeenCalledTimes(1);
});

test("the one heartbeat drives real admission even when start is requested twice", async () => {
  const env = await open(directory(), { heartbeatMs: 10 });
  const plan = await env.create();
  env.runtime.start();
  env.runtime.start();
  env.set(baseTime + minute);
  await vi.waitFor(() => expect(env.callbacks.execute).toHaveBeenCalledTimes(1));
  await vi.waitFor(async () => expect(await env.history(plan.planId)).toMatchObject([{ state: "completed" }]));
  env.runtime.stop();
  env.set(baseTime + 2 * minute);
  await env.tick();
  expect(env.callbacks.execute).toHaveBeenCalledTimes(1);
});

test("the real source scope can request a run of its builtin with its own principal, while user plans use user authority", async () => {
  const builtin: BuiltinPlanDefinition = {
    definitionId: "fixture.prepare",
    actionId: builtinAction.actionId,
    version: "1",
    instanceScope: "object",
    defaults: { trigger: everyMinute, params: {} },
    fixed: {},
    overridable: [],
    operations: ["runNow"],
  };
  const env = await open(directory(), { builtin });
  const ref = await env.scoped.ensureBuiltin(builtin.definitionId, first);
  const user = await env.create();
  expect(env.scoped.runNow(request(user))).toMatchObject({ error: { kind: "forbidden" } });
  const intent = request(ref);
  const occurrence = admitted(env.scoped.runNow(intent));
  expect(admitted(env.scoped.runNow(intent))).toEqual(occurrence);
  expect(occurrence.createdBy.slice(1)).toEqual(["plugin:fixture", "fixture"]);
  await env.tick();
  expect(env.callbacks.execute.mock.calls[0]?.[1].occurrence.occurrenceId).toBe(occurrence.occurrenceId);
});

test("a disconnected owner blocks pending manual and automatic work while an available target may run independently", async () => {
  const root = directory();
  const seed = await open(root);
  const vaultId = seed.vault.id;
  await seed.close();
  let connections = ["live"];
  const env = await open(root, {
    activeConnections: () => connections,
    userOwner: (_, { target }) => (target.id === first.id ? { scope: "connection", vaultId, machineId: machineId(), connectionId: "live" } : { scope: "vault", vaultId }),
  });
  const plan = await env.create();
  const pending = admitted(await env.run(request(plan)));
  const healthy = await env.create(everyMinute, second);
  connections = [];
  env.set(baseTime + minute);
  await env.tick();
  expect((await env.detail(pending.occurrenceId)).occurrence).toMatchObject({ state: "cancelled", reason: "connection-unavailable" });
  expect(await env.call("read", { planId: plan.planId })).toMatchObject({ state: "blocked", availability: { reason: "connection-unavailable" } });
  expect(await env.history(healthy.planId)).toMatchObject([{ state: "completed" }]);
  connections = ["live"];
  env.set(baseTime + 5 * minute);
  await env.tick();
  expect(env.callbacks.execute.mock.calls.every(([input]) => input.target.id === second.id)).toBe(true);
  expect(await env.call("read", { planId: plan.planId })).toMatchObject({ state: "scheduled", nextAt: new Date(baseTime + 6 * minute).toISOString() });
});

test("a no-change receipt remains an individual occurrence and a preflight cannot mutate frozen delivery input", async () => {
  const env = await open();
  const plan = await env.create();
  env.callbacks.preflight.mockImplementation(async (input, context) => {
    input.target.id = "altered-by-preflight";
    context.principal[2] = "altered-by-preflight";
    return { kind: "ready", safeSummary: "Ready" };
  });
  env.callbacks.execute.mockImplementation(async (_input, { occurrence }) => ({ ...completedReceipt(occurrence), outcome: "no-change" }));
  env.set(baseTime + minute);
  await env.tick();
  expect(env.callbacks.execute.mock.calls[0]?.[0].target).toEqual(first);
  expect(env.callbacks.execute.mock.calls[0]?.[1].principal.slice(1)).toEqual(["scheduler", "automations"]);
  const [occurrence] = await env.history(plan.planId);
  expect(occurrence).toMatchObject({ state: "no-change" });
  expect((await env.detail(occurrence!.occurrenceId)).effects).toMatchObject([{ state: "completed" }]);
});
