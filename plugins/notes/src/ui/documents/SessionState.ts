import type { DocumentKind, SaveState } from "@huhu/contracts";
import type { EventCursor, RecordDraft } from "@huhu/workbench";
import {
  AUTOSAVE_MS,
  detectTextFormat,
  documentKindOf,
  type SessionEngine,
  type SessionDraft,
  type BrowserNoteDraft,
  type DraftRecord,
  type TextFormat,
  type SessionSnapshot,
  type SessionOptions,
  type SessionConnection,
  type NoteFile,
  type Listener,
  type MarkdownEquivalence,
  type EditorComposition,
  type CompositionBaseline,
  type SaveSnapshot,
  type LateWriteConflict,
  type ActiveFileWrite,
} from "./session-model.js";

export abstract class SessionState {
  readonly id: SessionOptions["id"];
  readonly kind: DocumentKind;
  private engine: SessionEngine;
  protected connection: AbortController | null = new AbortController();
  protected reconnecting: Promise<void> | null = null;
  protected disconnectDrain: Promise<void> | null = null;
  protected interruptedWrite: { text?: string } | null = null;
  protected autosave: () => boolean;
  protected canSaveBody: (() => boolean) | undefined;
  protected readonly autosaveMs: number;
  protected readonly pollMs: number;
  protected onSaved: (() => void) | undefined;
  protected readonly browserDraft: BrowserNoteDraft | undefined;
  protected browserCheckpoint: { content: SessionDraft; version: string } | undefined;
  protected browserAccessCurrent = true;
  protected browserAccessCheck = 0;
  protected browserAccessPending: Promise<void> | undefined;

  protected text = "";
  protected version = "";
  protected savedText: string | null = null;
  // 恢复草稿可使用更早的条件写版本，复读仍按最后观察的磁盘版本比较。
  protected savedVersion = "";
  protected lateWriteConflict: LateWriteConflict | null = null;
  protected equivalentMarkdown: MarkdownEquivalence | undefined;
  protected state: SaveState = "saved";
  protected revision = 0;
  protected baselineGeneration = 0;
  protected flushError: string | null = null;
  protected draft: DraftRecord | null = null;
  protected draftVersionForBuffer: string | undefined;
  protected draftDiscardRevision = 0;
  protected pendingDraftDiscards = 0;
  protected format: TextFormat = { bom: false, eol: "none", finalNewline: false };
  protected loaded = false;
  protected disposed = false;
  protected fileWrites = 0;
  // 文件内容版本可以在撤销后重复，读请求用单调计数判断期间是否接纳过写入。
  protected diskRevision = 0;
  protected timer: ReturnType<typeof setTimeout> | null = null;
  protected autosaveAfterComposition = false;
  protected poll: ReturnType<typeof setInterval> | null = null;
  protected inflight: Promise<boolean> | null = null;
  protected activeFileWrite: ActiveFileWrite | null = null;
  protected readonly pendingSaveNotices = new Set<string>();
  protected readonly queuedSaves = new Set<SaveSnapshot>();
  protected loadSeq = 0;
  protected externalCheckSeq = 0;
  protected deferredExternalCheck: { generation: number; loadSeq: number } | null = null;
  protected pendingExternalRead: { generation: number; loadSeq: number } | null = null;
  protected compositionBaseline: CompositionBaseline | null = null;
  protected readonly listeners = new Set<Listener>();
  protected readonly drainers = new Set<{
    flush: () => void | Promise<void>;
    composition: EditorComposition | undefined;
    unsubscribeStart: (() => void) | undefined;
    unsubscribe: (() => void) | undefined;
  }>();
  protected snap: SessionSnapshot;

