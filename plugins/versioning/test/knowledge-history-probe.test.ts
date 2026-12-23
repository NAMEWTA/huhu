import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { VaultFiles } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { FileHistory } from "../src/engine/history.js";
import { GitRunner } from "../src/engine/git.js";
import { PendingHistory } from "../src/engine/pending-history.js";

const SHARED = "A legitimate sentence present in both documents.";
const FORGOTTEN = "m0-probe-unique-managed-content";
const FORGOTTEN_ID = "mem-target01";
const KEEP_ID = "mem-keep001";
const OLD_PATH = ".huhu/knowledge/wiki/wiki-example01/memories/Before.md";
const NEW_PATH = ".huhu/knowledge/wiki/wiki-example01/memories/After.md";
const KEEP_PATH = ".huhu/knowledge/wiki/wiki-example01/memories/Keep.md";
const NOTE_PATH = "Notes/Independent.md";
const VERSIONS = [`${SHARED}\n${FORGOTTEN} v1`, `${SHARED}\n${FORGOTTEN} v2`];
const KEEP = [`${SHARED}\nkeep v1`, `${SHARED}\nkeep v2`];
const PENDING_KEEP = "ordinary pending edit";
const FAILURE = "simulated interruption";
const TARGET_PATHS = [OLD_PATH, NEW_PATH];

type Backend = "shadow-git" | "entry-objects";
type Stage = "fenced" | "versions-detached" | "objects-pruned" | "pending-cleared";
const STAGES = ["fenced", "versions-detached", "objects-pruned", "pending-cleared"] as const satisfies readonly Stage[];

