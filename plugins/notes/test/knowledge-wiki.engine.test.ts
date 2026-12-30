import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { durableWait } from "./fixtures/durable-wait.js";
import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  WikiFrontmatterSchema,
  decodeKnowledgeRef,
  type CapabilityResult,
  type KnowledgeCapabilityOutput,
  type KnowledgeScope,
} from "@huhu/contracts";
import { parseFrontmatter, VaultWatcher } from "@huhu/vault";
import { expect, onTestFinished, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { StoredDraft } from "../src/engine/note-descriptors.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { generatedBlocks, type WikiPages } from "../src/shared/wiki.js";
import { wikiModel, wikiReply, type WikiModelRequest } from "./fixtures/wiki-model.js";

type Status = KnowledgeCapabilityOutput<"wiki.status">;
type Search = KnowledgeCapabilityOutput<"knowledge.search">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Configure = KnowledgeCapabilityOutput<"knowledge.sources.configure">;
const permissions = { wiki: true, model: true, recall: true, evidence: true, export: true };
const publicationWait = durableWait(12_000);

async function fixture(root: string, reply?: (request: WikiModelRequest) => Promise<unknown> | unknown) {
  const vault = path.join(root, "vault");
  const user = path.join(root, "desktop");
  mkdirSync(vault);
  mkdirSync(user);
  const provider = await wikiModel(reply);
  const engine = await boot({
    vaultPath: vault,
    desktopUserData: user,
    moduleCredentialProtection: new TestProtection(user),
    create: true,
  });
  const invoke = <T>(capability: string, input: object = {}, intentKey?: string) =>
    engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
      ...(intentKey && { intentKey }),
    }) as Promise<CapabilityResult<T>>;
  const call = async <T>(capability: string, input?: object, intentKey?: string): Promise<T> => {
    const result = await invoke<T>(capability, input, intentKey);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return result.data;
  };
  let previous: { intent: string; occurrenceId: string } | undefined;
  return {
    vault,
    events: engine.events,
    provider,
    invoke,
    call,
    web: (capability: string, input: object) =>
      engine.dispatcher.call("web:fixture", { capability, input, requestId: randomUUID() }),
    waitForCleanup: (cleanupId: string) =>
      expect
        .poll(
          async () =>
            (await call<KnowledgeCapabilityOutput<"memory.cleanup.read">>("memory.cleanup.read", { cleanupId }))
              .cleanup,
          { timeout: 10_000 },
        )
        .not.toContainEqual(expect.objectContaining({ state: "pending" })),
    write: (rel: string, content: string) => {
      const target = path.join(vault, rel);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, content);
    },
    register: (rel: string, allowed = permissions, scope?: KnowledgeScope) =>
      call<Configure>(
        "knowledge.sources.configure",
        {
          registration: { kind: "vault", path: rel },
          expectedRevision: "r0",
          permissions: allowed,
          ...(scope && { scope }),
        },
        randomUUID(),
      ),
    configure: () =>
      call("knowledge.model.configure", {
        enabled: true,
        expectedRevision: null,
        endpoint: provider.endpoint,
        model: "fixture-wiki",
      }),
    status: () => call<Status>("wiki.status"),
    pages: async () => (await call<WikiPages>("wiki.pages")).pages,
    compile: async (input: object = {}, intent = randomUUID()) => {
      // Publication precedes scheduler acknowledgement. A distinct build needs
      // a free plan, but a replay must be tested while the first run is active.
      if (previous && previous.intent !== intent) {
        const { occurrenceId } = previous;
        await expect
          .poll(() => call("automations.plans.readOccurrence", { occurrenceId }), { timeout: publicationWait })
          .toMatchObject({
            occurrence: {
              occurrenceId,
              state: expect.stringMatching(/^(completed|no-change|cancelled|failed|skipped)$/),
            },
          });
      }
      const run = await call<KnowledgeCapabilityOutput<"wiki.compile">>("wiki.compile", input, intent);
      previous = { intent, occurrenceId: run.occurrenceId };
      return run;
    },
    async close() {
      await engine.shutdown();
      await provider.close();
    },
  };
}

