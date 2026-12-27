import { HuhuError, errors } from "@huhu/contracts";
import type { SyncConflicts } from "./conflicts/conflicts.js";
import type { GitRunner } from "./git.js";
import { differentSafePaths, gitTree, safeTree, type SafeGit } from "./safe-git.js";
import type { KnowledgeSyncPolicy, SyncContent } from "./sync-content.js";
import type { SyncTreeValidation } from "./sync.js";

type MergeCandidateOwner = {
  git: GitRunner;
  safeGit: SafeGit;
  content: SyncContent;
  cf: SyncConflicts;
  identity: { name: string; email: string };
  candidateValidation: SyncTreeValidation | undefined;
  head(ref?: string): Promise<string | null>;
};

/** Existing local candidate validation and merge transaction. VaultSync alone
 * owns the operation queue, credential/remote transport, withCandidateWrite
 * and Safe lock, and supplies the same actual collaborators here.
 * No new queue, authority or lock is created by this owner. */
export class SyncMergeCandidate {
  constructor(private readonly owner: MergeCandidateOwner) {}

  async verifyMergedSafe(
    tree: string,
    expected: ReturnType<typeof safeTree>,
    ours: ReturnType<typeof safeTree>,
  ): Promise<void> {
    if (differentSafePaths(expected, safeTree(await gitTree(this.owner.git, tree))).length)
      throw errors.invalidInput("合并结果改变了保险箱整代，已保留两侧资料");
    if (differentSafePaths(ours, expected).length) {
      if (!expected.size || !(await this.owner.safeGit.matches(ours, this.owner.safeGit.capture())))
        throw errors.invalidInput("拉取会覆盖或移除本地保险箱资料，请先处理本地改动");
      await this.owner.safeGit.verifyCheckout(tree, [...expected.keys()]);
    }
  }

  validateCandidate(tree: Awaited<ReturnType<typeof gitTree>>) {
    const validator = this.owner.candidateValidation;
    if (!validator) return;
    const files = [...tree].flatMap(([path, { mode, oid }]) =>
      (mode === "100644" || mode === "100755") && validator.matches(path)
        ? [{ path, read: () => this.owner.git.runBuffer(["cat-file", "blob", oid]) }]
        : [],
    );
    return validator.validate(files);
  }

  async assertCandidateWorktree(tree: string, localHead: string | null): Promise<void> {
    const validator = this.owner.candidateValidation;
    if (!validator) return;
    if (localHead) {
      const { stdout } = await this.owner.git.run(["diff", "--name-only", "--no-renames", "-z", localHead, tree, "--"]);
      if (!stdout.split("\0").some(validator.matches)) return;
    }
    if ((await this.owner.content.changedPaths()).some(validator.matches))
      throw errors.invalidInput("本地任务图有尚未提交的改动，请保存 Git 版本后重试同步");
  }

  private async verifyIncomingCandidate(
    tree: string,
    localHead: string | null,
    remoteHead: string,
    remoteRef: string,
    base: string | null,
  ): Promise<void> {
    const validator = this.owner.candidateValidation;
    if (!validator) return;
    const candidate = await gitTree(this.owner.git, tree);
    const issue = await this.validateCandidate(candidate);
    if (!issue) return;
    if (!localHead) throw new HuhuError("GIT_CONFLICT", issue.reason, { details: { files: issue.paths } });
    const [parent, local, remote] = await Promise.all([
      gitTree(this.owner.git, base),
      gitTree(this.owner.git, localHead),
      gitTree(this.owner.git, remoteHead),
    ]);
    // Include removed task files so an orphan can be resolved by restoring its prerequisite.
    const removed = [...parent.keys()].filter(
      (path) => !candidate.has(path) && (local.has(path) || remote.has(path)) && validator.matches(path),
    );
    const paths = [...new Set([...issue.paths, ...removed])];
    const files = paths.map((path) => ({
      path,
      base: parent.get(path) ?? null,
      ours: local.get(path) ?? null,
      theirs: remote.get(path) ?? null,
      wholeReason: issue.reason,
    }));
    const session = await this.owner.cf.record(localHead, remoteHead, remoteRef, files);
    throw new HuhuError("GIT_CONFLICT", issue.reason, { details: { files: paths, sessionId: session.id } });
  }

