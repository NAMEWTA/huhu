import { SessionWriter } from "./SessionWriter.js";
import type { SetTextOrigin } from "@huhu/contracts";
import {
  detectTextFormat,
  mergeText,
  type SessionDraft,
  type SessionOptions,
  type NoteFile,
  type MarkdownEquivalence,
  type EditorComposition,
} from "./session-model.js";

export type {
  SessionEngine,
  SessionDraft,
  BrowserNoteDraft,
  SessionSnapshot,
  SessionOptions,
  SessionConnection,
  MarkdownEquivalence,
} from "./session-model.js";
export { detectTextFormat, documentKindOf } from "./session-model.js";
/**
 * 一个打开文件的唯一写盘 / 冲突 / 草稿 / flush 权威（design §3.1，OP-D03）。
 * 与 React 无关：UI 通过 subscribe + getSnapshot 订阅；引擎调用经 `SessionEngine` 注入，便于单测。
 * 行为与抽取前的 `NoteDocument` 完全一致（自动保存 800 ms、保存串行、离开时落盘或留草稿、冲突三选一）。
 */
export class DocumentSession extends SessionWriter {
  private readonly wikiPage: boolean;

  constructor(options: SessionOptions & { wikiPage?: boolean }) {
    super(options);
    this.wikiPage = !!options.wikiPage;
  }

  get checkingWikiChange() {
    return this.wiki?.pending !== undefined;
  }

  protected override acceptBaseline(file: NoteFile) {
    this.wiki?.finish();
    super.acceptBaseline(file);
  }

  load(expectedRevision?: number, isCurrent = () => true): Promise<boolean> {
    return this.loadFile(expectedRevision, isCurrent, "load");
  }

