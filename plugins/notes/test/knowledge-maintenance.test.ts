import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { encodeKnowledgeRef, type KnowledgeSource } from "@huhu/contracts";
import { expect, test } from "vitest";
import { collectionId } from "../src/engine/knowledge/documents.js";
import { knowledgeRecordStep } from "../src/engine/knowledge/catalog.js";
import { readMaintenanceEvidence, type MaintenanceEvidence } from "../src/engine/knowledge/maintenance-evidence.js";
import { consolidateRows, coreWrites } from "../src/engine/knowledge/maintenance-policy.js";
import { MaintenanceWork, maintenanceFingerprint } from "../src/engine/knowledge/maintenance-work.js";
import { memoryRef, type MemoryRecord } from "../src/engine/knowledge/memory.js";
import { memoryUse, memoryUseWrites } from "../src/engine/knowledge/memory-use.js";
import { hashKnowledgeBytes, vaultEvidenceRoot } from "../src/engine/knowledge/normalize-source.js";
import { repeatedWorkflow, writeSkillDraft } from "../src/engine/knowledge/skill-drafts.js";
import { KNOWLEDGE_DIR } from "../src/engine/knowledge/publication.js";
import { durableWait } from "./fixtures/durable-wait.js";
import { knowledgeFixture } from "./fixtures/knowledge.js";

const now = Date.parse("2026-12-01T12:00:00Z");
const at = new Date(now).toISOString();
const day = 86_400_000;
const row = (id: string, patch: Partial<MemoryRecord> = {}): MemoryRecord => ({
  id: "mem-" + id.padEnd(5, "0"),
  revision: "r1",
  path: ".huhu/knowledge/wiki/" + collectionId("vault-example01", { projectId: "p" }) + "/memories/" + id + ".md",
  statement: "项目使用 Qt6",
  scope: { projectId: "p" },
  sourceRefs: [],
  validFrom: null,
  validTo: null,
  recordedAt: at,
  origin: "owner",
  type: "decision",
  status: "active",
  core: false,
  confirmed: true,
  fact: { subject: "项目", attribute: "界面框架" },
  ...patch,
});

test(
  "maintenance resumes an expired durable lease, fences an old worker and commits a checkpoint once",
  { timeout: durableWait(5_000) },
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-maintenance-work-"));
    let clock = now;
    const f = knowledgeFixture(dir.path);
    const key = maintenanceFingerprint(["consolidate", "scope", "r1"]);
    const first = new MaintenanceWork(f.catalog.writer, () => clock);
    const stale = await first.claim(f.catalog.writer.snapshot(), key, "first", 20_000, 500, () => true);
    expect(stale?.work.attempt).toBe(1);
    const secondCatalog = knowledgeFixture(dir.path).catalog;
    const second = new MaintenanceWork(secondCatalog.writer, () => clock);
    expect(await second.claim(secondCatalog.writer.snapshot(), key, "second", 20_000, 500, () => true)).toBeUndefined();
    clock += 45_001;
    const next = await second.claim(secondCatalog.writer.snapshot(), key, "second", 20_000, 500, () => true);
    expect(next?.work.attempt).toBe(2);
    const write = knowledgeRecordStep(KNOWLEDGE_DIR + "/test-maintenance/checkpoint.json", { last: "batch-1" }, null);
    await expect(
      first.settle(stale!, "retry", { calls: 0, chargedTokens: 0 }, [], [], () => true),
    ).resolves.toBeUndefined();
    await expect(
      first.settle(stale!, "committed", { calls: 1, chargedTokens: 100 }, [], [write], () => true),
    ).resolves.toBeUndefined();
    expect(secondCatalog.writer.snapshot().read(write.path)).toBeNull();
    expect(second.state(secondCatalog.writer.snapshot(), key)).toMatchObject({
      token: next!.work.token,
      state: "leased",
    });
    await second.settle(next!, "committed", { calls: 1, chargedTokens: 50 }, [], [write], () => true);
    const view = secondCatalog.writer.snapshot();
    expect(view.read(write.path)).not.toBeNull();
    expect(second.result(view, "second")).toMatchObject({
      state: "committed",
      maintenance: { usage: { calls: 1, chargedTokens: 50, dayTokens: 550 } },
    });
    expect(await second.claim(view, key, "repeat", 20_000, 500, () => true)).toBeUndefined();
  },
);