function createProbe(root: string, backend: Backend) {
  const files = new VaultFiles(root);
  const state = path.join(root, ".huhu");
  const history = new FileHistory(files);
  const gitDir = path.join(state, "history", "git");
  const git = new GitRunner({ gitDir, workTree: root, env: { GIT_CONFIG_NOSYSTEM: "1" } });
  const intent = path.join(state, "forget.json");
  const archives = path.join(state, "history", "managed-versions");
  const pending = path.join(state, "history", "pending");

  function journalPath(rel: string): string {
    return path.join(pending, createHash("sha256").update(rel).digest("hex") + ".json");
  }

  function write(rel: string, text: string) {
    const absolute = path.join(root, rel);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, text);
  }

  function mark(stage: Stage | "complete") {
    writeFileSync(intent + ".tmp", JSON.stringify({ stage, id: FORGOTTEN_ID, paths: TARGET_PATHS }), { flush: true });
    renameSync(intent + ".tmp", intent);
  }

  function entryFile(id: string, revision: number) {
    return path.join(archives, id, `r${revision}.json`);
  }

  async function save(rel: string, id: string, rev: number, text: string) {
    write(rel, text);
    if (backend === "shadow-git") {
      await history.record(rel, "edit");
    } else {
      write(path.relative(root, entryFile(id, rev)), JSON.stringify({ path: rel, text }));
    }
  }

  async function seed() {
    await save(KEEP_PATH, KEEP_ID, 1, KEEP[0]!);
    for (const [i, text] of VERSIONS.entries()) await save(OLD_PATH, FORGOTTEN_ID, i + 1, text);
    renameSync(path.join(root, OLD_PATH), path.join(root, NEW_PATH));
    if (backend === "shadow-git") await history.recordMove(OLD_PATH, NEW_PATH);
    await save(NEW_PATH, FORGOTTEN_ID, 3, VERSIONS[1] + "\nrenamed");
    await save(KEEP_PATH, KEEP_ID, 2, KEEP[1]!);
    write(NOTE_PATH, "ordinary committed edit");
    await history.record(NOTE_PATH, "edit");

    // Leave real pending files on disk without running the old process's in-memory timers.
    vi.useFakeTimers();
    try {
      const writer = new PendingHistory(files, state, history, 60_000, () => undefined);
      for (const rel of TARGET_PATHS) writer.observe(rel, "edit", Buffer.from(`${FORGOTTEN} pending ${rel}`));
      writer.observe(NOTE_PATH, "edit", Buffer.from(PENDING_KEEP));
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }

    // Lease acquisition and current-source hiding are represented by the fence in this probe.
    rmSync(path.join(root, NEW_PATH));
  }

  function assertWritable(id: string, rel: string) {
    if (!existsSync(intent)) return;
    const fence = JSON.parse(readFileSync(intent, "utf8")) as { id: string; paths: string[] };
    if (fence.id === id || fence.paths.includes(rel)) throw new Error("forgotten history");
  }

  async function rewriteShadowHistory() {
    // FileHistory appends to a single linear HEAD. Rebuild its trees through an isolated index.
    const index = path.join(state, "rewrite-index");
    const head = (await git.run(["rev-parse", "HEAD"])).stdout.trim();
    const commits = (await git.run(["rev-list", "--reverse", head])).stdout.trim().split("\n");
    rmSync(index, { force: true });
    let parent: string | undefined;
    try {
      for (const commit of commits) {
        const env = { GIT_INDEX_FILE: index };
        await git.run(["read-tree", commit], { env });
        await git.run(["update-index", "--force-remove", "--", ...TARGET_PATHS], { env });
        const tree = (await git.run(["write-tree"], { env })).stdout.trim();
        const metadata = (
          await git.run(["show", "-s", "--format=%an%x00%ae%x00%aI%x00%cn%x00%ce%x00%cI%x00%B", commit])
        ).stdout;
        const [author, authorEmail, authorDate, committer, committerEmail, committerDate, message = ""] =
          metadata.split("\0");
        // FileHistory's named-checkpoint fallback searches messages for an exact path suffix.
        const subject = message.trimEnd().split("\n")[0] ?? "";
        const cleaned = TARGET_PATHS.some((rel) => subject.endsWith(`|${rel}`)) ? "edit|" : message.trimEnd();
        parent = (
          await git.run(
            ["-c", "commit.gpgSign=false", "commit-tree", tree, ...(parent ? ["-p", parent] : []), "-F", "-"],
            {
              env: {
                GIT_AUTHOR_NAME: author,
                GIT_AUTHOR_EMAIL: authorEmail,
                GIT_AUTHOR_DATE: authorDate,
                GIT_COMMITTER_NAME: committer,
                GIT_COMMITTER_EMAIL: committerEmail,
                GIT_COMMITTER_DATE: committerDate,
              },
              input: cleaned,
            },
          )
        ).stdout.trim();
      }
      await git.run(["update-ref", "HEAD", parent!, head]);
    } finally {
      rmSync(index, { force: true });
    }
  }

  async function run(interrupt?: Stage, beforeCheckpoint = false) {
    async function checkpoint(stage: Stage, action: () => void | Promise<void>) {
      const current = existsSync(intent)
        ? (JSON.parse(readFileSync(intent, "utf8")) as { stage: string }).stage
        : undefined;
      if (current === "complete" || (current && STAGES.indexOf(current as Stage) >= STAGES.indexOf(stage))) return;
      await action();
      if (stage === interrupt && beforeCheckpoint) throw new Error(FAILURE);
      mark(stage);
      if (stage === interrupt) throw new Error(FAILURE);
    }
    await checkpoint("fenced", () => undefined);
    await checkpoint("versions-detached", async () => {
      if (backend === "shadow-git") {
        await rewriteShadowHistory();
      } else {
        // Keep the staged bucket inaccessible after an interrupted physical deletion.
        const directory = path.join(archives, FORGOTTEN_ID);
        if (existsSync(directory)) renameSync(directory, directory + ".purging");
      }
    });
    await checkpoint("objects-pruned", async () => {
      if (backend === "shadow-git") {
        // recordMove uses the ordinary shadow index. Rebuild it before pruning its old blobs.
        await git.run(["read-tree", "HEAD"]);
        await git.run(["reflog", "expire", "--expire=now", "--expire-unreachable=now", "--all"]);
        await git.run(["gc", "--prune=now", "--quiet"]);
      } else {
        rmSync(path.join(archives, FORGOTTEN_ID + ".purging"), { recursive: true, force: true });
      }
    });
    await checkpoint("pending-cleared", () => {
      for (const rel of TARGET_PATHS) rmSync(journalPath(rel), { force: true });
    });
    await assertPruned();
    mark("complete");
  }

  async function assertPruned() {
    for (const rel of TARGET_PATHS) expect(existsSync(journalPath(rel))).toBe(false);
    expect(readdirSync(pending).every((name) => name === path.basename(journalPath(NOTE_PATH)))).toBe(true);
    const objects = (await git.run(["cat-file", "--batch-all-objects", "--batch-check=%(objectname) %(objecttype)"]))
      .stdout;
    for (const object of objects.trim().split("\n")) {
      const [oid, type] = object.split(" ");
      if (type === "blob") expect((await git.run(["cat-file", "blob", oid!])).stdout).not.toContain(FORGOTTEN);
    }
    expect(existsSync(path.join(archives, FORGOTTEN_ID))).toBe(false);
    expect(existsSync(path.join(archives, FORGOTTEN_ID + ".purging"))).toBe(false);
  }

  async function managedVersions(id: string) {
    if (backend === "shadow-git") {
      const timeline = await history.timeline(id === KEEP_ID ? KEEP_PATH : NEW_PATH);
      return Promise.all(timeline.map(async (entry) => [entry.id, await history.read(entry)] as const));
    }
    const directory = path.join(archives, id);
    if (!existsSync(directory)) return [];
    return readdirSync(directory)
      .sort()
      .reverse()
      .map(
        (revision) =>
          [
            revision,
            (JSON.parse(readFileSync(path.join(directory, revision), "utf8")) as { text: string }).text,
          ] as const,
      );
  }

  async function restoreUnrelatedPending() {
    const journal = new PendingHistory(files, state, history, 60_000, (id) => {
      throw new Error(id);
    });
    await journal.drainPath(NOTE_PATH);
    await journal.close();
    const ordinary = await history.timeline(NOTE_PATH);
    expect(await history.read(ordinary[0]!)).toBe(PENDING_KEEP);
    await history.restore(NOTE_PATH, ordinary[0]!.id, files.read(NOTE_PATH)!.version);
    expect(files.read(NOTE_PATH)?.bytes.toString("utf8")).toBe(PENDING_KEEP);
  }

  return { seed, run, assertWritable, managedVersions, restoreUnrelatedPending, journalPath };
}

