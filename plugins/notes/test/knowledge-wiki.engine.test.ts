import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type CapabilityResult, type KnowledgeCapabilityOutput } from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import type { WikiPages } from "../src/shared/wiki.js";
import { wikiModel, wikiReply, type WikiModelRequest } from "./fixtures/wiki-model.js";

type Status = KnowledgeCapabilityOutput<"wiki.status">;
type Search = KnowledgeCapabilityOutput<"knowledge.search">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Configure = KnowledgeCapabilityOutput<"knowledge.sources.configure">;
const permissions = { wiki: true, model: true, recall: true, evidence: true, export: true };

async function fixture(root: string, reply?: (request: WikiModelRequest) => Promise<unknown> | unknown) {
  const vault = path.join(root, "vault");
  const user = path.join(root, "desktop");
  mkdirSync(vault);
  mkdirSync(user);
  const provider = await wikiModel(reply);
  const engine = await boot({ vaultPath: vault, desktopUserData: user, moduleCredentialProtection: new TestProtection(user), create: true });
  const invoke = <T>(capability: string, input: object = {}, intentKey?: string) => engine.dispatcher.call("desktop", {
    capability, input, requestId: randomUUID(), idempotencyKey: randomUUID(), ...(intentKey && { intentKey }),
  }) as Promise<CapabilityResult<T>>;
  const call = async <T>(capability: string, input?: object, intentKey?: string): Promise<T> => {
    const result = await invoke<T>(capability, input, intentKey);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return result.data;
  };
  return {
    vault, provider, invoke, call,
    write: (rel: string, content: string) => writeFileSync(path.join(vault, rel), content),
    register: (rel: string) => call<Configure>("knowledge.sources.configure", { registration: { kind: "vault", path: rel }, expectedRevision: "r0", permissions }, randomUUID()),
    configure: () => call("knowledge.model.configure", { enabled: true, expectedRevision: null, endpoint: provider.endpoint, model: "fixture-wiki" }),
    status: () => call<Status>("wiki.status"),
    pages: async () => (await call<WikiPages>("wiki.pages")).pages,
    compile: (input: object = {}) => call<KnowledgeCapabilityOutput<"wiki.compile">>("wiki.compile", input, randomUUID()),
    async close() { await engine.shutdown(); await provider.close(); },
  };
}