test(
  "failures leave the input pending through retry and publish dead letter without a checkpoint",
  { timeout: durableWait(5_000) },
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-maintenance-retry-"));
    const f = knowledgeFixture(dir.path);
    let clock = now;
    const work = new MaintenanceWork(f.catalog.writer, () => clock);
    const snapshot = () => f.catalog.writer.snapshot();
    for (let attempt = 1; attempt <= 3; attempt++) {
      const lease = await work.claim(snapshot(), "job", "occurrence-" + attempt, 10_000, 500, () => true);
      expect(lease?.work.attempt).toBe(attempt);
      await work.settle(lease!, "retry", { calls: 1, chargedTokens: 30 }, [], [], () => true, "timeout");
      clock += 90_000;
    }
    expect(work.state(snapshot(), "job")?.state).toBe("dead-letter");
    expect(work.result(snapshot(), "occurrence-3")).toMatchObject({
      state: "dead-letter",
      maintenance: { reason: "timeout", usage: { dayTokens: 90 } },
    });
    expect(await work.claim(snapshot(), "job", "repeat", 10_000, 500, () => true)).toBeUndefined();
  },
);

test(
  "only the final archive step advances consumption across budget exhaustion and restart",
  { timeout: durableWait(8_000) },
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-archive-restart-"));
    let clock = now;
    const initial = knowledgeFixture(dir.path).catalog.writer;
    const work = new MaintenanceWork(initial, () => clock);
    const key = maintenanceFingerprint(["archive", "full-scope", "receipts"]);
    const valid = () => true;
    const lease = await work.claim(initial.snapshot(), key, "first", 500, 500, valid);
    const checkpoint = knowledgeRecordStep(
      KNOWLEDGE_DIR + "/jobs/maintenance/staged/" + key + "/first.json",
      { candidates: [] },
      null,
    );
    const consumed = knowledgeRecordStep(KNOWLEDGE_DIR + "/jobs/archive/example/clock.json", { completed: at }, null);
    clock += 30_000;
    await work.advance(lease!, checkpoint, { calls: 1, chargedTokens: 480 }, 500, valid);
    expect(lease!.usage.maxTokens).toBe(20);
    clock += 20_000;
    const paused = await work.settle(lease!, "blocked", { calls: 0, chargedTokens: 0 }, [], [], valid, "daily-budget");
    expect(paused?.maintenance).toMatchObject({ attempt: 0, usage: { calls: 1, chargedTokens: 480, dayTokens: 480 } });
    const writer = knowledgeFixture(dir.path).catalog.writer;
    const resume = new MaintenanceWork(writer, () => clock);
    expect(writer.snapshot().read(consumed.path)).toBeNull();
    expect(writer.snapshot().read(checkpoint.path)).not.toBeNull();
    clock = Date.parse(paused!.maintenance.retryAt!);
    const finish = await resume.claim(writer.snapshot(), key, "next", 500, 500, valid);
    expect(finish!.usage.maxTokens).toBe(500);
    await resume.settle(
      finish!,
      "committed",
      { calls: 1, chargedTokens: 50 },
      [],
      [consumed],
      valid,
      undefined,
      undefined,
      [checkpoint.path],
    );
    expect(writer.snapshot().read(checkpoint.path)).toBeNull();
    expect(writer.snapshot().read(consumed.path)).not.toBeNull();
    expect(await resume.claim(writer.snapshot(), key, "duplicate", 500, 500, valid)).toBeUndefined();
  },
);

test(
  "cancelled work has no retry timer and can be explicitly reclaimed without exhausting attempts",
  { timeout: durableWait(10_000) },
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-maintenance-cancel-"));
    const { catalog } = knowledgeFixture(dir.path);
    const work = new MaintenanceWork(catalog.writer, () => now);
    const view = () => catalog.writer.snapshot();
    for (let i = 0; i < 3; i++) {
      const lease = await work.claim(view(), "batch", "cancel-" + i, 500, 100, () => true);
      expect(lease?.work.attempt).toBe(1);
      const result = await work.settle(lease!, "cancelled", { calls: 0, chargedTokens: 0 }, [], [], () => false);
      expect(result?.maintenance.attempt).toBe(0);
      expect(result?.maintenance.retryAt).toBeUndefined();
      expect(work.state(view(), "batch")).toMatchObject({ state: "cancelled", until: 0 });
    }
    const last = await work.claim(view(), "batch", "manual", 500, 100, () => true);
    expect(last?.work.attempt).toBe(1);
    expect((await work.settle(last!, "committed", { calls: 1, chargedTokens: 20 }, [], [], () => true))?.state).toBe(
      "committed",
    );
  },
);

