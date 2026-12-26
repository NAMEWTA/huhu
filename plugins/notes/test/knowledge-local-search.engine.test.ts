import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  decodeKnowledgeRef,
  type CapabilityResult,
  type KnowledgeCapabilityName,
  type KnowledgeCapabilityOutput,
} from "@huhu/contracts";
import { KnowledgeLexicalIndex } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { knowledgeRecordStep } from "../src/engine/knowledge/catalog.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";
import { KnowledgeRecall } from "../src/engine/knowledge/recall.js";
import { durableWait } from "./fixtures/durable-wait.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";

const scope = { scopeId: "scope-first", projectId: "first" };
const outside = { scopeId: "scope-other", projectId: "other" };
const text = "服務搬遷計畫屬於星港。 Backoff delay is ten seconds.";
const settings = { enabled: true, expectedRevision: null, endpoint: "http://127.0.0.1:17823", model: "fixture-chat" };
const indexFields = ["commitSeq", "indexedSeq", "indexing", "partial", "relaxed"];

function success<T>(answer: CapabilityResult<T>) {
  if (!answer.ok) throw new Error(JSON.stringify(answer.error));
  return answer.data;
}

async function start(
  root: string,
  originals: [string, string, typeof scope][] = [
    ["allowed.md", text, scope],
    ["other.md", "# 服務\n海灣專案。", outside],
    ["sensitive.md", "服務 password=fixture-secret-abc-123", scope],
  ],
) {
  const vaultPath = path.join(root, "vault");
  const desktopUserData = path.join(root, "desktop");
  mkdirSync(vaultPath);
  mkdirSync(desktopUserData);
  const fixture = knowledgeFixture(vaultPath);
  for (const [file, body, project] of originals) {
    fixture.put(file, body);
    const source = await fixture.catalog.observeFile(file, project);
    const view = fixture.catalog.writer.snapshot();
    const record = `.huhu/knowledge/state/records/sources/${source.sourceId}.json`;
    await fixture.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: "fixture-admit:" + source.sourceId,
      fingerprint: hashKnowledgeBytes(file),
      writes: [
        knowledgeRecordStep(
          record,
          { ...source, admittedHash: source.contentHash, permissions: { recall: true, model: true } },
          view.read(record)!.version,
        ),
      ],
    });
  }
  const engine = await boot({
    vaultPath,
    desktopUserData,
    moduleCredentialProtection: new TestProtection(desktopUserData),
    create: true,
  });
  const request = <T>(capability: string, input: object, caller: "desktop" | "web:fixture" = "desktop") =>
    engine.dispatcher.call(caller, {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    }) as Promise<CapabilityResult<T>>;
  const call = async <C extends KnowledgeCapabilityName>(
    capability: C,
    input: object,
    caller?: "desktop" | "web:fixture",
  ) => success(await request<KnowledgeCapabilityOutput<C>>(capability, input, caller));
  return { fixture, engine, request, call };
}

