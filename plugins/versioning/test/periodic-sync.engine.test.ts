import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { OwnedAutomationPlan } from "@huhu/contracts";
import { assert, expect, test, vi } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { graphGitOverrides, initGraphRepository } from "../../../packages/ui/test/commit-graph-fixture.js";
import type { PlanScheduler } from "../../automations/src/engine/plan-scheduler.js";
import { gitInstalled, GitRunner } from "../src/engine/git.js";
import { PushHeadPreview, VaultSync } from "../src/engine/sync.js";
import { SyncPushHead } from "../src/engine/sync-push-head.js";

type PlanDetail = OwnedAutomationPlan["detail"];

const fixture = vi.hoisted(() => ({ runtime: undefined as PlanScheduler | undefined, now: Date.UTC(2026, 10, 25) }));
vi.mock("../../automations/src/engine/index.js", async (original) => {
  const module = await original<typeof import("../../automations/src/engine/index.js")>();
  return {
    ...module,
    apply: ((ctx, api, options) => {
      const result = module.apply(ctx, api, { ...options, schedule: false, now: () => new Date(fixture.now) });
      fixture.runtime = result.runtime;
      return result;
    }) satisfies typeof module.apply,
  };
});

const git = (dir: string, ...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
const commit = (dir: string, title: string) =>
  git(dir, "-c", "user.name=Fixture", "-c", "user.email=fixture@localhost", "commit", "--quiet", "-m", title);

function desktop(current: () => RunningEngine | undefined) {
  async function dispatch(capability: string, input: unknown = {}, intentKey?: string) {
    const engine = current();
    assert(engine);
    return engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: intentKey ?? randomUUID(),
      ...(intentKey && { intentKey }),
    });
  }
  async function call<T = unknown>(capability: string, input: unknown = {}, intentKey?: string): Promise<T> {
    const result = await dispatch(capability, input, intentKey);
    assert(result.ok, JSON.stringify(result));
    return result.data as T;
  }
  const settings = () =>
    call<{ mode: string; revision: string; periodics: { pull: PlanDetail; sync: PlanDetail } }>("sync.get");
  const read = (planId: string) => call<PlanDetail>("automations.plans.read", { planId });
  return { call, dispatch, settings, read };
}