test(
  "daily budget waits survive three rollovers without consuming a failed attempt",
  { timeout: durableWait(12_000) },
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-maintenance-budget-"));
    const { catalog } = knowledgeFixture(dir.path);
    let clock = now;
    const work = new MaintenanceWork(catalog.writer, () => clock);
    const view = () => catalog.writer.snapshot();
    const current = () => true;
    const unused = { calls: 0, chargedTokens: 0 };
    const failed = await work.claim(view(), "batch", "first-failure", 500, 300, current);
    await work.settle(failed!, "retry", { calls: 1, chargedTokens: 30 }, [], [], current, "timeout");
    clock += 60_000;
    for (let day = 0; day < 3; day++) {
      const consumer = await work.claim(view(), "consumer-" + day, "consumer-" + day, 500, 450, current);
      await work.settle(consumer!, "committed", { calls: 1, chargedTokens: 450 }, [], [], current);
      const lease = await work.claim(view(), "batch", "budget-wait-" + day, 500, 300, current);
      expect(lease?.usage.maxTokens).toBeLessThan(100);
      const blocked = await work.settle(lease!, "blocked", unused, [], [], current, "daily-budget");
      expect(blocked).toMatchObject({
        state: "blocked",
        maintenance: { reason: "daily-budget", attempt: 1, usage: { calls: 0, chargedTokens: 0 } },
      });
      const retryAt = Date.parse(blocked!.maintenance.retryAt!);
      clock = retryAt - 1;
      expect(await work.claim(view(), "batch", "early", 500, 300, current)).toBeUndefined();
      clock = retryAt;
    }
    const resumed = await work.claim(view(), "batch", "resumed", 500, 300, current);
    expect(resumed?.work.attempt).toBe(2);
    expect(resumed?.usage).toMatchObject({ dayTokens: 0, maxTokens: 300 });
    await work.settle(resumed!, "committed", { calls: 1, chargedTokens: 50 }, [], [], current);
    expect(work.state(view(), "batch")?.state).toBe("done");
  },
);

test("consolidation keeps an existing fact active pending a replacement decision and protects a locked note", () => {
  const prior = row("a");
  const candidate = row("b", {
    statement: "项目使用 GTK4",
    confirmed: false,
    origin: "third-party",
    status: "candidate",
  });
  const distinctTime = row("past", {
    statement: "项目使用 X11",
    validFrom: "2020-01-01T00:00:00Z",
    validTo: "2021-01-01T00:00:00Z",
    status: "candidate",
  });
  const locked = row("c", { locked: true, statement: "锁定内容", fact: { subject: "另一个项目", attribute: "依赖" } });
  const lockedCopy = row("d", {
    statement: locked.statement,
    status: "candidate",
    fact: { subject: "另一个项目", attribute: "依赖" },
  });
  const result = consolidateRows(
    [prior, candidate, distinctTime, locked, lockedCopy],
    [{ ...prior, validFrom: "2025-01-01T00:00:00Z" }, candidate, distinctTime, locked, lockedCopy],
    () => true,
  );
  expect(result.edits.get(candidate.id)).toMatchObject({ status: "candidate", replaces: memoryRef(prior) });
  expect(result.edits.get(prior.id)).toBeUndefined();
  expect(result.edits.get(distinctTime.id)).toBeUndefined();
  expect(result.edits.get(locked.id)).toBeUndefined();
  expect(result.changes).toContainEqual({ kind: "skipped", ref: memoryRef(lockedCopy), reason: "locked-or-edited" });
});

test("archive never folds unreviewed evidence into an approved fact or merges distinct scopes and dates", () => {
  const active = row("a");
  const candidate = row("b", { status: "candidate", confirmed: false, origin: "third-party" });
  const later = row("c", { validFrom: "2030-01-01T00:00:00Z" });
  const elsewhere = row("d", { scope: { ...active.scope, projectId: "independent" } });
  const locked = row("e", { locked: true, status: "candidate", confirmed: false, statement: "Atlas uses GTK" });
  const rows = [active, candidate, later, elsewhere, locked];
  const result = consolidateRows(rows, rows, () => true);
  expect(result.edits.size).toBe(0);
  expect(result.changes).toContainEqual({ kind: "skipped", ref: memoryRef(candidate), reason: "separate-review" });
  const exact = row("f");
  const duplicates = consolidateRows([exact], [exact, active], () => true);
  expect(duplicates.edits.get(exact.id)?.status).toBe("superseded");
  expect(duplicates.edits.get(active.id)?.status).toBe("active");
});

