import { outgoingCommits } from "./sync-outgoing.js";
import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import { errors, HuhuError } from "@huhu/contracts";
import {
  managedCredential,
  assertCredentialRecords,
  credentialTree,
  planCredentials,
  validateCredentialTree,
} from "./sync-credentials.js";
import { isNotesDisplayPreferencesPath, resolveInVault } from "@huhu/vault";
import { gitCancelled, type GitRunner } from "./git.js";
import { gitTree, isSafePath, safeTree, type SafeGit } from "./safe-git.js";
import { classify, matchingExclude } from "./sync-policy.js";
import { blobBatchCount, readGitBlobs } from "./sync-scope-objects.js";

const knowledgeLimit = 10 * 1024 * 1024;
const ordinaryFile = (mode: string) => mode === "100644" || mode === "100755";
const deniedBlob = (file: string, reason: string) =>
  errors.permissionDenied(`待推送的 Git 提交包含受限路径 ${file}（${reason}）`);
const invalidBlob = () => errors.invalidInput("无法核验待推送的 Git 文件，请重新预览");

// Never auto-prune an existing tracked preference or let a pull overwrite/delete the local copy.
function assertNoDisplayPreferences(tree: Awaited<ReturnType<typeof gitTree>>) {
  for (const file of tree.keys()) {
    if (isNotesDisplayPreferencesPath(file))
      throw errors.invalidInput("Git 已跟踪文件显示规则，请先在 Git 中核对本地与远端记录");
  }
}

export interface KnowledgeSyncPolicy {
  known(path: string): boolean;
  inspect(path: string): boolean;
  check(path: string, bytes: Uint8Array, direction: "outbound" | "inbound"): string | undefined;
  assertCurrent(): void;
}

/** Owns the default sync content plan and tree checks. VaultSync retains its
 * existing exclusive queue, lock ownership, candidate transactions and transport. */
export class SyncContent {
  constructor(
    private readonly root: string,
    private readonly git: GitRunner,
    private readonly safeGit: SafeGit,
    private readonly knowledgeSync: () => KnowledgeSyncPolicy | undefined,
    private readonly exclude: () => readonly string[],
  ) {}