  protected unwatch?: (() => void) | undefined;
  private readMark: { cursor?: EventCursor; pending: boolean; hello?: EventCursor } | undefined;
  private watchSnapshot() {
    this.readMark = undefined;
    this.unwatch = this.engine.onSnapshot?.((hello) => {
      const mark = this.readMark;
      if (!mark) return;
      if (hello && mark.pending) {
        mark.hello = hello;
        return;
      }
      if (hello && hello.epoch === mark.cursor?.epoch && hello.seq === mark.cursor?.seq) return;
      this.recheckSnapshot();
    });
  }
  private recheckSnapshot() {
    const connection = this.connection;
    const check = () => {
      if (connection === this.connection) this.notifyExternalChange();
    };
    if (this.reconnecting) void this.reconnecting.then(check, check);
    else check();
  }
  constructor(opts: SessionOptions) {
    this.id = opts.id;
    this.kind = documentKindOf(opts.id.path);
    this.engine = opts.engine;
    this.canSaveBody = opts.canSaveBody;
    this.autosave = opts.autosave ?? (() => true);
    this.autosaveMs = opts.autosaveMs ?? AUTOSAVE_MS;
    this.pollMs = opts.pollMs ?? 2500;
    this.onSaved = opts.onSaved;
    this.browserDraft = opts.browserDraft;
    this.snap = this.build();
    this.watchSnapshot();
  }

  /** Stop the outgoing generation while retaining the last confirmed file and the edit buffer. */
  disconnect(): void {
    const previous = this.connection;
    if (!previous || this.disposed) return;
    this.unwatch?.();
    const draining = this.drainEditors().catch(() => undefined);
    this.disconnectDrain = this.disconnectDrain
      ? Promise.all([this.disconnectDrain, draining]).then(() => undefined)
      : draining;
    const write = this.activeFileWrite;
    if (write?.submitted && !write.received) {
      this.interruptedWrite = write.submittedText === undefined ? {} : { text: write.submittedText };
    }
    this.connection = null;
    this.browserAccessPending = undefined;
    this.reconnecting = null;
    this.baselineGeneration++;
    this.activeFileWrite = null;
    this.inflight = null;
    this.pendingSaveNotices.clear();
    this.pendingExternalRead = null;
    this.compositionBaseline = null;
    this.deferredExternalCheck = null;
    this.clearAutosave();
    previous.abort();
    this.state = this.lateWriteConflict ? "conflict" : this.hasUnsavedText() ? "dirty" : "saved";
    this.emit();
  }

  rebind(binding: SessionConnection): Promise<void> {
    if (this.disposed) return Promise.resolve();
    this.disconnect();
    const connection = new AbortController();
    this.connection = connection;
    const autosave = this.autosave();
    this.engine = binding.engine;
    this.canSaveBody = binding.canSaveBody;
    this.watchSnapshot();
    this.onSaved = binding.onSaved;
    this.autosave = () => binding.autosave?.() ?? autosave;
    const pending = this.verifyReconnection(connection);
    this.reconnecting = pending;
    return pending;
  }

  private async verifyReconnection(connection: AbortController): Promise<void> {
    // Establish the new generation before publishing or running a new request.
    await Promise.resolve();
    if (connection !== this.connection) return;
    try {
      if (!this.loaded) return;
      const access = this.browserAccessCheck;
      const file = await this.request<NoteFile>("notes.read", { path: this.id.path });
      await this.disconnectDrain;
      if (connection !== this.connection) return;
      if (access === this.browserAccessCheck) this.browserAccessCurrent = true;

      if (this.interruptedWrite && file.text === this.interruptedWrite.text) {
        // Matching bytes confirm the intended effect. Input received after submission stays dirty.
        this.acceptBaseline(file);
        this.format = detectTextFormat(file.text);
        this.state = this.text === file.text ? "saved" : "dirty";
      } else if (this.interruptedWrite || this.lateWriteConflict) {
        this.acceptReconciledDisk(
          file,
          this.interruptedWrite !== null,
          null,
          this.interruptedWrite?.text,
          this.interruptedWrite !== null,
        );
      } else if (!this.hasUnsavedText()) {
        if (!this.matchesSavedFile(file)) this.adoptLoadedFile(file);
        this.flushError = null;
      } else if (!this.matchesSavedFile(file)) {
        this.acceptReconciledDisk(file, false, null);
      } else {
        this.flushError = null;
      }
      this.interruptedWrite = null;
    } catch (error) {
      if (connection !== this.connection) return;
      if (this.hasUnsavedText())
        this.acceptReconciledDisk(
          null,
          this.interruptedWrite !== null,
          String(error),
          this.interruptedWrite?.text,
          this.interruptedWrite !== null,
        );
      else this.flushError = String(error);
    } finally {
      if (connection === this.connection) {
        this.disconnectDrain = null;
        this.reconnecting = null;
        if (this.state === "dirty") this.armAutosave();
        this.emit();
      }
    }
  }