test.skipIf(!(await gitInstalled()))(
  "full plan pulls and pushes through the original Git lock; pausing it survives both plugin and Engine restarts",
  async () => {
    const root = mkdtempSync(path.join(tmpdir(), "huhu-git-plan-"));
    const vaultPath = path.join(root, "vault");
    const peer = path.join(root, "peer");
    const remote = path.join(root, "remote.git");
    mkdirSync(path.join(vaultPath, ".huhu/sync"), { recursive: true });
    git(root, "init", "--quiet", "--bare", "--initial-branch=main", remote);
    git(root, "clone", "--quiet", remote, peer);
    writeFileSync(path.join(peer, "common.md"), "common fixture");
    git(peer, "add", "common.md");
    commit(peer, "common");
    git(peer, "push", "--quiet", "origin", "main");
    const configFile = path.join(vaultPath, ".huhu/sync/config.json");
    writeFileSync(configFile, JSON.stringify({ remote, branch: "main", exclude: [] }));
    let engine: RunningEngine | undefined;
    const { call, dispatch, settings, read } = desktop(() => engine);
    async function pause(plan: PlanDetail) {
      expect(
        await call("automations.plans.pause", {
          planId: plan.planId,
          expectedRevision: plan.revision,
          intentId: randomUUID(),
        }),
      ).toMatchObject({ outcome: "completed" });
    }
    try {
      seedPluginPreferences(vaultPath, { versioning: true, automations: true });
      engine = await boot({ vaultPath, create: true });
      await call("git.init");
      const before = await settings();
      expect(before).toMatchObject({
        mode: "off",
        periodics: {
          pull: { managementKind: "builtin", intent: "paused" },
          sync: { managementKind: "builtin", intent: "paused" },
        },
      });
      const { confirmation } = await call<{ confirmation: { id: string } }>("sync.preview", { mode: "pull" });
      await call("sync.run", { mode: "pull", confirmationId: confirmation.id });
      writeFileSync(path.join(peer, "remote.md"), "remote plan fixture");
      git(peer, "add", "remote.md");
      commit(peer, "remote input");
      git(peer, "push", "--quiet", "origin", "main");
      writeFileSync(path.join(vaultPath, "local.md"), "local plan fixture");
      const configured = await settings();
      expect(
        await call("sync.update", { mode: "full", pushIntervalSec: 61, expectedRevision: configured.revision }),
      ).toMatchObject({ mode: "full" });
      expect(JSON.parse(readFileSync(configFile, "utf8"))).toEqual({ remote, branch: "main", exclude: [] });
      const full = await settings();
      await pause(full.periodics.pull);
      expect(await settings()).toMatchObject({
        mode: "full",
        periodics: { pull: { intent: "paused" }, sync: { intent: "enabled" } },
      });
      const { planId } = full.periodics.sync;
      expect(await call("automations.plans.read", { planId })).toMatchObject({
        revision: full.periodics.sync.revision,
      });
      assert(fixture.runtime);
      await fixture.runtime.tick();
      const manual = await call<{ confirmation: { id: string } }>("sync.preview", { mode: "sync" });
      fixture.now += 61_000;
      await fixture.runtime.tick();
      await expect.poll(async () => (await read(planId)).lastOccurrence?.state, { timeout: 8_000 }).toBe("completed");
      expect(readFileSync(path.join(vaultPath, "remote.md"), "utf8")).toBe("remote plan fixture");
      expect(git(remote, "show", "main:local.md")).toBe("local plan fixture");
      const pushed = git(remote, "rev-parse", "main");
      expect(await dispatch("sync.run", { mode: "sync", confirmationId: manual.confirmation.id })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT", message: "同步预览或目标已变化，请重新预览并确认" },
      });
      expect(git(remote, "rev-parse", "main")).toBe(pushed);
      expect(git(vaultPath, "rev-parse", "HEAD")).toBe(pushed);

      await pause((await settings()).periodics.sync);
      expect(await settings()).toMatchObject({ mode: "off" });
      await call("plugins.setEnabled", { id: "versioning", enabled: false });
      expect(await call("automations.plans.read", { planId })).toMatchObject({
        intent: "paused",
        availability: { state: "blocked", reason: "plugin-disabled" },
      });
      await call("plugins.setEnabled", { id: "versioning", enabled: true });
      await engine.shutdown();
      engine = await boot({ vaultPath });
      fixture.now += 600_000;
      await fixture.runtime?.tick();
      expect(await settings()).toMatchObject({
        mode: "off",
        periodics: { pull: { intent: "paused" }, sync: { intent: "paused" } },
      });
      expect((await read(planId)).managementKind).toBe("builtin");
    } finally {
      await engine?.shutdown();
      rmSync(root, { recursive: true, force: true });
    }
  },
  25_000,
);

