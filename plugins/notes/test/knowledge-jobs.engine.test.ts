import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { createServer } from "node:http";
import { closeHttp, listenHttp } from "@huhu/kernel";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type CapabilityResult,
  type KnowledgeCapabilityOutput,
  OccurrenceDetailSchema,
  PlanListPageSchema,
  PlanMutationResultSchema,
  type PlanRef,
} from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { knowledgeRecordStep } from "../src/engine/knowledge/catalog.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";
import { durableWait } from "./fixtures/durable-wait.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";

const result = <T>(answer: CapabilityResult<T>) => {
  if (!answer.ok) throw new Error(JSON.stringify(answer.error));
  return answer.data;
};
type Run = KnowledgeCapabilityOutput<"knowledge.jobs.run">;
type PlanState = { schedulerAvailable: boolean; plan: (PlanRef & { intent: "paused" | "enabled" }) | null };
type Job = KnowledgeCapabilityOutput<"knowledge.jobs.read">;

test(
  "knowledge runs a paused builtin, cancels in-flight jobs and keeps a deleted user plan retired after restart",
  async () => {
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
    const record = `.huhu/knowledge/state/records/sources/${source.sourceId}.json`;
    await fixture.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "fixture-source-grant",
      fingerprint: hashKnowledgeBytes("source"),
      writes: [
        knowledgeRecordStep(
          record,
          {
            ...source,
            admittedHash: source.contentHash,
            permissions: { recall: true, model: true, extract: true, wiki: true },
          },
          view.read(record)!.version,
        ),
      ],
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
    const address = await listenHttp(model, "127.0.0.1", 0);
    const endpoint = `http://127.0.0.1:${address.port}`;

    let engine: RunningEngine | undefined;
    const start = () =>
      boot({
        vaultPath,
        desktopUserData,
        moduleCredentialProtection: new TestProtection(desktopUserData),
        create: true,
      });
    const invoke = <T>(capability: string, input: object = {}, intentKey?: string) =>
      engine!.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
        ...(intentKey && { intentKey }),
      }) as Promise<CapabilityResult<T>>;
    const call = async <T>(capability: string, input?: object, intentKey?: string) =>
      result(await invoke<T>(capability, input, intentKey));
    const getPlan = () => call<PlanState>("knowledge.jobs.plan", { stage: "extract" });
    const mutate = async (
      operation: "createUser" | "update" | "pause" | "resume" | "delete" | "runNow",
      input: object,
    ) => {
      const intentId = randomUUID();
      return PlanMutationResultSchema.parse(await call(`automations.plans.${operation}`, { ...input, intentId }));
    };
    const ref = ({ planId, revision }: PlanRef) => ({ planId, expectedRevision: revision });
    const change = async (operation: "createUser" | "update" | "pause" | "resume" | "delete", input: object) => {
      const saved = await mutate(operation, input);
      if (saved.outcome !== "completed") throw new Error(JSON.stringify(saved));
      return saved.plan;
    };
    try {
      engine = await start();
      expect(await call<Run>("knowledge.jobs.run", { stage: "consolidate" })).toMatchObject({
        state: "blocked",
        reason: "model-unconfigured",
      });
      const plan = (await getPlan()).plan!;
      expect(plan.intent).toBe("paused");
      const directory = PlanListPageSchema.parse(
        await call("automations.plans.list", { sourcePlugin: "notes", limit: 100 }),
      );
      expect(directory.plans.map(({ target }) => target)).toEqual(
        expect.arrayContaining([
          { kind: "wiki", id: engine.vault.id },
          ...["extract", "index", "consolidate"].map((id) => ({ kind: "knowledge-stage", id })),
        ]),
      );
      expect(directory.plans).toHaveLength(4);
      expect(directory.plans.find(({ planId }) => planId === plan.planId)).toMatchObject({ revision: plan.revision });
      await call("knowledge.model.configure", {
        enabled: true,
        expectedRevision: null,
        endpoint,
        model: "fixture-model",
      });
      const updated = await change("update", { ...ref(plan), patch: { "trigger.every": 1800 } });
      expect(updated).toMatchObject({ intent: "paused", scheduleSummary: "每 30 分钟" });

      // Model completion precedes the durable job and scheduler receipts.
      // Do not extend the checks that the HTTP request closes on cancellation.
      const receiptPoll = process.platform === "win32" ? { timeout: 25_000 } : {};
      const emptyArchive = await call<Run>("knowledge.jobs.run", {
        stage: "consolidate",
        sourceIds: [source.sourceId],
        scope,
      });
      if (emptyArchive.state === "blocked") throw new Error(emptyArchive.reason);
      await expect
        .poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: emptyArchive.runId })).state, {
          timeout: 8_000,
        })
        .toBe("no-op");
      expect(calls).toBe(0);
      const input = { stage: "extract", sourceIds: [source.sourceId], scope };
      const key = "m07a-manual-occurrence";
      const [first, retry] = await Promise.all([
        call<Run>("knowledge.jobs.run", input, key),
        call<Run>("knowledge.jobs.run", input, key),
      ]);
      expect(first).toEqual(retry);
      if (first.state === "blocked") throw new Error(first.reason);
      await expect.poll(() => calls, { timeout: 8_000 }).toBe(1);
      await expect
        .poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: first.runId })).state, receiptPoll)
        .toBe("no-op");
      const readOccurrence = async () =>
        OccurrenceDetailSchema.parse(
          await call("automations.plans.readOccurrence", { occurrenceId: first.occurrenceId }),
        );
      await expect.poll(readOccurrence, receiptPoll).toMatchObject({
        occurrence: {
          timing: { trigger: "manual" },
          plan: { planId: plan.planId, revision: updated.revision },
          state: "no-change",
          frozenInputRef: expect.any(String),
        },
        effects: [{ state: "completed", domainRef: { kind: "knowledge-run", id: first.occurrenceId } }],
      });
      expect(await call("automations.plans.readOccurrence", { occurrenceId: first.occurrenceId })).not.toHaveProperty(
        "occurrence.frozenInput",
      );
      expect((await getPlan()).plan).toMatchObject({ intent: "paused", revision: updated.revision });

      blocked = true;
      const second = await call<Run>("knowledge.jobs.run", input, "m07a-cancel-manual");
      if (second.state === "blocked") throw new Error(second.reason);
      await expect.poll(() => calls, { timeout: 8_000 }).toBe(2);
      await call("knowledge.jobs.cancel", { jobId: second.runId });
      await expect.poll(() => requestClosed).toBe(true);
      await expect
        .poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: second.runId })).state, receiptPoll)
        .toBe("cancelled");

      const pair = { planId: plan.planId, occurrenceId: first.occurrenceId };
      const otherPair = { planId: plan.planId, occurrenceId: second.occurrenceId };
      const mismatched = { ...pair, planId: randomUUID() };
      expect(await call("knowledge.jobs.list", { pairs: [mismatched] })).toEqual({ jobs: [] });
      const listed = await call<{ jobs: Job[] }>("knowledge.jobs.list", { pairs: [pair, pair, otherPair, mismatched] });
      expect(listed.jobs.map((row) => row.occurrenceId).sort()).toEqual(
        [first.occurrenceId, second.occurrenceId].sort(),
      );
      expect(listed.jobs.every((row) => row.planId === plan.planId)).toBe(true);
      for (const bad of [{ pairs: [] }, { pairs: Array(31).fill(pair) }, { pairs: [pair], cursor: "mix" }]) {
        expect(await invoke("knowledge.jobs.list", bad)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
      }

      requestClosed = false;
      const enabled = await change("resume", ref(updated));
      const third = await call<Run>("knowledge.jobs.run", input, "m07a-pause-manual");
      if (third.state === "blocked") throw new Error(third.reason);
      await expect.poll(() => calls, { timeout: 8_000 }).toBe(3);
      const paused = await change("pause", ref(enabled));
      expect(paused.intent).toBe("paused");
      await expect.poll(() => requestClosed).toBe(true);
      await expect
        .poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: third.runId })).state, receiptPoll)
        .toBe("cancelled");

      requestClosed = false;
      const fourth = await call<Run>("knowledge.jobs.run", input, "m07a-switch-vault");
      if (fourth.state === "blocked") throw new Error(fourth.reason);
      await expect.poll(() => calls, { timeout: 8_000 }).toBe(4);
      await engine.shutdown();
      await expect.poll(() => requestClosed).toBe(true);
      const other = path.join(dir.path, "different-vault");
      mkdirSync(other);
      engine = await boot({ vaultPath: other, create: true });
      expect(await invoke("knowledge.jobs.read", { jobId: fourth.runId })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      await engine.shutdown();
      engine = await start();
      // Shutdown closes the request immediately. The reopened scheduler reconciles its durable receipt on a later tick.
      await expect
        .poll(() => call("automations.plans.readOccurrence", { occurrenceId: fourth.occurrenceId }), {
          timeout: 12_000,
        })
        .toMatchObject({
          occurrence: {
            occurrenceId: fourth.occurrenceId,
            plan: { planId: paused.planId, revision: paused.revision },
            state: "cancelled",
          },
        });

      requestClosed = false;
      expect(await mutate("delete", ref(paused))).toMatchObject({
        outcome: "not-accepted",
        error: { kind: "forbidden" },
      });
      const backgroundFile = "Docs/Background.md";
      fixture.put(backgroundFile, "A fresh source explicitly approved for background extraction");
      await call("knowledge.sources.configure", {
        registration: { kind: "vault", path: backgroundFile },
        expectedRevision: "r0",
        scope,
        permissions: { recall: true, model: true, extract: true, wiki: true },
        retain: false,
        admission: "auto",
      });
      const userPlan = await change("createUser", {
        actionId: "notes.knowledge.run",
        target: { kind: "knowledge-stage", id: "extract" },
        trigger: { kind: "interval", every: 3600, unit: "seconds" },
        intent: "paused",
        params: {},
      });
      const fifth = await mutate("runNow", ref(userPlan));
      if (fifth.outcome !== "admitted") throw new Error(JSON.stringify(fifth));
      await expect.poll(() => calls, { timeout: 8_000 }).toBe(5);
      const retired = await change("delete", ref(userPlan));
      expect(retired).toMatchObject({ planId: userPlan.planId, state: "retired", nextAt: null });
      await expect.poll(() => requestClosed).toBe(true);
      await expect
        .poll(
          async () => (await call<Job>("knowledge.jobs.read", { jobId: fifth.occurrence.occurrenceId })).state,
          receiptPoll,
        )
        .toBe("cancelled");
      await engine.shutdown();
      engine = await start();
      expect(await getPlan()).toMatchObject({
        plan: { planId: paused.planId, revision: paused.revision, intent: "paused" },
      });
      expect(await call("automations.plans.read", { planId: retired.planId })).toMatchObject({
        state: "retired",
        revision: retired.revision,
        nextAt: null,
      });
      expect(await mutate("runNow", ref(retired))).toMatchObject({ outcome: "not-accepted" });
      expect(calls).toBe(5);
      requestClosed = false;
      const disabling = await call<Run>("knowledge.jobs.run", input, "disable-in-flight");
      if (disabling.state === "blocked") throw new Error(disabling.reason);
      await expect.poll(() => calls, { timeout: 8_000 }).toBe(6);
      await call("plugins.setEnabled", { id: "automations", enabled: false });
      expect(await call<Run>("knowledge.jobs.run", { stage: "extract" })).toMatchObject({
        state: "blocked",
        reason: "scheduler-unavailable",
      });
      await expect.poll(() => requestClosed).toBe(true);
      expect(await call("memory.remember", { statement: "本机显式记忆", type: "fact", scope })).toMatchObject({
        state: "committed",
      });
      await call("plugins.setEnabled", { id: "automations", enabled: true });
      await expect
        .poll(async () => (await call<Job>("knowledge.jobs.read", { jobId: disabling.runId })).state, {
          timeout: 12_000,
        })
        .toBe("cancelled");
      expect(calls).toBe(6);
    } finally {
      await engine?.shutdown();
      await closeHttp(model);
    }
  },
  durableWait(45_000, 90_000),
);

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
    expect(await call<Run>("knowledge.jobs.run", { stage: "extract" })).toMatchObject({
      state: "blocked",
      reason: "model-unconfigured",
    });
    const status = await call<PlanState>("knowledge.jobs.plan", { stage: "index" });
    const intentId = randomUUID();
    expect(
      await call("automations.plans.resume", {
        planId: status.plan!.planId,
        expectedRevision: status.plan!.revision,
        intentId,
      }),
    ).toMatchObject({ outcome: "completed" });
    await engine.shutdown();
    engine = undefined;
    seed.put("Missed.md", "written while scheduler was stopped");
    await seed.catalog.observeFile("Missed.md");
    expect(seed.catalog.writer.snapshot().pendingWork()).toContainEqual(
      expect.objectContaining({ kind: "index", path: "Missed.md" }),
    );

    engine = await start();
    await expect
      .poll(async () => (await call<{ jobs: Job[] }>("knowledge.jobs.list", { stage: "index" })).jobs[0]?.state, {
        timeout: 8_000,
        interval: 100,
      })
      .toBe("committed");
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
  const record = `.huhu/knowledge/state/records/sources/${source.sourceId}.json`;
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
  const address = await listenHttp(server, "127.0.0.1", 0);
  const engine = await boot({
    vaultPath,
    desktopUserData,
    moduleCredentialProtection: new TestProtection(desktopUserData),
    create: true,
  });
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
    await call("knowledge.model.configure", {
      enabled: true,
      expectedRevision: null,
      endpoint: `http://127.0.0.1:${address.port}`,
      model: "fixture-model",
    });
    const input = { stage: "extract", sourceIds: [source.sourceId] };
    const first = await call<Run>("knowledge.jobs.run", input);
    if (first.state === "blocked") throw new Error(first.reason);
    await expect
      .poll(() => call<Job>("knowledge.jobs.read", { jobId: first.runId }), { timeout: 8_000 })
      .toMatchObject({ state: "blocked", reason: "MATERIAL_BUDGET" });
    expect(calls).toBe(0);
    const second = await call<Run>("knowledge.jobs.run", { ...input, budget: { maxTokens: 24000 } });
    if (second.state === "blocked") throw new Error(second.reason);
    await expect
      .poll(() => call<Job>("knowledge.jobs.read", { jobId: second.runId }), { timeout: 8_000 })
      .toMatchObject({ state: "no-op" });
    expect(calls).toBe(1);
  } finally {
    await engine.shutdown();
    await closeHttp(server);
  }
}, 20_000);
