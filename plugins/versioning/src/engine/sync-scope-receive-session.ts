import { randomUUID } from "node:crypto";
import { errors } from "@huhu/contracts";
import { ScopeReceivePreview, ScopeReceivedLedgerArchive } from "../shared/sync-scope-receive.js";
import { ScopeRestorePointer } from "../shared/sync-scope-restore-pointer.js";
import { bookMember, receiveScopeSnapshot, receiveSummary } from "./sync-scope-receive.js";
import type { SyncScopeSources } from "./sync-scope-preview.js";
import type { ScopeInvocation, ScopeSnapshotManifest } from "./sync-scope-snapshot.js";

export interface ScopeReceiveContext {
  remote: string;
  ref: string;
  invoke: ScopeInvocation;
  checkCurrent(): void | Promise<void>;
}

/** Holds only the last explicit read receipt, not any ledger or credential
 * bytes. A subsequent chosen book must be fetched from the same immutable tip. */
export class ScopeReceiveSession {
  private active:
    | {
        owner: string;
        expires: number;
        summary: ScopeReceivePreview;
        manifest: ScopeSnapshotManifest;
        preparedBookId: string | undefined;
      }
    | undefined;

  dispose() {
    this.active = undefined;
  }

  cancel(owner: string, id: string) {
    if (this.active?.owner === owner && this.active.summary.id === id) this.active = undefined;
    return { cancelled: true as const };
  }

  async preview(context: ScopeReceiveContext, owner: string, signal: AbortSignal) {
    this.active = undefined;
    const { remote, ref, invoke, checkCurrent } = context;
    const snapshot = await receiveScopeSnapshot(
      remote,
      ref,
      undefined,
      signal,
      invoke,
      checkCurrent,
      ({ category }) => category === "mcp-portable",
    );
    const summary = receiveSummary(snapshot, randomUUID(), remote, ref);
    await checkCurrent();
    signal.throwIfAborted();
    this.active = {
      owner,
      expires: Date.now() + 15 * 60_000,
      summary,
      manifest: snapshot.manifest,
      preparedBookId: undefined,
    };
    return summary;
  }

  restorePointer(owner: string, id: string, bookId: string, previewId: string) {
    const current = this.active;
    if (
      !current ||
      current.owner !== owner ||
      current.summary.id !== id ||
      current.expires <= Date.now() ||
      current.preparedBookId !== bookId
    )
      throw errors.invalidInput("找不到此书的已核验原生恢复包");
    return ScopeRestorePointer.parse({
      previewId,
      remote: current.summary.remote,
      ref: current.summary.ref,
      commit: current.summary.commit,
      sourceBookId: bookId,
    });
  }

  consumePreparedBook(owner: string, id: string, bookId: string) {
    if (this.active?.owner === owner && this.active.summary.id === id && this.active.preparedBookId === bookId)
      this.active.preparedBookId = undefined;
  }

  assertPreview(owner: string, id: string): void {
    const active = this.active;
    if (!active || active.owner !== owner || active.summary.id !== id || active.expires <= Date.now())
      throw errors.invalidInput("显式读取预览已失效，请重新读取远端");
  }

  async book(
    context: ScopeReceiveContext,
    owner: string,
    id: string,
    bookId: string,
    source: SyncScopeSources | undefined,
    signal: AbortSignal,
  ) {
    this.assertPreview(owner, id);
    const active = this.active;
    const { remote, ref, invoke, checkCurrent } = context;
    if (!active || active.summary.remote !== remote || active.summary.ref !== ref)
      throw errors.invalidInput("显式读取预览已失效，请重新读取远端");
    if (!active.summary.indexPresent || !active.summary.books.some((book) => book.id === bookId && book.hasBody))
      throw errors.invalidInput("此账本未同时收到索引和正文，不能自动恢复孤立凭证");
    if (!source?.ledgerBackup) throw errors.invalidInput("请先在本机启用账本，再恢复到新账本");
    const before = active.summary;
    const snapshot = await receiveScopeSnapshot(remote, ref, before.commit, signal, invoke, checkCurrent, ({ path }) =>
      bookMember(path, bookId),
    );
    if (JSON.stringify(snapshot.manifest) !== JSON.stringify(active.manifest) || this.active !== active)
      throw errors.versionConflict("原资料快照已变化");
    await checkCurrent();
    signal.throwIfAborted();
    const archive = await source.ledgerBackup(
      snapshot.files,
      bookId,
      before.selection.includeLedgerAttachments,
      signal,
    );
    await checkCurrent();
    signal.throwIfAborted();
    if (!archive || this.active !== active) throw errors.invalidInput("当前账本无法生成原生恢复包");
    // This is only an archive preparation. Existing Ledger preview/confirm
    // and its own permissions/recovery own the actual new-book write.
    const validated = ScopeReceivedLedgerArchive.parse(archive);
    active.preparedBookId = bookId;
    return validated;
  }
}
