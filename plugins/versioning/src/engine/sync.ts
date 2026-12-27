import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import { SyncCandidates, withLocalResult, type ManualApproval, type ManualRequest } from "./sync-confirmation.js";
import type { CapabilityContext } from "@huhu/kernel";
import type { z } from "zod";
import { canSendAuthentication } from "../shared/git-auth.js";
import type { AutoSyncConfig } from "./auto-sync.js";
import type { SyncScopeSources } from "./sync-scope-preview.js";
import { ExplicitScopeSync } from "./sync-explicit-scope.js";
import type { SyncScopeSelection, SyncScopePreview } from "../shared/sync-scope.js";
import type { ScopeSendJournal } from "./sync-scope-journal.js";
import type { ScopeRestorePointerJournal } from "./sync-scope-restore-journal.js";
import { SyncConflicts, type ConflictHooks, type Resolution } from "./conflicts/conflicts.js";
import { SyncMergeCandidate } from "./sync-merge-candidate.js";
import { loadSession } from "./conflicts/session.js";
import { GitRunner, gitCancelled } from "./git.js";
import { allowToolPath, assertToolPath, VaultGit } from "./repo.js";
import { differentSafePaths, gitTree, SafeGit, safeTree, type SafeGitSnapshots } from "./safe-git.js";
import { readSyncComparison, readSyncPreviewFile } from "./sync-preview-reader.js";
import { SyncContent, type KnowledgeSyncPolicy } from "./sync-content.js";
import { SyncConfigStore, type StoredSyncConfig, type SyncConfig, type SyncConfigPatch } from "./sync-config-store.js";
import { SyncTransport } from "./sync-transport.js";
import type {
  SyncTarget,
  NetworkAuth,
  PushHeadApproval,
  PushHeadPreview,
  PushHeadResult,
  SyncComparison,
  SyncPreview,
} from "./sync-contract.js";
import { SyncPushHead } from "./sync-push-head.js";
import {
  authenticationFailed,
  httpTarget,
  isPlainSyncRemote,
  toolRemote,
  SyncAuthFailure,
  type ConfigureGitAuth,
  type GitAuthSummary,
  type GitRemoteCredentials,
  type VersioningAuth,
} from "./remote-auth.js";

export { classify } from "./sync-policy.js";
export type { KnowledgeSyncPolicy } from "./sync-content.js";
export { DEFAULT_SYNC, SyncConfigSchema, SyncConfigPatch, type SyncConfig } from "./sync-config-store.js";
export { POSIX_ASKPASS } from "./sync-transport.js";
export {
  PushHeadApproval,
  PushHeadPreview,
  PushHeadResult,
  SyncComparison,
  type SyncPreview,
} from "./sync-contract.js";

type ConflictTarget = { sessionId: string; localHead: string; remoteHead: string };

export type SyncStatusName =
  | "idle"
  | "conflict"
  | "offline"
  | "auth-failed"
  | "not-configured"
  | "read-only"
  | "unknown";

function withMigrationStatus(summary: GitAuthSummary, needsReplacement: boolean): GitAuthSummary {
  return needsReplacement && (summary.revision === null || summary.state === "unconfigured")
    ? { ...summary, state: "needs-reconfiguration" }
    : summary;
}

export interface SyncTreeValidation {
  matches(path: string): boolean;
  withWrite<T>(write: () => Promise<T>): Promise<T>;
  validate(
    files: readonly { path: string; read: () => Promise<Uint8Array> }[],
  ): Promise<{ paths: string[]; reason: string } | undefined>;
}

/** 远端同步：纳入范围只含指定文件；冲突时回退合并并报告，不留下半合并状态。 */
export class VaultSync {
  private git: GitRunner;
  private readonly transport: SyncTransport;
  private _status: { name: SyncStatusName; detail: string } = { name: "idle", detail: "" };
  private readonly cf: SyncConflicts;
  private readonly mergeCandidate: SyncMergeCandidate;
  private readonly safeGit: SafeGit;
  private readonly content: SyncContent;
  private readonly candidates: SyncCandidates;
  private readonly configStore: SyncConfigStore;
  private tail: Promise<unknown> = Promise.resolve();
  private readonly lifetime = new AbortController();
  private readonly explicitScope: ExplicitScopeSync<NetworkAuth>;
  private readonly pushHeadOwner: SyncPushHead;