  waitForDisconnectDrain(): Promise<void> | null {
    return this.disconnectDrain;
  }

  get needsConnection(): boolean {
    return !this.connection && this.hasUnsavedText();
  }

  waitForConnection(): Promise<void> | undefined {
    return this.reconnecting ?? undefined;
  }

  protected request<T>(capability: string, input: unknown, opts?: { write?: boolean }): Promise<T> {
    if (!this.connection) return Promise.reject(new Error("引擎尚未连接"));
    const signal = this.connection.signal;
    if (capability !== "notes.read" || !this.engine.onSnapshot)
      return this.engine.call<T>(capability, input, { ...opts, signal });
    const mark: NonNullable<typeof this.readMark> = { pending: true };
    this.readMark = mark;
    return this.engine
      .call<T>(capability, input, {
        ...opts,
        signal,
        observeCursor: (cursor) => {
          if (cursor) mark.cursor = cursor;
        },
      })
      .finally(() => {
        mark.pending = false;
        if (
          !signal.aborted &&
          this.readMark === mark &&
          mark.hello &&
          (mark.hello.epoch !== mark.cursor?.epoch || mark.hello.seq !== mark.cursor?.seq)
        )
          this.recheckSnapshot();
      });
  }

  // ---- 订阅 ----
  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = (): SessionSnapshot => this.snap;
  /** A note history comparison is a reader, never an owner of this session or a file write. */
  getComparisonSnapshot = (): SessionSnapshot | null =>
    this.loaded &&
    this.browserAccessCurrent &&
    this.isBaselineCurrent(this.baselineGeneration) &&
    !this.isEditorComposing() &&
    !this.snap.preeditOnly
      ? this.snap
      : null;

  async captureComparison(current = () => true): Promise<SessionSnapshot | null> {
    const generation = this.baselineGeneration,
      access = this.browserAccessCheck;
    if (!current() || !this.getComparisonSnapshot()) return null;
    // The registered editor bridges settle accepted in-memory transactions into setText; no save/exit/draft call.
    await this.drainEditors(current);
    return current() && generation === this.baselineGeneration && access === this.browserAccessCheck
      ? this.getComparisonSnapshot()
      : null;
  }

  protected notifyReaders(): void {
    for (const listener of this.listeners) listener();
  }

  protected emit(): void {
    this.storeBrowserCheckpoint();
    const composition = this.compositionBaseline;
    // 在同一次组合中也不能把已观察到的写入、冲突、错误重新解释为只剩候选字。
    if (
      composition &&
      (!this.isBaselineCurrent(composition.generation) ||
        composition.diskRevision !== this.diskRevision ||
        this.activeFileWrite ||
        this.lateWriteConflict ||
        this.flushError ||
        (this.state !== "saved" && this.state !== "dirty"))
    )
      composition.clean = false;
    this.snap = this.build();
    this.syncPoll();
    this.notifyReaders();
  }
  private build(): SessionSnapshot {
    return {
      loaded: this.loaded,
      ...(this.loaded &&
        !this.browserAccessCurrent && {
          browserAccess: this.browserAccessPending ? "pending" : "failed",
        }),
      text: this.text,
      state: this.state,
      baseVersion: this.version,
      dirtyRevision: this.revision,
      flushError: this.flushError,
      draft: this.draft?.content ?? null,
      format: this.format,
      hasUnsaved: this.activeFileWrite !== null || this.hasUnsavedText(),
      writeUnconfirmed:
        this.activeFileWrite?.unconfirmed === true ||
        this.interruptedWrite !== null ||
        this.lateWriteConflict?.unconfirmed === true,
      preeditOnly:
        this.state === "dirty" &&
        this.compositionBaseline?.clean === true &&
        this.compositionBaseline.editor.isComposing(),
    };
  }

  getPersistedText(): string | null {
    return this.savedText;
  }

  protected hasUnsavedText(): boolean {
    return (
      this.interruptedWrite !== null ||
      this.lateWriteConflict?.unknown === true ||
      (this.savedText !== null && this.text !== this.savedText)
    );
  }