  private async loadFile(
    expectedRevision: number | undefined,
    isCurrent: () => boolean,
    reason: "load" | "discard" | "external",
  ): Promise<boolean> {
    const seq = ++this.loadSeq;
    const generation = this.baselineGeneration;
    const deferred = this.deferredExternalCheck;
    // 同一基线的后续后台读可以接续待核对。显式重载或删除造成的序号间隔仍使它失效。
    if (reason === "external" && deferred?.generation === generation && deferred.loadSeq === seq - 1)
      deferred.loadSeq = seq;
    const revision = this.revision;
    const canLoad = () => this.isBaselineCurrent(generation) && seq === this.loadSeq && isCurrent();
    const canAdopt = () => canLoad() && revision === this.revision;
    const discardEdits = reason === "discard";
    const discardVersion = discardEdits ? this.draftVersionForBuffer : undefined;
    while (canLoad()) {
      const diskRevision = this.diskRevision;
      const draftDiscardRevision = this.draftDiscardRevision;
      const discardPending = this.pendingDraftDiscards > 0;
      const canUseDraft = () => !discardPending && draftDiscardRevision === this.draftDiscardRevision;
      let file: NoteFile;
      let draft: (SessionDraft & { version?: string }) | null;
      let draftError: string | null = null;
      try {
        const loadFile = this.request<NoteFile>("notes.read", { path: this.id.path });
        const loadDraft = () =>
          this.readDraft().catch((error: unknown) => {
            if (expectedRevision !== undefined || discardEdits) throw error;
            draftError = `读取草稿失败：${error instanceof Error ? error.message : String(error)}`;
            return null;
          });
        const [read, local, policy] = await Promise.all([
          loadFile,
          this.browserDraft ? loadFile.then(loadDraft) : loadDraft(),
          this.wikiPage && !this.wiki ? import("./WikiDraft.js") : undefined,
        ]);
        file = read;
        if (policy && canAdopt()) this.wikiDraft ??= new policy.WikiDraft();
        draft =
          local &&
          this.wiki &&
          (!this.wiki.samePage(file.text, local.text) ||
            (local.wikiBaseText !== undefined && !this.wiki.samePage(file.text, local.wikiBaseText)))
            ? null
            : local;
        if (!canAdopt()) return false;
        if (expectedRevision !== undefined || (!discardEdits && this.loaded && file.text !== this.text)) {
          if (reason === "external" && this.deferExternalCheckWhileComposing(generation, seq)) return false;
          // 接纳不同正文前，先结算复读期间仍留在编辑器中的输入。
          await this.drainEditors(canAdopt);
          if (!canAdopt()) return false;
          if (reason === "external" && this.deferExternalCheckWhileComposing(generation, seq)) return false;
        }
        if (
          expectedRevision !== undefined &&
          (!canUseDraft() || expectedRevision !== this.revision || draft?.text !== this.text)
        )
          return false;
      } catch (error) {
        if (!canAdopt()) return false;
        if (this.clearDeniedBrowserDraft(error)) return false;
        if (diskRevision !== this.diskRevision) {
          await this.activeFileWrite?.reconciliation;
          continue;
        }
        if ((this.lateWriteConflict || discardEdits) && expectedRevision === undefined) {
          if (canAdopt()) this.fail(error);
          return false;
        }
        throw error;
      }
      if (revision !== this.revision) return false;
      if (diskRevision !== this.diskRevision) {
        await this.activeFileWrite?.reconciliation;
        continue;
      }

      if (discardVersion !== undefined && !canUseDraft()) return false;
      if (discardVersion !== undefined && draft?.version === discardVersion) {
        try {
          const discarded = await this.serializeWrite(async () => {
            if (!canAdopt() || !canUseDraft() || diskRevision !== this.diskRevision) return false;
            await this.discardDraftVersion(discardVersion);
            // 让删除前已取样的草稿读数失效。
            this.diskRevision++;
            return true;
          });
          if (!canAdopt()) return false;
          if (!discarded) continue;
        } catch (error) {
          if (!canAdopt()) return false;
          // 草稿可能在读取与删除之间被替换，重读时仍只允许删除原来的版本。
          if ((error as { code?: string })?.code === "VERSION_CONFLICT") continue;
          this.fail(error);
          return false;
        }
        if (diskRevision + 1 !== this.diskRevision) continue;
        draft = null;
      }

      this.adoptLoadedFile(file);
      if (canUseDraft()) {
        if (draftError !== null) this.flushError = draftError;
        else {
          this.draft = null;
          if (draft) {
            const { version, ...content } = draft;
            if (
              discardEdits ||
              content.text !== file.text ||
              (content.outcome === "unknown" && !content.matchesSubmitted)
            )
              this.draft = { content, version };
            else if (version !== undefined) this.discardKnownDraft(version);
          }
        }
      }
      this.emit();
      return true;
    }
    return false;
  }

  /** 用户确认放弃编辑时，连同当前缓冲对应的草稿一起丢弃。 */
  discardEditsAndReload(): Promise<boolean> {
    return this.loadFile(undefined, () => true, "discard");
  }