  constructor(
    private readonly root: string,
    private readonly identity = { name: "HUHU", email: "huhu@localhost" },
    hooks: ConflictHooks = {},
    private readonly credentials?: GitRemoteCredentials,
    private readonly readOnly = false,
    snapshots?: SafeGitSnapshots,
    planConfig?: () => AutoSyncConfig,
    private readonly knowledgeSync?: () => KnowledgeSyncPolicy,
    private readonly candidateValidation?: SyncTreeValidation,
    scopeSources?: SyncScopeSources,
    scopeJournal?: ScopeSendJournal,
    scopeRestoreJournal?: ScopeRestorePointerJournal,
  ) {
    // 文件名里的 * ? [ 不是通配符：否则排除的 xsecret.md 会被纳入文件 `x*` 的 pathspec 一并加入
    this.git = new GitRunner({ workTree: root, env: { GIT_LITERAL_PATHSPECS: "1", GIT_NO_REPLACE_OBJECTS: "1" } });
    this.transport = new SyncTransport(root, this.git, this.credentials, this.knowledgeSync);
    this.safeGit = new SafeGit(this.git, snapshots);
    this.content = new SyncContent(
      root,
      this.git,
      this.safeGit,
      () => this.knowledgeSync?.(),
      () => this.configStore.readConfig().config.exclude,
    );
    this.configStore = new SyncConfigStore(root, planConfig);
    this.candidates = new SyncCandidates(
      root,
      this.git,
      this.content,
      this.identity,
      (ref) => this.head(ref),
      () => this.toolConfig().revision,
      async () => (await this.networkAuth(this.configStore.readConfig()))?.scope.revision ?? null,
    );
    this.pushHeadOwner = new SyncPushHead({
      root,
      git: this.git,
      content: this.content,
      requireWritable: () => this.requireWritable(),
      readConfig: () => this.configStore.readConfig(),
      configRevision: (stored) => this.configStore.configRevision(stored),
      toolConfig: () => this.toolConfig(),
      head: (ref) => this.head(ref),
      networkAuth: (stored) => this.networkAuth(stored),
      network: (...args) => this.transport.network(...args),
      knowledgeSync: () => this.knowledgeSync?.(),
      validateCandidate: (tree) => this.mergeCandidate.validateCandidate(tree),
      exclusive: (work) => this.exclusive(work),
      signal: (signal) => this.signal(signal),
      markIdle: () => {
        this._status = { name: "idle", detail: "" };
      },
      track: (e) => this.track(e),
    });
    this.cf = new SyncConflicts(root, this.git, identity, {
      ...hooks,
      captureContinuation: () => this.candidates.binding(this.signal()),
      validateTree: async (tree, localParent, remoteParent) => {
        const ours = safeTree(await gitTree(this.git, localParent));
        const theirs = safeTree(await gitTree(this.git, remoteParent));
        const expected = await this.safeGit.mergeGeneration(localParent, remoteParent, ours, theirs);
        if (!expected) throw errors.invalidInput("保险箱整代发生分歧，已保留本地和远端版本");
        if (differentSafePaths(ours, theirs).length) await this.safeGit.validate(expected);
        await this.mergeCandidate.verifyMergedSafe(tree, expected, ours);
        await this.content.verifyIncomingKnowledge(tree, localParent, this.knowledgeSync?.());
        const issue = await this.mergeCandidate.validateCandidate(await gitTree(this.git, tree));
        if (issue) throw errors.invalidInput(issue.reason, { files: issue.paths });
        await this.mergeCandidate.assertCandidateWorktree(tree, localParent);
      },
    });
    this.mergeCandidate = new SyncMergeCandidate({
      git: this.git,
      safeGit: this.safeGit,
      content: this.content,
      cf: this.cf,
      identity: this.identity,
      candidateValidation: this.candidateValidation,
      head: (ref) => this.head(ref),
    });
    this.explicitScope = new ExplicitScopeSync<NetworkAuth>({
      root,
      git: this.git,
      exclusive: (work) => this.exclusive(work),
      signal: (signal) => this.signal(signal),
      readConfig: () => this.configStore.readConfig(),
      configRevision: (stored) => this.configStore.configRevision(stored),
      head: () => this.head(),
      planDefault: (head, exclude) => this.safeGit.withLock(() => this.content.planIncluded(head, exclude)),
      requireWritable: () => this.requireWritable(),
      networkAuth: (stored) => this.networkAuth(stored),
      authRevision: (auth) => auth?.scope.revision ?? null,
      transport: (...args) => this.scopeTransport(...args),
      sources: scopeSources,
      journal: scopeJournal,
      restoreJournal: scopeRestoreJournal,
    });
  }