test(
  "core promotion needs two distinct use sessions and refuses to replace an edited index",
  { timeout: durableWait(5_000) },
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-maintenance-core-"));
    const f = knowledgeFixture(dir.path);
    const a = row("core");
    const weak = row("weak", { confirmed: false, origin: "observed", statement: "同一来源" });
    f.put(a.path, a.statement);
    f.put(weak.path, weak.statement);
    const key = maintenanceFingerprint("core-fixture");
    const memory = { get: (_view: unknown, id: string) => (id === a.id ? a : id === weak.id ? weak : undefined) };
    for (const subject of ["left", "left", "right"]) {
      const before = f.catalog.writer.snapshot();
      const writes = memoryUseWrites(
        before,
        memory,
        {
          caller: "desktop",
          subject,
          requestId: subject,
          signal: new AbortController().signal,
        },
        [memoryRef(a), memoryRef(weak)],
        at,
      );
      if (writes.length)
        await f.catalog.writer.commit({
          expectedCommitSeq: before.commitSeq,
          intentKey: key + subject,
          fingerprint: key,
          writes,
        });
    }
    const view = f.catalog.writer.snapshot();
    expect(memoryUse(view, a, now).recentSessions).toBe(2);
    const evidence = new Map([[weak.id, new Set(["one-root"])]]);
    // Persist the managed Markdown manifests as the writer normally would.
    const seed = [a, weak].map(({ path }) => {
      const file = f.files.read(path)!;
      return { action: "write" as const, path, expectedVersion: file.version, bytes: file.bytes };
    });
    await f.catalog.writer.commit({
      expectedCommitSeq: view.commitSeq,
      intentKey: key + "managed",
      fingerprint: key,
      writes: seed,
    });
    const prepared = f.catalog.writer.snapshot();
    const edits = new Map<string, MemoryRecord>();
    const selected = coreWrites(
      prepared,
      f.files,
      ".huhu/knowledge/wiki",
      "vault-example01",
      [a, weak],
      [a, weak],
      evidence,
      edits,
      now,
      "promote",
    );
    expect(selected.changes).toMatchObject([{ kind: "promoted", ref: memoryRef(a) }]);
    expect(edits.has(weak.id)).toBe(false);
    const index = selected.writes[0]!.path;
    expect(index).toBe(path.posix.dirname(path.posix.dirname(a.path)) + "/MEMORY.md");
    await f.catalog.writer.commit({
      expectedCommitSeq: prepared.commitSeq,
      intentKey: key + "index",
      fingerprint: key,
      writes: selected.writes,
    });
    const written = path.join(dir.path, index);
    const generated = readFileSync(written, "utf8");
    expect(generated).toContain(a.id);
    const promoted = { ...a, core: true };
    writeFileSync(written, "人工编辑保留");
    const declined = coreWrites(
      f.catalog.writer.snapshot(),
      f.files,
      ".huhu/knowledge/wiki",
      "vault-example01",
      [promoted],
      [promoted],
      evidence,
      new Map(),
      now + 91 * day,
      "demote",
    );
    expect(declined.writes).toEqual([]);
    expect(declined.changes).toMatchObject([{ kind: "skipped", reason: "core-file-changed" }]);
    expect(() =>
      coreWrites(
        f.catalog.writer.snapshot(),
        f.files,
        ".huhu/knowledge/wiki",
        "vault-example01",
        [promoted],
        [promoted],
        evidence,
        new Map(),
        now + 91 * day,
        "consolidate",
      ),
    ).toThrow(expect.objectContaining({ code: "VERSION_CONFLICT" }));
    expect(readFileSync(written, "utf8")).toBe("人工编辑保留");

    writeFileSync(written, generated);
    const demoted = new Map<string, MemoryRecord>();
    const again = coreWrites(
      f.catalog.writer.snapshot(),
      f.files,
      ".huhu/knowledge/wiki",
      "vault-example01",
      [promoted],
      [promoted],
      evidence,
      demoted,
      now + 91 * day,
      "demote",
    );
    expect(again.changes).toMatchObject([{ kind: "demoted", reason: "inactive-expired-or-unused" }]);
    expect(demoted.get(a.id)).toMatchObject({ core: false, status: "active", statement: a.statement });
  },
);