  // ---- 编辑 ----
  /** 把编辑器 / 源码 / 属性面板的新全文交给会话。 */
  setText(
    next: string,
    origin: SetTextOrigin = "editor",
    equivalentMarkdown?: MarkdownEquivalence,
    editor?: EditorComposition,
  ): void {
    if (this.disposed || !this.loaded || next === this.text) return;
    const composition = this.compositionBaseline;
    if (
      composition &&
      (composition.editor !== editor || !editor?.isComposing() || (origin !== "editor" && origin !== "source"))
    )
      composition.clean = false;
    // 同步交付的预编辑会使干净复读的 canAdopt 失效；先留下结算后核对义务。
    this.deferPendingExternalReadWhileComposing();
    const richOnly = this.text === this.savedText || this.equivalentMarkdown !== undefined;
    this.equivalentMarkdown = origin === "editor" && richOnly ? equivalentMarkdown : undefined;
    this.text = next;
    this.revision++;
    // 文件写入未结算时，撤销回上次确认的正文仍可排队保存。
    if (this.lateWriteConflict || (this.state === "conflict" && this.isEditorComposing())) {
      this.state = "conflict";
      this.clearAutosave();
    } else {
      this.state = next === this.savedText && !this.activeFileWrite ? "saved" : "dirty";
      this.armAutosave();
    }
    this.emit();
  }
  private held = 0;
  private autosaveGeneration = 0;
  holdAutosave() {
    this.held++;
    this.autosaveGeneration++;
    this.clearAutosave();
    let live = true;
    return () => {
      if (!live) return;
      live = false;
      if (--this.held === 0 && !this.disposed && this.state === "dirty" && !this.lateWriteConflict) this.armAutosave();
    };
  }
  protected armAutosave(): void {
    this.clearAutosave();
    if (this.held || !this.connection || this.reconnecting || !this.autosave()) return;
    const scheduled = this.autosaveGeneration;
    const generation = this.baselineGeneration;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.serializeWrite(async () => {
        if (scheduled !== this.autosaveGeneration || this.held || !this.isBaselineCurrent(generation)) return false;
        // 会话已经同步收到预编辑文本。轮到自动写盘时再检查输入法，显式保存仍按原协议结算。
        if (this.isEditorComposing()) {
          this.autosaveAfterComposition = true;
          return false;
        }
        return this.doSave(this.captureSave());
      });
    }, this.autosaveMs);
  }

  /** 注册在保存或检查未保存状态前向会话交付文本的编辑器。 */
  attachDrainer(fn: () => void | Promise<void>, composition?: EditorComposition): () => void {
    const drainer = {
      flush: fn,
      composition,
      unsubscribeStart: composition && composition.onCompositionStarted?.(() => this.beginComposition(composition)),
      unsubscribe: composition?.onCompositionSettled(this.resumeAfterComposition),
    };
    this.drainers.add(drainer);
    return () => {
      if (!this.drainers.delete(drainer)) return;
      drainer.unsubscribeStart?.();
      drainer.unsubscribe?.();
      if (this.compositionBaseline?.editor === composition) {
        this.compositionBaseline = null;
        if (this.snap.preeditOnly) this.emit();
      }
      this.resumeAfterComposition();
    };
  }
  async drainEditors(isCurrent = () => true): Promise<void> {
    const generation = this.baselineGeneration;
    const results = await Promise.allSettled([...this.drainers].map(async ({ flush }) => flush()));
    if (!this.isBaselineCurrent(generation) || !isCurrent()) return;
    const failures = results.flatMap((result) => (result.status === "rejected" ? [result.reason as unknown] : []));
    if (failures.length) {
      const message = failures.map((error) => (error instanceof Error ? error.message : String(error))).join("；");
      this.setError(message);
      throw new AggregateError(failures, message);
    }
  }

  protected async drainForWrite(generation: number): Promise<void> {
    try {
      await this.drainEditors().finally(() => {
        if (this.isBaselineCurrent(generation)) this.clearAutosave();
      });
    } catch (error) {
      if (!this.isBaselineCurrent(generation)) return;
      try {
        await this.preserveDraft(generation);
      } catch (draftError) {
        if (!this.isBaselineCurrent(generation)) return;
        const message = `${String(error)}；草稿保存失败：${String(draftError)}`;
        this.setError(message);
        throw new AggregateError([error, draftError], message);
      }
      if (this.isBaselineCurrent(generation)) throw error;
    }
  }

  /** 显式保存前结算编辑。手动保存以本次写入的回执为准，需要结清全文的操作可继续排空。 */
  async flush({ untilClean = this.autosave() }: { untilClean?: boolean } = {}): Promise<boolean> {
    if (this.reconnecting) await this.reconnecting;
    const generation = this.baselineGeneration;
    while (this.isBaselineCurrent(generation)) {
      try {
        await this.drainForWrite(generation);
      } catch {
        return false;
      }
      if (!this.isBaselineCurrent(generation) || this.lateWriteConflict) return false;
      if (!untilClean) return this.savedText === null ? true : this.save();
      if (this.inflight) {
        await this.inflight;
        continue;
      }
      if (this.savedText === null || this.text === this.savedText) return true;
      if (!(await this.save())) return false;
    }
    return false;
  }

  /** 退出时自动保存，关闭自动保存或保存失败时保留草稿。 */
  async flushForExit(): Promise<"file" | "draft" | undefined> {
    const initialWrites = this.fileWrites;
    while (!this.disposed) {
      if (this.reconnecting) {
        await this.reconnecting;
        continue;
      }
      const generation = this.baselineGeneration;
      await this.drainForWrite(generation);
      if (!this.connection) {
        if (this.hasUnsavedText()) throw new Error("引擎尚未连接，未保存的编辑仍留在当前会话");
        break;
      }
      while (this.inflight && this.isBaselineCurrent(generation)) await this.inflight;
      if (!this.isBaselineCurrent(generation)) continue;
      if (this.hasUnsavedText() && (!this.autosave() || !(await this.flush({ untilClean: true })))) {
        if (!this.isBaselineCurrent(generation)) continue;
        const preserved = await this.preserveDraft(generation);
        if (preserved && this.isBaselineCurrent(generation)) return "draft";
      }
      if (this.isBaselineCurrent(generation)) break;
    }
    return this.fileWrites !== initialWrites ? "file" : undefined;
  }

  /** 切换 Vault 前“保留草稿”。 */
  async keepDraft(): Promise<void> {
    while (!this.disposed) {
      if (this.reconnecting) {
        await this.reconnecting;
        continue;
      }
      const generation = this.baselineGeneration;
      await this.drainForWrite(generation);
      if (!this.connection) {
        if (this.hasUnsavedText()) throw new Error("引擎尚未连接，未保存的编辑仍留在当前会话");
        break;
      }
      if (!this.isBaselineCurrent(generation)) continue;
      await this.preserveDraft(generation);
      if (this.isBaselineCurrent(generation)) return;
    }
  }

  /** 显式重开保留挂载的文件时，和销毁会话后重开一样提供草稿恢复。 */
  async reopenDraft(expectedRevision = this.revision, isCurrent = () => true): Promise<void> {
    const generation = this.baselineGeneration;
    const canReopen = () => this.isBaselineCurrent(generation) && isCurrent();
    await this.drainEditors(canReopen);
    if (!canReopen() || (!this.activeFileWrite && !this.hasUnsavedText())) return;
    // 隐藏时的 checkpoint 已落盘。只在返回期间发生新输入时更新草稿。
    const canReloadDraft = () => canReopen() && !this.activeFileWrite && !this.lateWriteConflict;
    if (canReloadDraft() && expectedRevision === this.revision && (await this.load(expectedRevision, canReloadDraft)))
      return;
    if (canReopen()) await this.keepDraft();
  }

  // ---- 外部变更 / 冲突 ----
  protected isEditorComposing(): boolean {
    for (const { composition } of this.drainers) {
      if (composition?.isComposing()) return true;
    }
    return false;
  }

  private beginComposition(editor: EditorComposition): void {
    if (this.disposed || !this.loaded) return;
    // 同一组合尚未完成而再次开始、或另一编辑器加入组合，不能证明仍只有候选字。
    if (this.compositionBaseline) {
      this.compositionBaseline.clean = false;
      if (this.snap.preeditOnly) this.emit();
    } else
      this.compositionBaseline = {
        editor,
        generation: this.baselineGeneration,
        diskRevision: this.diskRevision,
        clean:
          this.isBaselineCurrent(this.baselineGeneration) &&
          this.state === "saved" &&
          !this.hasUnsavedText() &&
          !this.activeFileWrite &&
          !this.lateWriteConflict &&
          !this.flushError &&
          ![...this.drainers].some(({ composition }) => composition !== editor && composition?.isComposing()),
      };
    this.notifyReaders();
    this.deferPendingExternalReadWhileComposing();
  }

  private deferPendingExternalReadWhileComposing(): void {
    const pending = this.pendingExternalRead;
    if (
      pending &&
      this.isBaselineCurrent(pending.generation) &&
      pending.loadSeq === this.loadSeq &&
      !this.activeFileWrite &&
      !this.lateWriteConflict
    )
      this.deferExternalCheckWhileComposing(pending.generation, pending.loadSeq);
  }

  private deferExternalCheckWhileComposing(generation: number, loadSeq: number): boolean {
    if (!this.isEditorComposing()) return false;
    this.deferredExternalCheck = { generation, loadSeq };
    return true;
  }

  private resumeAfterComposition = (): void => {
    if (this.isEditorComposing()) return;
    this.compositionBaseline = null;
    // 提交时即使最终事务与最近交付的一样，也要结束候选字的显示语义。
    if (this.snap.preeditOnly) this.emit();
    else this.notifyReaders();
    if (this.autosaveAfterComposition && this.state === "dirty") this.armAutosave();
    const deferred = this.deferredExternalCheck;
    if (!deferred) return;
    this.deferredExternalCheck = null;
    // 组合结算后重新取样，并按已交付的正文决定刷新还是核对冲突。
    if (this.isBaselineCurrent(deferred.generation) && deferred.loadSeq === this.loadSeq) this.notifyExternalChange();
  };

  /** Keep any final editor input in memory until the current browser can read this path again. */
  revalidateBrowserAccess(): void {
    if (!this.browserDraft || this.disposed || !this.connection) return;
    const check = ++this.browserAccessCheck;
    const connection = this.connection;
    const current = () => check === this.browserAccessCheck && this.connection === connection && !this.disposed;
    this.loadSeq++;
    this.browserAccessCurrent = false;
    this.browserAccessPending = this.request<NoteFile>("notes.read", { path: this.id.path }).then(
      () => {
        if (!current()) return;
        this.browserAccessPending = undefined;
        this.browserAccessCurrent = true;
        this.emit();
      },
      (error: unknown) => {
        if (!current()) return;
        this.browserAccessPending = undefined;
        if (!this.clearDeniedBrowserDraft(error)) this.emit();
      },
    );
    this.emit();
  }

  private clearDeniedBrowserDraft(error: unknown): boolean {
    if (!this.browserDraft || !(error instanceof Error) || error.message !== "资料不存在或不可访问") return false;
    this.browserAccessCheck++;
    this.browserAccessPending = undefined;
    this.browserAccessCurrent = false;
    this.baselineGeneration++;
    this.clearAutosave();
    try {
      const saved = this.browserDraft.read();
      if (saved) this.browserDraft.discard(saved.version);
    } catch {
      // Storage may already be unavailable for this origin.
    }
    this.browserCheckpoint = undefined;
    this.draftVersionForBuffer = undefined;
    this.draft = null;
    this.text = "";
    this.revision++;
    this.savedText = null;
    this.version = "";
    this.savedVersion = "";
    this.lateWriteConflict = null;
    this.interruptedWrite = null;
    this.loaded = false;
    this.state = "saved";
    this.setError(error.message);
    return true;
  }

  notifyExternalChange(change?: string, writeId?: string, observedVersion?: string): void {
    if (this.disposed || !this.connection || this.reconnecting) return;
    if (change === "deleted") {
      this.loadSeq++;
      const generation = this.baselineGeneration;
      this.setError("文件已移走或删除，未保存的编辑仍保留在当前会话");
      void this.keepDraft().catch((error: unknown) => {
        if (this.isBaselineCurrent(generation)) this.fail(error);
      });
      return;
    }
    if (writeId !== undefined) {
      if (this.activeFileWrite?.writeId === writeId) {
        this.activeFileWrite.ownNoticeReceived = true;
        return;
      }
      if (this.pendingSaveNotices.delete(writeId)) return;
    }
    if (this.lateWriteConflict) return;
    if (this.activeFileWrite) {
      this.activeFileWrite.externalChange = { generation: this.baselineGeneration, loadSeq: this.loadSeq };
      return;
    }
    const canReload = () => !this.activeFileWrite && !this.lateWriteConflict && !this.hasUnsavedText();
    if (canReload()) {
      const generation = this.baselineGeneration;
      const loading = this.loadFile(undefined, canReload, "external");
      const seq = this.loadSeq;
      const pending = { generation, loadSeq: seq };
      this.pendingExternalRead = pending;
      void loading
        .catch((error: unknown) => {
          if (this.isBaselineCurrent(generation) && this.loadSeq === seq && canReload()) this.fail(error);
        })
        .finally(() => {
          if (this.pendingExternalRead === pending) this.pendingExternalRead = null;
        });
    } else {
      void this.checkDirtyExternalChange(observedVersion);
    }
  }

  private async checkDirtyExternalChange(observedVersion?: string): Promise<void> {
    const generation = this.baselineGeneration;
    const loadSeq = this.loadSeq;
    const diskRevision = this.diskRevision;
    const checkSeq = ++this.externalCheckSeq;
    const canCheck = () =>
      this.isBaselineCurrent(generation) &&
      loadSeq === this.loadSeq &&
      diskRevision === this.diskRevision &&
      checkSeq === this.externalCheckSeq &&
      !this.activeFileWrite &&
      !this.lateWriteConflict;
    // 自动保存和退出结算都须等当前磁盘取样。旧查询的版本可能落后于自己的保存回执。
    this.wiki?.check(checkSeq, observedVersion, () => this.holdAutosave());
    try {
      const file = await this.request<NoteFile>("notes.read", { path: this.id.path });
      if (!canCheck() || this.matchesSavedFile(file)) return;
      if (!this.hasUnsavedText()) {
        this.notifyExternalChange();
        return;
      }
      this.markExternalConflict();
    } catch {
      // 已读到不同版本却无法再次确认时，不能以旧版自动提交。无版本提示仍等后续通知或轮询。
      const version = this.wiki?.pending?.version;
      if (version && version !== this.version && canCheck() && this.hasUnsavedText()) this.markExternalConflict();
    } finally {
      if (this.wiki?.pending?.seq === checkSeq) this.wiki?.finish();
    }
  }

  private markExternalConflict() {
    if (this.wikiPage) {
      // 发布会替换受管属性。保留原基线和三方合并祖先，直到用户显式处理冲突。
      this.baselineGeneration++;
      this.clearAutosave();
      this.equivalentMarkdown = undefined;
      this.lateWriteConflict = { ancestor: this.savedText, unknown: false };
      this.wiki?.finish();
    }
    this.state = "conflict";
    this.emit();
  }

  protected syncPoll(): void {
    const want =
      this.connection &&
      !this.reconnecting &&
      this.state === "dirty" &&
      !this.activeFileWrite &&
      this.pollMs > 0 &&
      !this.disposed;
    if (want && !this.poll) {
      this.poll = setInterval(() => {
        if (this.state !== "dirty" || this.activeFileWrite) return;
        const generation = this.baselineGeneration;
        const diskRevision = this.diskRevision;
        const check = this.wiki?.pending;
        void this.request<NoteFile>("notes.read", { path: this.id.path })
          .then((f) => {
            if (
              !this.isBaselineCurrent(generation) ||
              this.diskRevision !== diskRevision ||
              this.activeFileWrite ||
              this.state !== "dirty" ||
              check !== this.wiki?.pending
            )
              return;
            // A later successful poll can settle an outstanding read of this exact baseline.
            if (check && check.seq === this.externalCheckSeq) {
              this.externalCheckSeq++;
              if (this.matchesSavedFile(f)) this.wiki?.finish();
              else this.markExternalConflict();
            } else if (f.version !== this.version && f.text !== this.text) this.markExternalConflict();
          })
          .catch(() => undefined);
      }, this.pollMs);
    } else if (!want && this.poll) {
      clearInterval(this.poll);
      this.poll = null;
    }
  }

  /** 只复读原写入的效果。没有原正文或未读到相同字节时依旧保留未知。 */
  async verifyPendingWrite(): Promise<boolean> {
    if (this.reconnecting) await this.reconnecting;
    if (this.inflight) await this.inflight.catch(() => false);
    const pending = this.lateWriteConflict;
    const generation = this.baselineGeneration;
    const diskRevision = this.diskRevision;
    const seq = this.loadSeq;
    if (!pending?.unconfirmed || !this.isBaselineCurrent(generation)) return false;
    const current = () =>
      this.isBaselineCurrent(generation) && diskRevision === this.diskRevision && seq === this.loadSeq;
    try {
      const file = await this.request<NoteFile>("notes.read", { path: this.id.path });
      if (!current()) return false;
      if (pending.submittedText === undefined || pending.submittedText !== file.text) {
        this.setError("已读到磁盘版本，原保存仍待核实。可以查看差异后决定如何继续。");
        return false;
      }
      this.acceptBaseline(file);
      this.format = detectTextFormat(file.text);
      this.state = this.text === file.text ? "saved" : "dirty";
      this.onSaved?.();
      this.emit();
      if (this.state === "dirty") this.armAutosave();
      return true;
    } catch (error) {
      if (current()) this.fail(error);
      return false;
    }
  }

  /** 读出磁盘版本，供“查看差异”。 */
  async readDisk(): Promise<string> {
    const signal = this.connection?.signal;
    const file = await this.request<NoteFile>("notes.read", { path: this.id.path });
    signal?.throwIfAborted();
    return file.text;
  }
  /** 保留我的修改：以磁盘上的新版本为基线继续编辑；下次保存会覆盖磁盘上的外部修改（用户明确选择）。 */
  async keepMine(): Promise<void> {
    await this.resolveConflict("keepMine");
  }

  /** 合并：以最后一次保存的内容为基线，我的修改与磁盘新内容做三方合并；冲突处写入标记。返回冲突块数（出错 -1）。 */
  merge(): Promise<number> {
    return this.resolveConflict("merge");
  }

  private async resolveConflict(action: "merge" | "keepMine"): Promise<number> {
    if (this.disposed) return -1;
    const generation = this.baselineGeneration;
    const seq = ++this.loadSeq;
    const canResolve = () => this.isBaselineCurrent(generation) && seq === this.loadSeq;
    this.clearError();
    while (canResolve()) {
      const diskRevision = this.diskRevision;
      let theirs: NoteFile;
      try {
        theirs = await this.request<NoteFile>("notes.read", { path: this.id.path });
        if (!canResolve()) return -1;
        // The rich editor can still have pending input when the conflict dialog opens.
        await this.drainEditors(canResolve);
      } catch (error) {
        if (!canResolve()) return -1;
        if (diskRevision !== this.diskRevision) {
          await this.activeFileWrite?.reconciliation;
          continue;
        }
        this.fail(error);
        return -1;
      }
      if (!canResolve()) return -1;
      if (diskRevision !== this.diskRevision) {
        await this.activeFileWrite?.reconciliation;
        continue;
      }

      try {
        const ancestor = this.draftAncestor;
        const mine = this.wiki?.reconcile(ancestor, this.text, theirs.text, action) ?? this.text;
        const result = action === "merge" ? mergeText(ancestor ?? "", mine, theirs.text) : { text: mine, conflicts: 0 };
        if (result.conflicts > 0) return result.conflicts;
        if (action === "merge" || this.text !== result.text) {
          this.text = result.text;
          this.revision++;
        }
      } catch (error) {
        this.fail(error);
        return -1;
      }
      this.acceptBaseline(theirs);
      this.state = this.text === theirs.text ? "saved" : "dirty";
      this.emit();
      return 0;
    }
    return -1;
  }

  /** 恢复草稿：沿用草稿的基线版本，磁盘之后被外部改过则保存时走冲突流程，而不是静默覆盖。 */
  restoreDraft(): void {
    if (!this.draft) return;
    const { content: d, version } = this.draft;
    this.baselineGeneration++;
    this.text = d.text;
    this.equivalentMarkdown = undefined;
    const wikiBase = this.wiki && d.wikiBaseText;
    const changed = wikiBase !== undefined && (d.baseVersion !== this.version || wikiBase !== this.savedText);
    if (!changed && d.baseVersion !== this.version) this.version = d.baseVersion;
    if (changed || d.outcome === "unknown") {
      this.lateWriteConflict = {
        ancestor: wikiBase ?? this.draftAncestor,
        unknown: d.outcome === "unknown",
        unconfirmed: d.outcome === "unknown",
        ...(d.matchesSubmitted === true && { submittedText: d.text }),
      };
      this.clearAutosave();
    }
    this.revision++;
    this.state = this.lateWriteConflict ? "conflict" : "dirty";
    this.draft = null;
    this.draftVersionForBuffer = version;
    if (!this.lateWriteConflict) this.armAutosave();
    this.emit();
  }
  discardDraft(): void {
    const version = this.draft?.version;
    this.draft = null;
    this.draftVersionForBuffer = undefined;
    this.discardKnownDraft(version);
    this.emit();
  }

  protected discardKnownDraft(version: string | undefined): void {
    // 删除之前或删除在途时取到的草稿，都不能重新进入会话。
    this.draftDiscardRevision++;
    if (version === undefined) return;
    this.pendingDraftDiscards++;
    void this.discardDraftVersion(version)
      .catch(() => undefined)
      .finally(() => {
        this.pendingDraftDiscards--;
      });
  }

  private async readDraft(): Promise<(SessionDraft & { version?: string }) | null> {
    if (this.browserDraft) return this.browserDraft.read();
    return this.request("notes.draft.get", { path: this.id.path, withVersion: true });
  }

  private async discardDraftVersion(expectedVersion: string): Promise<unknown> {
    if (this.browserDraft) return this.browserDraft.discard(expectedVersion);
    return this.request("notes.draft.discard", { path: this.id.path, expectedVersion }, { write: true });
  }

  /** 最后一次落盘的内容（冲突横幅判断“是否有我的修改”用）。 */
  lastSavedText(): string | null {
    return this.savedText;
  }

  /** 引用归零：离开时把未保存的编辑写入——自动保存模式落盘（失败改存草稿），手动模式留草稿（ACC-KN-04）。 */
  async dispose(): Promise<void> {
    if (this.disposed) return;
    try {
      await this.flushForExit();
    } finally {
      this.clearAutosave();
      if (this.poll) clearInterval(this.poll);
      this.poll = null;
    }
    this.releaseResources();
  }

  /** The outgoing browser session already checkpointed its draft before unmount. */
  releaseResources(): void {
    this.clearAutosave();
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
    this.disposed = true;
    this.unwatch?.();
    const connection = this.connection;
    this.connection = null;
    this.reconnecting = null;
    this.disconnectDrain = null;
    connection?.abort();
    this.pendingExternalRead = null;
    this.compositionBaseline = null;
    this.deferredExternalCheck = null;
    this.notifyReaders();
    this.listeners.clear();
    for (const { unsubscribeStart, unsubscribe } of this.drainers) {
      unsubscribeStart?.();
      unsubscribe?.();
    }
    this.drainers.clear();
  }
}
