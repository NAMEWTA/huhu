import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { errors } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { initGraphRepository, runGraphGit } from "../../../packages/ui/test/commit-graph-fixture.js";
import { GitRunner } from "../src/engine/git.js";
import { GitRemoteCredentials, type GitLogin } from "../src/engine/remote-auth.js";
import { SyncTransport } from "../src/engine/sync-transport.js";
import { PushHeadPreview, VaultSync, type PushHeadApproval } from "../src/engine/sync.js";

function project(root: string) {
  const git = initGraphRepository(root);
  writeFileSync(join(root, "draft.md"), "local draft\n");
  git("add", "--", "draft.md");
  git("commit", "-qm", "approved draft");
  return git;
}

test("纯推送在取得凭据时失权，交给 Git 前拒绝，不误报为已发送结果未知", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "huhu-head-auth-"));
  project(root.path);
  const revision = randomUUID();
  const denial = errors.permissionDenied("测试撤权");
  let sending = false;
  let revoked = false;
  let sends = 0;
  class Credentials extends GitRemoteCredentials {
    override async status() {
      return { state: "configured" as const, revision };
    }
    override async use<T>(_target: string, operation: (login: GitLogin) => Promise<T>) {
      await Promise.resolve();
      if (sending) revoked = true;
      return operation({ username: "fixture", token: "fixture" });
    }
  }
  const sync = new VaultSync(root.path, undefined, {}, new Credentials());
  sync.update({ remote: "https://fixture.invalid/team/repo.git" });
  // Keep real transport and askpass preparation. Only the remote commands are simulated.
  const run = GitRunner.prototype.run;
  const network = SyncTransport.prototype.network;
  const commands = vi.spyOn(GitRunner.prototype, "run").mockImplementation(async function (
    this: GitRunner,
    args,
    opts,
  ) {
    if (args.includes("push")) {
      opts?.beforeStart?.();
      sends++;
    }
    if (args.includes("push") || args.includes("--refs")) return { code: 0, stdout: "", stderr: "" };
    return run.call(this, args, opts);
  });
  const transfer = vi.spyOn(SyncTransport.prototype, "network").mockImplementation(async function (
    this: SyncTransport,
    ...args
  ) {
    sending = args[5]?.operation === "send";
    return network.apply(this, args);
  });
  try {
    const { approval } = await sync.previewPushHead();
    const result = await sync
      .pushHead(approval, undefined, () => {
        if (revoked) throw denial;
      })
      .catch((e: unknown) => e);
    expect(revoked).toBe(true);
    expect(sends).toBe(0);
    expect(result).toBe(denial);
  } finally {
    transfer.mockRestore();
    commands.mockRestore();
    sync.dispose();
  }
}, 30_000);

test.each(["未发送", "结果未知"])(
  "纯推送同坐标重新确认只允许明确未发送的意图恢复，已完成仅回查 · %s",
  async (outcome) => {
    using work = mkdtempDisposableSync(join(tmpdir(), "huhu-head-intent-"));
    const root = join(work.path, "vault");
    const remote = join(work.path, "remote.git");
    mkdirSync(root);
    const git = project(root);
    git("init", "--bare", "-q", "--initial-branch=main", "--template=", remote);
    const head = git("rev-parse", "HEAD");
    seedPluginPreferences(root, { versioning: true });
    const engine = await boot({ vaultPath: root, create: true });
    const call = (capability: string, input: unknown) =>
      engine.dispatcher.call("desktop", { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
    const preview = async () => {
      const reply = await call("sync.pushHead.preview", {});
      if (!reply.ok) throw new Error(reply.error.message);
      return PushHeadPreview.parse(reply.data).approval;
    };
    const send = (approval: PushHeadApproval) => call("sync.pushHead", { approval });
    const run = GitRunner.prototype.run;
    let sends = 0;
    const commands = vi.spyOn(GitRunner.prototype, "run").mockImplementation(async function (
      this: GitRunner,
      args,
      opts,
    ) {
      if (args.includes("push")) {
        sends++;
        if (outcome === "结果未知") {
          opts?.beforeStart?.();
          throw new Error("transport interrupted after admission");
        }
      }
      return run.call(this, args, opts);
    });
    try {
      expect(await call("sync.update", { remote, branch: "main" })).toMatchObject({ ok: true });
      const original = await preview();
      const receipt = { ok: true, data: { head, remoteHead: head, pushed: true, pulled: false, committed: false } };
      if (outcome === "未发送") {
        const next = await preview();
        expect(next).toEqual({ ...original, id: next.id });
        expect(next.id).not.toBe(original.id);
        const rejected = { ok: false, error: { code: "VERSION_CONFLICT", details: { outcome: "not-sent" } } };
        expect(await send(original)).toMatchObject(rejected);
        expect(await send(original)).toMatchObject(rejected);
        expect(sends).toBe(0);
        expect(await send(next)).toMatchObject(receipt);
      } else {
        const unknown = { ok: false, error: { details: { outcome: "unknown" } } };
        expect(await send(original)).toMatchObject(unknown);
        const next = await preview();
        expect(next).toEqual({ ...original, id: next.id });
        expect(await send(next)).toMatchObject(unknown);
        expect(sends).toBe(1);
        // The original result eventually becomes visible outside this Engine.
        git("push", "--quiet", remote, "main");
        expect(await send(original)).toMatchObject(receipt);
      }
      expect(await send(original)).toMatchObject(receipt);
      expect(sends).toBe(1);
      expect(runGraphGit(remote, ["rev-parse", "main"])).toBe(head);
    } finally {
      commands.mockRestore();
      await engine.shutdown();
    }
  },
  60_000,
);
