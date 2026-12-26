import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import type { SyncScopeSelection, SyncScopePreview } from "../shared/sync-scope.js";
import { ScopeSendConfirmation, SCOPE_MANIFEST_PATH } from "../shared/sync-scope-confirmation.js";
import { GitRunner } from "./git.js";
import { matchingExclude } from "./sync-policy.js";
import type { StoredSyncConfig, SyncConfig } from "./sync-config-store.js";
import { buildScopePreview, readScopeDestination, type SyncScopeSources } from "./sync-scope-preview.js";
import type { ScopeSendJournal } from "./sync-scope-journal.js";
import type { ScopeRestorePointerJournal } from "./sync-scope-restore-journal.js";
import {
  captureScopeMaterial,
  readScopeTip,
  requireScopeDraftReady,
  scopeSnapshotRef,
  sendScopeSnapshot,
  withPrivateScopeRepository,
  type ScopeInvocation,
} from "./sync-scope-snapshot.js";
import { ScopeReceiveSession, type ScopeReceiveContext } from "./sync-scope-receive-session.js";
import {
  readWorkbenchStable,
  workbenchBaselineChanged,
  type WorkbenchRepositoryBaseline,
} from "./workbench-baseline.js";

type ApprovedScope = {
  owner: string;
  confirmation: ScopeSendConfirmation;
  draft: SyncScopePreview;
  baseline: WorkbenchRepositoryBaseline;
  authRevision: string | null;
};

interface ExplicitScopeDependencies<Auth> {
  root: string;
  git: GitRunner;
  // VaultSync owns the single queue, lifetime, ordinary projection lock and
  // bound-target transport. There is no independent writer or auth owner here.
  exclusive<T>(work: () => Promise<T>): Promise<T>;
  signal(signal?: AbortSignal): AbortSignal;
  readConfig(): StoredSyncConfig;
  configRevision(stored: StoredSyncConfig): string;
  head(): Promise<string | null>;
  planDefault(
    head: string | null,
    exclude: readonly string[],
  ): Promise<{
    push: string[];
    skipped: { path: string; reason: string }[];
  }>;
  requireWritable(): void;
  networkAuth(stored: StoredSyncConfig): Promise<Auth | null>;
  authRevision(auth: Auth | null): string | null;
  transport(
    config: SyncConfig,
    auth: Auth | null,
    id: string,
    target: string,
    current: () => void | Promise<void>,
    authorize: () => void,
    onPush?: () => void,
  ): ScopeInvocation;
  sources: SyncScopeSources | undefined;
  journal: ScopeSendJournal | undefined;
  restoreJournal: ScopeRestorePointerJournal | undefined;
}

/** Own explicit user scope drafts, one-use approvals, durable receipt lookups
 * and receive/restore session state; queue and lifecycle remain in VaultSync. */
export class ExplicitScopeSync<Auth> {
  private approvedScope: ApprovedScope | undefined;
  private readonly scopeReceiveSession = new ScopeReceiveSession();

  constructor(private readonly d: Readonly<ExplicitScopeDependencies<Auth>>) {}

  dispose(): void {
    this.approvedScope = undefined;
    this.scopeReceiveSession.dispose();
  }

  /** A local draft: no ready(), credentials, network, config, index or ref write. */
  previewScope(selection: SyncScopeSelection, signal?: AbortSignal): Promise<SyncScopePreview> {
    return this.d.exclusive(() => this.previewScopeLocked(selection, this.d.signal(signal)));
  }

  private async previewScopeLocked(selection: SyncScopeSelection, active: AbortSignal): Promise<SyncScopePreview> {
    active.throwIfAborted();
    if (!existsSync(path.join(this.d.root, ".git"))) throw errors.invalidInput("此 Vault 不是 Git 仓库");
    const stored = this.d.readConfig();
    const revision = this.d.configRevision(stored);
    const { config } = stored;
    const destination = await readScopeDestination(this.d.git, config.remote, config.branch, active);
    const head = await this.d.head();
    const plan = await this.d.planDefault(head, config.exclude);
    const result = await buildScopePreview(
      selection,
      revision,
      head,
      destination,
      plan,
      (file) => matchingExclude(file, config.exclude),
      this.d.sources,
      active,
    );
    active.throwIfAborted();
    if (
      revision !== this.d.configRevision(this.d.readConfig()) ||
      head !== (await this.d.head()) ||
      JSON.stringify(destination) !==
        JSON.stringify(await readScopeDestination(this.d.git, config.remote, config.branch, active))
    )
      throw errors.versionConflict("同步范围或目标已变化");
    active.throwIfAborted();
    return result;
  }