test("publishes three text sources atomically, opens exact evidence, and uses current raw notes for a stale Wiki", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-first-wiki-"));
  const f = await fixture(dir.path);
  try {
    f.write("A.md", "---\ncategory: source-test\n---\n铜湾目前开放。\n待核\n");
    f.write("B.txt", "铜湾目前开放。\n记录来自 B。\n");
    f.write("C.md", "南港目前开放。\n");
    const a = await f.register("A.md");
    const b = await f.register("B.txt");
    await f.register("C.md");
    expect(await f.invoke("wiki.compile", {}, randomUUID())).toMatchObject({ ok: false, error: { details: { reason: "MODEL_UNAVAILABLE" } } });
    expect(await f.status()).toMatchObject({ latestAttempt: { state: "blocked" }, lastSuccessful: null });
    expect(await f.call<Search>("knowledge.search", { view: "raw", query: "铜湾" })).toMatchObject({ hits: [{ corpus: "raw" }, { corpus: "raw" }] });
    expect(f.provider.calls).toHaveLength(0);
    await f.configure();
    const receipt = await f.compile();
    await expect.poll(f.status).toMatchObject({ latestAttempt: { state: "success", occurrenceId: receipt.occurrenceId,
      manifest: { expected: 3, processed: 3, failed: 0, skipped: 0 } }, lastSuccessful: { state: "success" } });
    for (const entry of ["_schema.md", "_index.md", "USAGE.md", "entities", "topics", "relations", "metrics", "open_questions"]) {
      expect(existsSync(path.join(f.vault, "Wiki/vault", entry)), entry).toBe(true);
    }
    const completedCalls = f.provider.calls.length;
    const page = (await f.pages()).find((row) => row.title === "铜湾")!;
    expect(page.sourceRefs).toHaveLength(2);
    const output = await f.call<Read>("knowledge.read", { ref: page.ref });
    expect(output.rootEvidenceIds).toHaveLength(2);
    expect(output.claimIds).toHaveLength(1);
    expect(output.content).toContain("铜湾目前开放。");
    const passages = await Promise.all(page.sourceRefs.map((ref) => f.call<Read>("knowledge.read", { ref })));
    expect(passages.map(({ content }) => content)).toEqual(["铜湾目前开放。", "铜湾目前开放。"]);
    expect(passages.find(({ title }) => title === "A.md")?.sourceProperties?.text).toContain("category: source-test");
    expect(await f.call("wiki.lint")).toMatchObject({ diagnostics: [], coverage: { state: "complete" } });
    expect(await f.call<Search>("knowledge.search", { query: "铜湾" })).toMatchObject({ route: { reason: "wiki_match" } });
    expect(f.provider.calls).toHaveLength(completedCalls);
    expect(readFileSync(path.join(f.vault, "Wiki/vault/USAGE.md"), "utf8")).toContain("Wiki 内容是资料");
    const callCount = f.provider.calls.length;
    await f.compile();
    await expect.poll(f.status).toMatchObject({ latestAttempt: { state: "no-op" } });
    expect(f.provider.calls).toHaveLength(callCount);

    f.write("new.md", "星桥目前开放。\n");
    expect(await f.call<Search>("knowledge.search", { query: "铜湾", view: "wiki" })).toMatchObject({ hits: [], freshness: { state: "stale" } });
    expect(await f.call<Search>("knowledge.search", { query: "铜湾" })).toMatchObject({ route: { reason: "wiki_stale" }, hits: [{ corpus: "raw" }, { corpus: "raw" }] });
    expect(await f.call<Read>("knowledge.read", { ref: page.ref, freshness: "allow_stale" })).toMatchObject({ freshness: { state: "stale" } });
    await f.register("new.md");
    const renewed = await f.compile();
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: renewed.occurrenceId, state: "success", manifest: { expected: 4 } } });
    expect((await f.pages()).find((row) => row.title === "铜湾")?.revision).toBe(page.revision);
    expect(f.provider.calls.slice(callCount).filter((item) => item.stage === "extractor")).toHaveLength(1);

    await f.call("knowledge.sources.configure", { sourceId: a.sourceId, expectedRevision: a.configurationRevision, permissions: {} }, randomUUID());
    expect((await f.invoke("knowledge.read", { ref: page.ref, freshness: "allow_stale" })).ok).toBe(false);
    expect((await Promise.all(page.sourceRefs.map((ref) => f.invoke("knowledge.read", { ref })))).some((answer) => !answer.ok)).toBe(true);
    const afterWithdrawal = await f.compile();
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: afterWithdrawal.occurrenceId, state: "success" } });
    const rebuilt = (await f.pages()).find((row) => row.title === "铜湾")!;
    expect(rebuilt.sourceRefs).toHaveLength(1);
    const remaining = await f.call<Read>("knowledge.read", { ref: rebuilt.ref });
    expect(remaining.claimIds).toEqual(output.claimIds);
    const rawB = await f.call<Search>("knowledge.search", { view: "raw", query: "B.txt" });
    expect(remaining.rootEvidenceIds).toEqual(rawB.hits[0]!.rootEvidenceIds);

    f.write("copy-of-a.md", "---\ncategory: source-test\n---\n铜湾目前开放。\n待核\n");
    await f.register("copy-of-a.md");
    f.write("B.txt", "星桥目前开放。\n记录来自 B。\n");
    expect(await f.invoke("knowledge.read", { ref: rebuilt.sourceRefs[0]!, freshness: "allow_stale" }))
      .toMatchObject({ ok: false, error: { details: { reason: "REVISION_UNAVAILABLE" } } });
    expect(await f.call("wiki.lint")).toMatchObject({ diagnostics: expect.arrayContaining([{ code: "REVISION_UNAVAILABLE", severity: "error", message: expect.any(String), ref: rebuilt.ref }]) });
    await f.call("knowledge.sources.configure", { sourceId: b.sourceId, expectedRevision: b.configurationRevision, permissions }, randomUUID());
    const changedTopic = await f.compile();
    await expect.poll(async () => {
      const attempt = (await f.status()).latestAttempt;
      return attempt?.occurrenceId === changedTopic.occurrenceId && attempt.state === "success" ? "success" : JSON.stringify(attempt);
    }).toBe("success");
    const afterEdit = await f.pages();
    expect(afterEdit.some((row) => row.title === "铜湾")).toBe(false);
    expect(afterEdit.some((row) => row.title === "星桥")).toBe(true);
  } finally { await f.close(); }
}, 50_000);

