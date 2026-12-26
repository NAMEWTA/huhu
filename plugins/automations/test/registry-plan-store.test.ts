import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  ActionDirectorySchema,
  AutomationHomeSummarySchema,
  PlanDetailSchema,
  PlanListPageSchema,
  PlanHistoryPageSchema,
  PlanMutationResultSchema,
  PlanPreviewSchema,
  PluginManifestSchema,
  type ActionDefinition,
  type BuiltinPlanDefinition,
  type Caller,
  type Effect,
  type Occurrence,
  type PlanRef,
  type PluginReasonCode,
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
import { AUTOMATION_DATABASE_PATH, Vault } from "@huhu/vault";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import extensionManifest from "../../../tests/fixtures/automation-action/extension/huhu-plugin.json";
import { AUTOMATIONS_HOST_SERVICE, type AutomationPlanHost } from "../src/engine/action-registry.js";
import { applyPlanManagement, planManagementDescriptors } from "../src/engine/plan-management.js";
import { insertOccurrence, updateOccurrence } from "../src/engine/plan-journal.js";
import { getPlan, insertPlan, saveIntent } from "../src/engine/plan-records.js";
import type { PlanService, PlanServiceOptions } from "../src/engine/plan-service.js";
import type { VerifyPlanObject } from "../src/engine/policy.js";

// Windows treats directories as writable for W_OK even after chmod. Only deny the Vault metadata probe.
const permissions = vi.hoisted(() => ({ readOnlyDirectory: "" }));
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    accessSync(file: import("node:fs").PathLike, mode?: number) {
      if (permissions.readOnlyDirectory && file === permissions.readOnlyDirectory && mode === fs.constants.W_OK)
        throw Object.assign(new Error("read-only"), { code: "EACCES" });
      return fs.accessSync(file, mode);
    },
  };
});

const instant = "2026-12-06T01:00:00.000Z";
const first = { kind: "fixture-object", id: "first" };
const second = { ...first, id: "second" };
const manifest = (id: string) =>
  PluginManifestSchema.parse({
    id,
    title: id,
    description: "",
    origin: "builtin",
    version: "1.0.0",
    defaultEnabled: true,
  });
const extensionAction = PluginManifestSchema.parse(extensionManifest).contributes.automationActions![0]!.definition;
const action: ActionDefinition = {
  ...extensionAction,
  actionId: "fixture.record",
  externalUse: "write",
  fields: [
    { path: "trigger.every", kind: "number", label: "Every", required: true, nullable: false, min: 1, max: 60 },
    {
      path: "params.reference",
      kind: "object",
      label: "Reference",
      required: false,
      nullable: false,
      selectorId: extensionAction.targetSelectorId,
    },
    { path: "params.safeText", kind: "text", label: "Text", required: false, nullable: false },
    { path: "params.privateText", kind: "text", label: "Private", required: false, nullable: false, sensitive: true },
  ],
};
const baseline: BuiltinPlanDefinition = {
  definitionId: "fixture.prepare",
  actionId: action.actionId,
  version: "1",
  instanceScope: "object",
  defaults: {
    trigger: { kind: "interval", every: 15, unit: "minutes" },
    params: { safeText: "first default", privateText: "private-body" },
  },
  fixed: {},
  overridable: ["trigger.every", "params.safeText"],
  operations: ["update", "pause", "resume", "restoreDefaults", "runNow"],
};
const request = (plan: PlanRef, intentId = randomUUID()) => ({
  planId: plan.planId,
  expectedRevision: plan.revision,
  intentId,
});
const draft = {
  actionId: action.actionId,
  target: first,
  trigger: { kind: "interval", every: 5, unit: "minutes" },
  params: { privateText: "user-sensitive" },
  intent: "enabled",
} as const;
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function temporaryVault() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-plan-store-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

