import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, lstatSync, readlinkSync, createReadStream } from "node:fs";
import os from "node:os";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import type { ConflictSession } from "./conflicts/session.js";
import type { GitRunner } from "./git.js";
import { assertCredentialSnapshot } from "./sync-credentials.js";
import type { SyncContent, KnowledgeSyncPolicy } from "./sync-content.js";
import { outgoingCommits, outgoingPaths } from "./sync-outgoing.js";
import type { SyncConfig } from "./sync-config-store.js";
import type { SyncPreview, SyncMode } from "./sync-contract.js";
import { SyncAuthFailure, isPlainSyncRemote } from "./remote-auth.js";

type Plan = Awaited<ReturnType<SyncContent["planIncluded"]>>;
export type ManualRequest = { owner: string; mode: SyncMode };
export type ManualApproval = { owner: string; id: string };
type Review = ManualRequest & {
  id: string;
  preview: SyncPreview;
  remote: string;
  authRevision: string | null;
  localBranch: string;
  index: string;
  tracked: string | null;
  priorOrigin: string | null;
  candidate: string | null;
};
const changed = () => new HuhuError("VERSION_CONFLICT", "同步预览或目标已变化，请重新预览并确认", { retryable: false });

export function withLocalResult(error: unknown, localCommit: string | undefined) {
  if (!localCommit) return error;
  const cause = error instanceof HuhuError ? error : new HuhuError("INTERNAL", "同步未完成，请回读远端状态");
  const result = new HuhuError(cause.code, cause.message, {
    retryable: false,
    details: { ...cause.details, localCommit },
    ...(cause.recovery && { recovery: cause.recovery }),
  });
  return error instanceof SyncAuthFailure ? new SyncAuthFailure(result, error.scope) : result;
}

/** Uses a private index for both the preview and the commit. The real index is never staged by preview. */
export class SyncCandidates {
  private readonly reviews = new Map<string, Review>();
  constructor(
    private readonly root: string,
    private readonly git: GitRunner,
    private readonly content: SyncContent,
    private readonly identity: { name: string; email: string },
    private readonly head: (ref?: string) => Promise<string | null>,
    private readonly revision: () => string,
    private readonly authRevision: () => Promise<string | null>,
  ) {}

  private async source(signal: AbortSignal) {
    const localBranch = (
      await this.git.run(["symbolic-ref", "--short", "--quiet", "HEAD"], { signal, okCodes: [1] })
    ).stdout.trim();
    if (!localBranch || (await this.head("MERGE_HEAD")))
      throw errors.invalidInput("请先切换到本地分支并完成当前 Git 合并");
    const index = createHash("sha256")
      .update((await this.git.run(["ls-files", "--stage", "-v", "-z"], { signal })).stdout)
      .digest("hex");
    return { localBranch, index };
  }

  // Preserve the destination, policy and local branch across a conflict and restart.
  // A resolution never approves staging unrelated changes made in the meantime.
  private async currentBranch(signal: AbortSignal) {
    return (await this.git.run(["symbolic-ref", "--quiet", "HEAD"], { signal, okCodes: [1] })).stdout.trim();
  }

  async binding(signal: AbortSignal) {
    const localBranch = await this.currentBranch(signal);
    const destination = createHash("sha256")
      .update(JSON.stringify([this.revision(), await this.authRevision()]))
      .digest("hex");
    return { localBranch, destination };
  }

  async continuation(session: ConflictSession | null, config: SyncConfig, signal: AbortSignal, check?: () => void) {
    if (!session?.continuation?.localBranch) throw changed();
    const { localBranch, destination } = session.continuation;
    const assert = async () => {
      if (config.mode === "full") {
        if (
          session.remoteRef !== "refs/remotes/origin/" + config.branch ||
          destination !== (await this.binding(signal)).destination
        )
          throw changed();
        await this.assertDestination(config.remote, signal);
      }
      if (localBranch !== (await this.currentBranch(signal))) throw changed();
      signal.throwIfAborted();
      check?.();
    };
    await assert();
    return { assert, remoteHead: session.remoteHead };
  }

  async assertContinuation(remoteHead: string, upstream: string | null, signal: AbortSignal) {
    if (
      !upstream ||
      (remoteHead !== upstream &&
        (await this.git.run(["merge-base", "--is-ancestor", remoteHead, upstream], { signal, okCodes: [1] })).code !==
          0)
    )
      throw changed();
  }

  async assertSend(review: Review, signal: AbortSignal) {
    await this.assertDestination(review.remote, signal);
    if (
      (await this.currentBranch(signal)) !== "refs/heads/" + review.localBranch ||
      review.authRevision !== (await this.authRevision()) ||
      this.revision() !== review.preview.comparison.revision
    )
      throw changed();
  }

