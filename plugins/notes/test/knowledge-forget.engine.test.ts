import { randomUUID } from "node:crypto";
import { durableWait } from "./fixtures/durable-wait.js";
import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { CapabilityResult, KnowledgeCapabilityName, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { OperationLog, VaultFiles, importPackage } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { navigationProjection } from "../src/engine/knowledge/core-navigation.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";
import { writeSkillDraft } from "../src/engine/knowledge/skill-drafts.js";
import { KnowledgeWriter } from "../src/engine/knowledge/publication.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return { ...actual, openSync: vi.fn(actual.openSync) };
});

function success<T>(result: CapabilityResult<T>) {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data;
}

function invoke(engine: RunningEngine) {
  return <T>(capability: string, input: object = {}) =>
    engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    }) as Promise<CapabilityResult<T>>;
}

function knowledge(engine: RunningEngine) {
  const call = invoke(engine);
  return async <C extends KnowledgeCapabilityName>(capability: C, input: object = {}) =>
    success(await call<KnowledgeCapabilityOutput<C>>(capability, input));
}

test(
  "late correction separates known and valid boundaries and forgetting blocks prior identities after a package restore",
  async () => {
    using tmp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-forget-engine-"));
    const vault = path.join(tmp.path, "vault");
    mkdirSync(vault);
    const secret = "Fixture canary winter-signal-b58d14";
    const replacement = "Fixture correction summer-signal-c12af0";
    const unrelated = "Fixture ordinary shared paragraph orange-870ef9";
    const original = "# Shared evidence\n" + secret + "\n" + unrelated + "\n";
    writeFileSync(path.join(vault, "Shared.md"), original);
    seedPluginPreferences(vault, { versioning: true });
    const engine = await boot({ vaultPath: vault, create: true });
    let restored: RunningEngine | undefined;
    const call = invoke(engine);
    const k = knowledge(engine);
    try {
      const source = (await k("knowledge.search", { view: "raw", query: "Shared.md" })).hits[0]!;
      const initial = {
        statement: secret,
        type: "fact",
        scope: {},
        sourceRefs: [source.ref],
        validFrom: "2020-01-01T00:00:00Z",
      };
      const saved = await k("memory.remember", initial);
      const first = await k("knowledge.read", { ref: saved.ref });
      const managedCheckpoint = success(
        await call<{ id: string }>("history.checkpoint", { path: first.path, title: "Before correction" }),
      );
      expect(
        success(await call<{ text: string }>("history.read", { path: first.path, entryId: managedCheckpoint.id })).text,
      ).toContain(secret);
      const oldText = "# Shared evidence\n" + unrelated + "\n";
      writeFileSync(path.join(vault, "Shared.md"), oldText);
      success(await call("history.checkpoint", { path: "Shared.md", title: "Independent older version" }));
      writeFileSync(path.join(vault, "Shared.md"), original);
      success(await call("history.checkpoint", { path: "Shared.md", title: "Version with restricted evidence" }));
      await new Promise((resolve) => setTimeout(resolve, 5));
      const updated = await k("memory.correct", {
        ref: first.ref,
        expectedRevision: first.revision,
        statement: replacement,
        reason: "late evidence",
        resolution: "correct",
        validFrom: "2021-01-01T00:00:00Z",
      });
      const last = await k("knowledge.read", { ref: updated.ref });
      const at = (validAt: string, knownAt: string) =>
        k("knowledge.search", { view: "memory", query: "*", validAt, knownAt });
      expect((await at("2021-01-01T00:00:00Z", first.time.recordedAt)).hits.map((row) => row.snippet)).toEqual([
        secret,
      ]);
      expect((await at("2020-12-31T23:59:59Z", last.time.recordedAt)).hits.map((row) => row.snippet)).toEqual([secret]);
      expect((await at("2020-12-31T19:00:00-05:00", last.time.recordedAt)).hits.map((row) => row.snippet)).toEqual([
        replacement,
      ]);
      expect(await k("memory.timeline", { ref: last.ref })).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ recordedAt: first.time.recordedAt, supersededAt: last.time.recordedAt }),
          expect.objectContaining({ recordedAt: last.time.recordedAt, validFrom: "2021-01-01T00:00:00.000Z" }),
        ]),
      );
      const other = await k("memory.remember", { statement: unrelated, type: "fact", scope: {} });
      const oldZip = path.join(tmp.path, "old.zip");
      const shareZip = path.join(tmp.path, "share.zip");
      const newZip = path.join(tmp.path, "new.zip");
      const backup = success(await call<{ files: number }>("vault.exportPackage", { dest: oldZip }));
      const share = success(await call<{ files: number }>("vault.exportPackage", { dest: shareZip, purpose: "share" }));
      expect(backup.files).toBeGreaterThan(share.files);

      const purge = vi
        .spyOn(KnowledgeWriter.prototype, "purgeVersions")
        .mockRejectedValueOnce(new Error("Interrupted object cleanup"));
      const forgotten = await k("memory.forget", { mode: "apply", ref: last.ref, expectedRevision: last.revision });
      if (forgotten.mode !== "apply") throw new Error("no deletion receipt");
      expect(forgotten.deletionEpoch).toBe(1);
      expect(await call("knowledge.read", { ref: first.ref })).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(
        await call("memory.remember", { ...initial, scope: { projectId: "copied-to-new-id" }, sourceRefs: [] }),
      ).toMatchObject({ ok: false });
      expect(await call("knowledge.read", { ref: source.ref })).toMatchObject({ ok: false });
      const redacted = (await k("knowledge.search", { view: "raw", query: "orange-870ef9" })).hits[0]!;
      expect(redacted.ref).not.toBe(source.ref);
      const remainder = await k("knowledge.read", { ref: redacted.ref });
      expect(remainder.content).toContain(unrelated);
      expect(remainder.content).not.toContain(secret);
      const otherMemory = await k("knowledge.read", { ref: other.ref });
      expect(otherMemory.content).toContain(unrelated);
      expect(readFileSync(path.join(vault, "Shared.md"), "utf8")).toBe(original);
      const status = () => k("memory.cleanup.read", { cleanupId: forgotten.cleanupId });
      try {
        await expect
          .poll(async () => (await status()).cleanup, { timeout: 10_000 })
          .toEqual(
            expect.arrayContaining([
              expect.objectContaining({ kind: "backup", state: "failed", reason: expect.stringContaining("重试") }),
            ]),
          );
      } finally {
        purge.mockRestore();
      }
      await k("memory.cleanup.retry", { cleanupId: forgotten.cleanupId });
      await expect
        .poll(async () => (await status()).cleanup, { timeout: 10_000 })
        .toEqual(expect.arrayContaining([expect.objectContaining({ kind: "backup", state: "cleared" })]));
      const { cleanup } = await status();
      expect(cleanup.map(({ state }) => state)).not.toContain("failed");
      expect(cleanup.find(({ kind }) => kind === "backup")?.reason).toBeUndefined();
      expect(cleanup).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "index", state: "cleared" }),
          expect.objectContaining({
            kind: "sync",
            state: "outside-control",
            reason: expect.stringContaining("远端 Git"),
          }),
        ]),
      );
      await k("memory.cleanup.retry", { cleanupId: forgotten.cleanupId });
      expect(await call("history.read", { path: first.path, entryId: managedCheckpoint.id })).toMatchObject({
        ok: false,
      });
      expect(existsSync(path.join(vault, ".huhu", "history", "managed-versions", first.id))).toBe(false);
      const versions = success(await call<{ id: string; path: string }[]>("history.timeline", { path: "Shared.md" }));
      expect(versions.length).toBeGreaterThan(0);
      for (const version of versions) {
        const { text } = success(
          await call<{ text: string }>("history.read", { path: version.path, entryId: version.id }),
        );
        expect(text).toContain(unrelated);
        expect(text).not.toContain(secret);
      }
      const privateRoot = path.join(vault, ".huhu", "knowledge");
      for (const file of readdirSync(privateRoot, { recursive: true, withFileTypes: true }).filter((entry) =>
        entry.isFile(),
      )) {
        const saved = readFileSync(path.join(file.parentPath, file.name), "utf8");
        expect(saved, file.name).not.toContain(secret);
        expect(saved, file.name).not.toContain(replacement);
      }
      const targetDir = path.join(tmp.path, "restored");
      const imported = success(
        await call<{ knowledge: object }>("vault.importPackage", { zipPath: oldZip, targetDir }),
      );
      expect(imported.knowledge).toMatchObject({ state: "isolated", deletionEpoch: 1, warning: expect.any(String) });
      restored = await boot({ vaultPath: targetDir });
      const recovered = knowledge(restored);
      expect(await recovered("knowledge.restore.status")).toMatchObject({ isolated: true, deletionEpoch: 1 });
      expect(await invoke(restored)("knowledge.read", { ref: other.ref })).toMatchObject({ ok: false });
      await recovered("knowledge.restore.approve", { expectedDeletionEpoch: 1 });
      expect((await recovered("knowledge.read", { ref: other.ref })).content).toContain(unrelated);
      expect(await invoke(restored)("memory.remember", initial)).toMatchObject({ ok: false });
      const externalZip = path.join(tmp.path, "new-share.zip");
      const shared = path.join(tmp.path, "shared-output");
      success(await call("vault.exportPackage", { dest: externalZip, purpose: "share" }));
      importPackage(externalZip, shared);
      expect(existsSync(path.join(shared, ".huhu", "knowledge", "state"))).toBe(false);
      expect(existsSync(path.join(shared, ".huhu", "knowledge", "evidence"))).toBe(false);
      expect(existsSync(path.join(shared, "Shared.md"))).toBe(false);
      expect(existsSync(path.join(shared, first.path!))).toBe(false);
      expect(readFileSync(path.join(shared, otherMemory.path!), "utf8")).toContain(unrelated);
      success(await call("vault.exportPackage", { dest: newZip }));
      expect(
        success(
          await call<{ knowledge: object }>("vault.importPackage", {
            zipPath: newZip,
            targetDir: path.join(tmp.path, "restored-current"),
          }),
        ).knowledge,
      ).toMatchObject({ state: "merged", deletionEpoch: 1 });
    } finally {
      await restored?.shutdown();
      await engine.shutdown();
    }
  },
  durableWait(30_000),
);

