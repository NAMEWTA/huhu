import { createHash, randomUUID } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { OccurrenceDetailSchema, PlanHistoryPageSchema, PlanMutationResultSchema } from "@huhu/contracts";
import { OperationReceipts, canonicalJson } from "@huhu/kernel";
import { directoryInstance } from "@huhu/vault";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { updateOccurrence } from "../../../plugins/automations/src/engine/plan-journal.js";
import type { PlanScheduler } from "../../../plugins/automations/src/engine/plan-scheduler.js";
import { readFixtureReceipt } from "../../../tests/fixtures/automation-action/receipts.js";
import { boot, type RunningEngine } from "../src/boot.js";
import { seedPluginPreferences } from "./fixtures/plugin-preferences.js";

const fixturePath = path.resolve(import.meta.dirname, "../../../tests/fixtures/automation-action/extension");
const pluginId = "automation-fixture";
const actionId = `${pluginId}.record`;
const command = `extensions.${pluginId}.execute`;
const at = Date.parse("2030-02-01T01:00:00.000Z");
const fixture = { now: at, runtime: undefined as PlanScheduler | undefined };
const roots: string[] = [];
const engines = new Set<RunningEngine>();

vi.mock("../../../plugins/automations/src/engine/index.js", async (original) => {
  const automations = await original<typeof import("../../../plugins/automations/src/engine/index.js")>();
  return {
    ...automations,
    apply: ((ctx, api, options) => {
      const applied = automations.apply(ctx, api, { ...options, schedule: false, now: () => new Date(fixture.now) });
      fixture.runtime = applied.runtime;
      return applied;
    }) satisfies typeof automations.apply,
  };
});