  private async scopeContext(selection: SyncScopeSelection, active: AbortSignal, check: () => void) {
    this.d.requireWritable();
    if (!this.d.sources || !this.d.journal) throw errors.invalidInput("本机未启用显式资料同步");
    check();
    active.throwIfAborted();
    const stored = this.d.readConfig();
    // Each phase gets its own stable read. Only local metadata and the auth
    // summary belong inside it, never consent, byte capture or transport.
    const { value } = await readWorkbenchStable(
      this.d.root,
      new GitRunner({ workTree: this.d.root }),
      async (baseline) => {
        if (!baseline) throw workbenchBaselineChanged();
        const draft = await this.previewScopeLocked(selection, active);
        if (
          draft.destination.status !== "matched" ||
          draft.revision !== this.d.configRevision(stored) ||
          draft.head !== baseline.head
        )
          throw errors.versionConflict("同步目标或本机工作区已变化");
        const auth = await this.d.networkAuth(stored);
        return { baseline, draft, config: stored.config, auth };
      },
      { signal: active },
    );
    if (this.d.configRevision(this.d.readConfig()) !== value.draft.revision)
      throw errors.versionConflict("同步范围或暂存区已变化");
    check();
    active.throwIfAborted();
    return value;
  }

  private assertApprovalContext(
    approved: ApprovedScope,
    actual: Awaited<ReturnType<ExplicitScopeSync<Auth>["scopeContext"]>>,
  ) {
    if (
      JSON.stringify(approved.baseline) !== JSON.stringify(actual.baseline) ||
      JSON.stringify(approved.draft) !== JSON.stringify(actual.draft) ||
      approved.authRevision !== this.d.authRevision(actual.auth)
    )
      throw errors.versionConflict("显式同步范围、认证或 Git 工作区已变化");
  }

  prepareScopeSend(proposed: SyncScopePreview, signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.d.exclusive(async () => {
      this.approvedScope = undefined;
      this.d.journal?.assertCanPrepare();
      const active = this.d.signal(signal);
      const actual = await this.scopeContext(proposed.selection, active, check);
      if (JSON.stringify(actual.draft) !== JSON.stringify(proposed)) throw errors.versionConflict("显式同步预览已变化");
      const selected = actual.draft.selection;
      const revisions = actual.draft.sourceRevisions;
      if (
        ((selected.includeLedgerRecords || selected.includeLedgerAttachments) && !revisions.ledger) ||
        (selected.includeMcpPortable && !revisions.mcp)
      )
        throw errors.invalidInput("选定的资料快照尚未核验");
      const id = randomUUID();
      const ref = scopeSnapshotRef(actual.config.branch);
      requireScopeDraftReady(actual.draft, ref);
      const remote = actual.draft.destination.remote;
      const previous = await withPrivateScopeRepository(active, (git) =>
        readScopeTip(git, this.d.transport(actual.config, actual.auth, id, remote, check, check), remote, ref, active),
      );
      const confirmation = ScopeSendConfirmation.parse({
        id,
        revision: actual.draft.revision,
        remote,
        ordinaryBranch: actual.config.branch,
        ref,
        previous,
        selection: selected,
        sourceRevisions: revisions,
        manifestPath: SCOPE_MANIFEST_PATH,
        planned: actual.draft.planned.filter((row) => row.category !== "default"),
      });
      const approved: ApprovedScope = {
        owner,
        confirmation,
        draft: actual.draft,
        baseline: actual.baseline,
        authRevision: this.d.authRevision(actual.auth),
      };
      this.assertApprovalContext(approved, await this.scopeContext(selected, active, check));
      check();
      active.throwIfAborted();
      this.approvedScope = approved;
      return confirmation;
    });
  }

  cancelScopeSend(id: string, owner: string) {
    return this.d.exclusive(async () => {
      if (this.approvedScope?.owner === owner && this.approvedScope.confirmation.id === id)
        this.approvedScope = undefined;
      return { cancelled: true as const };
    });
  }

