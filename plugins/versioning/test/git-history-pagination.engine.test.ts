import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { initGraphRepository, seedLargeCommitGraph } from "../../../packages/ui/test/commit-graph-fixture.js";

type Page = {
  kind: "history";
  head: string | null;
  commits: { id: string; parents: string[]; subject: string }[];
  next?: string | null;
  continuationError?: string;
};
async function page(engine: RunningEngine, request: unknown): Promise<Page> {
  const reply = await engine.dispatcher.call("desktop", {
    capability: "git.history",
    input: { request },
    requestId: randomUUID(),
  });
  if (!reply.ok) throw new Error(reply.error.message);
  return reply.data as Page;
}

test.each([1001, 10000])(
  "实际 Vault git.history 逐页返回 %i 个真实提交并保留三父边，普通浏览不写入",
  async (count) => {
    const work = mkdtempSync(join(tmpdir(), "huhu-git-page-"));
    const root = join(work, "vault");
    mkdirSync(root);
    let engine: RunningEngine | undefined;
    try {
      const git = initGraphRepository(root);
      seedLargeCommitGraph(root, count);
      // Independent ordinary worktree bytes remain untouched, including a staged file.
      const note = join(root, "note.md");
      writeFileSync(note, "用户正文\n");
      git("add", "note.md");
      const snapshot = () => ({
        head: git("rev-parse", "HEAD"),
        refs: git("show-ref"),
        index: git("ls-files", "--stage"),
        note: readFileSync(note, "utf8"),
      });
      const before = snapshot();
      const expected = git("rev-list", "--topo-order", "--parents", "HEAD", "--branches", "--remotes", "--tags")
        .split("\n")
        .map((line) => line.split(" "));
      expect(expected).toHaveLength(count);
      seedPluginPreferences(root, { versioning: true, safe: false, mcp: false });
      engine = await boot({ vaultPath: root, create: true });
      const first = await page(engine, { kind: "history", ref: "*", limit: 1000 });
      expect(first.commits).toHaveLength(1000);
      expect(first.next).toEqual(expect.any(String));
      const all = [...first.commits];
      let cursor = first.next;
      let pages = 1;
      while (typeof cursor === "string") {
        const next = await page(engine, { kind: "history", ref: "*", limit: 1000, cursor });
        expect(next.commits.length).toBeGreaterThan(0);
        expect(next.commits.length).toBeLessThanOrEqual(1000);
        expect(next.head).toBe(first.head);
        expect(next.continuationError).toBeUndefined();
        all.push(...next.commits);
        cursor = next.next;
        pages++;
        expect(pages).toBeLessThanOrEqual(Math.ceil(count / 1000));
      }
      expect(cursor).toBeNull();
      expect(pages).toBe(Math.ceil(count / 1000));
      expect(all.map(({ id, parents }) => [id, ...parents])).toEqual(expected);
      expect(new Set(all.map(({ id }) => id)).size).toBe(count);
      // A fork has distinct children in Git. Counting side refs alone misses their actual branch points.
      const children = new Map<string, number>();
      for (const [, ...parents] of expected)
        for (const parent of parents) children.set(parent, (children.get(parent) ?? 0) + 1);
      const forks = all.filter(({ id }) => (children.get(id) ?? 0) > 1);
      const merges = all.filter(({ parents }) => parents.length > 1);
      // Forks and merges lie on main. Their creation order is the reverse of their topological order.
      const series = (step: number, end: number) =>
        Array.from({ length: Math.floor(end / step) }, (_, i) => `History fixture ${(i + 1) * step}`);
      expect(forks.map(({ subject }) => subject).reverse()).toEqual(series(20, count - 2));
      expect(merges.map(({ subject }) => subject).reverse()).toEqual(series(40, count));
      expect(merges.every(({ parents }) => parents.length === 3)).toBe(true);
      expect(snapshot()).toEqual(before);

      // A normal user commit between reads retires the previous graph snapshot.
      git("commit", "--allow-empty", "-qm", "普通的新提交");
      const changed = await engine.dispatcher.call("desktop", {
        capability: "git.history",
        input: { request: { kind: "history", ref: "*", limit: 1000, cursor: first.next } },
        requestId: randomUUID(),
      });
      expect(changed).toMatchObject({ ok: false });
      const refreshed = await page(engine, { kind: "history", ref: "*", limit: 1000 });
      expect(refreshed.head).toBe(git("rev-parse", "HEAD"));
      expect(refreshed.head).not.toBe(first.head);
    } finally {
      await engine?.shutdown();
      rmSync(work, { recursive: true, force: true });
    }
  },
  120_000,
);

test("普通浅检出显示真实可见父边，并明确解释无法稳定核实的后续页", async () => {
  const work = mkdtempSync(join(tmpdir(), "huhu-git-page-shallow-"));
  const source = join(work, "source");
  const root = join(work, "vault");
  mkdirSync(source);
  let engine: RunningEngine | undefined;
  try {
    const git = initGraphRepository(source);
    seedLargeCommitGraph(source, 8);
    execFileSync("git", ["clone", "--depth=2", "-q", pathToFileURL(source).href, root]);
    seedPluginPreferences(root, { versioning: true, safe: false, mcp: false });
    engine = await boot({ vaultPath: root, create: true });
    const first = await page(engine, { kind: "history", ref: "@head", limit: 1 });
    expect(first.commits).toHaveLength(1);
    expect(first.next).toBeNull();
    expect(first.continuationError).toContain("浅克隆");
    const complete = await page(engine, { kind: "history", ref: "@head", limit: 10 });
    expect(complete.commits).toHaveLength(2);
    expect(complete.next).toBeNull();
    expect(complete.continuationError).toBeUndefined();
    for (const item of complete.commits) {
      const parents = git("cat-file", "commit", item.id)
        .split("\n\n")[0]!
        .split("\n")
        .filter((line) => line.startsWith("parent "))
        .map((line) => line.slice(7));
      expect(item.parents).toEqual(parents);
    }
    const boundary = complete.commits[1]!;
    const reply = await engine.dispatcher.call("desktop", {
      capability: "git.history",
      input: { request: { kind: "commit", id: boundary.id } },
      requestId: randomUUID(),
    });
    expect(reply).toMatchObject({
      ok: true,
      data: {
        commit: { id: boundary.id, parents: boundary.parents },
        changes: [],
        comparisonError: expect.any(String),
      },
    });
  } finally {
    await engine?.shutdown();
    rmSync(work, { recursive: true, force: true });
  }
}, 60_000);