test(
  "a Wiki quote and the original document keep a single provenance root",
  { timeout: durableWait(5_000) },
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-maintenance-roots-"));
    const f = knowledgeFixture(dir.path);
    const quote = "A durable project decision.";
    f.put("Origin.md", quote);
    const a = row("proof");
    const source = await f.catalog.observeFile("Origin.md", a.scope);
    const base = f.catalog.writer.snapshot();
    const rel = `${KNOWLEDGE_DIR}/records/sources/${source.sourceId}.json`;
    const fingerprint = maintenanceFingerprint("grant-root-fixture");
    await f.catalog.writer.commit({
      expectedCommitSeq: base.commitSeq,
      intentKey: fingerprint,
      fingerprint,
      writes: [
        knowledgeRecordStep(
          rel,
          { ...source, admittedHash: source.contentHash, permissions: { evidence: true, model: true, extract: true } },
          base.read(rel)!.version,
        ),
      ],
    });
    const id = "evd-precise";
    const fragmentId = "frag-prooffixture";
    await f.catalog.recordEvidence({
      evidenceId: id,
      fragmentId,
      sourceId: source.sourceId,
      sourceRevision: source.sourceRevision,
      quoteHash: hashKnowledgeBytes(quote),
      rootEvidenceIds: [vaultEvidenceRoot(source.contentHash)],
      observedAt: at,
      anchor: { kind: "bytes", range: { start: 0, end: Buffer.byteLength(quote) } },
    });
    const exact = encodeKnowledgeRef({ kind: "evidence", id, fragmentId, revision: source.sourceRevision });
    const original = encodeKnowledgeRef({ kind: "source", id: source.sourceId, revision: source.sourceRevision });
    const view = f.catalog.writer.snapshot();
    const fragments = await Promise.all(
      [exact, original].map((ref) => readMaintenanceEvidence(f.catalog, f.files, view, a, ref)),
    );
    expect(fragments.map((fragment) => fragment?.text)).toEqual([quote, quote]);
    expect(new Set(fragments.flatMap((fragment) => fragment?.rootEvidenceIds ?? [])).size).toBe(1);
  },
);

test("skill drafts need two disjoint verified successful attempts of the same workflow", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-maintenance-skill-"));
  const f = knowledgeFixture(dir.path);
  const scope = { projectId: "fixture" };
  const source = { scope } as KnowledgeSource;
  const fragment = (index: number, roots: string[], succeeded = true): MaintenanceEvidence => ({
    text: "verified workflow result",
    current: () => true,
    source,
    rootEvidenceIds: roots,
    workflow: {
      taskId: "task-one",
      attempt: "attempt-" + index,
      succeeded,
    },
    ref: encodeKnowledgeRef({
      kind: "evidence",
      id: "evd-fixture" + index,
      revision: "r1",
      fragmentId: "frag-fixture" + index,
    }),
  });
  const first = fragment(1, ["same-root"]);
  expect(repeatedWorkflow([first])).toBeUndefined();
  expect(repeatedWorkflow([first, fragment(2, ["same-root"])])).toBeUndefined();
  expect(repeatedWorkflow([first, fragment(2, ["other-root"], false)])).toBeUndefined();
  const second = fragment(2, ["other-root"]);
  const proposal = repeatedWorkflow([first, second])!;
  const writes = writeSkillDraft(
    f.catalog.writer.snapshot(),
    ".huhu/knowledge/skill-drafts",
    proposal.scope,
    proposal.taskId,
    {
      title: "Check workflow",
      description: "A repeatable procedure",
      steps: ["Run check"],
      roots: proposal.roots,
      refs: [first.ref, second.ref],
    },
  );
  expect(writes).toHaveLength(2);
  expect(writes[0]!.bytes.toString()).toContain("1. Run check");
  expect(JSON.parse(writes[1]!.bytes.toString())).toMatchObject({
    state: "draft",
    rootEvidenceIds: ["other-root", "same-root"],
  });
});