test(
  "publishes three text sources atomically, opens exact evidence, and reports stale coverage until raw notes are explicitly requested",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-first-wiki-"));
    const f = await fixture(dir.path);
    try {
      const userFiles = ["Wiki/notes.md", "Evidence/notes.md", "SkillDrafts/notes.md"];
      for (const file of userFiles) f.write(file, "自建笔记");
      f.write("A.md", "---\ncategory: source-test\n---\n铜湾目前开放。\n待核\n");
      f.write("B.txt", "铜湾目前开放。\n记录来自 B。\n");
      f.write("C.md", "南港目前开放。\n");
      const a = await f.register("A.md");
      const b = await f.register("B.txt");
      await f.register("C.md");
      expect(await f.invoke("wiki.compile", {}, randomUUID())).toMatchObject({
        ok: false,
        error: { details: { reason: "MODEL_UNAVAILABLE" } },
      });
      expect(await f.status()).toMatchObject({ latestAttempt: { state: "blocked" }, lastSuccessful: null });
      expect(await f.call<Search>("knowledge.search", { view: "raw", query: "铜湾" })).toMatchObject({
        hits: [{ corpus: "raw" }, { corpus: "raw" }],
      });
      expect(f.provider.calls).toHaveLength(0);
      await f.configure();
      const intent = randomUUID();
      const receipt = await f.compile({}, intent);
      expect((await f.compile({}, intent)).occurrenceId).toBe(receipt.occurrenceId);
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({
        latestAttempt: {
          state: "success",
          occurrenceId: receipt.occurrenceId,
          manifest: { expected: 3, processed: 3, failed: 0, skipped: 0 },
        },
        lastSuccessful: { state: "success" },
      });
      await expect
        .poll(() => f.call("automations.plans.readOccurrence", { occurrenceId: receipt.occurrenceId }), {
          timeout: publicationWait,
        })
        .toMatchObject({
          effects: [{ domainRef: { kind: "wiki-run", id: receipt.occurrenceId } }],
        });
      const collection = path.dirname((await f.pages()).find(({ category }) => category === "index")!.path);
      expect(collection).toMatch(/^\.huhu\/knowledge\/wiki\/wiki-[a-f0-9]{24}$/u);
      for (const file of userFiles) expect(readFileSync(path.join(f.vault, file), "utf8")).toBe("自建笔记");
      expect(existsSync(path.join(f.vault, ".huhu/knowledge/evidence"))).toBe(true);
      for (const entry of [
        "_schema.md",
        "_index.md",
        "USAGE.md",
        "entities",
        "topics",
        "relations",
        "metrics",
        "open_questions",
      ]) {
        expect(existsSync(path.join(f.vault, collection, entry)), entry).toBe(true);
      }
      const completedCalls = f.provider.calls.length;
      await expect
        .poll(() => f.call("wiki.activity"))
        .toMatchObject({
          occurrenceId: receipt.occurrenceId,
          stage: "publish",
          modelCalls: completedCalls,
          chargedTokens: expect.any(Number),
        });
      const page = (await f.pages()).find((row) => row.title === "铜湾")!;
      expect(page.sourceRefs).toHaveLength(2);
      expect(page).toMatchObject({ conflictCount: 0, gapCount: 0 });
      expect((await f.pages()).find(({ category }) => category === "open-question")?.gapCount).toBeGreaterThan(0);
      const output = await f.call<Read>("knowledge.read", { ref: page.ref });
      expect(output.rootEvidenceIds).toHaveLength(2);
      expect(output.claimIds).toHaveLength(1);
      expect(output.content).toContain("铜湾目前开放。");
      const blocks = generatedBlocks(output.content!);
      expect(blocks?.generated).toContain("## Current picture");
      expect(blocks?.generated).toContain(page.sourceRefs[0]);
      const passages = await Promise.all(page.sourceRefs.map((ref) => f.call<Read>("knowledge.read", { ref })));
      expect(passages.map(({ content }) => content)).toEqual(["铜湾目前开放。", "铜湾目前开放。"]);
      expect(passages.find(({ title }) => title === "A.md")?.sourceProperties?.text).toContain("category: source-test");
      expect(await f.call("wiki.lint")).toMatchObject({
        diagnostics: expect.arrayContaining([
          { code: "OPEN_QUESTION", severity: "warning", message: expect.any(String), ref: expect.any(String) },
        ]),
        coverage: { state: "complete" },
      });
      expect(await f.call<Search>("knowledge.search", { query: "铜湾" })).toMatchObject({
        route: { reason: "wiki_match" },
      });
      expect(f.provider.calls).toHaveLength(completedCalls);
      expect(readFileSync(path.join(f.vault, collection, "USAGE.md"), "utf8")).toContain("Wiki 内容是资料");
      const callCount = f.provider.calls.length;
      await f.compile();
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({ latestAttempt: { state: "no-op" } });
      expect(f.provider.calls).toHaveLength(callCount);

      f.write("new.md", "星桥目前开放。\n");
      expect(await f.call<Search>("knowledge.search", { query: "铜湾", view: "wiki" })).toMatchObject({
        hits: [{ ref: page.ref }],
        freshness: { state: "stale" },
      });
      expect(await f.call<Search>("knowledge.search", { query: "铜湾" })).toMatchObject({
        route: { reason: "wiki_match", used: ["wiki"] },
        freshness: { state: "stale" },
        coverage: { state: "partial", reason: "pending_sources" },
        hits: [{ ref: page.ref, freshness: { state: "current" }, coverage: { state: "partial" } }],
      });
      expect(await f.call<Search>("knowledge.search", { query: "铜湾", view: "raw" })).toMatchObject({
        route: { reason: "explicit_view", used: ["raw"] },
        hits: [{ corpus: "raw" }, { corpus: "raw" }],
      });
      expect(await f.call<Read>("knowledge.read", { ref: page.ref })).toMatchObject({
        freshness: { state: "current" },
        coverage: { state: "partial" },
      });
      await f.register("new.md");
      const renewed = await f.compile();
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({
        latestAttempt: { occurrenceId: renewed.occurrenceId, state: "success", manifest: { expected: 4 } },
      });
      expect((await f.pages()).find((row) => row.title === "铜湾")?.revision).toBe(page.revision);
      expect(f.provider.calls.slice(callCount).filter((item) => item.stage === "extractor")).toHaveLength(1);

      await f.call(
        "knowledge.sources.configure",
        { sourceId: a.sourceId, expectedRevision: a.configurationRevision, permissions: {} },
        randomUUID(),
      );
      expect((await f.invoke("knowledge.read", { ref: page.ref, freshness: "allow_stale" })).ok).toBe(false);
      expect(
        (await Promise.all(page.sourceRefs.map((ref) => f.invoke("knowledge.read", { ref })))).some(
          (answer) => !answer.ok,
        ),
      ).toBe(true);
      const afterWithdrawal = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: afterWithdrawal.occurrenceId, state: "success" } });
      const rebuilt = (await f.pages()).find((row) => row.title === "铜湾")!;
      expect(rebuilt.sourceRefs).toHaveLength(1);
      const remaining = await f.call<Read>("knowledge.read", { ref: rebuilt.ref });
      expect(remaining.claimIds).toEqual(output.claimIds);
      const rawB = await f.call<Search>("knowledge.search", { view: "raw", query: "B.txt" });
      expect(remaining.rootEvidenceIds).toEqual(rawB.hits[0]!.rootEvidenceIds);

      f.write("copy-of-a.md", "---\ncategory: source-test\n---\n铜湾目前开放。\n待核\n");
      await f.register("copy-of-a.md");
      const originalB = await f.call<{ version: string }>("notes.read", { path: "B.txt" });
      const changedB = "星桥目前开放。\n记录来自 B。\n";
      const savedB = await f.call<{ version: string }>("notes.save", {
        path: "B.txt",
        text: changedB,
        expectedVersion: originalB.version,
      });
      expect(await f.call("notes.read", { path: "B.txt" })).toMatchObject({ text: changedB, version: savedB.version });
      expect(await f.invoke("knowledge.read", { ref: rebuilt.sourceRefs[0]!, freshness: "allow_stale" })).toMatchObject(
        { ok: false, error: { details: { reason: "REVISION_UNAVAILABLE" } } },
      );
      await expect
        .poll(() => f.invoke("wiki.lint"))
        .toMatchObject({
          ok: true,
          data: {
            diagnostics: expect.arrayContaining([
              { code: "REVISION_UNAVAILABLE", severity: "error", message: expect.any(String), ref: rebuilt.ref },
            ]),
          },
        });
      await f.call(
        "knowledge.sources.configure",
        { sourceId: b.sourceId, expectedRevision: b.configurationRevision, permissions },
        randomUUID(),
      );
      const changedTopic = await f.compile();
      await expect
        .poll(
          async () => {
            const attempt = (await f.status()).latestAttempt;
            return attempt?.occurrenceId === changedTopic.occurrenceId && attempt.state === "success"
              ? "success"
              : JSON.stringify(attempt);
          },
          { timeout: publicationWait },
        )
        .toBe("success");
      const afterEdit = await f.pages();
      expect(afterEdit.some((row) => row.title === "铜湾")).toBe(false);
      expect(afterEdit.some((row) => row.title === "星桥")).toBe(true);
    } finally {
      await f.close();
    }
  },
  durableWait(50_000),
);

