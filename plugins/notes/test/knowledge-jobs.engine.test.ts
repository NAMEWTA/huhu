import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { type CapabilityResult, type KnowledgeCapabilityOutput, type PlanOccurrence, type PlanSummary, type PlanWrite } from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { knowledgeRecordStep } from "../src/engine/knowledge/catalog.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";

const result = <T>(answer: CapabilityResult<T>) => {
  if (!answer.ok) throw new Error(JSON.stringify(answer.error));
  return answer.data;
};
type Run = KnowledgeCapabilityOutput<"knowledge.jobs.run">;
type PlanState = { schedulerAvailable: boolean; plan: PlanSummary | null };
type Job = KnowledgeCapabilityOutput<"knowledge.jobs.read">;

test("knowledge uses one paused Automations plan, admits a durable manual occurrence, aborts on deletion and stays deleted after restart", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-knowledge-jobs-"));
  const vaultPath = path.join(dir.path, "vault");
  const desktopUserData = path.join(dir.path, "desktop");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  const fixture = knowledgeFixture(vaultPath);
  const file = "Docs/Source.md";
  const text = "A synthetic source explicitly approved for this provider";
  fixture.put(file, text);
  const scope = { projectId: "TestFixture" };
  const source = await fixture.catalog.observeFile(file, scope);
  const view = fixture.catalog.writer.snapshot();
  const record = `.huhu/knowledge/records/sources/${source.sourceId}.json`;
  await fixture.catalog.writer.commit({
    expectedCommitSeq: view.commitSeq,
    intentKey: "fixture-source-grant",
    fingerprint: hashKnowledgeBytes("source"),
    writes: [knowledgeRecordStep(record, { ...source, admittedHash: source.contentHash, permissions: { recall: true, model: true, extract: true, wiki: true } }, view.read(record)!.version)],
  });

  let calls = 0;
  let blocked = false;
  let requestClosed = false;
  const model = createServer(async (req, res) => {
    for await (const _chunk of req) {
      // Consume the body before holding the response.
    }
    calls++;
    res.once("close", () => {
      if (!res.writableEnded) requestClosed = true;
    });
    if (!blocked) {
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ candidates: [] }) } }],
          usage: { prompt_tokens: 20, completion_tokens: 4, total_tokens: 24 },
        }),
      );
    }
  });
  model.listen(0, "127.0.0.1");
  await once(model, "listening");
  const address = model.address();
  if (!address || typeof address === "string") throw new Error("fake model did not bind");
  const endpoint = `http://127.0.0.1:${address.port}`;

  let engine: RunningEngine | undefined;
  const start = () => boot({ vaultPath, desktopUserData, moduleCredentialProtection: new TestProtection(desktopUserData), create: true });
  const invoke = <T>(capability: string, input: object = {}, intentKey?: string) =>
    engine!.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
      ...(intentKey && { intentKey }),
    }) as Promise<CapabilityResult<T>>;
  const call = async <T>(capability: string, input?: object, intentKey?: string) => result(await invoke<T>(capability, input, intentKey));
  const getPlan = () => call<PlanState>("knowledge.jobs.plan", { stage: "consolidate" });
  const editPlan = <T extends PlanWrite["change"]>(write: Omit<Extract<PlanWrite, { change: T }>, "intentId">) => {
    const intentId = randomUUID();
    return call<{ outcome: string; plan?: PlanSummary }>("automations.plans.submit", { ...write, intentId }, intentId);
  };
  try {
    engine = await start();
    expect(await call<Run>("knowledge.jobs.run", { stage: "consolidate" })).toMatchObject({ state: "blocked", reason: "model-unconfigured" });
    const plan = (await getPlan()).plan!;
    expect(plan).toMatchObject({ planId: "knowledge-consolidate", intent: "paused" });
    const directory = await call<{ plans: PlanSummary[] }>("automations.plans.list", { plugin: "notes" });
    expect(directory.plans.map(({ planId }) => planId).sort()).toEqual(["knowledge-compile", "knowledge-consolidate", "knowledge-extract", "knowledge-index"]);
    expect(directory.plans.find(({ planId }) => planId === plan.planId)).toMatchObject({ revision: plan.revision });
    const updated = await editPlan<"reschedule">({ change: "reschedule", planId: plan.planId, expectedRevision: plan.revision, trigger: { kind: "interval", every: 30, unit: "minutes" } });
    expect(updated).toMatchObject({ outcome: "completed", plan: { intent: "paused", trigger: { every: 30, unit: "minutes" } } });
    await call("knowledge.model.configure", { enabled: true, expectedRevision: null, endpoint, model: "fixture-model" });

    const input = { stage: "consolidate", sourceIds: [source.sourceId], scope };
    const key = "m07a-manual-occurrence";
    const [first, retry] = await Promise.all([call<Run>("knowledge.jobs.run", input, key), call<Run>("knowledge.jobs.run", input, key)]);
    expect(first).toEqual(retry);
    if (first.state === "blocked") throw new Error(first.reason);
    await expect.poll(() => calls).toBe(1);
    await expect.poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: first.runId })).state).toBe("no-op");
    await expect
      .poll(() => call<PlanOccurrence>("automations.plans.readOccurrence", { occurrenceId: first.occurrenceId }))
      .toMatchObject({
        timing: { trigger: "manual" },
        plan: { planId: plan.planId, revision: updated.plan!.revision },
        state: "completed",
      });
    const history = await call<PlanOccurrence>("automations.plans.readOccurrence", { occurrenceId: first.occurrenceId });
    expect(history.frozenInput).not.toHaveProperty("input");
    expect((await getPlan()).plan).toMatchObject({ intent: "paused", revision: updated.plan!.revision });

    blocked = true;
    const second = await call<Run>("knowledge.jobs.run", input, "m07a-cancel-manual");
    if (second.state === "blocked") throw new Error(second.reason);
    await expect.poll(() => calls).toBe(2);
    await call("knowledge.jobs.cancel", { jobId: second.runId });
    await expect.poll(() => requestClosed).toBe(true);
    await expect.poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: second.runId })).state).toBe("cancelled");

    requestClosed = false;
    const enabled = await editPlan<"set-intent">({ change: "set-intent", planId: plan.planId, expectedRevision: updated.plan!.revision, intent: "enabled" });
    const third = await call<Run>("knowledge.jobs.run", input, "m07a-pause-manual");
    if (third.state === "blocked") throw new Error(third.reason);
    await expect.poll(() => calls).toBe(3);
    const paused = await editPlan<"set-intent">({ change: "set-intent", planId: plan.planId, expectedRevision: enabled.plan!.revision, intent: "paused" });
    expect(paused).toMatchObject({ outcome: "completed", plan: { intent: "paused" } });
    await expect.poll(() => requestClosed).toBe(true);
    await expect.poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: third.runId })).state).toBe("cancelled");

    requestClosed = false;
    const fourth = await call<Run>("knowledge.jobs.run", input, "m07a-switch-vault");
    if (fourth.state === "blocked") throw new Error(fourth.reason);
    await expect.poll(() => calls).toBe(4);
    await engine.shutdown();
    await expect.poll(() => requestClosed).toBe(true);
    const other = path.join(dir.path, "different-vault");
    mkdirSync(other);
    engine = await boot({ vaultPath: other, create: true });
    expect(await invoke("knowledge.jobs.read", { jobId: fourth.runId })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    await engine.shutdown();
    engine = await start();

    requestClosed = false;
    const fifth = await call<Run>("knowledge.jobs.run", input, "m07a-delete-manual");
    if (fifth.state === "blocked") throw new Error(fifth.reason);
    await expect.poll(() => calls).toBe(5);
    expect(await editPlan<"delete">({ change: "delete", planId: plan.planId, expectedRevision: paused.plan!.revision })).toMatchObject({ outcome: "completed", plan: { intent: "deleted" } });
    await expect.poll(() => requestClosed).toBe(true);
    await expect.poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: fifth.runId })).state).toBe("cancelled");
    await engine.shutdown();
    engine = await start();
    expect(await call<Run>("knowledge.jobs.run", { stage: "consolidate" })).toMatchObject({ state: "blocked", reason: "plan-unavailable" });
    expect(await getPlan()).toMatchObject({ plan: null });
    expect(calls).toBe(5);
    await call("plugins.setEnabled", { id: "automations", enabled: false });
    expect(await call<Run>("knowledge.jobs.run", { stage: "extract" })).toMatchObject({ state: "blocked", reason: "scheduler-unavailable" });
    expect(await call("memory.remember", { statement: "本机显式记忆", type: "fact", scope })).toMatchObject({ state: "committed" });
  } finally {
    await engine?.shutdown();
    await new Promise<void>((done) => {
      model.close(() => done());
      model.closeAllConnections();
    });
  }
}, 30_000);