test(
  "local hits and pinned revisions are identical without a model, with one configured and offline",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-search-"));
    const { fixture, engine, request, call } = await start(dir.path);
    const transport = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));
    try {
      const search = async () => {
        const info = await call("knowledge.describe", { scope });
        expect(info).not.toHaveProperty("model");
        expect(info.budget.budgetExceeded).toBe(false);
        expect(Object.keys(info.index).sort()).toEqual(indexFields);
        await call("knowledge.context.get", { scope });
        const samples = [];
        for (const query of ["服务", "服務", "港", "backoff delay", "allowed.md"]) {
          const result = await call("knowledge.search", { query, view: "raw", scope });
          expect(Object.keys(result.index).sort()).toEqual(indexFields);
          expect(result.hits).toMatchObject([
            {
              path: "allowed.md",
              snippet: text,
              relevance: { rank: 1, lanes: query === "allowed.md" ? ["exact", "fts"] : ["fts"] },
            },
          ]);
          const { ref, revision, snippet, relevance } = result.hits[0]!;
          expect(decodeKnowledgeRef(ref)).toMatchObject({ kind: "source", revision });
          samples.push({ ref, revision, snippet, relevance });
        }
        return samples;
      };
      const initial = await search();
      const ref = initial[0]!.ref;
      expect(await call("knowledge.read", { ref })).toMatchObject({ ref, content: text });
      for (const extra of [
        { embeddingModel: "old" },
        { embeddingDimensions: 2 },
        { embeddingModel: "old", embeddingDimensions: 2 },
        { key: { action: "replace", value: "no-http-secret" } },
        { endpoint: "https://example.invalid", model: "private-key", key: { action: "replace", value: "private-key" } },
      ]) {
        expect(await request("knowledge.model.configure", { ...settings, ...extra })).toMatchObject({
          ok: false,
          error: { code: "INVALID_INPUT" },
        });
      }
      expect(success(await request("knowledge.model.configure", settings))).toMatchObject({
        configured: true,
        definition: { model: settings.model },
      });
      expect(await search()).toEqual(initial);
      transport.mockRejectedValue(new TypeError("offline"));
      expect(await search()).toEqual(initial);
      expect(transport).not.toHaveBeenCalled();

      const gap = await call("knowledge.search", { view: "wiki", query: "星港", scope });
      expect(gap).toMatchObject({ hits: [], freshness: { state: "missing" }, coverage: { reason: "no_manifest" } });
      const add = KnowledgeLexicalIndex.prototype.add;
      const change = vi.spyOn(KnowledgeLexicalIndex.prototype, "add").mockImplementationOnce(function (
        this: KnowledgeLexicalIndex,
        doc,
      ) {
        add.call(this, doc);
        fixture.put("allowed.md", text.replace("星港", "新址"));
      });
      try {
        expect(await call("knowledge.search", { view: "raw", query: "星港", scope })).toMatchObject({ hits: [] });
        expect(change).toHaveBeenCalled();
        expect(await request("knowledge.read", { ref })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      } finally {
        change.mockRestore();
      }
    } finally {
      transport.mockRestore();
      await engine.shutdown();
    }
  },
  durableWait(20_000),
);

test(
  "only permitted safe originals enter ranking, and revocation removes access to the hit and its ref",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-scope-"));
    const { engine, request, call } = await start(dir.path);
    const add = vi.spyOn(KnowledgeLexicalIndex.prototype, "add");
    try {
      for (const capability of ["knowledge.search", "knowledge.read"])
        success(await request("gateway.update", { capability, exposed: true }));
      const input = { view: "raw", query: "服务", limit: 1 };
      const search = () => call("knowledge.search", input, "web:fixture");
      const previous = await call("knowledge.policy.read", {});
      const policy = await call("knowledge.policy.update", {
        expectedRevision: previous.revision,
        grants: [{ subject: "web:fixture", scope, purposes: ["recall"] }],
      });
      expect((await search()).hits).toEqual([]);
      expect(add).not.toHaveBeenCalled();
      const resources = { "knowledge.scopes": [scope.scopeId] };
      const preview = success(
        await request<{ revision: number; catalogRevision: string }>("gateway.policy.preview", { resources }),
      );
      success(
        await request("gateway.policy.update", {
          resources,
          expectedRevision: preview.revision,
          catalogRevision: preview.catalogRevision,
        }),
      );
      const result = await search();
      expect(add.mock.calls.map(([doc]) => doc.path)).toEqual(["allowed.md"]);
      expect(result).toMatchObject({
        hits: [{ path: "allowed.md", snippet: text, relevance: { rank: 1, lanes: ["fts"] } }],
        dropped: 0,
      });
      expect(JSON.stringify(result)).not.toMatch(/fixture-secret|海灣|other\.md/);
      const ref = result.hits[0]!.ref;
      expect((await call("knowledge.read", { ref }, "web:fixture")).content).toBe(text);
      // Withdraw access after ranking but before the dispatcher delivers the page.
      const original = KnowledgeRecall.prototype.search;
      const pending = vi.spyOn(KnowledgeRecall.prototype, "search").mockImplementationOnce(async function (
        this: KnowledgeRecall,
        ctx,
        query,
      ) {
        const page = await original.call(this, ctx, query);
        await call("knowledge.policy.update", { expectedRevision: policy.revision, grants: [] });
        return page;
      });
      try {
        expect(await request("knowledge.search", input, "web:fixture")).toMatchObject({
          ok: false,
          error: { code: "NOT_FOUND" },
        });
      } finally {
        pending.mockRestore();
      }
      add.mockClear();
      expect((await search()).hits).toEqual([]);
      expect(add).not.toHaveBeenCalled();
      expect(await request("knowledge.read", { ref }, "web:fixture")).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
    } finally {
      add.mockRestore();
      await engine.shutdown();
    }
  },
  durableWait(20_000),
);