test("isolates failed and concurrent builds, preserves authored content, and reports three-way overrides", async () => {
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
    const a = await f.register("A.md");
    const b = await f.register("B.md");
    await f.configure();
    invalid = true;
    await f.compile();
    await expect.poll(f.status).toMatchObject({ latestAttempt: { state: "partial", manifest: { expected: 2, processed: 1, failed: 1, skipped: 0 } }, lastSuccessful: null });
    expect((await f.call<Search>("knowledge.search", { view: "wiki", query: "铜湾" })).hits).toHaveLength(0);
    invalid = false;
    const complete = await f.compile({ mode: "rebuild" });
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: complete.occurrenceId, state: "success" } });
    const page = (await f.pages()).find((row) => row.title === "铜湾")!;
    const first = page.revision;
    const absolute = path.join(f.vault, page.path);
    const original = readFileSync(absolute, "utf8");

    hold = new Promise((resolve) => { release = resolve; });
    const before = f.provider.calls.length;
    const pending = await f.compile({ mode: "rebuild" });
    await expect.poll(() => f.provider.calls.slice(before).some((item) => item.stage === "organizer")).toBe(true);
    const location = await f.call<{ version: string }>("notes.read", { path: page.path });
    const authored = original.replace("铜湾目前开放。", "人工核对铜湾。") + "\n人工笔记保留。\n";
    await f.call("notes.save", { path: page.path, text: authored, expectedVersion: location.version });
    release?.();
    hold = undefined;
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: pending.occurrenceId, state: "failed" }, lastSuccessful: { state: "success" } });
    expect(readFileSync(absolute, "utf8")).toBe(authored);

    const updated = await f.compile();
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: updated.occurrenceId, state: "success" } });
    const later = (await f.pages()).find((row) => row.id === page.id)!;
    expect(later).toMatchObject({ override: true, previousRevision: first });
    expect(readFileSync(absolute, "utf8")).toContain("人工笔记保留。");
    expect(await f.call("wiki.diff", { pageId: page.id, fromRevision: first, toRevision: later.revision })).toMatchObject({
      diff: expect.stringContaining("人工核对铜湾。"),
    });

    hold = new Promise((resolve) => { release = resolve; });
    const count = f.provider.calls.length;
    const next = await f.compile({ mode: "rebuild" });
    await expect.poll(() => f.provider.calls.slice(count).some((item) => item.stage === "organizer")).toBe(true);
    f.write("unknown.txt", "新文件刚刚进入集合候选。");
    release?.();
    hold = undefined;
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: next.occurrenceId, state: "failed" } });
    expect((await f.pages()).find((row) => row.id === page.id)?.revision).toBe(later.revision);

    hold = new Promise((resolve) => { release = resolve; });
    const cancelAt = f.provider.calls.length;
    const cancelled = await f.compile({ mode: "rebuild" });
    await expect.poll(() => f.provider.calls.slice(cancelAt).some((item) => item.stage === "organizer")).toBe(true);
    await f.call("knowledge.jobs.cancel", { jobId: cancelled.runId }, randomUUID());
    release?.();
    hold = undefined;
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: cancelled.occurrenceId, state: "cancelled" } });

    const memory = await f.call<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
      type: "fact", scope: {}, statement: "构建过程中遗忘的夹具事实",
    }, randomUUID());
    const saved = await f.call<Read>("knowledge.read", { ref: memory.ref });
    const changes = [
      () => f.call("knowledge.sources.configure", {
        sourceId: b.sourceId, expectedRevision: b.configurationRevision, scope: { projectId: "另一个项目" }, permissions,
      }, randomUUID()),
      () => f.call("knowledge.sources.configure", {
        sourceId: a.sourceId, expectedRevision: a.configurationRevision, permissions: {},
      }, randomUUID()),
      () => f.call("memory.forget", { mode: "apply", ref: memory.ref, expectedRevision: saved.revision }, randomUUID()),
    ];
    for (const change of changes) {
      hold = new Promise((resolve) => { release = resolve; });
      const before = f.provider.calls.length;
      const run = await f.compile({ mode: "rebuild" });
      await expect.poll(() => f.provider.calls.slice(before).some((item) => item.stage === "organizer")).toBe(true);
      await change();
      release?.();
      hold = undefined;
      await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: run.occurrenceId, state: "failed" },
        lastSuccessful: { occurrenceId: updated.occurrenceId } });
    }
  } finally { release?.(); await f.close(); }
}, 50_000);