test(
  "forget retries an unpublished draft after restart without deleting a replacement or a sibling",
  async () => {
    using tmp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-forget-draft-"));
    const vault = tmp.path;
    const engine = await boot({ vaultPath: vault, create: true });
    const k = knowledge(engine);
    const folder = path.join(vault, ".huhu", "drafts");
    let cleanupId: string;
    let draft: string;
    const guard = VaultFiles.prototype.guardSynchronousCommit;
    const reservation = vi.spyOn(VaultFiles.prototype, "guardSynchronousCommit");
    try {
      const saved = await k("memory.remember", { statement: "Private draft canary", type: "fact", scope: {} });
      const item = await k("knowledge.read", { ref: saved.ref });
      const note = success(await invoke(engine)<{ version: string }>("notes.read", { path: item.path }));
      success(
        await invoke(engine)("notes.draft.save", {
          path: item.path,
          text: "Private draft canary edited",
          baseVersion: note.version,
        }),
      );
      draft = path.join(folder, readdirSync(folder)[0]!);
      const original = readFileSync(draft);
      const sibling = JSON.stringify({ path: "Independent.md", text: "Keep me" });
      writeFileSync(path.join(folder, "sibling.json"), sibling);
      reservation.mockImplementation(function (this: VaultFiles, paths) {
        if (paths.some((rel) => this.abs(rel) === draft)) writeFileSync(draft, sibling);
        guard.call(this, paths);
      });
      const receipt = await k("memory.forget", { mode: "apply", ref: saved.ref, expectedRevision: item.revision });
      if (receipt.mode !== "apply") throw new Error("no deletion receipt");
      cleanupId = receipt.cleanupId;
      await expect
        .poll(async () => (await k("memory.cleanup.read", { cleanupId })).cleanup, { timeout: 10_000 })
        .toContainEqual(expect.objectContaining({ kind: "snapshot", state: "failed" }));
      expect(readFileSync(draft, "utf8")).toBe(sibling);
      writeFileSync(draft, original);
    } finally {
      reservation.mockRestore();
      await engine.shutdown();
    }
    const reopened = await boot({ vaultPath: vault, create: false });
    try {
      const retry = knowledge(reopened);
      await retry("memory.cleanup.retry", { cleanupId });
      await expect
        .poll(async () => (await retry("memory.cleanup.read", { cleanupId })).cleanup, { timeout: 10_000 })
        .toContainEqual(expect.objectContaining({ kind: "snapshot", state: "cleared" }));
      expect(existsSync(draft)).toBe(false);
      expect(readdirSync(folder)).toEqual(["sibling.json"]);
    } finally {
      await reopened.shutdown();
    }
  },
  durableWait(30_000),
);