async function setup(root: string, readOnly = false, options: PlanServiceOptions = {}) {
  const vault = await Vault.open(root, readOnly ? { readOnly } : { create: true });
  if (vault.stateDir !== path.join(root, ".huhu"))
    cleanups.push(() => rmSync(path.dirname(vault.stateDir), { recursive: true, force: true }));
  const capabilities = new CapabilityRegistry();
  capabilities.declareDescriptors("automations", Object.values(planManagementDescriptors));
  const events = new EventBus(() => vault.id);
  const services = { vaultId: vault.id, files: vault.files, stateDir: vault.stateDir } as VaultServices;
  const ctx = createHuhuContext({ registry: capabilities, events, vault: services, call: async () => null });
  const manager = new PluginManager(ctx.root, ctx.facade, events);
  const dispatcher = new Dispatcher({
    registry: capabilities,
    readOnly,
    audit: new GatewayAudit(),
    idempotency: new IdempotencyStore(),
    isPluginEnabled: (plugin) => manager.isEnabled(plugin),
    toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
    grantedPermissions: () => [],
    pluginOrigin: () => "builtin",
  });
  let plans!: PlanService;
  let host!: AutomationPlanHost;
  let other!: AutomationPlanHost;
  let builtin = baseline;
  let definition = action;
  let now = instant;
  let sourceReason: PluginReasonCode | undefined;
  const pluginChanges = { fixture: [] as string[], other: [] as string[] };
  const callbacks = {
    preflight: vi.fn(async () => ({ kind: "ready", safeSummary: "verified" }) as const),
    execute: vi.fn(
      async () => ({ state: "accepted", operationRef: "unused", domainRef: null, safeSummary: "unused" }) as const,
    ),
    verifyObject: vi.fn<VerifyPlanObject>((_, object) =>
      object.id === first.id || object.id === second.id ? "allowed" : "not-owned",
    ),
  };
  manager.register({
    manifest: manifest("automations"),
    apply(context, api) {
      plans = applyPlanManagement(context, api, {
        now: () => new Date(now),
        timeZone: () => "UTC",
        sourceReason: () => sourceReason,
        ...options,
      });
    },
  });
  manager.register({
    manifest: manifest("fixture"),
    apply(_, api) {
      api.events.subscribe((event) => {
        if (event.type === "entity.changed" && "planId" in event.payload && event.payload.planId)
          pluginChanges.fixture.push(event.payload.planId);
      });
      api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (registration) => {
        registration.registerAction(definition, callbacks);
        registration.registerBuiltin(builtin);
        host = registration;
      });
    },
  });
  manager.register({
    manifest: manifest("other"),
    apply(_, api) {
      api.events.subscribe((event) => {
        if (event.type === "entity.changed" && "planId" in event.payload && event.payload.planId)
          pluginChanges.other.push(event.payload.planId);
      });
      api.useService<AutomationPlanHost>(AUTOMATIONS_HOST_SERVICE, (registration) => {
        other = registration;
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
  await manager.enable("fixture");
  await manager.enable("other");
  expect(await manager.enable("automations"), manager.error("automations")).toBe("active");
  await vi.waitFor(() => {
    expect(host).toBeDefined();
    expect(other).toBeDefined();
  });

  const invoke = (operation: string, input: unknown, caller: Caller = "desktop", subject: string = caller) =>
    dispatcher.call(
      caller,
      { capability: `automations.plans.${operation}`, input, requestId: randomUUID(), idempotencyKey: randomUUID() },
      undefined,
      subject,
    );
  const call = async (...args: Parameters<typeof invoke>) => {
    const result = await invoke(...args);
    if (!result.ok) throw Object.assign(new Error(result.error.message), result.error);
    return result.data;
  };
  return {
    plans,
    manager,
    vault,
    callbacks,
    events,
    pluginChanges,
    invoke,
    close,
    call,
    get host() {
      return host;
    },
    other,
    source(reason: PluginReasonCode | undefined) {
      sourceReason = reason;
    },
    time(at: string) {
      now = at;
    },
    async upgrade(next: BuiltinPlanDefinition, nextAction = action) {
      const old = host;
      await manager.disable("fixture");
      builtin = next;
      definition = nextAction;
      await manager.enable("fixture");
      await vi.waitFor(() => expect(host).not.toBe(old));
    },
    mutate: async (...args: Parameters<typeof call>) => PlanMutationResultSchema.parse(await call(...args)),
    read: async (planId: string) => PlanDetailSchema.parse(await call("read", { planId })),
    list: async (filter: Record<string, unknown> = {}) =>
      PlanListPageSchema.parse(await call("list", { limit: 20, ...filter })),
  };
}

function completed(result: ReturnType<typeof PlanMutationResultSchema.parse>) {
  if (result.outcome !== "completed") throw new Error(JSON.stringify(result));
  return result.plan;
}

function addOccurrence(plans: PlanService, ref: PlanRef, phase: Occurrence["phase"], state: Occurrence["state"]) {
  return plans.database.write((db) => {
    const record = getPlan(db, ref.planId)!;
    const claimed = insertOccurrence(
      db,
      record.plan,
      baseline.defaults,
      null,
      record.plan.createdBy,
      { trigger: "scheduled", slotKey: randomUUID(), scheduledFor: instant },
      "UTC",
      Date.parse(instant),
    )!;
    const occurrence: Occurrence = { ...claimed, actualAt: instant, phase, state };
    updateOccurrence(db, claimed, occurrence);
    const effect: Effect | undefined =
      state === "completed"
        ? {
            effectId: randomUUID(),
            occurrenceId: occurrence.occurrenceId,
            operationRef: "fixture-domain",
            state: "completed",
            domainRef: first,
            safeSummary: "fixture delivered",
          }
        : undefined;
    if (effect)
      db.prepare("INSERT INTO effects (effect_id, occurrence_id, operation_ref, payload) VALUES (?, ?, ?, ?)").run(
        effect.effectId,
        occurrence.occurrenceId,
        effect.operationRef,
        JSON.stringify(effect),
      );
    return { occurrence, effects: effect ? [effect] : [] };
  });
}

async function setupScopedPlans() {
  const env = await setup(temporaryVault());
  const id = baseline.definitionId;
  const [one, repeat, two] = await Promise.all([
    env.host.ensureBuiltin(id, first),
    env.host.ensureBuiltin(id, first),
    env.host.ensureBuiltin(id, second),
  ]);
  const override = completed(
    await env.mutate("update", { ...request(one), patch: { "trigger.every": 40, "params.safeText": "overridden" } }),
  );
  const paused = completed(await env.mutate("pause", request(override)));
  const user = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  return { env, id, one, repeat, two, paused, user };
}

describe("scoped builtin plans", () => {
  let fixture: Awaited<ReturnType<typeof setupScopedPlans>>;
  beforeEach(async () => {
    fixture = await setupScopedPlans();
  });

  test("scoped ensures share one revision per object and a disabled source blocks all its plans", async () => {
    const { env, id, one, repeat, two, paused } = fixture;
    expect(repeat).toEqual(one);
    expect(two.planId).not.toBe(one.planId);
    await expect(env.other.ensureBuiltin(id, first)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    expect(() => env.other.retireBuiltin(id, first)).toThrow(expect.objectContaining({ code: "PERMISSION_DENIED" }));

    env.source("dependency-disabled");
    const previousHost = env.host;
    await env.manager.disable("fixture");
    const offline = await env.read(one.planId);
    expect(offline).toMatchObject({
      revision: paused.revision,
      availability: { state: "blocked", reason: "plugin-disabled", sourceReason: "dependency-disabled" },
      intent: "paused",
    });
    expect(JSON.stringify(offline)).not.toContain("private-body");
    expect((await env.list({ state: "blocked" })).plans).toHaveLength(3);
    expect(() => previousHost.retireBuiltin(id, first)).toThrow();
  });

  test("upgrades preserve overrides, pause, history and object isolation through retirement", async () => {
    const { env, id, one, paused, user } = fixture;
    const historical = addOccurrence(env.plans, paused, "acknowledged", "completed");
    const limited: ActionDefinition = {
      ...action,
      version: "2",
      fields: action.fields.map((field) => ({ ...field, ...(field.path === "trigger.every" && { max: 30 }) })),
    };
    const next: BuiltinPlanDefinition = {
      ...baseline,
      version: "2",
      defaults: { trigger: { kind: "interval", every: 25, unit: "minutes" }, params: { safeText: "new default" } },
      fixed: { "params.safeText": { value: "new fixed", reason: "Fixed in version 2" } },
      overridable: ["trigger.every"],
    };
    await env.upgrade(next, limited);
    const upgraded = await env.host.ensureBuiltin(id, first);
    expect(upgraded.planId).toBe(one.planId);
    expect(upgraded.revision).not.toBe(paused.revision);
    const invalid = await env.read(one.planId);
    expect(invalid).toMatchObject({
      state: "blocked",
      availability: { reason: "needs-adjustment" },
      intent: "paused",
      nextAt: null,
    });
    expect(invalid.policy.fieldValues["trigger.every"]).toMatchObject({ safeValue: 40, source: "override" });
    expect(invalid.policy.fixedFields).toContainEqual({
      path: "params.safeText",
      reason: "Fixed in version 2",
      safeValue: "overridden",
    });
    const restored = completed(await env.mutate("restoreDefaults", request(upgraded)));
    const restoredView = await env.read(one.planId);
    expect(restoredView).toMatchObject({ state: "paused", intent: "paused", revision: restored.revision });
    expect(restoredView.policy.fieldValues["trigger.every"]).toMatchObject({ safeValue: 25, source: "default" });
    expect(restoredView.policy.fixedFields).toContainEqual({
      path: "params.safeText",
      reason: "Fixed in version 2",
      safeValue: "new fixed",
    });

    const updatedTwo = await env.host.ensureBuiltin(id, second);
    const retired = env.host.retireBuiltin(id, first);
    expect(env.host.retireBuiltin(id, first)).toEqual(retired);
    expect(await env.read(one.planId)).toMatchObject({ state: "retired", nextAt: null });
    expect(await env.call("readOccurrence", { occurrenceId: historical.occurrence.occurrenceId })).toEqual(historical);
    expect(await env.read(user.planId)).toMatchObject({
      state: "blocked",
      availability: { reason: "target-unavailable" },
    });
    expect((await env.list({ state: "scheduled" })).plans.map(({ planId }) => planId)).toEqual([updatedTwo.planId]);
    expect((await env.list({ state: "retired" })).plans.map(({ planId }) => planId)).toEqual([one.planId]);
  });
});

test("Dispatcher validates atomic CAS, exact intent replay, target ownership and indexed cursor filters", async () => {
  const root = temporaryVault();
  const env = await setup(root);
  const intentId = randomUUID();
  const preview = PlanPreviewSchema.parse(await env.call("preview", draft));
  expect(preview.next).toEqual(["2026-12-06T01:05:00.000Z", "2026-12-06T01:10:00.000Z", "2026-12-06T01:15:00.000Z"]);
  expect(env.callbacks.preflight).toHaveBeenCalledTimes(1);
  expect(env.callbacks.execute).not.toHaveBeenCalled();
  expect(existsSync(path.join(root, AUTOMATION_DATABASE_PATH))).toBe(false);
  expect(await env.invoke("createUser", { ...draft, intentId, managementKind: "builtin" })).toMatchObject({
    ok: false,
  });
  const alpha = completed(await env.mutate("createUser", { ...draft, intentId }, "web:alpha", "key-a"));
  const repeat = completed(await env.mutate("createUser", { ...draft, intentId }, "web:beta", "key-a"));
  expect(repeat).toEqual(alpha);
  const beta = completed(await env.mutate("createUser", { ...draft, intentId }, "web:beta", "key-b"));
  expect(beta.planId).not.toEqual(alpha.planId);
  expect(
    await env.mutate("createUser", { ...draft, target: second, intentId }, "web:new-session", "key-a"),
  ).toMatchObject({ error: { kind: "intent-conflict" } });
  const saved = await env.read(alpha.planId);
  expect(JSON.stringify(saved)).not.toContain("user-sensitive");
  expect(
    await env.mutate("update", {
      ...request(alpha),
      patch: { "trigger.every": 9, "source.object": second, "params.reference": { ...first, id: "foreign" } },
    }),
  ).toMatchObject({
    error: {
      kind: "field-validation",
      fields: expect.arrayContaining([
        expect.objectContaining({ path: "source.object", reason: "fixed" }),
        expect.objectContaining({ path: "params.reference", reason: "not-owned" }),
      ]),
    },
  });
  expect(await env.read(alpha.planId)).toEqual(saved);

  const waiting = addOccurrence(env.plans, alpha, "claimed", "waiting");
  const accepted = addOccurrence(env.plans, alpha, "dispatched", "running");
  const manualIntent = randomUUID();
  const principal = JSON.stringify([waiting.occurrence.createdBy[0], "desktop", "desktop"]);
  env.plans.database.write((db) =>
    saveIntent(db, principal, manualIntent, "manual-request-digest", {
      outcome: "admitted",
      occurrence: waiting.occurrence,
    }),
  );
  expect(await env.mutate("update", { ...request(alpha, manualIntent), patch: { "trigger.every": 8 } })).toMatchObject({
    error: { kind: "intent-conflict" },
  });
  const a = { ...request(alpha), patch: { "trigger.every": 8 } };
  const b = { ...request(alpha), patch: { "trigger.every": 9 } };
  const [one, two] = await Promise.all([env.mutate("update", a), env.mutate("update", b)]);
  const applied = one.outcome === "completed" ? one : two;
  const conflict = one === applied ? two : one;
  const appliedRequest = one === applied ? a : b;
  const changed = completed(applied);
  expect(conflict).toMatchObject({ error: { kind: "revision-conflict", currentRevision: changed.revision } });
  expect(await env.mutate("update", appliedRequest)).toEqual(applied);
  expect(
    await env.mutate("update", { ...appliedRequest, patch: b.patch === appliedRequest.patch ? a.patch : b.patch }),
  ).toMatchObject({ error: { kind: "intent-conflict" } });
  expect(await env.call("readOccurrence", { occurrenceId: waiting.occurrence.occurrenceId })).toMatchObject({
    occurrence: { state: "cancelled" },
  });
  expect(await env.call("readOccurrence", { occurrenceId: accepted.occurrence.occurrenceId })).toEqual(accepted);
  expect(await env.invoke("delete", request(changed), "plugin:other")).toMatchObject({
    ok: false,
    error: { code: "PERMISSION_DENIED" },
  });
  expect(
    await env.plans.mutate(
      { caller: "plugin:other", signal: new AbortController().signal },
      "delete",
      request(changed),
    ),
  ).toMatchObject({ error: { kind: "not-found" } });
  const paused = completed(await env.mutate("pause", request(changed)));
  env.time("2026-12-06T03:00:00.000Z");
  expect(completed(await env.mutate("resume", request(paused))).nextAt).toBe(
    `2026-12-06T03:${String(appliedRequest.patch["trigger.every"] - (180 % appliedRequest.patch["trigger.every"])).padStart(2, "0")}:00.000Z`,
  );

  const filter = {
    limit: 1,
    sourcePlugin: "fixture",
    sourceObject: first,
    query: "FIRST",
    managementKind: "user",
    state: "scheduled",
  };
  const page = await env.list(filter);
  expect(page.plans).toHaveLength(1);
  expect(page.nextCursor).toBeTruthy();
  const tail = await env.list({ ...filter, cursor: page.nextCursor });
  expect(tail.plans).toHaveLength(1);
  expect(tail.plans[0]?.planId).not.toBe(page.plans[0]?.planId);
  expect(tail.nextCursor).toBeNull();
  await expect(env.list({ ...filter, state: "paused", cursor: page.nextCursor })).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  await env.close();
  const reopened = await setup(root);
  expect(await reopened.mutate("update", appliedRequest)).toEqual(applied);
});

test("source confirmations require the original action, expected object and an explicitly approved field", async () => {
  const env = await setup(temporaryVault());
  const plan = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  const caller = { caller: "desktop" as const, signal: new AbortController().signal };
  const update = { ...request(plan), patch: { "trigger.every": 9 } };
  await expect(env.other.updateUser(update, caller, { expectedTarget: first })).rejects.toMatchObject({
    code: "PERMISSION_DENIED",
  });
  await expect(env.host.updateUser(update, caller, { expectedTarget: second })).rejects.toMatchObject({
    code: "PERMISSION_DENIED",
  });
  await expect(
    env.host.updateUser(update, caller, { expectedTarget: first, confirmedFields: ["trigger.every"] }),
  ).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  expect(await env.invoke("update", { ...update, confirmedFields: ["trigger.every"] })).toMatchObject({ ok: false });
  expect((await env.read(plan.planId)).revision).toBe(plan.revision);
});

test("an aborted asynchronous object check and a foreign owner never commit a plan", async () => {
  const env = await setup(temporaryVault());
  let release!: () => void;
  let begin!: () => void;
  const started = new Promise<void>((resolve) => {
    begin = resolve;
  });
  env.callbacks.verifyObject.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = () => resolve("allowed");
        begin();
      }),
  );
  const command = env.invoke("createUser", { ...draft, intentId: randomUUID() });
  await Promise.race([
    started,
    command.then(() => {
      throw new Error("Object check was never entered");
    }),
  ]);
  await env.manager.disable("fixture");
  release();
  expect(await command).toMatchObject({ ok: false });
  expect((await env.list()).plans).toEqual([]);
  expect(existsSync(path.join(env.vault.root, AUTOMATION_DATABASE_PATH))).toBe(false);

  const foreign = await setup(temporaryVault(), false, {
    userOwner: () => ({ scope: "device", vaultId: "another-vault", machineId: "another-device" }),
  });
  expect(await foreign.mutate("createUser", { ...draft, intentId: randomUUID() })).toMatchObject({
    error: { kind: "unavailable" },
  });
  expect(existsSync(path.join(foreign.vault.root, AUTOMATION_DATABASE_PATH))).toBe(false);
});

test("a chmod read-only Vault reads the original DELETE database and leaves main file, directory and scratch untouched", async () => {
  const root = temporaryVault();
  const env = await setup(root);
  const plan = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  const history = addOccurrence(env.plans, plan, "acknowledged", "completed");
  const file = path.join(root, AUTOMATION_DATABASE_PATH);
  const directory = path.dirname(file);
  const metadata = path.dirname(directory);
  await env.close();
  expect(readdirSync(directory)).toEqual(["automations.sqlite"]);
  const bytes = readFileSync(file);
  for (const entry of [metadata, directory]) chmodSync(entry, 0o555);
  chmodSync(file, 0o444);
  cleanups.push(() => {
    for (const entry of [metadata, directory]) chmodSync(entry, 0o755);
    chmodSync(file, 0o644);
  });

  if (process.platform === "win32") permissions.readOnlyDirectory = metadata;
  const viewer = await setup(root, true).finally(() => {
    permissions.readOnlyDirectory = "";
  });
  expect(viewer.vault.files.readOnly).toBe(true);
  expect(viewer.vault.stateDir).not.toBe(metadata);
  const scratch = readdirSync(viewer.vault.stateDir);
  expect(await viewer.read(plan.planId)).toMatchObject({
    revision: plan.revision,
    availability: { state: "blocked", reason: "read-only" },
  });
  expect(await viewer.call("readOccurrence", { occurrenceId: history.occurrence.occurrenceId })).toEqual(history);
  await expect(viewer.host.ensureBuiltin(baseline.definitionId, first)).rejects.toMatchObject({
    code: "READ_ONLY_VAULT",
  });
  expect(await viewer.mutate("createUser", { ...draft, intentId: randomUUID() })).toMatchObject({
    outcome: "not-accepted",
    error: { kind: "read-only" },
  });
  expect(viewer.callbacks.execute).not.toHaveBeenCalled();
  expect(readdirSync(viewer.vault.stateDir)).toEqual(scratch);
  expect(readdirSync(directory)).toEqual(["automations.sqlite"]);
  expect(readFileSync(file).equals(bytes)).toBe(true);
});

test("readonly diagnostics return an empty list for a missing database and preserve a real hot journal until writable recovery", async () => {
  const empty = await setup(temporaryVault(), true);
  expect(await empty.list()).toEqual({ plans: [], nextCursor: null, permissions: [] });
  expect(existsSync(path.join(empty.vault.root, AUTOMATION_DATABASE_PATH))).toBe(false);

  const root = temporaryVault();
  const writer = await setup(root);
  const plan = completed(await writer.mutate("createUser", { ...draft, intentId: randomUUID() }));
  const searchText = (db: DatabaseSync) =>
    db.prepare("SELECT search_text FROM plans WHERE plan_id = ?").get(plan.planId)?.["search_text"];
  const original = writer.plans.database.read(searchText);
  expect(original).toBeTypeOf("string");
  await writer.close();
  const file = path.join(root, AUTOMATION_DATABASE_PATH);
  const directory = path.dirname(file);
  const crashedWriter = spawnSync(
    process.execPath,
    [
      "-e",
      `
    const { DatabaseSync } = require('node:sqlite');
    const database = new DatabaseSync(process.argv[1]);
    database.exec("PRAGMA cache_size=1; BEGIN IMMEDIATE; UPDATE plans SET search_text = hex(randomblob(132000))");
    const { writeSync } = require('node:fs');
    process.on("exit", () => writeSync(1, "exited"));
    if (database.isTransaction) writeSync(1, "in transaction");
    process.kill(process.pid, "SIGKILL");
  `,
      file,
    ],
    { encoding: "utf8" },
  );
  expect(crashedWriter.error).toBeUndefined();
  expect(crashedWriter.stdout, crashedWriter.stderr).toBe("in transaction");
  // A self-kill uses TerminateProcess(..., 1) on Windows. The parent receives no POSIX signal.
  if (process.platform === "win32") {
    expect(crashedWriter.signal, crashedWriter.stderr).toBeNull();
    expect(crashedWriter.status, crashedWriter.stderr).toBe(1);
  } else {
    expect(crashedWriter.signal, crashedWriter.stderr).toBe("SIGKILL");
  }
  expect(readdirSync(directory).sort()).toEqual(["automations.sqlite", "automations.sqlite-journal"]);
  const mainBefore = readFileSync(file);
  const journalBefore = readFileSync(file + "-journal");
  const hot = await setup(root, true);
  expect(await hot.invoke("list", { limit: 10 })).toMatchObject({
    ok: false,
    error: { details: { reason: "hot-journal" } },
  });
  await hot.close();
  expect(readdirSync(directory).sort()).toEqual(["automations.sqlite", "automations.sqlite-journal"]);
  expect(readFileSync(file).equals(mainBefore)).toBe(true);
  expect(readFileSync(file + "-journal").equals(journalBefore)).toBe(true);

  const recovery = await setup(root);
  expect(await recovery.read(plan.planId)).toMatchObject({ revision: plan.revision });
  expect(recovery.plans.database.read(searchText)).toBe(original);
  await recovery.close();
  expect(readdirSync(directory)).toEqual(["automations.sqlite"]);
});

test("readonly diagnostics preserve WAL format, unreadable and corrupt files", async () => {
  const root = temporaryVault();
  const writer = await setup(root);
  completed(await writer.mutate("createUser", { ...draft, intentId: randomUUID() }));
  await writer.close();
  const file = path.join(root, AUTOMATION_DATABASE_PATH);
  const directory = path.dirname(file);
  const wal = new DatabaseSync(file);
  expect(wal.prepare("PRAGMA journal_mode=WAL").get()).toMatchObject({ journal_mode: "wal" });
  wal.close();
  const walBefore = readFileSync(file);
  const walListing = readdirSync(directory);
  const unsupported = await setup(root, true);
  expect(await unsupported.invoke("list", { limit: 10 })).toMatchObject({
    ok: false,
    error: { details: { reason: "wal-format" } },
  });
  await unsupported.close();
  expect(readdirSync(directory)).toEqual(walListing);
  expect(readFileSync(file).equals(walBefore)).toBe(true);

  const damaged = Buffer.from("damaged database image");
  writeFileSync(file, damaged);
  const corrupt = await setup(root, true);
  expect(await corrupt.invoke("list", { limit: 10 })).toMatchObject({
    ok: false,
    error: { details: { reason: "corrupt" } },
  });
  expect(readFileSync(file)).toEqual(damaged);
  // Windows chmod cannot revoke reads. Deny only file data reads on this temporary database.
  if (process.platform === "win32") execFileSync("icacls.exe", [file, "/deny", "*S-1-1-0:(RD)"]);
  else chmodSync(file, 0);
  try {
    expect(() => readFileSync(file)).toThrow(
      expect.objectContaining({ code: expect.stringMatching(/^(EACCES|EPERM)$/) }),
    );
    expect(await corrupt.invoke("list", { limit: 10 })).toMatchObject({
      ok: false,
      error: { details: { reason: "unreadable" } },
    });
  } finally {
    if (process.platform === "win32") execFileSync("icacls.exe", [file, "/remove:d", "*S-1-1-0"]);
    else chmodSync(file, 0o600);
  }
  expect(readdirSync(directory)).toEqual(["automations.sqlite"]);
  expect(readFileSync(file)).toEqual(damaged);
});

test("工作台目录反映已启用动作、桌面限定创建与当前来源，工具不能读取", async () => {
  const env = await setup(temporaryVault());
  const desktopOnly = { ...action, actionId: "other.desktop", workbenchUse: "desktop" as const };
  env.other.registerAction(desktopOnly, env.callbacks);
  const directory = async (caller: Caller) =>
    ActionDirectorySchema.parse(await env.call("actions", {}, caller)).actions;
  expect(await directory("desktop")).toContainEqual(
    expect.objectContaining({ actionId: desktopOnly.actionId, userCreationAllowed: true }),
  );
  expect(await directory("web:local")).toContainEqual(
    expect.objectContaining({ actionId: desktopOnly.actionId, userCreationAllowed: false }),
  );
  expect((await directory("web:local")).find((item) => item.actionId === action.actionId)?.userCreationAllowed).toBe(
    true,
  );
  expect(planManagementDescriptors.actions.exposable).toBe(false);
  for (const caller of ["cli", "mcp", "http"] as const)
    expect((await env.invoke("actions", {}, caller)).ok).toBe(false);
  await env.manager.disable("other");
  expect((await directory("desktop")).map((item) => item.actionId)).toEqual([action.actionId]);
  env.source("plugin-disabled");
  expect(await directory("desktop")).toEqual([]);
});

test("commits notify both workbench sessions once per projection, while replay, rollback and idle writes stay silent", async () => {
  const env = await setup(temporaryVault());
  const sessions = (["desktop", "web:subscriber"] as const).map((caller) => {
    const updates: Array<{ payload: unknown; projection: Promise<unknown> }> = [];
    const off = env.events.subscribe((event) => {
      if (event.type !== "entity.changed" || !("kind" in event.payload)) return;
      const payload = event.payload;
      if (payload.kind === "automation-plan")
        updates.push({ payload, projection: env.call("read", { planId: payload.id }, caller) });
      if (payload.kind === "automation-occurrence")
        updates.push({ payload, projection: env.call("readOccurrence", { occurrenceId: payload.id }, caller) });
    });
    cleanups.push(off);
    return updates;
  });
  const command = { ...draft, intentId: randomUUID() };
  const saved = completed(await env.mutate("createUser", command));
  await env.mutate("createUser", command);
  const original = addOccurrence(env.plans, saved, "acknowledged", "completed");
  expect(() =>
    env.plans.database.write((db) => {
      db.prepare("UPDATE plans SET suspended = 1 WHERE plan_id = ?").run(saved.planId);
      throw new Error("rollback");
    }),
  ).toThrow();
  env.plans.database.write((db) =>
    db.prepare("UPDATE plans SET suspended = suspended WHERE plan_id = ?").run(saved.planId),
  );
  expect(env.pluginChanges).toEqual({ fixture: [saved.planId, saved.planId], other: [] });
  for (const updates of sessions) {
    expect(updates.map(({ payload }) => payload)).toEqual([
      { kind: "automation-plan", planId: saved.planId, id: saved.planId, sourcePlugin: "fixture", op: "updated" },
      {
        kind: "automation-occurrence",
        planId: saved.planId,
        id: original.occurrence.occurrenceId,
        sourcePlugin: "fixture",
        op: "updated",
      },
    ]);
    await expect(updates[0]!.projection).resolves.toMatchObject({ revision: saved.revision });
    await expect(updates[1]!.projection).resolves.toEqual(original);
  }
});

test("AW4 home aggregates visible plans and projects just the earliest ready row and its latest receipt", async () => {
  let paused = false;
  const env = await setup(temporaryVault(), false, { scheduleState: () => ({ paused, changedAt: null }) });
  const summary = async () => AutomationHomeSummarySchema.parse(await env.call("summary", {}, "web:reader"));
  expect(await summary()).toEqual({ enabled: 0, blocked: 0, next: null });
  let reachable = true;
  const other = { ...action, actionId: "other.dynamic" };
  env.other.registerAction(other, {
    ...env.callbacks,
    availability: () => (reachable ? { state: "ready" } : { state: "blocked", reason: "connection-unavailable" }),
  });
  const firstDue = completed(
    await env.mutate("createUser", {
      ...draft,
      actionId: other.actionId,
      trigger: { ...draft.trigger, every: 1 },
      intentId: randomUUID(),
    }),
  );
  const later = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  const retired = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  completed(await env.mutate("delete", request(retired)));
  env.plans.database.write((db) => {
    const row = getPlan(db, later.planId)!;
    for (let i = 0; i < 998; i++) insertPlan(db, { ...row, plan: { ...row.plan, planId: "fixture-copy-" + i } });
  });
  addOccurrence(env.plans, firstDue, "acknowledged", "completed");
  const expected = (await env.list({ actionId: other.actionId })).plans[0];
  // 同一查询可命中预编译缓存。检查实际向连接请求的 SQL，另验底层语句身份。
  const connection = env.plans.database.read((db) => db)!;
  expect(connection.prepare("SELECT 1")).toBe(connection.prepare("SELECT 1"));
  const prepare = vi.spyOn(connection, "prepare");
  try {
    expect(await summary()).toEqual({ enabled: 1000, blocked: 0, next: expected });
    expect(prepare.mock.calls.map(([sql]) => sql).filter((sql) => /FROM occurrences/i.test(sql))).toEqual([
      expect.stringMatching(/LIMIT 1/),
    ]);
  } finally {
    prepare.mockRestore();
  }
  const delegated = env.plans.summary({
    caller: "desktop",
    subject: "desktop",
    signal: new AbortController().signal,
    delegatedBy: {
      caller: "desktop",
      subject: "desktop",
      command: "fixture",
      pluginId: "other",
      vaultInstance: env.plans.executionScope().instance,
    },
  });
  expect(delegated).toEqual({ enabled: 1, blocked: 0, next: expected });
  reachable = false;
  expect(await summary()).toMatchObject({
    enabled: 1000,
    blocked: 1,
    next: { actionId: action.actionId, revision: later.revision },
  });
  paused = true;
  expect(await summary()).toEqual({ enabled: 1000, blocked: 1, next: null });
  expect(await env.invoke("summary", {}, "http")).toMatchObject({ ok: false });
  await env.manager.disable("fixture");
  expect(await summary()).toEqual({ enabled: 1000, blocked: 1000, next: null });
});

test("home excludes other Vaults, counts foreign devices and disconnected owners as blocked, and respects read-only state", async () => {
  const root = temporaryVault();
  const env = await setup(root, false, { activeConnections: () => ["connected"] });
  const saved = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  const { machine } = env.plans.executionScope();
  env.plans.database.write((db) => {
    const row = getPlan(db, saved.planId)!;
    const vaultId = env.vault.id;
    for (const [id, owner] of [
      ["foreign-device", { scope: "device", vaultId, machineId: machine + "-other" }],
      ["disconnected", { scope: "connection", vaultId, machineId: machine, connectionId: "offline" }],
      ["connected", { scope: "connection", vaultId, machineId: machine, connectionId: "connected" }],
      ["other-vault", { scope: "vault", vaultId: "foreign-vault" }],
    ] as const)
      insertPlan(db, { ...row, plan: { ...row.plan, planId: id, owner } });
  });
  expect(await env.call("summary", {})).toMatchObject({ enabled: 4, blocked: 2, next: { state: "scheduled" } });
  await env.close();
  const viewer = await setup(root, true);
  expect(await viewer.call("summary", {})).toEqual({ enabled: 4, blocked: 4, next: null });
});

test("AW6 Web can pause the same user revision while its source is explicitly disabled", async () => {
  const env = await setup(temporaryVault());
  const saved = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  const builtin = await env.host.ensureBuiltin(baseline.definitionId, first);
  const command = request(saved);
  await env.manager.disable("fixture");
  expect((await env.read(saved.planId)).policy.allowedOperations).not.toContain("pause");
  env.source("plugin-disabled");
  expect((await env.read(saved.planId)).policy.allowedOperations).toContain("pause");
  expect((await env.read(builtin.planId)).policy.allowedOperations).not.toContain("pause");
  for (const operation of ["resume", "runNow"])
    expect(await env.mutate(operation, request(saved), "web:reader")).toMatchObject({ outcome: "not-accepted" });
  expect(await env.mutate("pause", { ...command, expectedRevision: "stale" }, "web:reader")).toMatchObject({
    error: { kind: "revision-conflict" },
  });
  const result = completed(await env.mutate("pause", command, "web:reader"));
  expect(result).toMatchObject({ planId: saved.planId, intent: "paused", nextAt: null });
  expect(result.revision).not.toBe(saved.revision);
  expect(completed(await env.mutate("pause", command, "web:reader"))).toEqual(result);
  expect(await env.mutate("pause", { ...command, expectedRevision: result.revision }, "web:reader")).toMatchObject({
    error: { kind: "intent-conflict" },
  });
  env.source(undefined);
  await env.manager.enable("fixture");
  await vi.waitFor(async () =>
    expect(await env.read(saved.planId)).toMatchObject({
      revision: result.revision,
      state: "paused",
      intent: "paused",
      nextAt: null,
    }),
  );
});

test("单页计划操作按当前主体与实际修订同步返回，不另读取或扩大操作权", async () => {
  const env = await setup(temporaryVault());
  const normal = completed(await env.mutate("createUser", { ...draft, intentId: randomUUID() }));
  const desktopOnly = { ...action, actionId: "other.desktop-page", workbenchUse: "desktop" as const };
  env.other.registerAction(desktopOnly, env.callbacks);
  const desktop = completed(
    await env.mutate("createUser", {
      ...draft,
      actionId: desktopOnly.actionId,
      intentId: randomUUID(),
    }),
  );
  const list = async (caller: Caller, filter: Record<string, unknown> = {}) =>
    PlanListPageSchema.parse(
      caller === "plugin:fixture"
        ? env.plans.list({ caller, signal: new AbortController().signal }, { limit: 20, ...filter })
        : await env.call("list", { limit: 20, ...filter }, caller),
    );
  const read = async (planId: string, caller: Caller) =>
    PlanDetailSchema.parse(
      caller === "plugin:fixture"
        ? env.plans.read({ caller, signal: new AbortController().signal }, planId)
        : await env.call("read", { planId }, caller),
    );
  for (const who of ["desktop", "web:local", "plugin:fixture"] as const) {
    const page = await list(who, { includeSources: true });
    expect(page).toMatchObject({ sources: who === "plugin:fixture" ? ["fixture"] : ["fixture", "other"] });
    const expected = [];
    for (const row of page.plans) {
      const detail = await read(row.planId, who);
      expected.push({ planId: row.planId, revision: row.revision, allowedOperations: detail.policy.allowedOperations });
    }
    expect(page).toMatchObject({ permissions: expected });
    if (who === "web:local") {
      expect(page).toMatchObject({
        permissions: expect.arrayContaining([
          { planId: desktop.planId, revision: desktop.revision, allowedOperations: [] },
        ]),
      });
    }
    if (who === "plugin:fixture") expect(page.plans.map(({ planId }) => planId)).toEqual([normal.planId]);
  }
  const firstPage = await list("desktop", { limit: 1, includeSources: true });
  expect(firstPage.plans).toHaveLength(1);
  expect(firstPage.nextCursor).not.toBeNull();
  const secondPage = await list("desktop", { limit: 1, includeSources: true, cursor: firstPage.nextCursor });
  expect(secondPage.plans).toHaveLength(1);
  expect(await list("desktop", { query: "no-such-plan", includeSources: true })).toMatchObject({
    plans: [],
    sources: ["fixture", "other"],
  });
  for (const page of [firstPage, secondPage]) {
    expect(page).toMatchObject({ sources: ["fixture", "other"] });
    expect(page).toMatchObject({
      permissions: [
        { planId: page.plans[0]!.planId, revision: page.plans[0]!.revision, allowedOperations: expect.any(Array) },
      ],
    });
  }
  const paused = completed(await env.mutate("pause", request(normal)));
  const current = await list("desktop", { actionId: action.actionId });
  expect(current).toMatchObject({
    permissions: [
      {
        planId: paused.planId,
        revision: paused.revision,
        allowedOperations: (await read(paused.planId, "desktop")).policy.allowedOperations,
      },
    ],
  });
});

test("历史页仅聚合本页获权计划的当前名，保留发生时原名，旧无快照记录不可补造", async () => {
  const env = await setup(temporaryVault());
  const original = await env.host.ensureBuiltin(baseline.definitionId, first);
  const oldTitle = (await env.read(original.planId)).title;
  const old = addOccurrence(env.plans, original, "acknowledged", "completed").occurrence;
  const oldWithoutSnapshot = addOccurrence(env.plans, original, "acknowledged", "completed").occurrence;
  // A legitimate pre-upgrade history row has no display-title snapshot. Only
  // this synthetic journal row is stripped to its original persisted shape.
  env.plans.database.write((db) =>
    db
      .prepare("UPDATE occurrences SET payload=json_remove(payload, ?) WHERE occurrence_id=?")
      .run("$.planTitle", oldWithoutSnapshot.occurrenceId),
  );
  const currentTitle = "当前已登记的新计划名称";
  await env.upgrade({ ...baseline, version: "2" }, { ...action, version: "2", title: currentTitle });
  const upgraded = await env.host.ensureBuiltin(baseline.definitionId, first);
  expect(upgraded.planId).toBe(original.planId);
  expect((await env.read(upgraded.planId)).title).toBe(currentTitle);
  const now = addOccurrence(env.plans, upgraded, "acknowledged", "completed").occurrence;
  const otherAction = { ...action, actionId: "other.private-page" };
  env.other.registerAction(otherAction, env.callbacks);
  const other = completed(
    await env.mutate("createUser", { ...draft, actionId: otherAction.actionId, intentId: randomUUID() }),
  );
  addOccurrence(env.plans, other, "acknowledged", "completed");

  const history = async (caller: Caller, input: Record<string, unknown> = {}) =>
    PlanHistoryPageSchema.parse(
      caller === "plugin:fixture"
        ? env.plans.history({ caller, signal: new AbortController().signal }, { limit: 20, ...input })
        : await env.call("history", { limit: 20, ...input }, caller),
    );
  const connection = env.plans.database.read((db) => db)!;
  const prepare = vi.spyOn(connection, "prepare");
  let planReads: string[] = [];
  const page = await history("plugin:fixture").finally(() => {
    planReads = prepare.mock.calls
      .map(([sql]) => sql)
      .filter((sql) => /SELECT .* FROM plans WHERE plan_id = \?/i.test(sql));
    prepare.mockRestore();
  });
  expect(page.occurrences).toHaveLength(3);
  expect(page).toMatchObject({
    planTitles: [{ planId: original.planId, title: currentTitle, knowledgeConsolidation: false }],
  });
  expect(planReads).toHaveLength(1);
  expect(page.occurrences.find(({ occurrenceId }) => occurrenceId === old.occurrenceId)).toMatchObject({
    planTitle: oldTitle,
  });
  expect(page.occurrences.find(({ occurrenceId }) => occurrenceId === now.occurrenceId)).toMatchObject({
    planTitle: currentTitle,
  });
  expect(
    page.occurrences.find(({ occurrenceId }) => occurrenceId === oldWithoutSnapshot.occurrenceId),
  ).not.toHaveProperty("planTitle");
  expect(page.occurrences.every(({ plan }) => plan.planId === original.planId)).toBe(true);
  const all = await history("desktop");
  expect(all.occurrences).toHaveLength(4);
  expect(all).toMatchObject({
    planTitles: expect.arrayContaining([
      { planId: original.planId, title: currentTitle, knowledgeConsolidation: false },
      { planId: other.planId, title: other.title, knowledgeConsolidation: false },
    ]),
  });
  expect((all as unknown as { planTitles: unknown[] }).planTitles).toHaveLength(2);
  await expect(history("plugin:fixture", { planId: other.planId })).resolves.toMatchObject({
    occurrences: [],
    planTitles: [],
  });
  expect(PlanHistoryPageSchema.parse(await env.call("history", { limit: 1 }))).toMatchObject({
    occurrences: [expect.objectContaining({ occurrenceId: expect.any(String) })],
    planTitles: [expect.objectContaining({ planId: expect.any(String) })],
  });
});