  async ensureOrigin(remote: string) {
    const has = await this.git.run(["remote", "get-url", "origin"]).then(
      (r) => r.stdout.trim(),
      () => null,
    );
    if (has === null) await this.git.run(["remote", "add", "origin", "--", remote]);
    else if (has !== remote) await this.git.run(["remote", "set-url", "origin", "--", remote]);
  }

  async readOrigin(remote: string, signal: AbortSignal) {
    if (!isPlainSyncRemote(remote)) throw changed();
    if (!(await this.git.run(["remote"], { signal })).stdout.trim().split(/\r?\n/).includes("origin")) return null;
    const read = async (name: string) =>
      (
        await this.git.run(["config", "--get-all", "remote.origin." + name], {
          signal,
          privateNetwork: true,
          okCodes: [1],
        })
      ).stdout.trim();
    const current = await read("url");
    if (!isPlainSyncRemote(current) || !current || /[\r\n]/.test(current)) throw changed();
    if (current !== remote && (await read("pushurl"))) throw changed();
    return current;
  }

  // Preview files resolve to the exact server-issued snapshot while the old tracking ref is unchanged.
  async previewHead(comparison: SyncPreview["comparison"], ref?: string) {
    const current = await this.head(ref);
    if (ref !== "refs/remotes/origin/" + comparison.branch) return current;
    for (const review of this.reviews.values()) {
      const c = review.preview.comparison;
      if (
        review.tracked === current &&
        c.branch === comparison.branch &&
        c.local === comparison.local &&
        c.revision === comparison.revision &&
        c.remote === comparison.remote &&
        c.base === comparison.base
      )
        return c.remote;
    }
    return current;
  }

  async assertDestination(remote: string, signal: AbortSignal) {
    if (!remote || !isPlainSyncRemote(remote)) throw changed();
    for (const push of [false, true]) {
      const actual = (
        await this.git.run(["remote", "get-url", "--all", ...(push ? ["--push"] : []), "origin"], {
          signal,
          privateNetwork: true,
        })
      ).stdout
        .trim()
        .split(/\r?\n/);
      if (actual.length !== 1 || actual[0] !== remote) throw changed();
    }
  }

  async prepareFetch(review: Review, signal: AbortSignal, check?: () => void) {
    await this.assertSource(review, signal, true);
    check?.();
    if (review.priorOrigin === null) await this.git.run(["remote", "add", "origin", "--", review.remote], { signal });
    else if (review.priorOrigin !== review.remote)
      await this.git.run(
        ["config", "--fixed-value", "--replace-all", "remote.origin.url", review.remote, review.priorOrigin],
        { signal, privateNetwork: true },
      );
    await this.assertDestination(review.remote, signal);
  }

  async assertSource(review: Review, signal: AbortSignal, beforeFetch = false) {
    const { localBranch, index } = await this.source(signal);
    const { comparison } = review.preview;
    if (
      localBranch !== review.localBranch ||
      index !== review.index ||
      comparison.revision !== this.revision() ||
      (await this.head()) !== comparison.local ||
      (await this.head("refs/remotes/origin/" + comparison.branch)) !==
        (beforeFetch ? review.tracked : comparison.remote)
    )
      throw changed();
    if (beforeFetch) {
      if ((await this.readOrigin(review.remote, signal)) !== review.priorOrigin) throw changed();
      if (review.priorOrigin === null) return;
      await this.assertDestination(review.priorOrigin, signal);
    } else await this.assertDestination(review.remote, signal);
  }

  take(approval: ManualApproval, mode: SyncMode, config: SyncConfig, authRevision: string | null) {
    const review = this.reviews.get(approval.owner);
    if (!review || review.id !== approval.id) throw changed();
    this.reviews.delete(approval.owner);
    if (
      review.mode !== mode ||
      review.remote !== config.remote ||
      review.authRevision !== authRevision ||
      review.preview.comparison.branch !== config.branch ||
      this.revision() !== review.preview.comparison.revision
    )
      throw changed();
    return review;
  }