beforeEach(() => {
  fixture.now = at;
  fixture.runtime = undefined;
});
afterEach(async () => {
  for (const engine of engines) await engine.shutdown();
  engines.clear();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

async function open(root?: string) {
  const create = root === undefined;
  if (!root) {
    root = mkdtempSync(path.join(tmpdir(), "huhu-external-plan-"));
    roots.push(root);
    seedPluginPreferences(root, { tasks: true, notes: true, automations: true });
  }
  const engine = await boot({ vaultPath: root, create });
  engines.add(engine);
  return engine;
}
async function close(engine: RunningEngine) {
  await engine.shutdown();
  engines.delete(engine);
}

async function call(engine: RunningEngine, capability: string, input: object) {
  const result = await engine.dispatcher.call("desktop", {
    capability,
    input,
    requestId: randomUUID(),
    idempotencyKey: randomUUID(),
  });
  if (!result.ok) throw Object.assign(new Error(`${capability} ${result.error.message}`), result.error);
  return result.data;
}

const grants = ["automations.register", "notes.read", "notes.write"];
const draft = (id = "first") => ({
  actionId,
  target: { kind: "fixture-object", id },
  params: {},
  trigger: { kind: "once", at: new Date(at + 60_000).toISOString() },
  intent: "enabled" as const,
});
async function install(engine: RunningEngine, source = fixturePath) {
  expect(await call(engine, "plugins.install", { source, grants, enable: true })).toMatchObject({
    id: pluginId,
    runtimeState: "active",
  });
  await vi.waitFor(() => expect(fixture.runtime?.plans.registry.getAction(actionId)).toBeDefined());
}
async function admit(engine: RunningEngine) {
  const input = draft();
  const created = PlanMutationResultSchema.parse(
    await call(engine, "automations.plans.createUser", { ...input, intentId: randomUUID() }),
  );
  if (created.outcome !== "completed") throw new Error(JSON.stringify(created));
  const { planId, revision } = created.plan;
  const run = PlanMutationResultSchema.parse(
    await call(engine, "automations.plans.runNow", { planId, expectedRevision: revision, intentId: randomUUID() }),
  );
  if (run.outcome !== "admitted") throw new Error(JSON.stringify(run));
  return { occurrence: run.occurrence, input };
}
const tick = () => fixture.runtime!.tick();
const detail = async (engine: RunningEngine, occurrenceId: string) =>
  OccurrenceDetailSchema.parse(await call(engine, "automations.plans.readOccurrence", { occurrenceId }));

test("installed action enters its bound command and read stages deny writes", async () => {
  const engine = await open();
  const source = mkdtempSync(path.join(tmpdir(), "huhu-external-action-probe-"));
  roots.push(source);
  cpSync(fixturePath, source, { recursive: true });
  const main = path.join(source, "main.mjs");
  writeFileSync(
    main,
    readFileSync(main, "utf8").replace(
      'if (probeWrite) await context.call("notes.create", { name: "automation-fixture-preflight-sentinel" });',
      'if (probeWrite || target.id === "second") await context.call("notes.create", { name: "automation-fixture-preflight-sentinel" });',
    ),
  );
  await install(engine, source);
  const before = await call(engine, "automations.plans.preview", draft());
  expect(before).toMatchObject({ safeSummary: "Fixture target is available" });
  await expect(call(engine, "automations.plans.preview", draft("second"))).rejects.toMatchObject({
    code: "PERMISSION_DENIED",
  });
  expect(engine.vault.files.read("automation-fixture-preflight-sentinel.md")).toBeNull();
  const { occurrence } = await admit(engine);
  const unbound = await engine.dispatcher.call(`plugin:${pluginId}`, {
    capability: command,
    input: { ...draft(), operationRef: occurrence.operationRef },
    requestId: randomUUID(),
    idempotencyKey: randomUUID(),
  });
  expect(unbound).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
  await tick();
  expect(readFixtureReceipt(engine.vault.files, occurrence.operationRef)).toMatchObject({
    state: "accepted",
    count: 1,
  });
  expect(await detail(engine, occurrence.occurrenceId)).toMatchObject({
    occurrence: { phase: "acknowledged" },
    effects: [{ operationRef: occurrence.operationRef, domainRef: { kind: "note" } }],
  });
  const root = engine.vault.root;
  await close(engine);
  fixture.now += 6_000;
  const reopened = await open(root);
  await tick();
  expect(readFixtureReceipt(reopened.vault.files, occurrence.operationRef)).toMatchObject({
    state: "accepted",
    count: 1,
  });
  expect((await detail(reopened, occurrence.occurrenceId)).effects).toHaveLength(1);
});

test.each(["accepted", "paused"] as const)("parent %s receipt governs recovery with the same intent", async (phase) => {
  const engine = await open();
  await install(engine);
  const {
    occurrence,
    input: { target, params },
  } = await admit(engine);
  const root = engine.vault.root;
  const instance = JSON.stringify([engine.vault.id, ...directoryInstance(root)!]);
  const revision = fixture.runtime!.plans.registry.getAction(actionId)!.commandRevision;
  const operationRef = occurrence.operationRef;
  const key = createHash("sha256")
    .update(canonicalJson(["automation", operationRef]))
    .digest("hex");
  const owner = JSON.stringify([instance, `plugin:${pluginId}`, `automation:${actionId}`]);
  const filename = path.join(engine.vault.runtimeDir, "invocation-intents.ndjson");
  fixture.runtime!.plans.database.write((db) => {
    expect(
      updateOccurrence(
        db,
        occurrence,
        { ...occurrence, phase: "dispatched", state: "running", actualAt: new Date(fixture.now).toISOString() },
        fixture.now,
      ),
    ).toBe(true);
  });
  await close(engine);
  const ledger = new OperationReceipts(filename);
  const { entry } = ledger.claim(owner, command, key, [revision, { target, params, operationRef }]);
  if (entry.phase !== "accepted") throw new Error("fixture expected a new operation");
  if (phase === "paused")
    ledger.complete(entry, "paused", {
      ok: false,
      error: { code: "PERMISSION_DENIED", message: "fixture pause", retryable: false },
    });
  const reopened = await open(root);
  await tick();
  fixture.now += 6_000;
  await tick();
  const occurrenceDetail = await detail(reopened, occurrence.occurrenceId);
  expect(new OperationReceipts(filename).lookup(owner, { capability: command, intentKey: key })).toMatchObject({
    phase: phase === "accepted" ? "accepted" : "completed",
    operationId: entry.operationId,
  });
  expect(occurrenceDetail.occurrence).toMatchObject({ state: phase === "accepted" ? "unknown" : "running" });
  expect(readFixtureReceipt(reopened.vault.files, operationRef)).toMatchObject({ count: phase === "accepted" ? 0 : 1 });
});

test("revoking the registration grant invalidates the pending action before execution", async () => {
  const engine = await open();
  await install(engine);
  const { occurrence } = await admit(engine);
  await call(engine, "plugins.grants.update", { id: pluginId, grants: grants.slice(1) });
  expect(fixture.runtime?.plans.registry.getAction(actionId)).toBeUndefined();
  await tick();
  expect(readFixtureReceipt(engine.vault.files, occurrence.operationRef)).toMatchObject({ count: 0 });
  const history = PlanHistoryPageSchema.parse(
    await call(engine, "automations.plans.history", { planId: occurrence.plan.planId, limit: 10 }),
  );
  expect(history.occurrences).toMatchObject([{ occurrenceId: occurrence.occurrenceId, state: "cancelled" }]);
  await call(engine, "plugins.grants.update", { id: pluginId, grants });
  await vi.waitFor(() => expect(fixture.runtime?.plans.registry.getAction(actionId)).toBeDefined());
});