  async mergeRemote(remoteRef: string, remoteHead: string, policy: KnowledgeSyncPolicy | undefined) {
    const localHead = await this.owner.head();
    if (
      localHead &&
      (await this.owner.git.run(["merge-base", "--is-ancestor", remoteHead, localHead], { okCodes: [1] })).code === 0
    )
      return null;
    const base = localHead
      ? (await this.owner.git.run(["merge-base", localHead, remoteHead], { okCodes: [1] })).stdout.trim() || null
      : null;
    await this.owner.content.verifyIncomingKnowledge(remoteHead, base, policy);
    const ours = safeTree(await gitTree(this.owner.git, localHead));
    const theirs = safeTree(await gitTree(this.owner.git, remoteHead));
    const changed = differentSafePaths(ours, theirs);
    const fastForward =
      !localHead ||
      (await this.owner.git.run(["merge-base", "--is-ancestor", localHead, remoteHead], { okCodes: [1] })).code === 0;
    const safeFastForward = changed.length > 0 && fastForward;
    let verifiedTree: string | undefined;
    if (safeFastForward) {
      await this.owner.safeGit.validate(theirs);
      await this.verifyMergedSafe(remoteHead, theirs, ours);
    } else if (localHead) {
      const expected = await this.owner.safeGit.mergeGeneration(localHead, remoteHead, ours, theirs);
      if (!expected) {
        const sess = await this.owner.cf.record(
          localHead,
          remoteHead,
          remoteRef,
          changed.map((file) => ({
            path: file,
            base: null,
            ours: ours.get(file) ?? null,
            theirs: theirs.get(file) ?? null,
          })),
          true,
        );
        throw new HuhuError("GIT_CONFLICT", "保险箱整代发生分歧，已保留本地和远端版本", {
          details: { files: changed, sessionId: sess.id },
        });
      }
      if (changed.length) await this.owner.safeGit.validate(expected);
      const merge = await this.owner.cf.detect(localHead, remoteHead, remoteRef);
      if (merge && "conflict" in merge) {
        const sess = merge.conflict;
        const files = sess.files.map((f) => f.path);
        throw new HuhuError("GIT_CONFLICT", `同步冲突：${files.join("、")}`, {
          details: { files, sessionId: sess.id },
        });
      }
      if (merge) {
        await this.verifyMergedSafe(merge.tree, expected, ours);
        await this.owner.content.verifyIncomingKnowledge(merge.tree, localHead, policy);
        if (changed.length || ((policy || this.owner.candidateValidation) && !fastForward)) verifiedTree = merge.tree;
      } else if (ours.size || theirs.size || ((policy || this.owner.candidateValidation) && !fastForward))
        throw errors.invalidInput("无法核对受管内容的 Git 合并结果");
    }
    await this.verifyIncomingCandidate(verifiedTree ?? remoteHead, localHead, remoteHead, remoteRef, base);
    await this.assertCandidateWorktree(verifiedTree ?? remoteHead, localHead);
    if ((await this.owner.head()) !== localHead || (await this.owner.head("MERGE_HEAD")))
      throw errors.invalidInput("本地 Git 状态已变化，请处理当前操作后重试");
    policy?.assertCurrent();
    if (localHead && verifiedTree) {
      const head = await this.owner.cf.mergeVerifiedTree(localHead, remoteHead, verifiedTree);
      return { head, committed: true };
    }
    try {
      await this.owner.git.run([
        "-c",
        `user.name=${this.owner.identity.name}`,
        "-c",
        `user.email=${this.owner.identity.email}`,
        "merge",
        "--no-edit",
        "--no-overwrite-ignore",
        ...(fastForward ? ["--ff-only"] : []),
        remoteHead,
      ]);
    } catch {
      const files = (
        await this.owner.git.run(["diff", "--name-only", "--diff-filter=U", "-z"]).catch(() => ({ stdout: "" }))
      ).stdout
        .split("\0")
        .filter(Boolean);
      await this.owner.git.run(["merge", "--abort"]).catch(() => undefined);
      if (!files.length)
        throw new HuhuError("INTERNAL", "无法合并远端变更：本地有未提交且会被覆盖的文件，请先处理这些文件", {
          retryable: false,
        });
      throw new HuhuError("GIT_CONFLICT", `同步冲突：${files.join("、")}`, { details: { files } });
    }

    if (fastForward) return { head: remoteHead, committed: false };
    const head = await this.owner.head();
    if (
      !head ||
      (await this.owner.git.run(["show", "--no-patch", "--format=%P", head])).stdout.trim() !==
        localHead + " " + remoteHead
    )
      throw new HuhuError("VERSION_CONFLICT", "合并后的 Git 提交已变化，请重新核对状态");
    return { head, committed: true };
  }
}