test(
  "a same-size source change leaves an unrelated Wiki page searchable and readable with a coverage gap",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-independent-"));
    const f = await fixture(dir.path);
    try {
      f.write("A.md", "铜湾目前开放。\n");
      f.write("B.md", "南港目前开放。\n");
      await f.register("A.md");
      await f.register("B.md");
      await f.configure();
      await f.compile();
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({ latestAttempt: { state: "success" } });
      const search = (query: string) => f.call<Search>("knowledge.search", { query, view: "auto" });
      const a = (await search("铜湾")).hits[0]!;
      const b = (await search("南港")).hits[0]!;
      f.write("B.md", "南港已经关闭。\n");
      const after = await search("铜湾");
      expect(after).toMatchObject({
        coverage: { state: "partial", reason: "pending_sources" },
        hits: [{ ref: a.ref, freshness: { state: "current" } }],
      });
      expect(after.hits[0]!.historical).toBeUndefined();
      expect((await search("南港")).hits).toEqual([]);
      expect(await f.call<Read>("knowledge.read", { ref: a.ref })).toMatchObject({
        content: expect.stringContaining("铜湾目前开放。"),
        freshness: { state: "current" },
      });
      expect(await f.invoke("knowledge.read", { ref: b.ref })).toMatchObject({ ok: false });
      expect((await f.pages()).find(({ ref }) => ref === a.ref)?.freshness.state).toBe("current");
    } finally {
      await f.close();
    }
  },
  durableWait(25_000),
);

test.each(["native", "directory only", "no notification", "batch deletion"])(
  "external Wiki deletion withdraws missing links and keeps surviving pages available (%s)",
  async (notification) => {
    if (notification !== "native") {
      const start = vi.spyOn(VaultWatcher.prototype, "start").mockResolvedValueOnce(undefined);
      onTestFinished(() => {
        start.mockRestore();
      });
    }
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-delete-"));
    const f = await fixture(dir.path);
    try {
      const scope = { scopeId: "scope-wikidelete" };
      await f.call("knowledge.policy.update", {
        expectedRevision: "r0",
        grants: [{ subject: "web:fixture", scope, purposes: ["recall", "evidence"] }],
      });
      const resources = { "knowledge.scopes": [scope.scopeId] };
      const { revision, catalogRevision } = await f.call<{ revision: number; catalogRevision: string }>(
        "gateway.policy.preview",
        { resources },
      );
      await f.call("gateway.policy.update", { resources, expectedRevision: revision, catalogRevision });
      f.write("A.md", "铜湾目前开放。\n");
      f.write("B.md", "南港目前开放。\n");
      await f.register("A.md", permissions, scope);
      const source = await f.register("B.md", permissions, scope);
      await f.configure();
      const compile = async (mode: "incremental" | "rebuild") => {
        const { occurrenceId } = await f.compile({ scope, mode });
        await expect
          .poll(() => f.call<Status>("wiki.status", { scope }), { timeout: publicationWait })
          .toMatchObject({
            latestAttempt: { occurrenceId, state: "success", manifest: { expected: 2, processed: 2 } },
          });
        // The page is published before the scheduler releases this plan for the next build.
        await expect
          .poll(() => f.call("automations.plans.readOccurrence", { occurrenceId }), { timeout: publicationWait })
          .toMatchObject({
            occurrence: { occurrenceId, state: "completed" },
            effects: [{ domainRef: { kind: "wiki-run", id: occurrenceId } }],
          });
      };
      await compile("incremental");
      const pages = async () => (await f.call<WikiPages>("wiki.pages", { scope })).pages;
      const initial = await pages();
      const a = initial.find(({ title }) => title === "铜湾")!;
      const b = initial.find(({ title }) => title === "南港")!;
      const index = initial.find(({ category }) => category === "index")!;
      const directory = () => readFileSync(path.join(f.vault, index.path), "utf8");
      const search = () => f.web("knowledge.search", { scope, view: "wiki", query: "南港" });
      expect(directory()).toContain(a.path);
      expect(await search()).toMatchObject({ ok: true, data: { hits: [{ ref: b.ref }] } });
      rmSync(path.join(f.vault, a.path));
      if (notification === "batch deletion") {
        rmSync(path.join(f.vault, b.path));
        await pages();
        await expect.poll(directory, { timeout: 10_000 }).not.toContain(a.path);
        expect(directory()).not.toContain(b.path);
        // The Markdown write precedes the publication pointer. Check the new revision as well.
        await expect
          .poll(async () => (await pages()).some(({ id, ref }) => id === index.id && ref !== index.ref), {
            timeout: 10_000,
          })
          .toBe(true);
        expect((await pages()).some(({ id }) => id === a.id || id === b.id)).toBe(false);
        return;
      }
      if (notification === "directory only") {
        f.events.publish("vault.dirChanged", { path: a.path.split("/")[0]! });
        await expect.poll(directory, { timeout: 10_000 }).not.toContain(a.path);
      }
      const visible = await f.web("wiki.pages", { scope });
      expect(visible).toMatchObject({
        ok: true,
        data: { pages: expect.arrayContaining([expect.objectContaining({ ref: b.ref })]) },
      });
      expect(JSON.stringify(visible)).not.toContain(a.id);
      await expect.poll(directory, { timeout: 10_000 }).not.toContain(a.path);
      expect(directory()).toContain(b.path);
      expect(await search()).toMatchObject({ ok: true, data: { hits: [{ ref: b.ref }] } });
      expect(await f.invoke("knowledge.read", { ref: index.ref, freshness: "allow_stale" })).toMatchObject({
        ok: false,
      });

      const prior = await f.call<{ version: string }>("notes.read", { path: "B.md" });
      await f.call("notes.save", { path: "B.md", expectedVersion: prior.version, text: "南港改为夜间开放。\n" });
      await f.call(
        "knowledge.sources.configure",
        { sourceId: source.sourceId, expectedRevision: source.configurationRevision, permissions },
        randomUUID(),
      );
      for (const mode of ["incremental", "rebuild"] as const) {
        await compile(mode);
        const active = await pages();
        const updated = active.find(({ id }) => id === b.id)!;
        expect(updated.ref).not.toBe(b.ref);
        expect(await search()).toMatchObject({ ok: true, data: { hits: [{ ref: updated.ref }] } });
        expect(await f.web("knowledge.read", { ref: updated.ref })).toMatchObject({
          ok: true,
          data: { content: expect.stringContaining("南港改为夜间开放。") },
        });
        expect(active.some(({ id }) => id === a.id)).toBe(false);
        expect(existsSync(path.join(f.vault, a.path))).toBe(false);
        expect(directory()).not.toContain(a.path);
        expect(directory()).toContain(updated.path);
        expect(await f.invoke("knowledge.read", { ref: a.ref, freshness: "allow_stale" })).toMatchObject({ ok: false });
      }
    } finally {
      await f.close();
    }
  },
  durableWait(45_000),
);