  protected currentDraft(): SessionDraft {
    const unknown = this.lateWriteConflict?.unknown === true || this.activeFileWrite?.submittedText !== undefined;
    const submitted = this.lateWriteConflict?.submittedText ?? this.activeFileWrite?.submittedText;
    const matchesSubmitted = submitted === this.text;
    return {
      text: this.text,
      baseVersion: this.version,
      savedAt: new Date().toISOString(),
      ...(unknown && { outcome: "unknown", ...(matchesSubmitted && { matchesSubmitted: true }) }),
    };
  }

  private storeBrowserCheckpoint(verify = false, record?: RecordDraft): boolean {
    if (!this.browserDraft) return true;
    const pending = !!this.activeFileWrite || this.hasUnsavedText();
    if (!this.browserAccessCurrent || !this.loaded || this.disposed) return !pending;
    const saved = this.browserCheckpoint;
    try {
      if (!pending) {
        if (saved) this.browserDraft.discard(saved.version);
        this.browserCheckpoint = undefined;
        return true;
      }
      const content = this.currentDraft();
      const matches = (value: SessionDraft) =>
        value.text === content.text &&
        value.baseVersion === content.baseVersion &&
        value.outcome === content.outcome &&
        value.matchesSubmitted === content.matchesSubmitted;
      if (saved && matches(saved.content)) {
        if (!verify) return true;
        // A newer tab may have retired the physical revision we remember.
        const stored = this.browserDraft.read(record);
        if (stored) return stored.version === saved.version && matches(stored);
      }
      const version = this.browserDraft.write(content);
      if (verify) {
        const stored = this.browserDraft.read(record);
        if (!stored || stored.version !== version || !matches(stored)) return false;
      }
      this.browserCheckpoint = { content, version };
      this.draftVersionForBuffer = version;
      return true;
    } catch {
      this.flushError ??= "浏览器无法保留草稿，请保存后再离开。";
      return false;
    }
  }

  checkpointForBrowser(record?: RecordDraft): boolean {
    if (!this.browserDraft) return true;
    // The rich editor delivers its current bridge buffer synchronously when flush starts.
    if (!this.disposed) void this.drainEditors().catch(() => undefined);
    return this.storeBrowserCheckpoint(true, record);
  }

  /** 当前缓冲（不经订阅快照，供按键路径读取）。 */
  currentText(): string {
    return this.text;
  }

  // ---- 载入 ----
  protected isBaselineCurrent(generation: number): boolean {
    return !this.disposed && this.connection !== null && !this.reconnecting && generation === this.baselineGeneration;
  }

  protected acceptBaseline(file: NoteFile): void {
    // 重载和冲突解决替换基线。同一基线上的保存回执只推进文件版本。
    this.baselineGeneration++;
    this.clearAutosave();
    this.version = file.version;
    this.savedVersion = file.version;
    this.savedText = file.text;
    this.lateWriteConflict = null;
    this.interruptedWrite = null;
    this.equivalentMarkdown = undefined;
    this.flushError = null;
  }

  protected adoptLoadedFile(file: NoteFile): void {
    this.acceptBaseline(file);
    this.text = file.text;
    this.format = detectTextFormat(file.text);
    this.state = "saved";
    this.loaded = true;
    this.browserAccessCurrent = true;
    this.draftVersionForBuffer = undefined;
    this.revision++;
  }

  protected clearAutosave(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.autosaveAfterComposition = false;
  }
  protected matchesSavedFile(file: NoteFile): boolean {
    return file.version === this.savedVersion && file.text === this.savedText;
  }

  protected fail(e: unknown): void {
    this.flushError = e instanceof Error ? e.message : String(e);
    this.emit();
  }
  setError(message: string): void {
    this.flushError = message;
    this.emit();
  }
  clearError(): void {
    if (this.flushError === null) return;
    this.flushError = null;
    this.emit();
  }

  protected abstract acceptReconciledDisk(
    file: NoteFile | null,
    unknown: boolean,
    error: string | null,
    submittedText?: string,
    unconfirmed?: boolean,
  ): void;
  protected abstract armAutosave(): void;
  abstract drainEditors(isCurrent?: () => boolean): Promise<void>;
  protected abstract isEditorComposing(): boolean;
  abstract notifyExternalChange(change?: string, writeId?: string): void;
  protected abstract syncPoll(): void;
}