test("opening a Vault recovers a missed dirty wake for the enabled index plan only", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-knowledge-wake-"));
  const seed = knowledgeFixture(directory.path);
  let engine: RunningEngine | undefined;
  const start = () => boot({ vaultPath: directory.path, create: true });
  const call = async <T>(capability: string, input: object = {}, intentKey?: string) =>
    result(
      (await engine!.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
        ...(intentKey && { intentKey }),
      })) as CapabilityResult<T>,
    );
  try {
    engine = await start();
    expect(await call<Run>("knowledge.jobs.run", { stage: "extract" })).toMatchObject({ state: "blocked", reason: "model-unconfigured" });
    const status = await call<PlanState>("knowledge.jobs.plan", { stage: "index" });
    const intentId = randomUUID();
    expect(
      await call(
        "automations.plans.submit",
        {
          change: "set-intent",
          intent: "enabled",
          planId: status.plan!.planId,
          expectedRevision: status.plan!.revision,
          intentId,
        },
        intentId,
      ),
    ).toMatchObject({ outcome: "completed" });
    await engine.shutdown();
    engine = undefined;
    seed.put("Missed.md", "written while scheduler was stopped");
    await seed.catalog.observeFile("Missed.md");
    expect(seed.catalog.writer.snapshot().pendingWork()).toContainEqual(expect.objectContaining({ kind: "index", path: "Missed.md" }));

    engine = await start();
    await expect.poll(async () => (await call<{ jobs: Job[] }>("knowledge.jobs.list", { stage: "index" })).jobs[0]?.state, { timeout: 8_000, interval: 100 }).toBe("committed");
    const extract = await call<{ jobs: Job[] }>("knowledge.jobs.list", { stage: "extract" });
    expect(extract.jobs).toHaveLength(0);
    expect((await call<PlanState>("knowledge.jobs.plan", { stage: "extract" })).plan?.intent).toBe("paused");
  } finally {
    await engine?.shutdown();
  }
}, 20_000);