test(
  "auto ranks a stable memory collection with its first Wiki and preserves the mixed route across pages",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-joint-recall-"));
    const f = await fixture(dir.path);
    try {
      expect(await f.call<Search>("knowledge.search", { query: "铜湾" })).toMatchObject({
        hits: [],
        coverage: { state: "partial", reason: "no_manifest" },
      });
      const describe = async () =>
        (await f.call<KnowledgeCapabilityOutput<"knowledge.describe">>("knowledge.describe")).collections.find(
          ({ views }) => views.includes("memory"),
        )!;
      const memory = await f.call<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
        statement: "铜湾交通采用轻轨。",
        type: "decision",
        scope: {},
      });
      const { collectionId } = await describe();
      f.write("港口.md", "铜湾目前开放。\n");
      await f.register("港口.md");
      await f.configure();
      await f.compile();
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({ latestAttempt: { state: "success" } });
      expect(await describe()).toMatchObject({ collectionId, views: ["wiki", "memory", "auto"] });
      const input = { collectionId, query: "銅灣", limit: 1 };
      const first = await f.call<Search>("knowledge.search", input);
      expect(first).toMatchObject({
        route: { reason: "mixed_match", used: ["wiki", "memory"] },
        dropped: 1,
        nextCursor: expect.any(String),
      });
      const second = await f.call<Search>("knowledge.search", { ...input, cursor: first.nextCursor });
      expect(second.route).toEqual(first.route);
      expect(second.nextCursor).toBeUndefined();
      expect([...first.hits, ...second.hits]).toMatchObject([
        { corpus: "wiki", relevance: { rank: 1, lanes: expect.arrayContaining(["exact"]) } },
        { ref: memory.ref, relevance: { rank: 2 } },
      ]);
      expect(await f.invoke("knowledge.search", { ...input, query: "交通", cursor: first.nextCursor })).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
      const snapshot = await f.call<KnowledgeCapabilityOutput<"knowledge.context.get">>("knowledge.context.get");
      expect(await f.call("knowledge.context.check", { snapshotId: snapshot.snapshotId })).toMatchObject({
        valid: true,
      });
      f.write("新增.md", "新增的资料。\n");
      expect(await f.call("knowledge.context.check", { snapshotId: snapshot.snapshotId })).toMatchObject({
        valid: false,
      });
      expect(await f.call<Search>("knowledge.search", { ...input, freshness: "allow_stale" })).toMatchObject({
        route: { reason: "mixed_match", used: ["wiki", "memory"] },
        hits: [{ corpus: "wiki" }],
        freshness: { state: "stale" },
        coverage: { state: "partial" },
      });
      expect(await f.invoke("knowledge.search", { ...input, cursor: first.nextCursor })).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
    } finally {
      await f.close();
    }
  },
  durableWait(25_000),
);

test(
  "automatic Wiki reads bind current facts while explicit reads preserve disputes and expired evidence",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-subset-"));
    const f = await fixture(dir.path, (request) => {
      const reply = wikiReply(request);
      if (!("facts" in reply) || !reply.facts) return reply;
      return {
        ...reply,
        facts: reply.facts.map((fact) =>
          fact.statement.includes("旧码头") ? { ...fact, validTo: "2020-01-01T00:00:00Z" } : fact,
        ),
      };
    });
    try {
      f.write("港口.md", "铜湾提供夜间接驳。\n铜湾旧码头通行。\n铜湾已经关闭。\n");
      await f.register("港口.md");
      await f.configure();
      await f.compile();
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({ latestAttempt: { state: "success" } });
      const page = (await f.pages()).find(({ title }) => title === "铜湾")!;
      const { snapshotId, policyEpoch, deletionEpoch } = await f.call<
        KnowledgeCapabilityOutput<"knowledge.context.get">
      >("knowledge.context.get", { purpose: "export" });
      const binding = { snapshotId, policyEpoch, deletionEpoch, purpose: "export" };
      const { hits, queryId } = await f.call<Search>("knowledge.search", {
        query: "夜间接驳",
        view: "auto",
        limit: 5,
        supplement: binding,
      });
      const supplement = { ...binding, queryId };
      const hit = hits[0]!;
      expect(hit.claimIds).toHaveLength(1);
      expect(hit.ref).not.toBe(page.ref);
      expect(await f.invoke("knowledge.read", { ref: page.ref, supplement })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      for (const section of [undefined, "关键结论", "Current picture"]) {
        const part = await f.call<Read>("knowledge.read", { ref: hit.ref, section, supplement });
        expect(part).toMatchObject({
          ref: hit.ref,
          sourceRefs: hit.sourceRefs,
          claimIds: hit.claimIds,
          truncated: false,
        });
        expect(part.content).toContain("夜间接驳");
        expect(part.content).not.toMatch(/旧码头|已经关闭/);
        for (const ref of page.sourceRefs) if (!hit.sourceRefs.includes(ref)) expect(part.content).not.toContain(ref);
      }
      for (const ref of page.sourceRefs) {
        if (hit.sourceRefs.includes(ref))
          expect(await f.call<Read>("knowledge.read", { ref, supplement })).toMatchObject({
            content: expect.stringContaining("夜间接驳"),
          });
        else
          expect(await f.invoke("knowledge.read", { ref, supplement })).toMatchObject({
            ok: false,
            error: { code: "NOT_FOUND" },
          });
      }
      const explicit = await f.call<Read>("knowledge.read", { ref: page.ref });
      expect(explicit.content).toContain("旧码头");
      expect(explicit.content).toContain("已经关闭");
      expect(explicit.trust.epistemic).toBe("disputed");
      expect(
        await f.invoke("knowledge.read", { ref: { ...decodeKnowledgeRef(hit.ref), fragmentId: "auto-xxxxx" } }),
      ).toMatchObject({ ok: false });
    } finally {
      await f.close();
    }
  },
  durableWait(25_000),
);

test(
  "Wiki knownAt selects the accepted revision before and at a manual edit",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-known-"));
    const f = await fixture(dir.path);
    try {
      f.write("A.md", "铜湾目前开放。\n");
      await f.register("A.md");
      await f.configure();
      const { occurrenceId } = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId, state: "success" } });
      const first = (await f.pages()).find(({ title }) => title === "铜湾")!;
      const file = await f.call<{ text: string; version: string }>("notes.read", { path: first.path });
      const term = "manualrevisioncanary";
      await f.call("notes.save", {
        path: first.path,
        expectedVersion: file.version,
        text: file.text + "\n" + term + "\n",
      });
      const history = await f.call<KnowledgeCapabilityOutput<"wiki.history">>("wiki.history", { pageId: first.id });
      const edit = history[0]!;
      const before = new Date(Date.parse(edit.at) - 1).toISOString();
      expect(before > first.generatedAt).toBe(true);
      const search = (query: string, knownAt: string) =>
        f.call<Search>("knowledge.search", { view: "wiki", query, knownAt });
      expect(await search(term, before)).toMatchObject({ hits: [] });
      const prior = await search("铜湾", before);
      expect(prior.hits).toMatchObject([
        { ref: first.ref, historical: true, time: { recordedAt: first.generatedAt }, freshness: { state: "stale" } },
      ]);
      expect(prior.hits[0]!.snippet).not.toContain(term);
      expect(await f.invoke("knowledge.read", { ref: first.ref })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
      const old = await f.call<Read>("knowledge.read", {
        ref: first.ref,
        freshness: "allow_stale",
        section: "人工记录",
      });
      expect(old.historical).toBe(true);
      expect(old.content).not.toContain(term);
      expect(await search(term, edit.at)).toMatchObject({
        hits: [{ ref: edit.ref, time: { recordedAt: edit.at }, sourceRefs: [] }],
      });
      expect(await f.call<Read>("knowledge.read", { ref: edit.ref, section: "人工记录" })).toMatchObject({
        content: expect.stringContaining(term),
        time: { recordedAt: edit.at },
      });
      expect(await search("铜湾", new Date(Date.parse(first.generatedAt) - 1).toISOString())).toMatchObject({
        hits: [],
        coverage: { state: "partial", gaps: [expect.anything()] },
      });
    } finally {
      await f.close();
    }
  },
  durableWait(25_000),
);