  private async candidate(
    head: string | null,
    plan: Plan,
    mode: SyncMode,
    policy: KnowledgeSyncPolicy | undefined,
    signal: AbortSignal,
  ) {
    if (mode === "pull") {
      // A pull has no candidate tree, but a same-name working change still invalidates the reviewed comparison.
      const hash = createHash("sha256");
      for (const group of [plan.selectedSafe, plan.credentials.snapshot]) {
        for (const [name, bytes] of group) hash.update(JSON.stringify([name, bytes.length])).update(bytes);
      }
      for (const file of plan.files) {
        const location = path.join(this.root, file);
        const stat = lstatSync(location, { throwIfNoEntry: false });
        hash.update(JSON.stringify([file, stat?.mode, stat?.size]));
        if (stat?.isFile()) for await (const chunk of createReadStream(location, { signal })) hash.update(chunk);
        else if (stat?.isSymbolicLink()) hash.update(readlinkSync(location));
      }
      return hash.digest("hex");
    }
    if (plan.blocked) throw errors.invalidInput(plan.blocked);
    if (!plan.files.length && !plan.safeChanged && !plan.credentials.changed && !plan.pruned.length) return null;
    if (await this.head("MERGE_HEAD")) throw errors.invalidInput("请先完成当前 Git 合并，再运行同步");
    const dir = mkdtempSync(path.join(os.tmpdir(), "huhu-idx-"));
    try {
      return await this.content.stageCandidate(head, plan, { GIT_INDEX_FILE: path.join(dir, "index") }, policy, signal);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async issue(
    request: ManualRequest & { priorOrigin: string | null },
    preview: SyncPreview,
    plan: Plan,
    config: SyncConfig,
    authRevision: string | null,
    policy: KnowledgeSyncPolicy | undefined,
    signal: AbortSignal,
  ) {
    const { mode, owner } = request;
    const { localBranch, index } = await this.source(signal);
    const candidate = await this.candidate(preview.comparison.local, plan, mode, policy, signal);
    const { local, remote } = preview.comparison;
    const willCommitWorktree = mode !== "pull" && candidate !== null;
    const integration: "none" | "fast-forward" | "merge" =
      mode === "push" || !preview.behind ? "none" : preview.ahead || willCommitWorktree ? "merge" : "fast-forward";
    const commits =
      mode !== "pull" && local && preview.ahead ? await outgoingCommits(this.git, local, remote, signal) : [];
    if (mode !== "pull" && commits.length !== preview.ahead) throw changed();
    if (commits.length && local) await this.content.verifyOutbound(local, remote, config.exclude, signal, policy);
    const paths = await outgoingPaths(this.git, commits, signal);
    const id = randomUUID();
    const tracked = await this.head("refs/remotes/origin/" + config.branch);
    const review = {
      ...request,
      id,
      preview,
      remote: config.remote,
      authRevision,
      localBranch,
      index,
      candidate,
      tracked,
    };
    await this.assertSource(review, signal, true);
    this.reviews.delete(owner);
    if (this.reviews.size >= 64) this.reviews.delete(this.reviews.keys().next().value!);
    this.reviews.set(owner, review);
    return {
      ...preview,
      confirmation: {
        id,
        mode,
        remote: config.remote,
        branch: config.branch,
        localBranch,
        willCommitWorktree,
        integration,
        outgoing: { commits, paths },
      },
    };
  }

  async publish(
    mode: SyncMode,
    exclude: readonly string[],
    policy: KnowledgeSyncPolicy | undefined,
    signal: AbortSignal,
    review?: Review,
    check?: () => void,
  ) {
    const oldHead = await this.head();
    const plan = await this.content.planIncluded(oldHead, exclude, policy);
    const { files, previousSafe, selectedSafe, safeChanged, pruned, credentials } = plan;
    const tree = await this.candidate(oldHead, plan, mode, policy, signal);
    if (review) {
      if (
        tree !== review.candidate ||
        oldHead !== review.preview.comparison.local ||
        JSON.stringify([plan.push, plan.skipped]) !== JSON.stringify([review.preview.push, review.preview.skipped])
      )
        throw changed();
      await this.assertSource(review, signal);
    }
    check?.();
    signal.throwIfAborted();
    if (mode === "pull") return null;
    if (!tree) return { head: oldHead, committed: false };
    const message = "HUHU 同步";
    const stagedBefore = new Set(
      (await this.git.run(["diff", "--cached", "--no-renames", "--name-only", "-z"])).stdout.split("\0"),
    );
    const env = {
      GIT_AUTHOR_NAME: this.identity.name,
      GIT_AUTHOR_EMAIL: this.identity.email,
      GIT_COMMITTER_NAME: this.identity.name,
      GIT_COMMITTER_EMAIL: this.identity.email,
    };
    const parent = oldHead ? ["-p", oldHead] : [];
    const commit = (await this.git.run(["commit-tree", tree, ...parent, "-m", message], { env })).stdout.trim();
    // 带旧值校验：同步期间用户自己做了提交时不会被覆盖
    if (review) await this.assertSource(review, signal);
    check?.();
    signal.throwIfAborted();
    policy?.assertCurrent();
    assertCredentialSnapshot(this.root, credentials.captured);
    await this.git.run(["update-ref", "-m", "huhu sync", "HEAD", commit, oldHead ?? "0".repeat(commit.length)]);
    // 用户自己的 index 与新的 HEAD 对齐：只重置用户没有手动暂存过的路径，用户暂存的内容保留
    const safePaths = safeChanged ? [...previousSafe.keys(), ...selectedSafe.keys()] : [];
    const toReset = [
      ...new Set([...files, ...safePaths, ...pruned, ...(credentials.changed ? credentials.files : [])]),
    ].filter((f) => !stagedBefore.has(f));
    if (toReset.length) await this.git.run(["reset", "--quiet", commit, "--", ...toReset]).catch(() => undefined);
    return { head: commit, committed: true };
  }
}