  scopeReceipt(owner: string) {
    return this.d.journal?.receipt(owner) ?? null;
  }

  readScopeReceipt(owner: string, check: () => void) {
    return this.d.exclusive(async () => {
      check();
      return this.scopeReceipt(owner);
    });
  }

  sendApprovedScope(id: string, signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.d.exclusive(async () => {
      const journal = this.d.journal;
      if (!journal || !this.d.sources) throw errors.invalidInput("本机未启用显式资料同步");
      journal.assertCanPrepare();
      const approved = this.approvedScope;
      if (!approved || approved.owner !== owner || approved.confirmation.id !== id)
        throw errors.invalidInput("显式资料确认已失效，请重新预览");
      this.approvedScope = undefined; // single use, including rejection
      const active = this.d.signal(signal);
      const { confirmation, draft } = approved;
      let staged = false;
      let invokedPush = false;
      const current = async () =>
        this.assertApprovalContext(approved, await this.scopeContext(draft.selection, active, check));
      const latest = await this.scopeContext(draft.selection, active, check);
      this.assertApprovalContext(approved, latest);
      const material = await captureScopeMaterial(draft, confirmation.ref, this.d.sources, active);
      await current();
      try {
        const result = await sendScopeSnapshot(
          material,
          confirmation.remote,
          confirmation.ref,
          confirmation.previous,
          active,
          this.d.transport(latest.config, latest.auth, id, confirmation.remote, current, check, () => {
            invokedPush = true;
          }),
          current,
          (commit) => {
            check();
            active.throwIfAborted();
            journal.stage(owner, confirmation, commit);
            staged = true;
          },
        );
        if (result.ref !== confirmation.ref || !result.confirmed) throw errors.invalidInput("远端资料快照尚未确认");
        return journal.finish(owner, id, "confirmed");
      } catch (error) {
        // Before the actual push invocation there is proof no remote write
        // was attempted. Afterwards, retaining unknown always beats a resend.
        if (staged && !invokedPush) return journal.finish(owner, id, "not-sent");
        if (staged && invokedPush) return journal.receipt(owner)!;
        throw error;
      }
    });
  }

  readBackScopeSend(signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.d.exclusive(async () => {
      const journal = this.d.journal;
      const receipt = journal?.receipt(owner);
      if (!journal || !receipt || receipt.phase !== "unknown") return receipt ?? null;
      const active = this.d.signal(signal);
      const stored = this.d.readConfig();
      const { config } = stored;
      const revision = this.d.configRevision(stored);
      const current = async () => {
        check();
        const destination = await readScopeDestination(this.d.git, config.remote, config.branch, active);
        if (
          destination.status !== "matched" ||
          destination.remote !== receipt.remote ||
          scopeSnapshotRef(config.branch) !== receipt.ref ||
          this.d.configRevision(this.d.readConfig()) !== revision
        )
          throw errors.versionConflict("原显式资料同步目标不再匹配");
        check();
        active.throwIfAborted();
      };
      await current();
      const auth = await this.d.networkAuth(stored);
      const tip = await withPrivateScopeRepository(active, (git) =>
        readScopeTip(
          git,
          this.d.transport(config, auth, randomUUID(), receipt.remote, current, check),
          receipt.remote,
          receipt.ref,
          active,
        ),
      );
      await current();
      return tip === receipt.candidate ? journal.finish(owner, receipt.id, "confirmed") : receipt;
    });
  }