test(
  "Wiki evidence follows complete generated lines in each section and cursor page",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-lines-"));
    const f = await fixture(dir.path);
    try {
      for (let i = 0; i < 6; i++) {
        const rel = `fact-${i}.md`;
        f.write(rel, `铜湾第 ${i} 项独立记录。\n` + (i === 0 ? "待核\n" : ""));
        await f.register(rel);
      }
      await f.configure();
      const { occurrenceId } = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId, state: "success" } });
      const topic = async () => (await f.pages()).find(({ title }) => title === "铜湾")!;
      const first = await topic();
      const file = await f.call<{ text: string; version: string }>("notes.read", { path: first.path });
      const { wiki } = WikiFrontmatterSchema.parse(parseFrontmatter(file.text).data);
      expect(first.sourceRefs).toHaveLength(6);
      expect(wiki.claimIds).toHaveLength(6);
      expect(wiki.rootEvidenceIds).toHaveLength(6);
      const check = (part: Read, from: number, to: number) => {
        const refs = first.sourceRefs.slice(from, to);
        expect(part.sourceRefs).toEqual(refs);
        expect(part.claimIds).toEqual(wiki.claimIds!.slice(from, to));
        expect(part.rootEvidenceIds).toEqual(wiki.rootEvidenceIds!.slice(from, to));
        expect(part.evidence).toEqual(refs.map((ref) => ({ ref, relation: "supports" })));
        expect(part.trust.independentRoots).toBe(refs.length);
        expect(part.evidenceStatus).toBe(refs.length ? "verified" : "none");
      };
      const picture = await f.call<Read>("knowledge.read", { ref: first.ref, section: "Current picture" });
      expect(picture.truncated).toBe(false);
      check(picture, 0, 5);
      expect(picture.content).not.toContain(first.sourceRefs[5]);
      check(await f.call<Read>("knowledge.read", { ref: first.ref, section: "相关问题" }), 0, 0);
      await f.call("notes.save", {
        path: first.path,
        expectedVersion: file.version,
        text: file.text + `\n人工摘录 [原句](${first.sourceRefs[5]})\n`,
      });
      const { ref } = await topic();
      expect(ref).not.toBe(first.ref);
      check(await f.call<Read>("knowledge.read", { ref, section: "人工记录" }), 0, 0);
      check(await f.call<Read>("knowledge.read", { ref, section: "Current picture" }), 0, 5);
      const entire = await f.call<Read>("knowledge.read", { ref, section: "关键结论" });
      expect(entire.truncated).toBe(false);
      check(entire, 0, 6);
      let offset = 0;
      let content = "";
      let cursor: string | undefined;
      do {
        const part = await f.call<Read>("knowledge.read", {
          ref,
          section: "关键结论",
          budget: { maxBytes: 2600 },
          cursor,
        });
        const refs = first.sourceRefs.filter((source) => part.content?.includes(source));
        expect(refs.length).toBeGreaterThan(0);
        expect(refs.length).toBeLessThan(6);
        check(part, offset, offset + refs.length);
        offset += refs.length;
        content += part.content;
        cursor = part.nextCursor;
        expect(part.truncated).toBe(!!cursor);
      } while (cursor);
      expect(offset).toBe(6);
      expect(content).toBe(entire.content);
    } finally {
      await f.close();
    }
  },
  durableWait(30_000),
);

test(
  "isolates failed and concurrent builds, preserves authored content, and reports three-way overrides",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-fences-"));
    let invalid = false;
    let hold: Promise<void> | undefined;
    let release: (() => void) | undefined;
    const f = await fixture(dir.path, async (request) => {
      if (request.stage === "organizer") await hold;
      if (invalid && request.stage === "extractor" && request.text?.includes("南港")) {
        const response = wikiReply(request) as { facts: Array<{ quote: string }> };
        response.facts[0]!.quote = "模型编造的片段";
        return response;
      }
      return wikiReply(request);
    });
    try {
      f.write("A.md", "铜湾目前开放。\n");
      f.write("B.md", "南港目前开放。\n");
      f.write("C.md", "星桥目前开放。\n");
      await f.register("C.md");
      const a = await f.register("A.md");
      const b = await f.register("B.md");
      await f.configure();
      invalid = true;
      await f.compile();
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({
        latestAttempt: { state: "partial", manifest: { expected: 3, processed: 2, failed: 1, skipped: 0 } },
        lastSuccessful: null,
      });
      expect((await f.call<Search>("knowledge.search", { view: "wiki", query: "铜湾" })).hits).toHaveLength(0);
      invalid = false;
      const complete = await f.compile({ mode: "rebuild" });
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: complete.occurrenceId, state: "success" } });
      const page = (await f.pages()).find((row) => row.title === "铜湾")!;
      const first = page.revision;
      const absolute = path.join(f.vault, page.path);
      const original = readFileSync(absolute, "utf8");

      hold = new Promise((resolve) => {
        release = resolve;
      });
      const before = f.provider.calls.length;
      const pending = await f.compile({ mode: "rebuild" });
      await expect
        .poll(() => f.provider.calls.slice(before).some((item) => item.stage === "organizer"), {
          timeout: publicationWait,
        })
        .toBe(true);
      const location = await f.call<{ version: string }>("notes.read", { path: page.path });
      const authored = original.replace("铜湾目前开放。", "人工核对铜湾。") + "\n人工笔记保留。\n";
      await f.call("notes.save", { path: page.path, text: authored, expectedVersion: location.version });
      release?.();
      hold = undefined;
      await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({
        latestAttempt: { occurrenceId: pending.occurrenceId, state: "failed" },
        lastSuccessful: { state: "success" },
      });
      expect(readFileSync(absolute, "utf8")).toBe(authored);

      const updated = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: updated.occurrenceId, state: "success" } });
      const later = (await f.pages()).find((row) => row.id === page.id)!;
      expect(later).toMatchObject({ override: true, previousRevision: first });
      expect(readFileSync(absolute, "utf8")).toContain("人工笔记保留。");
      expect(
        await f.call("wiki.diff", { pageId: page.id, fromRevision: first, toRevision: later.revision }),
      ).toMatchObject({
        diff: expect.stringContaining("人工核对铜湾。"),
      });

      hold = new Promise((resolve) => {
        release = resolve;
      });
      const count = f.provider.calls.length;
      const next = await f.compile({ mode: "rebuild" });
      await expect
        .poll(() => f.provider.calls.slice(count).some((item) => item.stage === "organizer"), {
          timeout: publicationWait,
        })
        .toBe(true);
      f.write("unknown.txt", "新文件刚刚进入集合候选。");
      release?.();
      hold = undefined;
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: next.occurrenceId, state: "failed" } });
      expect((await f.pages()).find((row) => row.id === page.id)?.revision).toBe(later.revision);

      hold = new Promise((resolve) => {
        release = resolve;
      });
      const cancelAt = f.provider.calls.length;
      const cancelled = await f.compile({ mode: "rebuild" });
      await expect
        .poll(() => f.provider.calls.slice(cancelAt).some((item) => item.stage === "organizer"), {
          timeout: publicationWait,
        })
        .toBe(true);
      await f.call("knowledge.jobs.cancel", { jobId: cancelled.runId }, randomUUID());
      release?.();
      hold = undefined;
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: cancelled.occurrenceId, state: "cancelled" } });
      expect((await f.pages()).find((row) => row.id === page.id)?.revision).toBe(later.revision);

      const memory = await f.call<KnowledgeCapabilityOutput<"memory.remember">>(
        "memory.remember",
        {
          type: "fact",
          scope: {},
          statement: "构建过程中遗忘的夹具事实",
        },
        randomUUID(),
      );
      const saved = await f.call<Read>("knowledge.read", { ref: memory.ref });
      const changes = [
        () =>
          f.call(
            "knowledge.sources.configure",
            {
              sourceId: b.sourceId,
              expectedRevision: b.configurationRevision,
              scope: { projectId: "另一个项目" },
              permissions,
            },
            randomUUID(),
          ),
        () =>
          f.call(
            "knowledge.sources.configure",
            {
              sourceId: a.sourceId,
              expectedRevision: a.configurationRevision,
              permissions: {},
            },
            randomUUID(),
          ),
        () =>
          f.call("memory.forget", { mode: "apply", ref: memory.ref, expectedRevision: saved.revision }, randomUUID()),
      ];
      for (const change of changes) {
        hold = new Promise((resolve) => {
          release = resolve;
        });
        const before = f.provider.calls.length;
        const run = await f.compile({ mode: "rebuild" });
        await expect
          .poll(() => f.provider.calls.slice(before).some((item) => item.stage === "organizer"), {
            timeout: publicationWait,
          })
          .toBe(true);
        await change();
        release?.();
        hold = undefined;
        await expect.poll(f.status, { timeout: publicationWait }).toMatchObject({
          latestAttempt: { occurrenceId: run.occurrenceId, state: "failed" },
          lastSuccessful: { occurrenceId: updated.occurrenceId },
        });
      }
    } finally {
      release?.();
      await f.close();
    }
  },
  durableWait(50_000),
);

