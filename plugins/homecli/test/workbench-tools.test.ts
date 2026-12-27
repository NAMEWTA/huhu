import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { expect, test } from "vitest";
import { agentBranches, type WorkbenchAgent } from "../src/shared/workbench-agents.js";
import { quoteTerminalPath } from "../src/ui/ScopedTerminal.js";

function agent(id: string, activity: WorkbenchAgent["activity"], parentId: string | null = null): WorkbenchAgent {
  return { id, sessionId: id, parentId, address: id, provider: "shell", title: id, activity };
}

test("priority promotes the parent of a blocked child and keeps unknown terminals last", () => {
  const rows = [
    agent("active", "running"),
    agent("parent", "waiting"),
    agent("child", "action", "parent"),
    agent("offline", "unknown"),
  ];
  const tree = agentBranches(rows, true);
  expect(tree.map(({ agent }) => agent.id)).toEqual(["parent", "active", "offline"]);
  expect(tree[0]?.children[0]?.agent).toMatchObject({ id: "child", activity: "action" });
});

test("quotes only a completed path in the target shell and refuses terminal control characters", () => {
  expect(quoteTerminalPath("/tmp/O'Brien.png", "posix")).toBe("'/tmp/O'\\''Brien.png' ");
  expect(quoteTerminalPath("C:\\Temp\\O'Brien.png", "powershell")).toBe("'C:\\Temp\\O''Brien.png' ");
  expect(quoteTerminalPath("/tmp/first\nnext", "posix")).toBeUndefined();
  expect(quoteTerminalPath("/tmp/escape\u001b", "posix")).toBeUndefined();
});

// These are engine integrations. Each uses real Git index snapshots, a guarded
// commit and disk readback.
const gitIntegration = { timeout: 30_000 };