test("system trash preserves an unrelated deletion receipt during forgetting and allows only the unrelated file to be restored", async () => {
  using tmp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-forget-trash-"));
  const vault = path.join(tmp.path, "vault");
  const trash = path.join(tmp.path, "trash");
  mkdirSync(vault);
  mkdirSync(trash);
  const unrelated = "Unrelated.md";
  const original = "Independent contents to restore";
  writeFileSync(path.join(vault, unrelated), original);
  const enteredTrash = Promise.withResolvers<void>();
  const finishTrash = Promise.withResolvers<void>();
  const engine = await boot({
    vaultPath: vault,
    create: true,
    moveToSystemTrash: async ({ path: relative }) => {
      if (relative === unrelated) {
        enteredTrash.resolve();
        await finishTrash.promise;
      }
      renameSync(path.join(vault, relative), path.join(trash, path.basename(relative)));
      return true;
    },
  });
  const k = knowledge(engine);
  const call = invoke(engine);
  let pending: Promise<CapabilityResult<unknown>> | undefined;
  try {
    const statement = "System restore canary 6a6672fa";
    const admitted = await k("memory.remember", { statement, scope: {}, type: "decision" });
    const before = await k("knowledge.read", { ref: admitted.ref });
    const rel = before.path!;
    const moved = path.join(trash, path.basename(rel));
    success(await call("notes.delete", { path: rel }));
    expect(existsSync(moved)).toBe(true);
    expect(await call("knowledge.read", { ref: before.ref })).toMatchObject({ ok: false });
    expect(await call("memory.timeline", { ref: before.ref })).toMatchObject({ ok: false });
    const preview = await k("memory.forget", { mode: "preview", ref: before.ref });
    expect(preview).toMatchObject({ mode: "preview", ref: before.ref });
    expect(JSON.stringify(preview)).not.toContain(statement);
    expect(await call("memory.forget", { mode: "apply", ref: before.ref, expectedRevision: "r999" })).toMatchObject({
      ok: false,
      error: { code: "VERSION_CONFLICT" },
    });
    pending = call("notes.delete", { path: unrelated });
    // A rejected delete can return before the host receives a trash request.
    const early = await Promise.race([enteredTrash.promise, pending]);
    expect(early, JSON.stringify(early)).toBeUndefined();
    const forgotten = await k("memory.forget", { mode: "apply", ref: before.ref, expectedRevision: before.revision });
    expect(forgotten.mode).toBe("apply");
    finishTrash.resolve();
    const receipt = await pending;
    expect(receipt, JSON.stringify(receipt)).toMatchObject({
      ok: true,
      data: { status: "removed", path: unrelated, disposition: "trash" },
    });
    expect(existsSync(path.join(vault, unrelated))).toBe(false);
    renameSync(moved, path.join(vault, rel));
    renameSync(path.join(trash, unrelated), path.join(vault, unrelated));
    expect(readFileSync(path.join(vault, rel), "utf8")).toContain(statement);
    expect(await call("notes.read", { path: rel })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(await call("knowledge.read", { ref: before.ref })).toMatchObject({ ok: false });
    expect((await k("knowledge.search", { view: "auto", query: statement })).hits).toHaveLength(0);
    const copy = "Restored copy.md";
    writeFileSync(path.join(vault, copy), readFileSync(path.join(vault, rel)));
    engine.index.refreshPaths([copy]);
    expect(await call("notes.read", { path: copy })).toMatchObject({ ok: false });
    expect((await k("knowledge.search", { view: "raw", query: statement })).hits).toHaveLength(0);
    expect(await call("memory.forget", { mode: "preview", ref: before.ref })).toMatchObject({ ok: false });
    await expect
      .poll(() => call("notes.read", { path: unrelated }))
      .toMatchObject({ ok: true, data: { text: original } });
  } finally {
    finishTrash.resolve();
    try {
      await pending;
    } finally {
      await engine.shutdown();
    }
  }
}, 20_000);

test("forgetting removes unreviewed skill bytes and only the affected row of the shared Core index", async () => {
  using tmp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-forget-core-skill-"));
  const vault = path.join(tmp.path, "vault");
  mkdirSync(vault);
  writeFileSync(path.join(vault, "Source.md"), "The procedure has a verified first step.\n");
  seedPluginPreferences(vault, { versioning: true });
  const engine = await boot({ vaultPath: vault, create: true });
  const k = knowledge(engine);
  const call = invoke(engine);
  const refresh = engine.index.refreshPaths.bind(engine.index);
  const fault = vi.spyOn(engine.index, "refreshPaths");
  let lock: DatabaseSync | undefined;
  try {
    const source = (await k("knowledge.search", { view: "raw", query: "Source.md" })).hits[0]!;
    const one = await k("memory.remember", {
      type: "fact",
      scope: {},
      core: true,
      statement: "The first step was checked",
      sourceRefs: [source.ref],
    });
    const two = await k("memory.remember", {
      type: "fact",
      scope: {},
      core: true,
      statement: "An independent core entry",
    });
    const item = await k("knowledge.read", { ref: one.ref });
    const files = new VaultFiles(vault);
    const writer = new KnowledgeWriter(files, new OperationLog(files, path.join(vault, ".huhu", "operations")));
    const before = writer.snapshot();
    const index = path.posix.dirname(path.posix.dirname(item.path!)) + "/MEMORY.md";
    const draft = writeSkillDraft(before, ".huhu/knowledge/skill-drafts", {}, "task-fixture", {
      title: "Unreviewed procedure",
      description: "Reusable verification",
      steps: ["Do the synthetic fixture step 64cb7"],
      refs: [source.ref],
      roots: source.rootEvidenceIds,
    });
    const skillPath = draft[0]!.path;
    const other = await k("knowledge.read", { ref: two.ref });
    const navigation = (rows: (typeof item)[]) =>
      navigationProjection(
        rows.map(({ id, path, title }) => ({ id, path: path!, title, core: true, category: "memories" })),
      ).core;
    const savedIndex = navigation([item, other]) + "\nIndependent annotation.\n";
    await writer.commit({
      expectedCommitSeq: before.commitSeq,
      intentKey: "fixture-core-and-unreviewed-skill",
      fingerprint: hashKnowledgeBytes(savedIndex),
      writes: [...draft, { action: "write", path: index, expectedVersion: null, bytes: Buffer.from(savedIndex) }],
    });
    expect(existsSync(path.join(vault, skillPath))).toBe(true);
    expect(
      writer
        .snapshot()
        .entries(".huhu/knowledge/state/governance/resources/")
        .some((rel) => rel.includes("skill-")),
    ).toBe(false);
    expect(await call("history.checkpoint", { path: index, title: "Earlier Core navigation" })).toMatchObject({
      ok: false,
    });
    const zipPath = path.join(tmp.path, "old.zip");
    success(await call("vault.exportPackage", { dest: zipPath }));
    engine.index.refreshPaths([index]);
    const matches = (term: string) => engine.index.query(term).hits.map((hit) => hit.path);
    expect(matches(item.id)).toContain(index);
    const database = path.join(vault, ".huhu/cache/search.sqlite");
    const terms = () => {
      const reader = new DatabaseSync(database, { readOnly: true });
      try {
        return String(reader.prepare("SELECT terms FROM corpus WHERE path=?").get(index)?.terms ?? "");
      } finally {
        reader.close();
      }
    };
    const initialTerms = terms();
    const token = (id: string) => id.split("-").at(-1)!.toLowerCase();
    expect(initialTerms).toContain(token(item.id));
    lock = new DatabaseSync(database);
    lock.exec("BEGIN IMMEDIATE");
    expect(engine.index.invalidateVisibility(null)).toBe(false);
    const disk = await vi.importActual<typeof import("node:fs")>("node:fs");
    let injected = false;
    fault.mockImplementation((paths) => {
      if (!paths.includes(index) || injected) return refresh(paths);
      vi.mocked(openSync).mockImplementation((file, ...args) => {
        if (file === path.join(vault, index) && !injected) {
          injected = true;
          throw Object.assign(new Error("Core index read failed"), { code: "EIO" });
        }
        return disk.openSync(file, ...args);
      });
      try {
        return refresh(paths);
      } finally {
        vi.mocked(openSync).mockReset();
      }
    });
    const gone = await k("memory.forget", { mode: "apply", ref: item.ref, expectedRevision: item.revision });
    if (gone.mode !== "apply") throw new Error("missing deletion receipt");
    expect(readFileSync(path.join(vault, index), "utf8")).toBe(navigation([other]) + "\nIndependent annotation.\n");
    expect(existsSync(path.join(vault, skillPath))).toBe(false);
    expect(await call("history.timeline", { path: index })).toMatchObject({ ok: false });
    await expect
      .poll(async () => (await k("memory.cleanup.read", { cleanupId: gone.cleanupId })).cleanup, { timeout: 10_000 })
      .toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "skill", state: "cleared" }),
          expect.objectContaining({ kind: "snapshot", state: "cleared" }),
        ]),
      );
    const cleanupId = gone.cleanupId;
    const indexState = async () =>
      (await k("memory.cleanup.read", { cleanupId })).cleanup.find(({ kind }) => kind === "index")?.state;
    expect(injected).toBe(true);
    expect(await indexState()).toBe("failed");
    expect(matches(item.id)).not.toContain(index);
    expect(engine.index.searchCleanupPending).toBe(true);
    expect(terms()).toEqual(initialTerms);
    lock.close();
    lock = undefined;
    await k("memory.cleanup.retry", { cleanupId });
    await expect.poll(indexState, { timeout: 10_000 }).toBe("cleared");
    expect(matches(item.id)).not.toContain(index);
    expect(matches("annotation")).toContain(index);
    expect(terms()).not.toContain(token(item.id));
    expect(terms()).toContain(token(other.id));
    expect(terms()).toContain("annotation");
    expect(engine.index.searchCleanupPending).toBe(false);
    const targetDir = path.join(tmp.path, "restored");
    success(await call("vault.importPackage", { zipPath, targetDir }));
    expect(readFileSync(path.join(targetDir, index), "utf8")).toContain(other.id);
    expect(readFileSync(path.join(targetDir, index), "utf8")).not.toContain(item.id);
    expect(existsSync(path.join(targetDir, skillPath))).toBe(false);
  } finally {
    lock?.close();
    fault.mockRestore();
    await engine.shutdown();
  }
}, 60_000);