test(
  "forgetting an exact Wiki passage preserves authored prose and rechecks the other passage in the same document",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-forget-"));
    const f = await fixture(dir.path);
    try {
      const phrase = "铜湾目前开放。";
      f.write("Shared.md", phrase + "\n南港目前开放。\n");
      await f.register("Shared.md");
      await f.configure();
      const first = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: first.occurrenceId, state: "success" } });
      const pages = await f.pages();
      const forgottenPage = pages.find((row) => row.title === "铜湾")!;
      const independentPage = pages.find((row) => row.title === "南港")!;
      const file = await f.call<{ text: string; version: string }>("notes.read", { path: forgottenPage.path });
      await f.call("notes.save", {
        path: forgottenPage.path,
        text: file.text + "\n人工注释保留。\n",
        expectedVersion: file.version,
      });

      const pending = {
        path: forgottenPage.path,
        text: file.text + "\n草稿手记。\n",
        baseVersion: file.version,
        wikiBaseText: file.text,
        expectedDraftVersion: null,
      };
      await f.call("notes.draft.save", pending);
      const drafts = path.join(f.vault, ".huhu", "drafts");
      const draft = path.join(
        drafts,
        readdirSync(drafts).find((name) => name.startsWith("note-"))!,
      );
      expect(readFileSync(draft, "utf8")).toContain(phrase);
      const saved = await f.call<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
        statement: "铜湾开放是当前安排。",
        type: "fact",
        scope: {},
        sourceRefs: forgottenPage.sourceRefs,
      });
      const memory = await f.call<Read>("knowledge.read", { ref: saved.ref });
      expect(memory.sourceRefs).toEqual(forgottenPage.sourceRefs);
      const deletion = await f.call<KnowledgeCapabilityOutput<"memory.forget">>("memory.forget", {
        mode: "apply",
        ref: memory.ref,
        expectedRevision: memory.revision,
      });
      if (deletion.mode !== "apply") throw new Error("missing deletion receipt");
      await f.waitForCleanup(deletion.cleanupId);
      expect(await f.invoke("knowledge.read", { ref: forgottenPage.sourceRefs[0] })).toMatchObject({ ok: false });
      expect((await f.call<Read>("knowledge.read", { ref: independentPage.sourceRefs[0] })).content).toBe(
        "南港目前开放。",
      );
      const retained = readFileSync(path.join(f.vault, forgottenPage.path), "utf8");
      expect(retained).toContain("人工注释保留。");
      const raw = readFileSync(draft, "utf8");
      expect(raw).not.toContain(phrase);
      const parked = StoredDraft.parse(JSON.parse(raw));
      // The unpublished page must remain inaccessible, even after its draft has been scrubbed.
      expect(await f.invoke("notes.draft.get", { path: forgottenPage.path })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(parked.text).toContain("草稿手记。");
      expect(parked.text).not.toContain(phrase);
      expect(parked.wikiBaseText).toBeDefined();
      expect(parked.wikiBaseText).not.toContain(phrase);
      expect(retained).not.toContain(phrase);
      expect(readFileSync(path.join(f.vault, "Shared.md"), "utf8")).toContain(phrase);
      const zip = path.join(dir.path, "wiki-backup.zip");
      const targetDir = path.join(dir.path, "restored");
      await f.call("vault.exportPackage", { dest: zip });
      await f.call("vault.importPackage", { zipPath: zip, targetDir });
      const restored = readFileSync(path.join(targetDir, forgottenPage.path), "utf8");
      expect(restored).toContain("人工注释保留。");
      expect(restored).not.toContain(phrase);
    } finally {
      await f.close();
    }
  },
  durableWait(30_000),
);