test("a single eligible original over the extraction material budget reports a retryable blocked run", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-material-budget-"));
  const vaultPath = path.join(dir.path, "vault");
  const desktopUserData = path.join(dir.path, "desktop");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  const fixture = knowledgeFixture(vaultPath);
  const file = "Docs/Large.md";
  fixture.put(file, "A source with repeatable observations.\n".repeat(235));
  const source = await fixture.catalog.observeFile(file, {});
  const view = fixture.catalog.writer.snapshot();
  const record = `.huhu/knowledge/records/sources/${source.sourceId}.json`;
  await fixture.catalog.writer.commit({
    expectedCommitSeq: view.commitSeq,
    intentKey: "material-budget-fixture",
    fingerprint: hashKnowledgeBytes("source"),
    writes: [
      knowledgeRecordStep(
        record,
        {
          ...source,
          admittedHash: source.contentHash,
          permissions: { recall: true, model: true, extract: true, evidence: true },
        },
        view.read(record)!.version,
      ),
    ],
  });
  let calls = 0;
  const server = createServer(async (req, res) => {
    for await (const _chunk of req) {
      /* Drain the provider request. */
    }
    calls++;
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ candidates: [] }) } }],
        usage: { prompt_tokens: 20, completion_tokens: 4, total_tokens: 24 },
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as { port: number };
  const engine = await boot({ vaultPath, desktopUserData, moduleCredentialProtection: new TestProtection(desktopUserData), create: true });
  const call = async <T>(capability: string, input: object) =>
    result(
      (await engine.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      })) as CapabilityResult<T>,
    );
  try {
    await call("knowledge.model.configure", { enabled: true, expectedRevision: null, endpoint: `http://127.0.0.1:${address.port}`, model: "fixture-model" });
    const input = { stage: "extract", sourceIds: [source.sourceId] };
    const first = await call<Run>("knowledge.jobs.run", input);
    if (first.state === "blocked") throw new Error(first.reason);
    await expect.poll(() => call<Job>("knowledge.jobs.read", { jobId: first.runId })).toMatchObject({ state: "blocked", reason: "MATERIAL_BUDGET" });
    expect(calls).toBe(0);
    const second = await call<Run>("knowledge.jobs.run", { ...input, budget: { maxTokens: 24000 } });
    if (second.state === "blocked") throw new Error(second.reason);
    await expect.poll(() => call<Job>("knowledge.jobs.read", { jobId: second.runId })).toMatchObject({ state: "no-op" });
    expect(calls).toBe(1);
  } finally {
    await engine.shutdown();
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}, 20_000);