test(
  "an off-page revision changed during scoring cannot affect ordering, counts or cursors",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-page-"));
    const { fixture, engine, request, call } = await start(dir.path, [
      ["a.md", "First independent original.", scope],
      ["b.md", "See a.md", scope],
    ]);
    const input = { query: "a.md", view: "raw", scope, limit: 1 };
    const search = () => call("knowledge.search", input);
    const add = KnowledgeLexicalIndex.prototype.add;
    try {
      const first = await search();
      expect(first).toMatchObject({ hits: [{ path: "a.md" }], dropped: 1, nextCursor: expect.any(String) });
      const next = { ...input, cursor: first.nextCursor };
      expect((await call("knowledge.search", next)).hits).toMatchObject([{ path: "b.md" }]);
      const change = vi.spyOn(KnowledgeLexicalIndex.prototype, "add").mockImplementationOnce(function (
        this: KnowledgeLexicalIndex,
        doc,
      ) {
        add.call(this, doc);
        fixture.put("b.md", "See z.zz");
      });
      try {
        const page = await search();
        expect(change).toHaveBeenCalled();
        expect(page).toMatchObject({ hits: [{ path: "a.md", relevance: { rank: 1 } }], dropped: 0 });
        expect(page.nextCursor).toBeUndefined();
        const fresh = await search();
        expect(page.hits.map(({ ref, relevance }) => ({ ref, relevance }))).toEqual(
          fresh.hits.map(({ ref, relevance }) => ({ ref, relevance })),
        );
        expect(page.dropped).toBe(fresh.dropped);
        expect(page.nextCursor).toBe(fresh.nextCursor);
        expect(await request("knowledge.search", next)).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
      } finally {
        change.mockRestore();
      }
    } finally {
      await engine.shutdown();
    }
  },
  durableWait(20_000),
);

test(
  "describe charges the full Vault collection in UTF-8 and accepts the exact byte boundary",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-budget-"));
    const { engine, call } = await start(dir.path);
    const project = { projectId: "星港" };
    const describe = (maxBytes: number) => call("knowledge.describe", { scope: project, budget: { maxBytes } });
    try {
      const full = await describe(4096);
      expect(full.collections).toMatchObject([{ collectionId: "vault" }]);
      const serialized = JSON.stringify(full.collections[0]);
      const bytes = Buffer.byteLength(serialized);
      expect(bytes).toBeGreaterThan(serialized.length);
      for (const limit of [5, bytes - 1]) {
        expect(await describe(limit)).toMatchObject({
          collections: [],
          budget: { budgetExceeded: true, returnedChars: 0, sessionChars: full.budget.sessionChars },
        });
      }
      expect(await describe(bytes)).toMatchObject({
        collections: full.collections,
        budget: {
          budgetExceeded: false,
          returnedChars: serialized.length,
          sessionChars: full.budget.sessionChars + serialized.length,
        },
      });
    } finally {
      await engine.shutdown();
    }
  },
  durableWait(20_000),
);