test(
  "a mixed collection checkpoints extraction, reports coverage, and only reviews newly affected topics",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-mixed-"));
    const f = await fixture(dir.path);
    // The two multi-page publications each outlive a single extraction checkpoint.
    const batchWait = durableWait(12_000, 130_000);
    try {
      const selected: string[] = [];
      for (let index = 0; index < 17; index++) {
        const rel = `input-${index}.${index % 2 ? "txt" : "md"}`;
        const topic = index % 3 === 0 ? "铜湾" : index % 3 === 1 ? "南港" : "星桥";
        f.write(rel, topic + " 观察记录 " + index + "。\n");
        selected.push((await f.register(rel)).sourceId);
      }
      f.write("report.pdf", "%PDF-1.4\nfixture only");
      await f.register("report.pdf");
      await f.configure();
      const start = performance.now();
      const first = await f.compile();
      await expect.poll(f.status, { timeout: batchWait }).toMatchObject({
        latestAttempt: {
          occurrenceId: first.occurrenceId,
          state: "partial",
          work: { extracted: 12, backlog: 5 },
        },
      });
      expect(await f.pages()).toHaveLength(0);
      const resume = await f.compile();
      await expect.poll(f.status, { timeout: batchWait }).toMatchObject({
        latestAttempt: {
          occurrenceId: resume.occurrenceId,
          state: "partial",
          freshness: { state: "unknown", processedThrough: null },
          manifest: { expected: 18, processed: 17, skipped: 1 },
          work: { extracted: 5, reused: 12, backlog: 0 },
          coverage: { state: "partial", gaps: [expect.objectContaining({ reason: "当前 Wiki 解析器不支持此格式" })] },
        },
      });
      const initialMs = Math.round(performance.now() - start);
      const initialCalls = f.provider.calls.length;
      expect(f.provider.calls.filter(({ stage }) => stage === "extractor")).toHaveLength(17);
      const before = await f.pages();
      const unaffected = before.find(({ title }) => title === "南港")!;
      const originalTopic = before.find(({ title }) => title === "铜湾")!;
      const referringPages = (await f.call<WikiPages>("wiki.pages", { sourceId: selected[0] })).pages;
      expect(referringPages.map(({ ref }) => ref)).toContain(originalTopic.ref);
      expect(referringPages.map(({ ref }) => ref)).not.toContain(unaffected.ref);
      const priorBytes = readFileSync(path.join(f.vault, unaffected.path), "utf8");
      const priorCalls = f.provider.calls.length;
      f.write("late.md", "铜湾已经关闭。\n");
      selected.push((await f.register("late.md")).sourceId);
      expect((await f.call<Search>("knowledge.search", { view: "wiki", query: "铜湾" })).freshness.state).not.toBe(
        "current",
      );
      const startUpdate = performance.now();
      const update = await f.compile();
      await expect.poll(f.status, { timeout: batchWait }).toMatchObject({
        latestAttempt: {
          occurrenceId: update.occurrenceId,
          state: "partial",
          work: { extracted: 1, reused: 17, backlog: 0, reviewedTopics: 1 },
        },
      });
      const changed = await f.pages();
      expect(changed.find(({ id }) => id === unaffected.id)?.revision).toBe(unaffected.revision);
      expect(readFileSync(path.join(f.vault, unaffected.path), "utf8")).toBe(priorBytes);
      expect(changed.find(({ id }) => id === originalTopic.id)?.revision).not.toBe(originalTopic.revision);
      expect(f.provider.calls.slice(priorCalls).filter(({ stage }) => stage === "extractor")).toHaveLength(1);
      expect(await f.call("wiki.lint")).toMatchObject({
        diagnostics: expect.arrayContaining([expect.objectContaining({ code: "CONFLICT" })]),
      });
      console.info(
        JSON.stringify({
          initialMs,
          updateMs: Math.round(performance.now() - startUpdate),
          initialSources: 18,
          initialExtractorCalls: 17,
          firstBatchBacklog: 5,
          incrementalExtractorCalls: 1,
          incrementalTopics: 1,
          initialModelCalls: initialCalls,
          incrementalModelCalls: f.provider.calls.length - priorCalls,
        }),
      );

      const oldPageRefs = changed.map(({ ref }) => ref);
      const shadow = await f.compile({ mode: "rebuild", sourceIds: selected });
      await expect.poll(f.status, { timeout: batchWait }).toMatchObject({
        latestAttempt: {
          occurrenceId: shadow.occurrenceId,
          state: "partial",
          work: { extracted: 12, backlog: 6 },
        },
      });
      expect((await f.pages()).map(({ ref }) => ref)).toEqual(oldPageRefs);
      // Resume without a source argument. The pending rebuild owns the original selection.
      const finish = await f.compile();
      await expect.poll(f.status, { timeout: batchWait }).toMatchObject({
        lastSuccessful: {
          occurrenceId: finish.occurrenceId,
          state: "success",
          manifest: { expected: 18, processed: 18, skipped: 0 },
          work: { extracted: 6, reused: 12, backlog: 0 },
        },
      });
    } finally {
      await f.close();
    }
  },
  durableWait(60_000, 480_000),
);

test(
  "Wiki restore publishes a new authorized revision, preserves authored text, and rejects revoked proof",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-rollback-"));
    let alternate = false;
    const f = await fixture(dir.path, (request) => {
      const reply = wikiReply(request);
      if (alternate && request.stage === "extractor" && reply && "facts" in reply && reply.facts) {
        for (const fact of reply.facts) fact.statement = "铜湾允许通行。";
      }
      return reply;
    });
    try {
      f.write("A.md", "铜湾目前开放。\n");
      const registered = await f.register("A.md");
      await f.configure();
      const initial = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: initial.occurrenceId, state: "success" } });
      const first = (await f.pages()).find(({ title }) => title === "铜湾")!;
      const note = await f.call<{ text: string; version: string }>("notes.read", { path: first.path });
      await f.call("notes.save", {
        path: first.path,
        expectedVersion: note.version,
        text: note.text + "\n独立人工段落。\n",
      });
      const authored = (await f.pages()).find(({ id }) => id === first.id)!;
      expect(authored.revision).not.toBe(first.revision);
      const search = await f.call<Search>("knowledge.search", { query: "独立人工段落", view: "wiki" });
      expect(search.hits).toMatchObject([{ ref: authored.ref, sourceRefs: [], claimIds: [], rootEvidenceIds: [] }]);
      const section = await f.call<Read>("knowledge.read", { ref: authored.ref, section: "人工记录" });
      expect(section.content).toContain("独立人工段落");
      expect(section.sourceRefs).toEqual([]);
      alternate = true;
      const next = await f.compile({ mode: "rebuild" });
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: next.occurrenceId, state: "success" } });
      const latest = (await f.pages()).find(({ id }) => id === first.id)!;
      expect(latest.revision).not.toBe(first.revision);
      expect(await f.call("wiki.history", { pageId: latest.id })).toMatchObject([
        { ref: latest.ref, current: true },
        { ref: authored.ref, current: false },
        { ref: first.ref, current: false },
      ]);
      const input = { ref: first.ref, expectedRevision: latest.revision };
      const restored = await f.call<KnowledgeCapabilityOutput<"wiki.restore">>("wiki.restore", input, randomUUID());
      expect(restored.ref).not.toBe(first.ref);
      expect(restored.ref).not.toBe(latest.ref);
      const text = readFileSync(path.join(f.vault, first.path), "utf8");
      expect(text).toContain("铜湾目前开放。");
      expect(text).toContain("独立人工段落。");
      expect(text).not.toContain("铜湾允许通行。");
      expect(await f.invoke("wiki.restore", input, randomUUID())).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
      await f.call(
        "knowledge.sources.configure",
        { sourceId: registered.sourceId, expectedRevision: registered.configurationRevision, permissions: {} },
        randomUUID(),
      );
      expect(
        await f.invoke(
          "wiki.restore",
          { ref: latest.ref, expectedRevision: decodeKnowledgeRef(restored.ref!).revision },
          randomUUID(),
        ),
      ).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    } finally {
      await f.close();
    }
  },
  durableWait(35_000),
);