  private async scopeReceiveContext(
    active: AbortSignal,
    check: () => void,
    request?: { owner: string; id: string },
  ): Promise<ScopeReceiveContext> {
    check();
    active.throwIfAborted();
    // Reject an obsolete or foreign preview before resolving the bound
    // destination or opening credentials. Recheck after those async reads.
    if (request) this.scopeReceiveSession.assertPreview(request.owner, request.id);
    const stored = this.d.readConfig();
    const revision = this.d.configRevision(stored);
    const { config } = stored;
    const destination = await readScopeDestination(this.d.git, config.remote, config.branch, active);
    if (destination.status !== "matched") throw errors.invalidInput("请先绑定并核对当前配置的 Git 远端");
    const remote = destination.remote;
    const ref = scopeSnapshotRef(config.branch);
    const auth = await this.d.networkAuth(stored);
    const current = async () => {
      check();
      active.throwIfAborted();
      const latest = this.d.readConfig();
      if (this.d.configRevision(latest) !== revision) throw errors.versionConflict("显式资料读取目标已变化");
      const actual = await readScopeDestination(this.d.git, config.remote, config.branch, active);
      const nextAuth = await this.d.networkAuth(latest);
      if (
        actual.status !== "matched" ||
        actual.remote !== remote ||
        scopeSnapshotRef(actual.branch) !== ref ||
        this.d.authRevision(nextAuth) !== this.d.authRevision(auth)
      )
        throw errors.versionConflict("显式资料远端或认证已变化");
      check();
      active.throwIfAborted();
    };
    await current();
    return {
      remote,
      ref,
      checkCurrent: current,
      invoke: this.d.transport(config, auth, randomUUID(), remote, current, check),
    };
  }

  previewScopeReceive(signal: AbortSignal | undefined, check: () => void, owner: string) {
    return this.d.exclusive(async () => {
      const active = this.d.signal(signal);
      return this.scopeReceiveSession.preview(await this.scopeReceiveContext(active, check), owner, active);
    });
  }

  prepareScopeReceiveBook(
    id: string,
    bookId: string,
    signal: AbortSignal | undefined,
    check: () => void,
    owner: string,
  ) {
    return this.d.exclusive(async () => {
      const active = this.d.signal(signal);
      this.d.restoreJournal?.assertCanPrepare();
      const context = await this.scopeReceiveContext(active, check, { owner, id });
      return this.scopeReceiveSession.book(context, owner, id, bookId, this.d.sources, active);
    });
  }

  cancelScopeReceive(id: string, owner: string) {
    return this.d.exclusive(async () => this.scopeReceiveSession.cancel(owner, id));
  }

  trackScopeRestore(
    id: string,
    bookId: string,
    previewId: string,
    signal: AbortSignal | undefined,
    check: () => void,
    owner: string,
  ) {
    return this.d.exclusive(async () => {
      this.d.requireWritable();
      const tracker = this.d.restoreJournal;
      if (!tracker) throw errors.invalidInput("本机恢复回执不可用");
      tracker.assertCanPrepare();
      const active = this.d.signal(signal);
      const pointer = this.scopeReceiveSession.restorePointer(owner, id, bookId, previewId);
      const context = await this.scopeReceiveContext(active, check);
      if (context.remote !== pointer.remote || context.ref !== pointer.ref)
        throw errors.versionConflict("显式资料恢复来源已变化");
      const tip = await withPrivateScopeRepository(active, (git) =>
        readScopeTip(git, context.invoke, context.remote, context.ref, active),
      );
      if (tip !== pointer.commit) throw errors.versionConflict("显式资料已变化，请重新读取并核对恢复");
      await context.checkCurrent();
      check();
      active.throwIfAborted();
      const tracked = tracker.track(owner, pointer);
      this.scopeReceiveSession.consumePreparedBook(owner, id, bookId);
      return tracked;
    });
  }

  readScopeRestorePointer(owner: string, check: () => void) {
    return this.d.exclusive(async () => {
      check();
      return this.d.restoreJournal?.current(owner) ?? null;
    });
  }

  clearScopeRestorePointer(
    owner: string,
    previewId: string,
    decision: "confirmed" | "abandon",
    context: CapabilityContext,
    check: () => void,
  ) {
    return this.d.exclusive(async () => {
      check();
      const journal = this.d.restoreJournal;
      const pointer = journal?.current(owner);
      if (!journal || !pointer || pointer.previewId !== previewId || !this.d.sources?.settleLedgerRestore)
        throw errors.invalidInput("原恢复回执不可核验，保留本机指针");
      const outcome = await this.d.sources.settleLedgerRestore(context, previewId, decision);
      check();
      if (!outcome || (decision === "confirmed" && outcome !== "confirmed"))
        throw errors.invalidInput("Ledger owner 尚无已提交或已取消原恢复的确证，保留指针");
      return { ...journal.clear(owner, previewId), outcome };
    });
  }
}