test(
  "the index stage rebuilds Vault text, propagates cancellation and clears forgotten projections",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-local-index-"));
    const { engine, request, call } = await start(dir.path);
    const transport = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    const run = async () => {
      const receipt = await call("knowledge.jobs.run", { stage: "index" });
      if (receipt.state === "blocked") throw new Error(receipt.reason);
      return receipt.runId;
    };
    const state = async (jobId: string) => (await call("knowledge.jobs.read", { jobId })).state;
    const search = async () =>
      success(await request<{ hits: { path: string }[] }>("vault.search", { query: "backoff" })).hits;
    const indexStatus = async () => (await call("knowledge.describe", {})).index;
    const held = Promise.withResolvers<boolean>();
    const reindex = vi.spyOn(engine.index, "reindex");
    const cancel = vi.spyOn(engine.index, "cancel");
    try {
      expect(await search()).toMatchObject([{ path: "allowed.md" }]);
      expect(await indexStatus()).toMatchObject({ indexing: false, partial: false });
      expect(success(await request("vault.clearIndex", {}))).toEqual({ cleared: true });
      expect(await indexStatus()).toMatchObject({ indexing: false, partial: true, indexedSeq: 0 });
      expect(await search()).toEqual([]);
      const source = (await call("knowledge.search", { query: "backoff", view: "raw", scope })).hits[0]!;
      expect(source.path).toBe("allowed.md");
      const job = await run();
      await expect.poll(() => state(job), { timeout: 8000 }).toBe("committed");
      expect(reindex).toHaveBeenCalledTimes(1);
      expect(await indexStatus()).toMatchObject({ indexing: false, partial: false });
      expect(await search()).toMatchObject([{ path: source.path }]);

      success(await request("knowledge.model.configure", settings));
      reindex.mockImplementationOnce(() => held.promise);
      const running = await run();
      await expect.poll(() => reindex.mock.calls.length, { timeout: 8000 }).toBe(2);
      await call("knowledge.jobs.cancel", { jobId: running });
      expect(cancel).toHaveBeenCalledOnce();
      held.resolve(false);
      await expect.poll(() => state(running), { timeout: 8000 }).toBe("cancelled");
      expect(await indexStatus()).toMatchObject({ indexing: false, partial: false });
      expect(await search()).toMatchObject([{ path: source.path }]);
      expect(transport).not.toHaveBeenCalled();

      const saved = await call("memory.remember", { statement: text, type: "fact", scope, sourceRefs: [source.ref] });
      const memory = await call("knowledge.read", { ref: saved.ref });
      expect(memory.rootEvidenceIds).toEqual(source.rootEvidenceIds);
      expect((await call("knowledge.search", { view: "auto", query: "星港", scope })).hits).toHaveLength(1);
      await engine.index.reindex();
      expect(engine.index.query("backoff").hits.map(({ path }) => path)).toContain(memory.path);
      const deletion = await call("memory.forget", {
        mode: "apply",
        ref: saved.ref,
        expectedRevision: memory.revision,
      });
      if (deletion.mode !== "apply") throw new Error("missing cleanup receipt");
      await expect
        .poll(async () => (await call("memory.cleanup.read", { cleanupId: deletion.cleanupId })).cleanup, {
          timeout: 8000,
        })
        .toEqual(expect.arrayContaining([expect.objectContaining({ kind: "index", state: "cleared" })]));
      expect(engine.index.query("backoff").hits.map(({ path }) => path)).not.toContain(memory.path);
      for (const view of ["memory", "raw"])
        expect((await call("knowledge.search", { view, query: "星港", scope })).hits).toEqual([]);
    } finally {
      held.resolve(false);
      reindex.mockRestore();
      cancel.mockRestore();
      transport.mockRestore();
      await engine.shutdown();
    }
  },
  durableWait(25_000),
);

