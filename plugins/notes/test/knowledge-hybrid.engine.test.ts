import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult, KnowledgeCapabilityName, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { knowledgeRecordStep } from "../src/engine/knowledge/catalog.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";

function success<T>(answer: CapabilityResult<T>) {
  if (!answer.ok) throw new Error(JSON.stringify(answer.error));
  return answer.data;
}

test("hybrid search crosses the engine boundary with scope, model permission and current originals", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-hybrid-engine-"));
  const vaultPath = path.join(dir.path, "vault");
  const desktopUserData = path.join(dir.path, "desktop");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  const fixture = knowledgeFixture(vaultPath);
  const scope = { scopeId: "scope-first", projectId: "first" };
  const outside = { scopeId: "scope-other", projectId: "other" };
  for (const [file, text, project] of [
    ["allowed.md", "服務搬遷計畫屬於星港。", scope],
    ["other.md", "另一個專案使用海灣。", outside],
    ["sensitive.md", "內部憑據 password=fixture-secret-abc-123", scope],
  ] as const) {
    fixture.put(file, text);
    const source = await fixture.catalog.observeFile(file, project);
    const view = fixture.catalog.writer.snapshot();
    const record = `.huhu/knowledge/records/sources/${source.sourceId}.json`;
    await fixture.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "fixture-admit:" + source.sourceId,
      fingerprint: hashKnowledgeBytes(file),
      writes: [knowledgeRecordStep(record, { ...source, admittedHash: source.contentHash, permissions: { recall: true, model: true } }, view.read(record)!.version)],
    });
  }

  let hold: { started: () => void; release: Promise<void> } | undefined;
  const submitted: string[] = [];
  let providerDown = false;
  const provider = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const { input, dimensions } = JSON.parse(Buffer.concat(chunks).toString()) as { input: string[]; dimensions: number };
    submitted.push(...input);
    if (hold) {
      hold.started();
      await hold.release;
    }
    if (providerDown) {
      response.writeHead(503).end();
      return;
    }
    if (!request.url?.endsWith("/embeddings") || dimensions !== 2) {
      response.writeHead(400).end();
      return;
    }
    response.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        data: input.map((_, index) => ({ index, embedding: [1, 0] })),
        usage: { prompt_tokens: input.length, total_tokens: input.length },
      }),
    );
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("fake embedding model did not bind");
  let engine: RunningEngine | undefined;
  try {
    engine = await boot({ vaultPath, desktopUserData, moduleCredentialProtection: new TestProtection(desktopUserData), create: true });
    const request = <T>(capability: string, input: object, caller: "desktop" | "web:fixture" = "desktop") =>
      engine!.dispatcher.call(caller, {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      }) as Promise<CapabilityResult<T>>;
    const invoke = <C extends KnowledgeCapabilityName>(capability: C, input: object, caller?: "desktop" | "web:fixture") => request<KnowledgeCapabilityOutput<C>>(capability, input, caller);

    const lexical = success(await invoke("knowledge.search", { query: "服务", view: "raw", scope }));
    expect(lexical).toMatchObject({ hits: [{ path: "allowed.md", snippet: "服務搬遷計畫屬於星港。", relevance: { lanes: ["fts"] } }], index: { vector: "off" } });
    expect(success(await invoke("knowledge.index.rebuild", {}))).toMatchObject({ state: "failed", reason: "model-unconfigured" });

    const config = success(
      await request<{ revision: string }>("knowledge.model.configure", {
        enabled: true,
        expectedRevision: null,
        endpoint: `http://127.0.0.1:${address.port}`,
        model: "fixture-chat",
        embeddingModel: "fixture-vector",
        embeddingDimensions: 2,
      }),
    );
    expect(success(await invoke("knowledge.index.status", { scope }))).toMatchObject({ backlog: 1, generation: 0, reason: "index-pending" });
    expect(success(await invoke("knowledge.index.rebuild", {}))).toMatchObject({ state: "committed" });
    expect(submitted).toEqual(expect.arrayContaining(["服務搬遷計畫屬於星港。", "另一個專案使用海灣。"]));
    expect(submitted.join(" ")).not.toContain("fixture-secret");
    const scheduled = success(await invoke("knowledge.jobs.run", { stage: "index", scope }));
    if (!("runId" in scheduled)) throw new Error("fixture index occurrence was not accepted");
    await expect.poll(async () => success(await invoke("knowledge.jobs.read", { jobId: scheduled.runId }))).toMatchObject({ state: "committed" });
    expect(success(await invoke("knowledge.index.status", { scope }))).toMatchObject({
      generation: 2,
      rebuild: { state: "committed" },
    });
    providerDown = true;
    try {
      expect(success(await invoke("knowledge.search", { query: "服务", view: "raw", scope }))).toMatchObject({
        hits: [{ path: "allowed.md", relevance: { lanes: ["fts"] } }],
        index: { reason: "model-unavailable" },
      });
    } finally {
      providerDown = false;
    }

    const previousPolicy = success(await invoke("knowledge.policy.read", {}));
    const policy = success(
      await invoke("knowledge.policy.update", {
        expectedRevision: previousPolicy.revision,
        grants: [{ subject: "web:fixture", scope, purposes: ["recall", "model"] }],
      }),
    );
    const resources = { "knowledge.scopes": [scope.scopeId] };
    const preview = success(await request<{ revision: number; catalogRevision: string }>("gateway.policy.preview", { resources }));
    success(await request("gateway.policy.update", { resources, expectedRevision: preview.revision, catalogRevision: preview.catalogRevision }));
    success(await request("gateway.update", { capability: "knowledge.search", exposed: true }));
    const input = { query: "旧址何时迁出", view: "raw", scope };
    const mixed = success(await invoke("knowledge.search", input, "web:fixture"));
    expect(mixed).toMatchObject({ hits: [{ path: "allowed.md", relevance: { lanes: ["vector"] } }], index: { generation: 2, backlog: 0, space: { dimensions: 2 } } });
    expect(mixed.hits.map(({ path }) => path)).toEqual(["allowed.md"]);
    expect(JSON.stringify(mixed)).not.toContain("fixture-secret");

    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    hold = { started: started.resolve, release: release.promise };
    const concurrent = invoke("knowledge.search", input, "web:fixture");
    await started.promise;
    try {
      success(await invoke("knowledge.policy.update", { expectedRevision: policy.revision, grants: [] }));
    } finally {
      hold = undefined;
      release.resolve();
    }
    const revoked = await concurrent;
    if (revoked.ok) expect(revoked.data.hits).toEqual([]);
    else expect(revoked.error.code).toBe("NOT_FOUND");

    const source = success(await invoke("knowledge.search", { query: "星港", view: "raw", scope })).hits[0]!;
    const saved = success(await invoke("memory.remember", { statement: "服務搬遷計畫屬於星港。", type: "fact", scope, sourceRefs: [source.ref] }));
    const memory = success(await invoke("knowledge.read", { ref: saved.ref }));
    const beforeForget = Promise.withResolvers<void>();
    const finishEmbedding = Promise.withResolvers<void>();
    hold = { started: beforeForget.resolve, release: finishEmbedding.promise };
    const rebuilding = invoke("knowledge.index.rebuild", { scope });
    await beforeForget.promise;
    try {
      const deletion = success(await invoke("memory.forget", { mode: "apply", ref: saved.ref, expectedRevision: memory.revision }));
      expect(deletion.mode).toBe("apply");
      if (deletion.mode !== "apply") throw new Error("missing cleanup receipt");
      await expect.poll(async () => success(await invoke("memory.cleanup.read", { cleanupId: deletion.cleanupId })).cleanup).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "index", state: "cleared" })]));
    } finally {
      hold = undefined;
      finishEmbedding.resolve();
    }
    const stopped = await rebuilding;
    if (stopped.ok) expect(stopped.data.state).toBe("cancelled");
    else expect(stopped.error.code).toBe("NOT_FOUND");
    const after = success(await invoke("knowledge.index.status", { scope }));
    expect(after.rebuild?.state).toBe("cancelled");
    expect(after.generation).toBeGreaterThan(2);
    expect(success(await invoke("knowledge.search", { view: "auto", query: "星港", scope })).hits).toEqual([]);

    fixture.put("allowed.md", "源文已经修改。");
    expect(success(await invoke("knowledge.search", input)).hits).toEqual([]);
    success(
      await request("knowledge.model.configure", {
        enabled: true,
        expectedRevision: config.revision,
        endpoint: `http://127.0.0.1:${address.port}`,
        model: "fixture-chat",
        embeddingModel: "fixture-vector-v2",
        embeddingDimensions: 4,
      }),
    );
    expect(success(await invoke("knowledge.index.status", { scope: outside }))).toMatchObject({ generation: 0, backlog: 1, space: { dimensions: 4 } });
    expect(success(await invoke("knowledge.search", { scope: outside, view: "raw", query: "海湾" }))).toMatchObject({ hits: [{ path: "other.md", relevance: { lanes: ["fts"] } }] });
  } finally {
    await engine?.shutdown();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
}, 20_000);