test.each(["shadow-git", "entry-objects"] as const)(
  "purges aliases, old revisions and pending bytes with restart at each durable boundary (%s)",
  async (backend) => {
    const timings: { stage: Stage; beforeCheckpoint: boolean; ms: number }[] = [];
    const interruptions = [
      ...STAGES.map((stage) => ({ stage, beforeCheckpoint: false })),
      { stage: "versions-detached", beforeCheckpoint: true },
    ] as const;
    for (const { stage, beforeCheckpoint } of interruptions) {
      const root = mkdtempSync(path.join(tmpdir(), "huhu-knowledge-history-"));
      try {
        const probe = createProbe(root, backend);
        await probe.seed();
        expect((await probe.managedVersions(FORGOTTEN_ID)).map((row) => row[1])).toEqual(
          expect.arrayContaining(VERSIONS),
        );
        const unrelated = await probe.managedVersions(KEEP_ID);
        expect(unrelated.map((row) => row[1])).toEqual(KEEP.toReversed());
        const start = performance.now();
        await expect(probe.run(stage, beforeCheckpoint)).rejects.toThrow(FAILURE);
        const restarted = createProbe(root, backend);
        expect(() => restarted.assertWritable(FORGOTTEN_ID, NEW_PATH)).toThrow("forgotten history");
        expect(() => restarted.assertWritable("mem-other01", OLD_PATH)).toThrow("forgotten history");
        if (stage === "versions-detached") expect(existsSync(restarted.journalPath(NEW_PATH))).toBe(true);
        await restarted.run();
        timings.push({ stage, beforeCheckpoint, ms: performance.now() - start });
        await restarted.run();
        await restarted.restoreUnrelatedPending();
        expect(await restarted.managedVersions(FORGOTTEN_ID)).toEqual([]);
        const remaining = await restarted.managedVersions(KEEP_ID);
        expect(remaining.map((row) => row[1])).toEqual(KEEP.toReversed());
        if (backend === "entry-objects") expect(remaining).toEqual(unrelated);
        else expect(remaining[0]?.[0]).not.toBe(unrelated[0]?.[0]);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
    console.log(JSON.stringify({ backend, resumedCleanupAtEachBoundary: timings }));
  },
  process.platform === "win32" ? 120_000 : 30_000,
);

test("managed history checks retained bytes against the current policy on both listing and direct entry reads", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-history-policy-"));
  try {
    const files = new VaultFiles(root);
    let withdrawn = false;
    const history = new FileHistory(
      files,
      () => new Date(),
      () => ({ id: FORGOTTEN_ID, blocked: false }),
      (_, bytes) => !withdrawn || !Buffer.from(bytes).includes(FORGOTTEN),
    );
    const old = await history.recordRevision(OLD_PATH, Buffer.from(FORGOTTEN), false, "edit", "before", false);
    const kept = await history.recordRevision(OLD_PATH, Buffer.from(SHARED), false, "edit", "after", false);
    expect(await history.read(old!)).toBe(FORGOTTEN);
    withdrawn = true;
    expect(await history.timeline(OLD_PATH)).toEqual([kept]);
    await expect(history.read(old!)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await history.read(kept!)).toBe(SHARED);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