  dispose(): void {
    this.explicitScope.dispose();
    this.lifetime.abort();
  }

  async idle(): Promise<void> {
    await this.tail;
  }

  private signal(signal?: AbortSignal): AbortSignal {
    return signal ? AbortSignal.any([this.lifetime.signal, signal]) : this.lifetime.signal;
  }

  /** 进程内互斥：preview/run/resolve/cancel 不会交错执行（规格：同一时刻只有一个同步类 Git 操作）。 */
  exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const job = this.tail.then(fn);
    this.tail = job.catch(() => undefined);
    return job;
  }

  remote(): string {
    return this.configStore.remote();
  }

  config(): SyncConfig {
    return this.configStore.config();
  }

  toolConfig() {
    return this.configStore.toolConfig();
  }

  update(patch: z.input<typeof SyncConfigPatch>): SyncConfig {
    const { config, stored } = this.prepareConfig(patch);
    this.configStore.saveConfig(stored);
    return config;
  }

  private prepareConfig(patch: z.input<typeof SyncConfigPatch>) {
    this.requireWritable();
    return this.configStore.prepareConfig(patch);
  }

  updateConfig(
    patch: z.input<typeof SyncConfigPatch>,
    signal?: AbortSignal,
    expectedRevision?: string,
    check?: () => void,
    updatePlans?: (next: SyncConfig) => Promise<void>,
    restricted = expectedRevision !== undefined,
  ): Promise<SyncConfig & { revision?: string }> {
    return this.exclusive(async () => {
      if (this.signal(signal).aborted) throw gitCancelled();
      if (expectedRevision !== undefined) {
        const { revision } = this.toolConfig();
        if (revision !== expectedRevision) throw errors.versionConflict(revision);
        if (restricted) {
          const previous = this.config();
          const remote = toolRemote(patch.remote ?? previous.remote);
          if ((patch.mode ?? previous.mode) !== "off") {
            if (!remote) throw errors.invalidInput("自动同步需要已配置的 Git 远端");
            await new VaultGit(this.root).toolIdentity();
            if (this.toolConfig().revision !== expectedRevision)
              throw errors.versionConflict(this.toolConfig().revision);
          }
        }
      }
      check?.();
      const { config, stored } = this.prepareConfig(patch);
      await updatePlans?.(config);
      this.configStore.saveConfig(stored);
      return restricted ? this.toolConfig() : this.config();
    });
  }

  private async authSummary(target: string | null, authReconfigurationRequired: boolean): Promise<GitAuthSummary> {
    const summary = (await this.credentials?.status(target)) ?? { revision: null, state: "temporarily-unavailable" };
    return withMigrationStatus(summary, target !== null && authReconfigurationRequired);
  }

  authStatus(expectedRemote?: string) {
    const { config, authReconfigurationRequired } = this.configStore.readConfig();
    const target = isPlainSyncRemote(config.remote) ? httpTarget(config.remote) : null;
    if (expectedRemote !== undefined && (!target || httpTarget(expectedRemote) !== target))
      throw errors.invalidInput("认证状态属于当前同步目标");
    return this.authSummary(target, authReconfigurationRequired);
  }

  configureAuth(
    input: ConfigureGitAuth,
    signal?: AbortSignal,
    onSaved?: (target: string, summary: GitAuthSummary) => void,
    check?: () => void,
  ) {
    return this.exclusive(async () => {
      const operation = this.signal(signal);
      if (operation.aborted) throw gitCancelled();
      this.requireWritable();
      const { config, authReconfigurationRequired } = this.configStore.readConfig();
      const target = httpTarget(input.remote);
      if (!target || target !== httpTarget(config.remote) || !canSendAuthentication(target))
        throw errors.invalidInput("请先保存要配置的 HTTPS 远端");
      if (!this.credentials) throw authenticationFailed("local-protection-unavailable");
      check?.();
      const summary = withMigrationStatus(
        await this.credentials.configure(target, input, operation, check),
        authReconfigurationRequired,
      );
      onSaved?.(target, summary);
      return summary;
    });
  }

  status(): { name: SyncStatusName; detail: string } {
    if (this.readOnly) return { name: "read-only", detail: errors.readOnlyVault().message };
    // 冲突状态以会话文件为准：重启后仍在
    const sess = loadSession(this.root);
    if (sess) return { name: "conflict", detail: sess.files.map((f) => f.path).join("、") };
    return this._status.name === "conflict" ? { name: "idle", detail: "" } : this._status;
  }

  /** Legacy references need an actionable status before the first network operation. */
  async visibleStatus(): Promise<ReturnType<VaultSync["status"]>> {
    const status = this.status();
    if (status.name === "conflict" || status.name === "read-only" || status.name === "auth-failed") return status;
    const { config, authReconfigurationRequired } = this.configStore.readConfig();
    if (!authReconfigurationRequired) return status;
    const target = httpTarget(config.remote);
    if (!target) return status;
    const { state } = await this.authSummary(target, authReconfigurationRequired);
    return state === "configured" ? status : { name: "auth-failed", detail: authenticationFailed(state).message };
  }

  private requireWritable(): void {
    if (this.readOnly) throw errors.readOnlyVault();
  }

  private async assertToolTarget(stored: StoredSyncConfig, expected: SyncTarget, signal: AbortSignal) {
    const { config } = stored;
    const remote = toolRemote(config.remote);
    if (!remote || toolRemote(expected.remote) !== remote || expected.branch !== config.branch)
      throw errors.versionConflict(this.toolConfig().revision);
    if (
      (await new VaultGit(this.root).toolIdentity()) !== expected.repositoryId ||
      (await this.head()) !== expected.head
    )
      throw errors.versionConflict("Git HEAD");
    const auth = await this.networkAuth(stored);
    if ((auth?.scope.revision ?? null) !== expected.authRevision)
      throw errors.versionConflict(auth?.scope.revision ?? "");
    signal.throwIfAborted();
    return auth;
  }

  private async assertEffectiveRemote(config: SyncConfig, signal: AbortSignal, push = false): Promise<void> {
    const expected = toolRemote(config.remote);
    const urls = await this.git.run(["remote", "get-url", "--all", ...(push ? ["--push"] : []), "origin"], {
      signal,
      privateNetwork: true,
    });
    const targets = urls.stdout.trim().split(/\r?\n/);
    if (targets.length !== 1 || toolRemote(targets[0]!) !== expected)
      throw errors.invalidInput("Git origin 的实际地址与同步配置不符");
  }

  private async assertConflict(expected: ConflictTarget): Promise<void> {
    const session = this.cf.session();
    if (
      !session ||
      session.id !== expected.sessionId ||
      session.localHead !== expected.localHead ||
      session.remoteHead !== expected.remoteHead
    )
      throw errors.versionConflict(session?.id ?? "");
    if (!/^refs\/remotes\/origin\/[\w./-]+$/.test(session.remoteRef)) throw errors.versionConflict(session.id);
    await new VaultGit(this.root).toolIdentity();
    if ((await this.head()) !== expected.localHead || (await this.head(session.remoteRef)) !== expected.remoteHead)
      throw errors.versionConflict(session.id);
  }

  private async ready(c: SyncConfig, inspectOnly = false): Promise<void> {
    this.requireWritable();
    if (!existsSync(path.join(this.root, ".git")))
      throw errors.invalidInput("此 Vault 不是 Git 仓库，请先在 Git 页初始化");
    if (!c.remote) {
      this._status = { name: "not-configured", detail: "尚未配置远端" };
      throw errors.invalidInput("尚未配置远端");
    }
    if (!inspectOnly) await this.candidates.ensureOrigin(c.remote);
  }

  /**
   * 需要联网的 Git 命令（fetch/push）的环境：使用当前远端的本机认证，通过一次性 GIT_ASKPASS 交给系统 Git，
   * Windows 通过命名管道取值，POSIX 通过该次 Git 子进程的环境取值，结束后删除启动器目录。
   */
  authTarget(): string | null {
    return httpTarget(this.remote());
  }

  private async networkAuth({ config, authReconfigurationRequired }: StoredSyncConfig): Promise<NetworkAuth | null> {
    const target = httpTarget(config.remote);
    if (!target) return null;
    const summary = await this.authSummary(target, authReconfigurationRequired);
    const scope: VersioningAuth = { source: "versioning", target, revision: summary.revision };
    if (authReconfigurationRequired && summary.state !== "configured")
      throw new SyncAuthFailure(authenticationFailed(summary.state), scope);
    return { scope, summary };
  }

  private track(e: unknown): never {
    if (e instanceof HuhuError) {
      const map: Record<string, SyncStatusName> = {
        GIT_OFFLINE: "offline",
        GIT_AUTH_FAILED: "auth-failed",
        GIT_CONFLICT: "conflict",
      };
      this._status = { name: map[e.code] ?? "unknown", detail: e.message };
    }
    throw e;
  }

  previewPushHead(signal?: AbortSignal, check?: () => void, owner = "local"): Promise<PushHeadPreview> {
    return this.pushHeadOwner.previewPushHead(signal, check, owner);
  }

  inspectPushHead(approval: PushHeadApproval, signal?: AbortSignal, check?: () => void): Promise<PushHeadResult> {
    return this.pushHeadOwner.inspectPushHead(approval, signal, check);
  }

  isPushHeadApproved(approval: PushHeadApproval, owner: string): boolean {
    return this.pushHeadOwner.isApproved(approval, owner);
  }

  pushHead(approval: PushHeadApproval, signal?: AbortSignal, check?: () => void, owner = "local") {
    return this.pushHeadOwner.pushHead(approval, signal, check, owner);
  }

  private scopeTransport(
    config: SyncConfig,
    auth: NetworkAuth | null,
    id: string,
    target: string,
    current: () => void | Promise<void>,
    authorize: () => void,
    onPush?: () => void,
  ) {
    return (runner: GitRunner, args: readonly string[], signal: AbortSignal) => {
      if (
        !["ls-remote", "fetch", "push"].includes(args[0] ?? "") ||
        args.filter((part) => part === target).length !== 1
      )
        throw errors.invalidInput("显式资料同步传输命令无效");
      // Existing bound-target transport, credentials and redaction. Its Git
      // execution is redirected only to the private projection repository.
      return this.transport.network(
        config,
        auth,
        signal,
        undefined,
        false,
        { id, operation: "read" },
        current,
        runner,
        (named) => args.map((part) => (part === target ? named : part)),
        () => {
          authorize();
          if (args[0] === "push") onPush?.();
        },
      );
    };
  }

  previewScope(selection: SyncScopeSelection, signal?: AbortSignal): Promise<SyncScopePreview> {
    return this.explicitScope.previewScope(selection, signal);
  }

  prepareScopeSend(proposed: SyncScopePreview, signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.explicitScope.prepareScopeSend(proposed, signal, check, owner);
  }

  cancelScopeSend(id: string, owner: string) {
    return this.explicitScope.cancelScopeSend(id, owner);
  }

  scopeReceipt(owner: string) {
    return this.explicitScope.scopeReceipt(owner);
  }

  readScopeReceipt(owner: string, check: () => void) {
    return this.explicitScope.readScopeReceipt(owner, check);
  }

  sendApprovedScope(id: string, signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.explicitScope.sendApprovedScope(id, signal, check, owner);
  }

  readBackScopeSend(signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.explicitScope.readBackScopeSend(signal, check, owner);
  }

  previewScopeReceive(signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.explicitScope.previewScopeReceive(signal, check, owner);
  }

  prepareScopeReceiveBook(
    id: string,
    bookId: string,
    signal: AbortSignal | undefined,
    check: () => void,
    owner: string,
  ) {
    return this.explicitScope.prepareScopeReceiveBook(id, bookId, signal, check, owner);
  }

  cancelScopeReceive(id: string, owner: string) {
    return this.explicitScope.cancelScopeReceive(id, owner);
  }

  trackScopeRestore(
    id: string,
    bookId: string,
    previewId: string,
    signal: AbortSignal | undefined,
    check: () => void,
    owner: string,
  ) {
    return this.explicitScope.trackScopeRestore(id, bookId, previewId, signal, check, owner);
  }

  readScopeRestorePointer(owner: string, check: () => void) {
    return this.explicitScope.readScopeRestorePointer(owner, check);
  }

  clearScopeRestorePointer(
    owner: string,
    previewId: string,
    decision: "confirmed" | "abandon",
    context: CapabilityContext,
    check: () => void,
  ) {
    return this.explicitScope.clearScopeRestorePointer(owner, previewId, decision, context, check);
  }

  preview(
    signal?: AbortSignal,
    expected?: SyncTarget,
    check?: () => void,
    request?: ManualRequest,
  ): Promise<SyncPreview> {
    return this.exclusive(() => this.previewLocked(this.signal(signal), expected, check, request));
  }

  private async previewLocked(
    signal: AbortSignal,
    expected?: SyncTarget,
    check?: () => void,
    request?: ManualRequest,
  ): Promise<SyncPreview> {
    if (signal.aborted) throw gitCancelled();
    const stored = this.configStore.readConfig();
    const c = stored.config;
    const revision = this.toolConfig().revision;
    let auth = expected ? await this.assertToolTarget(stored, expected, signal) : undefined;
    check?.();
    await this.ready(c, Boolean(request));
    if (expected) await this.assertEffectiveRemote(c, signal);
    let remote: string | null;
    const manual = request
      ? { ...request, priorOrigin: await this.candidates.readOrigin(c.remote, signal) }
      : undefined;
    try {
      if (auth === undefined) auth = await this.networkAuth(stored);
      if (manual) remote = await this.pushHeadOwner.readBranchSnapshot(c, auth, signal, undefined, manual.priorOrigin);
      else {
        await this.transport.network(c, auth, signal, undefined, Boolean(expected));
        remote = await this.head(`refs/remotes/origin/${c.branch}`);
      }
    } catch (e) {
      this.track(e);
    }
    const local = await this.head();

    const { base, pull, ahead, behind } = await readSyncComparison(this.git, local, remote, signal);
    if (revision !== this.toolConfig().revision) throw errors.versionConflict("同步配置");
    if (expected && (await this.head()) !== expected.head) throw errors.versionConflict("Git HEAD");
    return this.safeGit.withLock(async () => {
      const policy = this.knowledgeSync?.();
      const plan = await this.content.planIncluded(local, c.exclude, policy);
      const preview = {
        push: plan.push,
        skipped: plan.skipped,
        pull,
        ahead,
        behind,
        comparison: { revision, branch: c.branch, local, remote, base },
      };
      const result = manual
        ? await this.candidates.issue(manual, preview, plan, c, auth?.scope.revision ?? null, policy, signal)
        : preview;
      check?.();
      return result;
    });
  }

  previewFile(comparison: SyncComparison, direction: "push" | "pull", file: string, signal: AbortSignal) {
    return readSyncPreviewFile(
      {
        root: this.root,
        git: this.git,
        config: () => this.config(),
        revision: () => this.toolConfig().revision,
        head: (ref) => this.candidates.previewHead(comparison, ref),
      },
      comparison,
      direction,
      file,
      signal,
    );
  }

  private async head(ref = "HEAD"): Promise<string | null> {
    const result = await this.git.run(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { okCodes: [1] });
    return result.stdout.trim() || null;
  }

  private withCandidateWrite<T>(write: () => Promise<T>): Promise<T> {
    return this.candidateValidation ? this.candidateValidation.withWrite(write) : write();
  }

  run(
    mode: "pull" | "push" | "sync",
    signal?: AbortSignal,
    expected?: SyncTarget,
    check?: () => void,
    approval?: ManualApproval,
  ): Promise<{ pulled: boolean; pushed: boolean; committed: boolean }> {
    return this.exclusive(() =>
      this.runLocked(mode, this.signal(signal), undefined, undefined, expected, check, approval),
    );
  }

  runAutomatic(
    mode: "pull" | "sync",
    isCurrent: () => boolean,
    repair?: VersioningAuth,
    planSignal?: AbortSignal,
    manual = false,
  ): Promise<boolean> {
    // 与配置保存共用队列，拿到执行权后再次确认当前修订。
    return this.exclusive(async () => {
      const stored = this.configStore.readConfig();
      const c = stored.config;
      const signal = this.signal(planSignal);
      if (
        !isCurrent() ||
        signal.aborted ||
        this.readOnly ||
        loadSession(this.root) ||
        (!manual && (c.mode === "off" || (mode === "sync" && c.mode !== "full")))
      )
        return false;
      if (!repair) {
        await this.runLocked(mode, signal, stored, undefined, undefined, () => {
          if (!isCurrent()) throw gitCancelled();
        });
      } else {
        const auth = await this.networkAuth(stored);
        if (
          !isCurrent() ||
          signal.aborted ||
          auth?.scope.target !== repair.target ||
          auth.scope.revision !== repair.revision ||
          auth.summary.state !== "configured"
        )
          return false;
        await this.runLocked(mode, signal, stored, auth, undefined, () => {
          if (!isCurrent()) throw gitCancelled();
        });
      }
      return true;
    });
  }

  private async runLocked(
    mode: "pull" | "push" | "sync",
    signal: AbortSignal,
    stored = this.configStore.readConfig(),
    preparedAuth?: NetworkAuth,
    expected?: SyncTarget,
    check?: () => void,
    approval?: ManualApproval | { resolution: string; remoteHead: string; assert: () => Promise<void> },
  ): Promise<{ pulled: boolean; pushed: boolean; committed: boolean }> {
    if (signal.aborted) throw gitCancelled();
    const c = stored.config;
    const fixedAuth = expected ? await this.assertToolTarget(stored, expected, signal) : undefined;
    check?.();
    this.requireWritable();
    if (!approval) await this.ready(c);
    let localCommit: string | undefined;
    try {
      if (expected) {
        await this.assertEffectiveRemote(c, signal);
        if (mode !== "pull") await this.assertEffectiveRemote(c, signal, true);
      }
      const auth = fixedAuth === undefined ? (preparedAuth ?? (await this.networkAuth(stored))) : fixedAuth;
      const resolved = approval && "resolution" in approval ? approval : undefined;
      await resolved?.assert();
      const review =
        approval && "id" in approval
          ? this.candidates.take(approval, mode, c, auth?.scope.revision ?? null)
          : undefined;
      if (review) {
        await this.candidates.prepareFetch(review, signal, check);
        await this.transport.network(c, auth, signal);
        await this.candidates.assertSource(review, signal);
      }
      const policy = this.knowledgeSync?.();
      const candidate = resolved
        ? { head: resolved.resolution, committed: false }
        : mode === "pull" && !review
          ? null
          : await this.withCandidateWrite(() =>
              this.safeGit.withLock(() => this.candidates.publish(mode, c.exclude, policy, signal, review, check)),
            );
      if (candidate?.committed && candidate.head) localCommit = candidate.head;
      check?.();
      if (!review || localCommit) await this.transport.network(c, auth, signal, undefined, Boolean(expected));
      const remoteRef = `refs/remotes/origin/${c.branch}`;
      const upstream = await this.head(remoteRef);
      if (resolved) await this.candidates.assertContinuation(resolved.remoteHead, upstream, signal);
      if (review && upstream !== review.preview.comparison.remote) throw errors.versionConflict("Git 远端");
      check?.();
      if (signal.aborted) throw gitCancelled();
      if (candidate && (await this.head()) !== candidate.head)
        throw errors.invalidInput("本地 Git 提交已变化，请重新同步");
      if (!candidate && expected && (await this.head()) !== expected.head) throw errors.versionConflict("Git HEAD");
      const merge =
        mode !== "push" && upstream
          ? await this.withCandidateWrite(() =>
              this.safeGit.withLock(() => this.mergeCandidate.mergeRemote(remoteRef, upstream, policy)),
            )
          : null;
      if (merge?.committed) localCommit = merge.head;
      if (merge && (await this.head()) !== merge.head) throw errors.versionConflict("Git HEAD");
      let pushed = false;
      if (candidate) {
        const source = merge?.head ?? candidate.head;
        if (!source) throw errors.invalidInput("没有可推送的 Git 提交");
        if (this.candidateValidation) {
          const issue = await this.mergeCandidate.validateCandidate(await gitTree(this.git, source));
          if (issue) throw errors.invalidInput(issue.reason, { files: issue.paths });
        }
        // Only subtract history known to be at the destination of the push.
        const fetchUrl = (await this.git.run(["remote", "get-url", "origin"])).stdout;
        const pushUrl = (await this.git.run(["remote", "get-url", "--push", "--all", "origin"])).stdout;
        await this.content.verifyOutbound(source, fetchUrl === pushUrl ? upstream : null, c.exclude, signal, policy);
        policy?.assertCurrent();
        check?.();
        if (review || resolved) {
          const id = randomUUID();
          const beforeSend = async () => {
            const latest = await this.pushHeadOwner.readPushHeadRemote({ config: c, auth }, id, signal);
            if (latest !== upstream || (await this.head()) !== source) throw errors.versionConflict("Git 同步");
            if (review) await this.candidates.assertSend(review, signal);
            else await resolved!.assert();
          };
          await this.transport.network(
            c,
            auth,
            signal,
            source,
            Boolean(expected),
            { id, operation: "send" },
            beforeSend,
            this.git,
            undefined,
            () => {
              policy?.assertCurrent();
              check?.();
            },
          );
        } else await this.transport.network(c, auth, signal, source, Boolean(expected));
        pushed = true;
      }
      this._status = { name: "idle", detail: "" };
      return { pulled: merge !== null, pushed, committed: !!localCommit };
    } catch (e) {
      return this.track(withLocalResult(e, localCommit));
    }
  }

  // ---- 冲突解决 ----

  conflicts() {
    return this.cf.list();
  }

  conflictSummary() {
    const session = this.cf.session();
    if (!session) return null;
    const { id, createdAt, localHead, remoteHead, files } = session;
    return {
      id,
      createdAt,
      localHead,
      remoteHead,
      files: files
        .filter((file) => allowToolPath(file.path))
        .map((file) => ({ path: file.path, ...(file.summary ?? { kind: "unknown" as const, blocks: 0 }) })),
    };
  }

  conflictFile(p: string, expected?: ConflictTarget) {
    return this.exclusive(async () => {
      if (expected) {
        await this.assertConflict(expected);
        p = assertToolPath(this.root, p);
      }
      return this.cf.read(p);
    });
  }

  /** 放弃当前冲突会话（不改动任何文件；下次同步会重新检测）。 */
  cancelConflicts(expected?: ConflictTarget, check?: () => void): Promise<{ cancelled: boolean }> {
    return this.exclusive(async () => {
      this.requireWritable();
      if (expected) await this.assertConflict(expected);
      check?.();
      const cancelled = this.cf.cancel();
      this._status = { name: "idle", detail: "" };
      return { cancelled };
    });
  }

  /** 应用逐块选择，生成合并提交；之后 full 模式继续同步（推送失败不回退合并提交，只报告原因）。 */
  resolveConflicts(
    sessionId: string,
    resolutions: Resolution[],
    onSyncFailure?: (error: unknown) => void,
    expected?: ConflictTarget,
    check?: () => void,
  ): Promise<{ commit: string; pushed: boolean; syncError?: string }> {
    return this.exclusive(async () => {
      this.requireWritable();
      let target: SyncTarget | undefined;
      if (expected) {
        await this.assertConflict(expected);
        if (expected.sessionId !== sessionId) throw errors.versionConflict(expected.sessionId);
        resolutions = resolutions.map((r) => ({ ...r, path: assertToolPath(this.root, r.path) }));
        const stored = this.configStore.readConfig();
        if (stored.config.mode === "full") {
          const remote = toolRemote(stored.config.remote);
          if (!remote || this.cf.session()?.remoteRef !== `refs/remotes/origin/${stored.config.branch}`)
            throw errors.versionConflict(expected.remoteHead);
          const auth = await this.networkAuth(stored);
          target = {
            repositoryId: await new VaultGit(this.root).toolIdentity(),
            head: null,
            remote,
            branch: stored.config.branch,
            authRevision: auth?.scope.revision ?? null,
          };
        }
      }
      check?.();
      const stored = this.configStore.readConfig();
      const resume = await this.candidates.continuation(this.cf.session(), stored.config, this.signal(), check);
      const commit = await this.withCandidateWrite(() =>
        this.safeGit.withLock(() => this.cf.resolve(sessionId, resolutions, resume.assert)),
      );
      this._status = { name: "idle", detail: "" };
      if (stored.config.mode !== "full") return { commit, pushed: false };
      try {
        const r = await this.runLocked(
          "sync",
          this.signal(),
          stored,
          undefined,
          target && { ...target, head: commit },
          check,
          { resolution: commit, ...resume },
        );
        return { commit, pushed: r.pushed };
      } catch (e) {
        onSyncFailure?.(e);
        return { commit, pushed: false, syncError: e instanceof HuhuError ? e.code : "INTERNAL" };
      }
    });
  }
}