  /** 解析 `status --porcelain=v1 -z`：重命名/复制条目后面紧跟一个"旧路径"条目，需要跳过。 */
  async changedPaths(): Promise<string[]> {
    const parts = (
      await this.git.run(["--no-optional-locks", "status", "--porcelain=v1", "-z", "--untracked-files=all"])
    ).stdout
      .split("\0")
      .filter(Boolean);
    const out: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      const e = parts[i] as string;
      const file = e.slice(3);
      if (isNotesDisplayPreferencesPath(file)) {
        // Untracked settings do not participate in a reviewed plan, even as a skipped path.
        if (e.startsWith("??")) continue;
        throw errors.invalidInput("文件显示规则已进入 Git 暂存区，请先核对并取消暂存");
      }
      out.push(file);
      if (e[0] === "R" || e[0] === "C") {
        // 重命名的旧路径也要算作"变更"（它的删除要被提交，否则远端留下旧文件）；复制的来源没有改动
        if (e[0] === "R" && parts[i + 1]) out.push(parts[i + 1] as string);
        i++;
      }
    }
    return out;
  }

  async planIncluded(head: string | null, exclude: readonly string[], policy = this.knowledgeSync?.()) {
    const snapshot = this.safeGit.capture();
    const tree = await gitTree(this.git, head);
    assertNoDisplayPreferences(tree);
    const previousSafe = safeTree(tree);
    const credentials = await planCredentials(this.root, tree, this.safeGit, exclude);
    const safeRule = [...snapshot.keys()]
      .map((file) => matchingExclude(file, exclude))
      .find((rule) => rule !== undefined);
    const keepSafe = safeRule === undefined;
    const blocked =
      previousSafe.size > 0 && !snapshot.size
        ? "已跟踪保险箱缺少当前整代快照，已保留本地资料"
        : previousSafe.size > 0 && !keepSafe
          ? `排除规则 ${safeRule} 会破坏已跟踪保险箱整代同步`
          : undefined;
    const safeChanged = keepSafe && !blocked && !(await this.safeGit.matches(previousSafe, snapshot));
    const files: string[] = [];
    const skipped = new Map<string, string>();
    for (const file of await this.changedPaths()) {
      if (snapshot.has(file)) continue;
      if (credentials.omitted.has(file) || credentials.files.has(file)) continue;
      const verdict = classify(file, exclude);
      if (!verdict.include) {
        // The private history repository flushes pending versions into new Git objects during preview.
        // Its whole directory is excluded. Compare that boundary, never its volatile object names.
        skipped.set(file.startsWith(".huhu/history/") ? ".huhu/history/" : file, verdict.reason);
        continue;
      }
      // Git can report literal POSIX filenames (including "*") outside the portable Vault namespace.
      const inspect = policy?.inspect(file);
      const location = inspect ? resolveInVault(this.root, file) : path.join(this.root, file);
      const stat = lstatSync(location, { throwIfNoEntry: false });
      if (stat?.isFile() && stat.nlink > 1) {
        skipped.set(file, "跳过硬链接文件");
        continue;
      }
      const denied =
        inspect &&
        stat?.isFile() &&
        (stat.size > knowledgeLimit
          ? "文本超过同步治理核查上限"
          : policy!.check(file, readFileSync(location), "outbound"));
      if (denied) skipped.set(file, denied);
      else files.push(file);
    }
    for (const file of credentials.omitted) skipped.set(file, "排除规则命中凭据，跳过整组");
    if (!keepSafe || blocked) {
      for (const file of new Set([...snapshot.keys(), ...previousSafe.keys()]))
        skipped.set(file, blocked ?? `排除规则 ${safeRule} 命中保险箱成员，跳过整个保险箱`);
    }
    for (const file of previousSafe.keys()) {
      if (safeChanged && !snapshot.has(file)) skipped.set(file, "已脱离保险箱当前代，将移出同步树并保留本地文件");
    }
    const pruned: string[] = [];
    const included = new Set(files);
    for (const [file, entry] of tree) {
      if (isSafePath(file) || managedCredential(file)) continue;
      const base = classify(file, []);
      const configured = classify(file, exclude);
      const reason = !base.include
        ? base.reason
        : policy?.known(file) && !configured.include
          ? configured.reason
          : policy && !included.has(file)
            ? await this.checkKnowledgeBlob(policy, file, entry, "outbound")
            : undefined;
      if (!reason) continue;
      pruned.push(file);
      skipped.set(file, reason + "，将移出同步树并保留本地文件");
    }
    policy?.assertCurrent();
    return {
      files,
      credentials,
      exclude,
      push: [...files, ...(safeChanged ? snapshot.keys() : []), ...(credentials.changed ? credentials.files : [])],
      skipped: [...skipped].map(([path, reason]) => ({ path, reason })),
      previousSafe,
      selectedSafe: keepSafe ? snapshot : new Map<string, Buffer>(),
      safeChanged,
      pruned,
      blocked: blocked ?? credentials.blocked,
    };
  }

  async stageCandidate(
    oldHead: string | null,
    plan: Awaited<ReturnType<SyncContent["planIncluded"]>>,
    env: NodeJS.ProcessEnv,
    policy: KnowledgeSyncPolicy | undefined,
    signal: AbortSignal,
  ): Promise<string | null> {
    const { files, previousSafe, selectedSafe, safeChanged, pruned, credentials, exclude } = plan;
    if (oldHead) await this.git.run(["read-tree", oldHead], { env });
    if (files.length) await this.git.run(["add", "-A", "--", ...files], { env });
    if (pruned.length)
      await this.git.run(["update-index", "--force-remove", "-z", "--stdin"], {
        env,
        input: `${pruned.join("\0")}\0`,
      });
    if (safeChanged) await this.safeGit.stage(previousSafe, selectedSafe, env);
    if (credentials.changed) await this.safeGit.stage(credentials.previous, credentials.snapshot, env);
    const tree = (await this.git.run(["write-tree"], { env })).stdout.trim();
    if (oldHead && tree === (await this.git.run(["rev-parse", `${oldHead}^{tree}`])).stdout.trim()) return null;
    const candidate = await gitTree(this.git, tree);
    this.verifyAllowed(candidate);
    if (!(await this.safeGit.matches(credentialTree(candidate), credentials.snapshot)))
      throw errors.invalidInput("Git 候选中的模块凭据与当前快照不一致");
    await this.verifyKnowledgeTree(candidate, policy, exclude, signal);
    if (!(await this.safeGit.matches(safeTree(candidate), selectedSafe)))
      throw errors.invalidInput("Git 候选中的保险箱路径或字节与当前整代快照不一致");
    await this.safeGit.validate(safeTree(candidate));
    return tree;
  }

  verifyAllowed(tree: Awaited<ReturnType<typeof gitTree>>): void {
    const forbidden = [...tree.keys()].find(
      (file) => !isSafePath(file) && !managedCredential(file) && !classify(file, []).include,
    );
    if (forbidden) throw errors.invalidInput("待推送的 Git 树含同步白名单外的资料，请检查本地提交和暂存区");
  }

  private async checkKnowledgeBlob(
    policy: KnowledgeSyncPolicy,
    file: string,
    entry: { mode: string; oid: string },
    direction: "outbound" | "inbound",
  ) {
    if (!policy.inspect(file)) return;
    if (!ordinaryFile(entry.mode)) return policy.known(file) ? "受管文件不再是普通文件" : undefined;
    const size = Number((await this.git.run(["cat-file", "-s", entry.oid])).stdout);
    if (size > knowledgeLimit) return "文本超过同步治理核查上限";
    const bytes = await this.git.runBuffer(["cat-file", "blob", entry.oid]);
    return policy.check(file, bytes, direction);
  }

  // Query only objects selected by the policy. A long tree listing would also
  // probe every unrelated asset and every unchanged file in older commits.
  private async verifyKnowledgeBatch(
    rows: readonly { file: string; oid: string }[],
    policy: KnowledgeSyncPolicy,
    signal: AbortSignal,
  ): Promise<void> {
    // A nonzero Git exit discards even complete frames. Check just the failed
    // group in order so a later corrupt object cannot mask an earlier denial.
    // Never turn the original failure into permission to send.
    const locateFailure = async (failed: typeof rows, error: unknown): Promise<never> => {
      if (signal.aborted) throw gitCancelled();
      if (error instanceof HuhuError && error.code === "GIT_OFFLINE") throw error;
      if (failed.length > 1) {
        const middle = Math.floor(failed.length / 2);
        await this.verifyKnowledgeBatch(failed.slice(0, middle), policy, signal);
        await this.verifyKnowledgeBatch(failed.slice(middle), policy, signal);
      }
      throw error;
    };
    const input = rows.map(({ oid }) => oid + "\n").join("");
    const { stdout } = await this.git
      .run(["cat-file", "--batch-check"], { signal, input })
      .catch((error: unknown) => locateFailure(rows, error));
    const lines = stdout.split("\n");
    const trailing = lines.pop();
    const objects: { file: string; oid: string; size: number }[] = [];
    let oversized: string | undefined;
    for (const row of rows) {
      const header = /^([a-f0-9]{40}|[a-f0-9]{64}) blob (0|[1-9][0-9]*)$/u.exec(lines[objects.length] ?? "");
      const size = Number(header?.[2]);
      if (header?.[1] !== row.oid || !Number.isSafeInteger(size)) break;
      if (size > knowledgeLimit) {
        oversized = row.file;
        break;
      }
      objects.push({ ...row, size });
    }
    // Check the valid prefix before reporting a later size or metadata failure.
    await readGitBlobs(
      this.git,
      objects,
      signal,
      ({ file }, bytes) => {
        const reason = policy.check(file, bytes, "outbound");
        if (reason) throw deniedBlob(file, reason);
        if (signal.aborted) throw gitCancelled();
      },
      invalidBlob,
      locateFailure,
    );
    if (oversized !== undefined) throw deniedBlob(oversized, "文本超过同步治理核查上限");
    if (objects.length !== rows.length || lines.length !== rows.length || trailing !== "") throw invalidBlob();
  }

  private async verifyKnowledgeTree(
    tree: Awaited<ReturnType<typeof gitTree>>,
    policy: KnowledgeSyncPolicy | undefined,
    exclude: readonly string[],
    signal: AbortSignal,
    checked = new Set<string>(),
  ) {
    if (!policy) return;
    const pending: { file: string; oid: string }[] = [];
    const flush = async () => {
      if (!pending.length) return;
      await this.verifyKnowledgeBatch(pending, policy, signal);
      pending.length = 0;
    };
    for (const [file, entry] of tree) {
      if (signal.aborted) throw gitCancelled();
      const key = JSON.stringify([file, entry.mode, entry.oid]);
      if (checked.has(key)) continue;
      const known = policy.known(file);
      const rule = known && matchingExclude(file, exclude);
      const inspect = !rule && policy.inspect(file);
      if (rule || (inspect && known && !ordinaryFile(entry.mode))) {
        await flush();
        throw deniedBlob(file, rule ? `匹配排除规则 ${rule}` : "受管文件不再是普通文件");
      }
      if (inspect && ordinaryFile(entry.mode)) {
        pending.push({ file, oid: entry.oid });
        if (pending.length === blobBatchCount) await flush();
      }
      checked.add(key);
    }
    await flush();
    if (signal.aborted) throw gitCancelled();
    policy.assertCurrent();
  }

  async verifyIncomingKnowledge(tree: string, base: string | null, policy: KnowledgeSyncPolicy | undefined) {
    const after = await gitTree(this.git, tree);
    assertNoDisplayPreferences(after);
    await validateCredentialTree(this.git, after, this.exclude());
    const credentials = credentialTree(after);
    if (credentials.size) await this.safeGit.verifyCheckout(tree, [...credentials.keys()], "模块凭据");
    if (!base && !policy) return;
    const before = await gitTree(this.git, base);
    assertNoDisplayPreferences(before);
    assertCredentialRecords(before, credentials);
    if (!policy) return;
    for (const file of new Set([...before.keys(), ...after.keys()])) {
      const prior = before.get(file),
        next = after.get(file);
      if (prior?.oid === next?.oid && prior?.mode === next?.mode) continue;
      const denied = next
        ? await this.checkKnowledgeBlob(policy, file, next, "inbound")
        : policy.known(file) && "远端删除需要保全本机受管内容";
      if (denied) throw errors.permissionDenied(`无法接纳远端路径 ${file}（${denied}）`);
    }
    policy.assertCurrent();
  }

  async verifyOutbound(
    head: string,
    upstream: string | null,
    exclude: readonly string[],
    signal: AbortSignal,
    policy: KnowledgeSyncPolicy | undefined,
    pushHead?: { limit: number; validateHead(tree: Awaited<ReturnType<typeof gitTree>>): Promise<void> },
  ) {
    // A review and its eventual send each enumerate and validate their own history.
    const outgoing = await outgoingCommits(this.git, head, upstream, signal, pushHead?.limit);
    if (pushHead && !outgoing.length) return outgoing;
    const candidate = pushHead ? await gitTree(this.git, head) : undefined;
    if (pushHead && candidate) await pushHead.validateHead(candidate);
    const retained = exclude.length && upstream && outgoing.length ? await gitTree(this.git, upstream) : undefined;
    const checked = new Set<string>();
    for (const oid of new Set([head, ...outgoing])) {
      if (signal.aborted) throw gitCancelled();
      const tree = oid === head && candidate ? candidate : await gitTree(this.git, oid);
      this.verifyAllowed(tree);
      await validateCredentialTree(this.git, tree, exclude);
      if (
        oid !== upstream &&
        [...tree].some(([file, entry]) => {
          if (!matchingExclude(file, exclude)) return false;
          // A previously shared file may stay unchanged; never publish a new excluded version.
          const shared = retained?.get(file);
          return shared?.mode !== entry.mode || shared.oid !== entry.oid;
        })
      )
        throw errors.invalidInput("待推送的 Git 历史含排除范围内的文件，不能只推送其中一部分");
      await this.verifyKnowledgeTree(tree, policy, exclude, signal, checked);
      const safe = safeTree(tree);
      if ([...safe.keys()].some((file) => matchingExclude(file, exclude)))
        throw errors.invalidInput("待推送的 Git 提交含已排除的保险箱成员，无法推送整代资料");
      await this.safeGit.validate(safe);
    }
    return outgoing;
  }
}