test(
  "review filters before paging and invited readers see only authorized active revisions",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-review-"));
    const { engine, request, call } = await start(dir.path, []);
    try {
      for (const capability of [
        "knowledge.describe",
        "knowledge.search",
        "knowledge.read",
        "knowledge.context.get",
        "knowledge.context.check",
      ]) {
        success(await request("gateway.update", { capability, exposed: true }));
      }
      const previous = await call("knowledge.policy.read", {});
      const policy = await call("knowledge.policy.update", {
        expectedRevision: previous.revision,
        grants: [{ subject: "web:fixture", scope, purposes: ["recall"] }],
      });
      const resources = { "knowledge.scopes": [scope.scopeId] };
      const preview = success(
        await request<{ revision: number; catalogRevision: string }>("gateway.policy.preview", { resources }),
      );
      success(
        await request("gateway.policy.update", {
          resources,
          expectedRevision: preview.revision,
          catalogRevision: preview.catalogRevision,
        }),
      );
      const refs = new Set<string>();
      for (let n = 0; n < 21; n++) {
        const saved = await call("memory.remember", {
          statement: "星港班车编号 " + n,
          type: "fact",
          scope,
          core: n === 0,
        });
        refs.add(saved.ref!);
      }
      const hidden = await call("memory.remember", { statement: "星港另一区域", type: "fact", scope: outside });
      const candidate = await call("memory.propose", { statement: "星港待核对消息", type: "fact", scope });
      const review = { view: "memory", query: "*", reviewOnly: true };
      expect((await call("knowledge.search", review)).hits).toMatchObject([{ ref: candidate.ref }]);
      const web = "web:fixture";
      expect(await request("knowledge.search", review, web)).toMatchObject({ ok: false });
      for (const ref of [candidate.ref, hidden.ref])
        expect(await request("knowledge.read", { ref }, web)).toMatchObject({ ok: false });
      const group = (await call("knowledge.describe", { scope: outside })).collections.find(({ views }) =>
        views.includes("memory"),
      )!;
      expect(await request("knowledge.search", { query: "星港", collectionId: group.collectionId }, web)).toMatchObject(
        { ok: false, error: { code: "NOT_FOUND" } },
      );
      const input = { query: "星港", limit: 5 };
      let page = await call("knowledge.search", input, web);
      const firstCursor = page.nextCursor!;
      expect(page.hits.length).toBeGreaterThan(0);
      expect(page.hits.length).toBeLessThanOrEqual(5);
      const seen = [...page.hits];
      while (page.nextCursor && seen.length <= refs.size) {
        page = await call("knowledge.search", { ...input, cursor: page.nextCursor }, web);
        seen.push(...page.hits);
      }
      expect(seen).toHaveLength(refs.size);
      expect(new Set(seen.map(({ ref }) => ref))).toEqual(refs);
      const sixth = seen[5]!;
      expect(await call("knowledge.read", { ref: sixth.ref }, web)).toMatchObject({
        ref: sixth.ref,
        content: sixth.snippet,
      });
      expect(await request("knowledge.search", { ...input, cursor: firstCursor })).toMatchObject({ ok: false });
      const snapshot = await call("knowledge.context.get", { scope }, web);
      expect(snapshot.items).toHaveLength(1);
      expect(await call("knowledge.context.check", { snapshotId: snapshot.snapshotId })).toMatchObject({
        valid: false,
      });
      await call("knowledge.policy.update", { expectedRevision: policy.revision, grants: [] });
      expect(await request("knowledge.read", { ref: sixth.ref }, web)).toMatchObject({ ok: false });
      expect(await request("knowledge.search", { ...input, cursor: firstCursor }, web)).toMatchObject({ ok: false });
    } finally {
      await engine.shutdown();
    }
  },
  process.platform === "win32" ? 120_000 : 45_000,
);

test("入库源受管副本换为普通文件，监听刷新前不能借新授权命中旧正文", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-copy-source-"));
  const { fixture, engine, request } = await start(dir.path);
  try {
    const file = "copy.md";
    const query = () =>
      request<{ hits: { path: string }[] }>("vault.search", { query: "privatecopyword" }, "web:fixture");
    fixture.put(file, "# privatecopyword\nhuhu://knowledge/memory/old\n");
    engine.index.refreshPaths([file]);
    expect(engine.index.query("privatecopyword").hits).toHaveLength(1);
    expect(success(await query()).hits).toEqual([]);
    fixture.put(file, "# publiccopyword\nordinary\n");
    const refused = await query();
    expect(refused).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(JSON.stringify(refused)).not.toMatch(/privatecopyword|copy\.md/);
    expect(engine.index.refreshPaths([file])).toEqual(new Set());
    expect(success(await query()).hits).toEqual([]);
    expect(success(await request("vault.search", { query: "publiccopyword" }, "web:fixture"))).toMatchObject({
      hits: [{ path: file }],
    });
  } finally {
    await engine.shutdown();
  }
}, 60000);