test.skipIf(!(await gitInstalled()))(
  "B04 自动同步发送途中确认纯推送，共用队列、拒绝过期预览且原意图回查不再发送",
  async () => {
    using work = mkdtempDisposableSync(path.join(tmpdir(), "huhu-sync-queue-"));
    const vaultPath = path.join(work.path, "vault");
    const remote = path.join(work.path, "remote.git");
    mkdirSync(vaultPath);
    const local = initGraphRepository(vaultPath);
    local("init", "--bare", "-q", "--initial-branch=main", "--template=", remote);
    const note = path.join(vaultPath, "note.md");
    writeFileSync(note, "base");
    local("add", "note.md");
    local("commit", "-qm", "base");
    const base = local("rev-parse", "HEAD");
    local("push", "--quiet", remote, "main");
    writeFileSync(note, "approved");
    local("commit", "-qam", "approved");
    const approved = local("rev-parse", "HEAD");
    seedPluginPreferences(vaultPath, { versioning: true, automations: true });
    let engine: RunningEngine | undefined;
    const { call, dispatch, settings, read } = desktop(() => engine);
    let release!: () => void;
    const readyToSend = new Promise<void>((resolve) => {
      release = resolve;
    });
    let background: Promise<void> | undefined;
    let manual: ReturnType<typeof dispatch> | undefined;
    const now = fixture.now;
    try {
      for (const [key, value] of Object.entries(graphGitOverrides(work.path))) vi.stubEnv(key, value);
      engine = await boot({ vaultPath, create: true });
      await call("sync.update", { remote, branch: "main", mode: "full", pullIntervalSec: 3600, pushIntervalSec: 61 });
      const { planId } = (await settings()).periodics.sync;
      const { approval, commits } = PushHeadPreview.parse(await call("sync.pushHead.preview"));
      expect(approval).toMatchObject({ head: approved, upstream: base });
      expect(commits).toEqual([approved]);
      writeFileSync(note, "automatic");

      // Hold only the actual Git send. Both owners, the queue and the scheduler run unmodified.
      const run = GitRunner.prototype.run;
      const approvals = vi.spyOn(SyncPushHead.prototype, "isApproved");
      const queue = vi.spyOn(VaultSync.prototype, "exclusive");
      const pushes: string[][] = [];
      let checksAtDelivery: number | undefined;
      vi.spyOn(GitRunner.prototype, "run").mockImplementation(async function (this: GitRunner, args, options) {
        if (!args.includes("push")) return run.call(this, args, options);
        pushes.push([...args]);
        await readyToSend;
        const result = await run.call(this, args, options);
        checksAtDelivery = approvals.mock.calls.length;
        return result;
      });
      assert(fixture.runtime);
      await fixture.runtime.tick();
      fixture.now += 61_000;
      // tick awaits its scheduled effects, so join it only after opening the send gate.
      background = fixture.runtime.tick();
      void background.catch(() => undefined);
      await expect.poll(() => pushes.length, { timeout: 20_000 }).toBe(1);
      const automatic = local("rev-parse", "HEAD");
      expect(local("rev-parse", "HEAD^")).toBe(approved);
      expect(local("show", "HEAD:note.md")).toBe("automatic");
      expect(git(remote, "rev-parse", "main")).toBe(base);

      // New work after the automatic commit must belong to neither send.
      writeFileSync(note, "manual index");
      local("add", "note.md");
      writeFileSync(note, "later worktree");
      writeFileSync(path.join(vaultPath, "later.md"), "untracked");
      const index = local("write-tree");
      const status = () => local("status", "--porcelain", "--", "note.md", "later.md");
      const before = status();
      expect(before.split(/\r?\n/)).toEqual(["MM note.md", "?? later.md"]);
      const send = () => dispatch("sync.pushHead", { approval });
      manual = send();
      await expect.poll(() => queue.mock.calls.length, { timeout: 5_000 }).toBe(2);
      expect(queue.mock.contexts[1]).toBe(queue.mock.contexts[0]);
      expect(approvals).not.toHaveBeenCalled();
      release();
      await background;
      const rejected = {
        ok: false,
        error: { code: "VERSION_CONFLICT", details: { outcome: "not-sent", previewId: approval.id } },
      };
      expect(await manual).toMatchObject(rejected);
      expect(await send()).toMatchObject(rejected);
      expect(checksAtDelivery).toBe(0);
      expect(approvals).toHaveBeenCalledOnce();
      const latest = async () => (await read(planId)).lastOccurrence;
      await expect.poll(async () => (await latest())?.state, { timeout: 8_000 }).toBe("completed");
      const occurrenceId = (await latest())!.occurrenceId;
      expect(await call("automations.plans.readOccurrence", { occurrenceId })).toMatchObject({
        occurrence: { occurrenceId, plan: { planId }, state: "completed", timing: { trigger: "scheduled" } },
        effects: [{ occurrenceId, state: "completed", domainRef: { kind: "git-commit", id: automatic } }],
      });
      expect(pushes).toHaveLength(1);
      expect(pushes[0]!.slice(-2)).toEqual(["origin", automatic + ":refs/heads/main"]);
      expect(git(remote, "rev-parse", "main")).toBe(automatic);
      expect(git(remote, "show", "main:note.md")).toBe("automatic");
      expect(git(remote, "ls-tree", "--name-only", "main", "--", "later.md")).toBe("");
      expect(local("rev-parse", "HEAD")).toBe(automatic);
      expect(local("write-tree")).toBe(index);
      expect(local("show", ":note.md")).toBe("manual index");
      expect(readFileSync(note, "utf8")).toBe("later worktree");
      expect(readFileSync(path.join(vaultPath, "later.md"), "utf8")).toBe("untracked");
      expect(status()).toBe(before);
    } finally {
      release();
      try {
        await Promise.allSettled([background, manual]);
        await engine?.shutdown();
      } finally {
        fixture.now = now;
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
      }
    }
  },
  60_000,
);