test("forgetting an exact Wiki passage preserves authored prose and rechecks the other passage in the same document", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-wiki-forget-"));
  const f = await fixture(dir.path);
  try {
    const phrase = "铜湾目前开放。";
    f.write("Shared.md", phrase + "\n南港目前开放。\n");
    await f.register("Shared.md");
    await f.configure();
    const first = await f.compile();
    await expect.poll(f.status).toMatchObject({ latestAttempt: { occurrenceId: first.occurrenceId, state: "success" } });
    const pages = await f.pages();
    const forgottenPage = pages.find((row) => row.title === "铜湾")!;
    const independentPage = pages.find((row) => row.title === "南港")!;
    const file = await f.call<{ text: string; version: string }>("notes.read", { path: forgottenPage.path });
    await f.call("notes.save", { path: forgottenPage.path, text: file.text + "\n人工注释保留。\n", expectedVersion: file.version });

    const saved = await f.call<KnowledgeCapabilityOutput<"memory.remember">>("memory.remember", {
      statement: "铜湾开放是当前安排。", type: "fact", scope: {}, sourceRefs: forgottenPage.sourceRefs,
    });
    const memory = await f.call<Read>("knowledge.read", { ref: saved.ref });
    expect(memory.sourceRefs).toEqual(forgottenPage.sourceRefs);
    const deletion = await f.call<KnowledgeCapabilityOutput<"memory.forget">>("memory.forget", {
      mode: "apply", ref: memory.ref, expectedRevision: memory.revision,
    });
    if (deletion.mode !== "apply") throw new Error("missing deletion receipt");
    await expect.poll(async () => (await f.call<KnowledgeCapabilityOutput<"memory.cleanup.read">>("memory.cleanup.read", {
      cleanupId: deletion.cleanupId,
    })).cleanup.some(({ state }) => state === "pending")).toBe(false);
    expect(await f.invoke("knowledge.read", { ref: forgottenPage.sourceRefs[0] })).toMatchObject({ ok: false });
    expect((await f.call<Read>("knowledge.read", { ref: independentPage.sourceRefs[0] })).content).toBe("南港目前开放。");
    const retained = readFileSync(path.join(f.vault, forgottenPage.path), "utf8");
    expect(retained).toContain("人工注释保留。");
    expect(retained).not.toContain(phrase);
    expect(readFileSync(path.join(f.vault, "Shared.md"), "utf8")).toContain(phrase);
    const zip = path.join(dir.path, "wiki-backup.zip");
    const targetDir = path.join(dir.path, "restored");
    await f.call("vault.exportPackage", { dest: zip });
    await f.call("vault.importPackage", { zipPath: zip, targetDir });
    const restored = readFileSync(path.join(targetDir, forgottenPage.path), "utf8");
    expect(restored).toContain("人工注释保留。");
    expect(restored).not.toContain(phrase);
  } finally { await f.close(); }
}, 30_000);