test(
  "desktop Changes mounts its capabilities, rejects stale confirmation and commits only the selected file",
  gitIntegration,
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-workbench-changes-"));
    let engine: RunningEngine | undefined;
    const git = (...args: string[]) =>
      execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
      });
    try {
      git("init", "-b", "main");
      git("config", "user.name", "Fixture");
      git("config", "user.email", "workbench@example.invalid");
      await writeFile(path.join(root, "picked.txt"), "first");
      await writeFile(path.join(root, "staged.txt"), "first");
      git("add", "picked.txt", "staged.txt");
      git("commit", "-m", "initial");
      seedPluginPreferences(root, { homecli: true });
      engine = await boot({ vaultPath: root, create: true });
      const call = async <T>(capability: string, input: unknown): Promise<T> => {
        const result = await engine!.dispatcher.call("desktop", {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
        if (!result.ok) throw Object.assign(new Error(result.error.message), { code: result.error.code });
        return result.data as T;
      };
      const [space] = await call<{ id: string; revision: number }[]>("homecli.workspaces.local.list", {});
      const scope = { spaceId: space!.id, spaceRevision: space!.revision };
      await writeFile(path.join(root, "picked.txt"), "selected by user");
      const first = await call<{ revision: string }>("homecli.workspaces.local.changes", scope);
      await writeFile(path.join(root, "staged.txt"), "still staged separately");
      git("add", "staged.txt");
      await expect(
        call("homecli.workspaces.local.commit", {
          ...scope,
          paths: ["picked.txt"],
          message: "selected",
          revision: first.revision,
        }),
      ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      const reviewed = await call<{ revision: string }>("homecli.workspaces.local.changes", scope);
      const base = git("rev-parse", "HEAD");
      await writeFile(path.join(root, "picked.txt"), "changed once more");
      await expect(
        call<string>("homecli.workspaces.local.diff", { ...scope, path: "picked.txt", revision: reviewed.revision }),
      ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      await expect(
        call("homecli.workspaces.local.commit", {
          ...scope,
          paths: ["picked.txt"],
          message: "selected",
          revision: reviewed.revision,
        }),
      ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      expect(git("rev-parse", "HEAD")).toBe(base);
      await writeFile(path.join(root, "picked.txt"), "selected by user");
      const now = await call<{ revision: string }>("homecli.workspaces.local.changes", scope);
      await expect(
        call<string>("homecli.workspaces.local.diff", { ...scope, path: "picked.txt", revision: now.revision }),
      ).resolves.toContain("selected by user");
      await call("homecli.workspaces.local.commit", {
        ...scope,
        paths: ["picked.txt"],
        message: "selected",
        revision: now.revision,
      });
      expect(git("show", "--name-only", "--format=", "HEAD").trim()).toBe("picked.txt");
      expect(git("diff", "--cached", "--name-only").trim()).toBe("staged.txt");
      expect(git("show", ":staged.txt")).toBe("still staged separately");
      expect(git("show", "HEAD:picked.txt")).toBe("selected by user");
    } finally {
      await engine?.shutdown();
      await rm(root, { recursive: true, force: true });
    }
  },
);

test("Git file previews and confirmation revisions are bound to the verified checkout", gitIntegration, async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-pane-scope-"));
  const checkout = `${root}-review`;
  let engine: RunningEngine | undefined;
  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args],
      { cwd, encoding: "utf8" },
    ).trim();
  try {
    git(root, "init", "-b", "main");
    git(root, "config", "core.autocrlf", "false");
    // The engine commits with the repository's own identity; CI runners have no global Git user.
    git(root, "config", "user.name", "Fixture");
    git(root, "config", "user.email", "fixture@example.invalid");
    await writeFile(path.join(root, "same.md"), "共同基线\n");
    git(root, "add", "same.md");
    git(root, "commit", "-m", "initial");
    git(root, "worktree", "add", "-b", "review", checkout);
    git(checkout, "commit", "--allow-empty", "-m", "review only");
    const mainHead = git(root, "rev-parse", "HEAD");
    const reviewHead = git(checkout, "rev-parse", "HEAD");
    await writeFile(path.join(root, "same.md"), "主树的草稿\n");
    await writeFile(path.join(checkout, "same.md"), "审查树的草稿\n");
    seedPluginPreferences(root, { homecli: true });
    engine = await boot({ vaultPath: root, create: true });
    const call = async <T>(capability: string, input: unknown): Promise<T> => {
      const result = await engine!.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      if (!result.ok) throw Object.assign(new Error(result.error.message), { code: result.error.code });
      return result.data as T;
    };
    const [space] = await call<{ id: string; revision: number }[]>("homecli.workspaces.local.list", {});
    const main = { spaceId: space!.id, spaceRevision: space!.revision };
    const review = { ...main, checkoutRoot: checkout };
    const { revision } = await call<{ revision: string }>("homecli.workspaces.local.changes", review);
    await expect(call("homecli.workspaces.local.files.open", { ...review, path: "same.md" })).resolves.toMatchObject({
      text: "审查树的草稿\n",
    });
    await expect(
      call<string>("homecli.workspaces.local.diff", { ...review, revision, path: "same.md" }),
    ).resolves.toContain("+审查树的草稿");
    const readHistory = (request: unknown) =>
      call<{ head: string; branch: string; commits: { id: string; parents: string[] }[]; next: string | null }>(
        "homecli.workspaces.local.gitHistory",
        { ...review, request },
      );
    const refs = git(root, "show-ref");
    const index = git(checkout, "ls-files", "--stage");
    const firstPage = await readHistory({ kind: "history", ref: "@head", limit: 1 });
    expect(firstPage).toMatchObject({ head: reviewHead, branch: "refs/heads/review", commits: [{ id: reviewHead }] });
    expect(firstPage.next).toEqual(expect.any(String));
    if (!firstPage.next) throw new Error("预期已选工作树的真实续页");
    const nextPage = await readHistory({ kind: "history", ref: "@head", limit: 1, cursor: firstPage.next });
    expect(nextPage).toMatchObject({ head: reviewHead, commits: [{ id: mainHead }], next: null });
    expect(git(root, "show-ref")).toBe(refs);
    expect(git(checkout, "ls-files", "--stage")).toBe(index);
    const write = { paths: ["same.md"], message: "reviewed", revision };
    await expect(call("homecli.workspaces.local.commit", { ...main, ...write })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(git(root, "show-ref")).toBe(refs);
    expect(git(checkout, "ls-files", "--stage")).toBe(index);
    await call("homecli.workspaces.local.commit", { ...review, ...write });
    expect(await readFile(path.join(root, "same.md"), "utf8")).toBe("主树的草稿\n");
    expect(git(checkout, "rev-parse", "HEAD^")).toBe(reviewHead);
    expect(git(root, "rev-parse", "HEAD")).toBe(mainHead);
    expect(git(checkout, "show", "HEAD:same.md")).toBe("审查树的草稿");
  } finally {
    await engine?.shutdown();
    await rm(checkout, { recursive: true, force: true });
    await rm(root, { recursive: true, force: true });
  }
});
