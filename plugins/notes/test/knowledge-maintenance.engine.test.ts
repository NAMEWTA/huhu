import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult, KnowledgeCapabilityName, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { collectionId } from "../src/engine/knowledge/documents.js";
import { durableWait } from "./fixtures/durable-wait.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";

test(
  "model runs in Automations, detects a replacement with original evidence and reports exhausted budgets",
  async () => {
    using fixture = mkdtempDisposableSync(path.join(tmpdir(), "huhu-m7b-engine-"));
    const vaultPath = path.join(fixture.path, "vault");
    const desktopUserData = path.join(fixture.path, "desktop");
    mkdirSync(vaultPath);
    mkdirSync(desktopUserData);
    const calls: string[] = [];
    let hold = false;
    let cancelled = false;
    const model = createServer(async (request, response) => {
      const chunks = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const { messages } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const work = JSON.parse(messages[1].content);
      const stage: string = work.stage ?? "reflect";
      calls.push(stage);
      if (hold) {
        response.once("close", () => {
          cancelled = !response.writableEnded;
        });
        return;
      }
      const proof = work.material?.[0];
      const candidates =
        stage === "extract" && proof
          ? [
              {
                type: "decision",
                subject: "Atlas",
                attribute: "framework",
                statement: proof.text.trim(),
                evidence: [{ ref: proof.ref, quote: proof.text.trim() }],
                uncertainty: "low",
              },
            ]
          : [];
      response.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ candidates }) } }],
          usage: { prompt_tokens: 34, completion_tokens: 16, total_tokens: 50 },
        }),
      );
    });
    model.listen(0, "127.0.0.1");
    await once(model, "listening");
    const address = model.address();
    if (!address || typeof address === "string") throw new Error("fixture endpoint unavailable");
    const engine = await boot({
      vaultPath,
      desktopUserData,
      moduleCredentialProtection: new TestProtection(desktopUserData),
      create: true,
    });
    const call = async <
      C extends KnowledgeCapabilityName | "knowledge.model.configure" | "automations.plans.readOccurrence",
    >(
      capability: C,
      input: object = {},
    ) => {
      type Output = C extends KnowledgeCapabilityName ? KnowledgeCapabilityOutput<C> : unknown;
      const answer = (await engine.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
        ...(/^(?:knowledge\.sources\.configure|knowledge\.jobs\.run|memory\.review)$/.test(capability) && {
          intentKey: randomUUID(),
        }),
      })) as CapabilityResult<Output>;
      if (!answer.ok) throw new Error(capability + " " + JSON.stringify(answer.error));
      return answer.data;
    };
    const schedulerPoll = { timeout: durableWait(12_000) };
    const scope = { projectId: "Atlas" };
    const start = async (input: object) => {
      const result = await call("knowledge.jobs.run", input);
      if (result.state === "blocked") throw new Error(result.reason);
      return result.runId;
    };
    const prepare = async (name: string, statement: string) => {
      writeFileSync(path.join(vaultPath, name), statement + "\n");
      const approved = await call("knowledge.sources.configure", {
        expectedRevision: "r0",
        registration: { kind: "vault", path: name },
        scope,
        permissions: { evidence: true, recall: true, model: true, extract: true, wiki: true },
      });
      const id = await start({ stage: "extract", sourceIds: [approved.sourceId], scope });
      await expect
        .poll(async () => (await call("knowledge.jobs.read", { jobId: id })).state, schedulerPoll)
        .toBe("committed");
      const { hits } = await call("knowledge.search", { query: statement, view: "memory", scope, reviewOnly: true });
      const candidate = hits.find(({ snippet, trust }) => snippet === statement && trust.status === "candidate");
      if (!candidate) throw new Error("missing fixture candidate");
      return candidate;
    };
    try {
      expect(await call("knowledge.jobs.run", { stage: "consolidate" })).toMatchObject({
        state: "blocked",
        reason: "model-unconfigured",
      });
      await call("knowledge.model.configure", {
        enabled: true,
        expectedRevision: null,
        endpoint: "http://127.0.0.1:" + address.port,
        model: "fixture",
        maintenanceDailyTokens: 4000,
        maintenanceBatchSize: 1,
      });
      const initial = await prepare("original.md", "Atlas uses Qt6");
      const active = await call("memory.review", {
        ref: initial.ref,
        expectedRevision: initial.revision,
        action: "accept",
      });
      const second = await prepare("changed.md", "Atlas uses GTK4");
      const blocked = await start({ stage: "consolidate", scope, budget: { maxTokens: 100 } });
      await expect
        .poll(() => call("knowledge.jobs.read", { jobId: blocked }), schedulerPoll)
        .toMatchObject({ state: "dead-letter", maintenance: { reason: "budget" } });
      expect(calls).toEqual(["extract", "extract"]);
      const { occurrenceId } = await call("knowledge.jobs.read", { jobId: blocked });
      expect(occurrenceId).toBeDefined();
      await expect
        .poll(() => call("automations.plans.readOccurrence", { occurrenceId }), schedulerPoll)
        .toMatchObject({ occurrence: { occurrenceId, state: "failed" } });

      const run = await start({ stage: "consolidate", scope });
      await expect
        .poll(() => call("knowledge.jobs.read", { jobId: run }), schedulerPoll)
        .toMatchObject({
          state: "committed",
          maintenance: {
            attempt: 1,
            usage: { calls: 2, chargedTokens: 100, dailyLimit: 4000 },
            changes: [expect.objectContaining({ kind: "replacement" })],
          },
        });
      const directory = path.join(vaultPath, ".huhu/knowledge/wiki", collectionId(engine.vault.id, scope), "_index.md");
      const navigation = readFileSync(directory, "utf8");
      expect(navigation).toContain("/memories/" + initial.id + ".md|");
      expect(navigation).not.toContain(second.id);
      const repeatRun = await start({ stage: "consolidate", scope });
      await expect
        .poll(() => call("knowledge.jobs.read", { jobId: repeatRun }), schedulerPoll)
        .toMatchObject({ state: "no-op", maintenance: { usage: { calls: 0 } } });
      expect(calls).toEqual(["extract", "extract", "reflect", "reflect"]);
      expect(readFileSync(directory, "utf8")).toBe(navigation);
      const { hits } = await call("knowledge.search", { view: "memory", query: "Atlas", scope, reviewOnly: true });
      const candidate = hits.find(({ id }) => id === second.id)!;
      expect(candidate.trust).toMatchObject({ status: "candidate", independentRoots: 1 });
      const details = await call("knowledge.read", { ref: candidate.ref });
      expect(details.evidence).toContainEqual({ relation: "contradicts", ref: active.ref });
      expect(await call("knowledge.read", { ref: active.ref! })).toMatchObject({ trust: { status: "active" } });
      const accepted = await call("memory.review", {
        ref: candidate.ref,
        expectedRevision: candidate.revision,
        action: "accept",
        resolution: "replace",
      });
      expect(await call("knowledge.read", { ref: accepted.ref! })).toMatchObject({
        content: "Atlas uses GTK4",
        trust: { status: "active" },
      });
      const { hits: current } = await call("knowledge.search", { view: "memory", query: "Atlas", scope });
      expect(current.filter(({ trust }) => trust.status === "active").map(({ snippet }) => snippet)).toEqual([
        "Atlas uses GTK4",
      ]);

      hold = true;
      const reflection = await start({ stage: "reflect", scope });
      await expect.poll(() => calls, schedulerPoll).toEqual(["extract", "extract", "reflect", "reflect", "reflect"]);
      await call("knowledge.jobs.cancel", { jobId: reflection });
      await expect.poll(() => cancelled).toBe(true);
      await expect
        .poll(() => call("knowledge.jobs.read", { jobId: reflection }), schedulerPoll)
        .toMatchObject({ stage: "reflect", state: "cancelled" });
      expect(await call("knowledge.read", { ref: accepted.ref! })).toMatchObject({
        ref: accepted.ref,
        content: "Atlas uses GTK4",
      });

      const lookup = await call("knowledge.search", { view: "memory", query: "GTK4", scope });
      const live = lookup.hits.find(({ ref }) => ref === accepted.ref)!;
      const receipt = await call("knowledge.cite", { queryId: lookup.queryId, refs: [live.ref] });
      const repeat = await call("knowledge.cite", { queryId: lookup.queryId, refs: [live.ref] });
      expect(receipt).toMatchObject({ state: "committed", commitSeq: expect.any(Number) });
      expect(repeat.commitSeq).toBe(receipt.commitSeq);
      expect(await call("knowledge.read", { ref: live.ref })).toMatchObject({ rootEvidenceIds: live.rootEvidenceIds });
    } finally {
      await engine.shutdown();
      model.closeAllConnections();
      await new Promise<void>((resolve) => model.close(() => resolve()));
    }
  },
  durableWait(25_000),
);
