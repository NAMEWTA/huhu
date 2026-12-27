import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { errors } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { initGraphRepository } from "../../../packages/ui/test/commit-graph-fixture.js";
import { GitRunner } from "../src/engine/git.js";
import { GitRemoteCredentials, type GitLogin } from "../src/engine/remote-auth.js";
import { VaultGit } from "../src/engine/repo.js";
import { SyncTransport } from "../src/engine/sync-transport.js";
import { DEFAULT_SYNC, VaultSync } from "../src/engine/sync.js";

test.each(["自动计划失效", "工具撤权", "知识撤权", "无凭据复查目标后撤权", "仍有授权"])(
  "普通同步在最后一次异步准备后检查授权，保留本地提交回执 · %s",
  async (scenario) => {
    using root = mkdtempDisposableSync(join(tmpdir(), "huhu-sync-auth-"));
    const git = initGraphRepository(root.path);
    git("commit", "--allow-empty", "-qm", "initial");
    const head = git("rev-parse", "HEAD");
    writeFileSync(join(root.path, "draft.md"), "local draft\n");
    const remote = "https://fixture.invalid/team/repo.git";
    const revision = randomUUID();
    const anonymous = scenario === "无凭据复查目标后撤权";
    const denial = errors.permissionDenied("测试撤权");
    let fetched = false;
    let prepared = false;
    let sends = 0;
    class Credentials extends GitRemoteCredentials {
      override async status() {
        return { state: "configured" as const, revision };
      }
      override async use<T>(_target: string, operation: (login: GitLogin) => Promise<T>) {
        await Promise.resolve();
        if (fetched) prepared = true;
        return operation({ username: "fixture", token: "fixture" });
      }
    }
    const knowledge = () => ({
      known: () => false,
      inspect: (file: string) => file === "draft.md",
      check: () => undefined,
      assertCurrent() {
        if (prepared && scenario === "知识撤权") throw denial;
      },
    });
    const credentials = anonymous ? undefined : new Credentials();
    const sync = new VaultSync(root.path, undefined, {}, credentials, false, undefined, undefined, knowledge);
    const { branch } = sync.update({ remote, mode: "full" });
    const repositoryId = await new VaultGit(root.path).toolIdentity();
    const expected = { repositoryId, head, remote, branch, authRevision: anonymous ? null : revision };
    const check = () => {
      if (prepared && (anonymous || scenario === "工具撤权")) throw denial;
    };
    const run = GitRunner.prototype.run;
    const commands = vi.spyOn(GitRunner.prototype, "run").mockImplementation(async function (
      this: GitRunner,
      args,
      opts,
    ) {
      if (args.includes("fetch") || args.includes("push")) {
        opts?.beforeStart?.();
        if (args.includes("fetch")) fetched = true;
        else sends++;
        return { code: 0, stdout: "", stderr: "" };
      }
      const result = await run.call(this, args, opts);
      if (anonymous && fetched && opts?.privateNetwork && args.includes("--push")) prepared = true;
      return result;
    });
    try {
      const automatic = scenario === "自动计划失效";
      const operation = automatic
        ? sync.runAutomatic("sync", () => !prepared)
        : sync.run("push", undefined, expected, check);
      const result = await operation.catch((error: unknown) => error);
      expect(prepared).toBe(true);
      const localCommit = git("rev-parse", "HEAD");
      expect(localCommit).not.toBe(head);
      expect(git("show", "HEAD:draft.md")).toBe("local draft");
      if (scenario === "仍有授权") {
        expect(sends).toBe(1);
        expect(result).toEqual({ pulled: false, pushed: true, committed: true });
      } else {
        expect(sends).toBe(0);
        expect(result).toMatchObject({
          code: automatic ? "INTERNAL" : "PERMISSION_DENIED",
          details: { localCommit, ...(automatic && { reason: "cancelled" }) },
        });
        expect(result).not.toHaveProperty("details.outcome");
      }
    } finally {
      commands.mockRestore();
      sync.dispose();
    }
  },
  30_000,
);

test("Git 仍有前一个命令时，出队前撤权不交付下一条命令", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "huhu-sync-queue-"));
  const git = new GitRunner({ workTree: root.path });
  const transport = new SyncTransport(root.path, git, undefined, undefined);
  const denial = errors.permissionDenied("排队期间撤权");
  let revoked = false;
  // Use the real serial runner, with two local, read-only commands and no network.
  const prior = git.run(["--version"]).then(() => {
    revoked = true;
  });
  const sending = transport.network(
    DEFAULT_SYNC,
    null,
    new AbortController().signal,
    "a".repeat(40),
    false,
    undefined,
    undefined,
    git,
    () => ["--version"],
    () => {
      if (revoked) throw denial;
    },
  );
  await prior;
  await expect(sending).rejects.toBe(denial);
});

test.each([false, true])("无 HTTP 认证的传输同样在异步准备后检查授权 · tool=%s", async (tool) => {
  using root = mkdtempDisposableSync(join(tmpdir(), "huhu-sync-ssh-"));
  const git = new GitRunner({ workTree: root.path });
  const transport = new SyncTransport(root.path, git, undefined, undefined);
  const denial = errors.permissionDenied("测试撤权");
  let revoked = false;
  const sending = transport.network(
    { ...DEFAULT_SYNC, remote: "git@fixture.invalid:team/repo.git" },
    null,
    new AbortController().signal,
    "a".repeat(40),
    tool,
    undefined,
    async () => {
      await Promise.resolve();
      revoked = true;
    },
    git,
    () => ["--version"],
    () => {
      if (revoked) throw denial;
    },
  );
  await expect(sending).rejects.toBe(denial);
  expect(revoked).toBe(true);
});