function git(root: string, ...args: string[]) {
  return execFileSync("git", ["-C", root, "-c", "core.quotepath=false", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Wiki fixture",
      GIT_AUTHOR_EMAIL: "wiki@fixture",
      GIT_COMMITTER_NAME: "Wiki fixture",
      GIT_COMMITTER_EMAIL: "wiki@fixture",
    },
  });
}

test(
  "Git sync filters Wiki by export purpose, verifies pending ancestors, and prunes forgotten content from the new tip",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-sync-"));
    const f = await fixture(dir.path);
    const remote = path.join(dir.path, "remote.git");
    mkdirSync(remote);
    git(remote, "init", "--bare", "--initial-branch=main");
    try {
      await f.call("plugins.setEnabled", { id: "versioning", enabled: true });
      git(f.vault, "init", "--initial-branch=main");
      const restricted = "铜湾目前开放，唯一同步标记。";
      f.write("A.md", restricted + "\n");
      f.write("B.md", "南港目前开放。\n");
      const first = await f.register("A.md", { ...permissions, export: false });
      await f.register("B.md");
      await f.configure();
      const initial = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: initial.occurrenceId, state: "success" } });
      const authoredPage = (await f.pages()).find(({ title }) => title === "铜湾")!;
      const independent = (await f.pages()).find(({ title }) => title === "南港")!;
      f.write("Wiki/ordinary.md", "# 普通文件夹内的笔记\n");
      f.write("Evidence/ordinary.md", "# 用户自建目录\n");
      await f.call("sync.update", { remote, branch: "main", mode: "off" });
      expect(await f.call("sync.get")).toMatchObject({
        mode: "off",
        periodics: { pull: { intent: "paused" }, sync: { intent: "paused" } },
      });
      const review = (mode: "push" | "pull") =>
        f.call<{ push: string[]; skipped: Array<{ path: string; reason: string }>; confirmation: { id: string } }>(
          "sync.preview",
          {
            mode,
          },
        );
      const push = (confirmationId: string) => f.call("sync.run", { mode: "push", confirmationId });
      const preview = await review("push");
      expect(preview.skipped).toEqual(
        expect.arrayContaining([{ path: authoredPage.path, reason: expect.stringContaining("缺少当前导出许可") }]),
      );
      await push(preview.confirmation.id);
      const remoteFiles = () => git(remote, "ls-tree", "-r", "--name-only", "main").trim().split("\n");
      expect(remoteFiles()).toEqual(
        expect.arrayContaining(["Wiki/ordinary.md", "Evidence/ordinary.md", independent.path]),
      );
      expect(remoteFiles()).not.toContain(authoredPage.path);
      expect(remoteFiles()).not.toContain("A.md");
      expect(
        remoteFiles().some(
          (file) => file.startsWith(".huhu/knowledge/evidence/") || file.startsWith(".huhu/knowledge/state/"),
        ),
      ).toBe(false);
      expect(
        await f.call(
          "knowledge.sources.configure",
          { sourceId: first.sourceId, expectedRevision: first.configurationRevision, permissions },
          randomUUID(),
        ),
      ).toMatchObject({ sourceId: first.sourceId });
      const config = await f.call<{ exclude: string[] }>("sync.get");
      await f.call("sync.update", { exclude: [...config.exclude, "/" + authoredPage.path] });
      const filtered = await review("push");
      expect(filtered.push).toContain("A.md");
      expect(filtered.skipped).toContainEqual({
        path: authoredPage.path,
        reason: "匹配排除规则 /" + authoredPage.path,
      });
      await push(filtered.confirmation.id);
      expect(remoteFiles()).not.toContain(authoredPage.path);
      expect(remoteFiles()).toContain("A.md");
      expect(remoteFiles()).toContain("Wiki/ordinary.md");
      await f.call("sync.update", { exclude: config.exclude });
      await push((await review("push")).confirmation.id);
      const oldRemote = git(remote, "rev-parse", "main").trim();
      expect(git(remote, "show", `${oldRemote}:${authoredPage.path}`)).toContain(restricted);
      const note = await f.call<{ text: string; version: string }>("notes.read", { path: authoredPage.path });
      await f.call("notes.save", {
        path: authoredPage.path,
        text: note.text + "\n这段人工备注保留在本机。\n",
        expectedVersion: note.version,
      });
      const mem = await f.call<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
        statement: restricted,
        type: "fact",
        scope: {},
        sourceRefs: authoredPage.sourceRefs,
      });
      const read = await f.call<Read>("knowledge.read", { ref: mem.ref });
      const forgotten = await f.call<KnowledgeCapabilityOutput<"memory.forget">>("memory.forget", {
        mode: "apply",
        ref: read.ref,
        expectedRevision: read.revision,
      });
      if (forgotten.mode !== "apply") throw new Error("missing deletion receipt");
      await f.waitForCleanup(forgotten.cleanupId);
      const cleanup = await f.compile();
      await expect
        .poll(f.status, { timeout: publicationWait })
        .toMatchObject({ latestAttempt: { occurrenceId: cleanup.occurrenceId, state: "success" } });
      await push((await review("push")).confirmation.id);
      expect(remoteFiles()).not.toContain(authoredPage.path);
      expect(remoteFiles()).toContain(independent.path);
      expect(readFileSync(path.join(f.vault, authoredPage.path), "utf8")).toContain("这段人工备注保留在本机。");
      expect(git(remote, "show", `${oldRemote}:${authoredPage.path}`)).toContain(restricted);
      const cleanTip = git(remote, "rev-parse", "main").trim();
      f.write("Archive/renamed.md", git(remote, "show", `${oldRemote}:${authoredPage.path}`));
      git(f.vault, "add", "--", "Archive/renamed.md");
      git(f.vault, "commit", "-m", "unpublished managed draft");
      rmSync(path.join(f.vault, "Archive/renamed.md"));
      // Outgoing history is checked before a workbench confirmation can be issued.
      expect(await f.invoke("sync.preview", { mode: "push" })).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED", message: expect.stringContaining("Archive/renamed.md") },
      });
      expect(git(remote, "rev-parse", "main").trim()).toBe(cleanTip);
      const sender = path.join(dir.path, "sender");
      git(dir.path, "clone", "-q", remote, sender);
      writeFileSync(path.join(sender, "remote-wiki.md"), git(remote, "show", `${oldRemote}:${authoredPage.path}`));
      git(sender, "add", "remote-wiki.md");
      git(sender, "commit", "-m", "incoming unknown publication");
      git(sender, "push", "origin", "main");
      const incoming = await review("pull");
      expect(await f.invoke("sync.run", { mode: "pull", confirmationId: incoming.confirmation.id })).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED", message: expect.stringContaining("remote-wiki.md") },
      });
      expect(existsSync(path.join(f.vault, "remote-wiki.md"))).toBe(false);
    } finally {
      await f.close();
    }
  },
  durableWait(70_000),
);
