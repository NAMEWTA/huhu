import { createRequestId, type SavePermit } from "@huhu/workbench";
import {
  MAX_PENDING_SAVE_NOTICES,
  detectTextFormat,
  isUnconfirmedWriteError,
  mergeText,
  type NoteFile,
  type SaveSnapshot,
  type ActiveFileWrite,
  type SubmitFieldUpdate,
} from "./session-model.js";
import type { WikiDraft } from "./WikiDraft.js";
import { SessionState } from "./SessionState.js";

export abstract class SessionWriter extends SessionState {
  protected wikiDraft?: WikiDraft;

  get wiki() {
    return this.wikiDraft;
  }

  /** Reconnection may update the confirmed disk text while the editor still owns an older draft. */
  get draftAncestor(): string | null {
    return this.lateWriteConflict ? this.lateWriteConflict.ancestor : this.savedText;
  }

  // ---- 保存（串行）----
  protected captureSave(): SaveSnapshot {
    return {
      baselineGeneration: this.baselineGeneration,
      text: this.text,
      revision: this.revision,
      equivalentMarkdown: this.equivalentMarkdown,
    };
  }

  private beginFileWrite(write: ActiveFileWrite): void {
    this.activeFileWrite = write;
    this.state = "saving";
    this.emit();
  }

  private async finishFileWrite(write: ActiveFileWrite): Promise<void> {
    if (this.activeFileWrite !== write) return;
    try {
      while (write.externalChange) await this.checkDeferredExternalChange(write);
    } finally {
      if (this.activeFileWrite === write) {
        this.activeFileWrite = null;
        if (this.state === "dirty" && this.text === this.savedText && !this.flushError && !this.lateWriteConflict)
          this.state = "saved";
        this.emit();
      }
    }
  }

  private async checkDeferredExternalChange(write: ActiveFileWrite): Promise<void> {
    const change = write.externalChange;
    if (!change) return;
    delete write.externalChange;
    const canCheck = () =>
      this.isBaselineCurrent(change.generation) &&
      change.loadSeq === this.loadSeq &&
      !this.lateWriteConflict &&
      !write.externalChange;
    if (!canCheck()) return;
    let file: NoteFile;
    try {
      file = await this.request<NoteFile>("notes.read", { path: this.id.path });
    } catch {
      // 文件通知是尽力核对。正文保存和未确认写入分别由原回执及对账处理。
      return;
    }
    if (!canCheck() || this.matchesSavedFile(file)) return;
    this.diskRevision++;
    if (!this.hasUnsavedText() || this.text === file.text) {
      this.adoptLoadedFile(file);
    } else {
      // 仍沿用本地编辑的条件写版本和共同祖先，等待明确解决外部冲突。
      this.baselineGeneration++;
      this.clearAutosave();
      this.equivalentMarkdown = undefined;
      this.lateWriteConflict = { ancestor: this.savedText, unknown: false };
      this.state = "conflict";
    }
  }

  protected async doSave(
    { baselineGeneration, text: body, revision: rev, equivalentMarkdown }: SaveSnapshot,
    permitted?: () => boolean,
  ): Promise<boolean> {
    if (permitted && !permitted()) return false;
    if (!this.isBaselineCurrent(baselineGeneration) || this.lateWriteConflict) return false;
    if (this.savedText !== null && body === this.savedText) {
      if (this.state === "dirty" && this.text === this.savedText) {
        this.state = "saved";
        this.emit();
      }
      return true;
    }
    if (!this.browserAccessCurrent || this.canSaveBody?.() === false) return false;
    if (this.savedText !== null && equivalentMarkdown?.(this.savedText, body)) {
      if (this.revision === rev) {
        this.text = this.savedText;
        this.equivalentMarkdown = undefined;
        this.revision++;
        this.state = "saved";
        this.flushError = null;
        this.emit();
      }
      return true;
    }
    const writeId = createRequestId();
    const connection = this.connection;
    const write: ActiveFileWrite = { writeId, submittedText: body };
    let outcome: "unsubmitted" | "unknown" | "acknowledged" | "rejected" = "unsubmitted";
    let writeUnconfirmed = false;
    try {
      this.beginFileWrite(write);
      if (!this.isBaselineCurrent(baselineGeneration)) return false;
      // beginFileWrite notifies subscribers synchronously; they may deliver a later edit.
      if ((permitted && !permitted()) || !this.browserAccessCurrent || this.canSaveBody?.() === false) {
        if (this.state === "saving") this.state = this.hasUnsavedText() ? "dirty" : "saved";
        return false;
      }
      outcome = "unknown";
      write.submitted = true;
      const r = await this.request<{ version: string }>(
        "notes.save",
        { path: this.id.path, text: body, expectedVersion: this.version, writeId },
        { write: true },
      );
      outcome = "acknowledged";
      write.received = true;
      if (connection !== this.connection) return false;
      // 旧基线收到成功回执时，迟到的自身通知仍需要认领。
      if (!write.ownNoticeReceived) {
        this.pendingSaveNotices.add(writeId);
        if (this.pendingSaveNotices.size > MAX_PENDING_SAVE_NOTICES) {
          const oldest = this.pendingSaveNotices.values().next();
          if (!oldest.done) this.pendingSaveNotices.delete(oldest.value);
        }
      }
      if (!this.isBaselineCurrent(baselineGeneration)) return false;
      this.version = r.version;
      this.savedVersion = r.version;
      this.savedText = body;
      this.fileWrites++;
      this.diskRevision++;
      if (this.text === body) this.equivalentMarkdown = undefined;
      // 撤销可能回到该笔正文。保留编辑 revision，按实际落盘内容判断是否仍有修改。
      this.state = this.text === body ? "saved" : "dirty";
      this.flushError = null;
      if (this.text === body && this.draft?.content.outcome !== "unknown") {
        const draftVersion = this.draftVersionForBuffer ?? this.draft?.version;
        this.draft = null;
        this.draftVersionForBuffer = undefined;
        if (draftVersion !== undefined) this.discardKnownDraft(draftVersion);
      }
      if (this.isBaselineCurrent(baselineGeneration)) this.onSaved?.();
      return true;
    } catch (e) {
      writeUnconfirmed = isUnconfirmedWriteError(e);
      write.unconfirmed = writeUnconfirmed;
      const conflict = !writeUnconfirmed && (e as { code?: string })?.code === "VERSION_CONFLICT";
      if (outcome === "unknown" && conflict) {
        outcome = "rejected";
        write.received = true;
      }
      if (!this.isBaselineCurrent(baselineGeneration)) return false;
      this.state = conflict ? "conflict" : "dirty";
      this.flushError = conflict ? null : e instanceof Error ? e.message : String(e);
      this.emit();
      return false;
    } finally {
      try {
        const crossedBaseline = !this.isBaselineCurrent(baselineGeneration);
        if (connection === this.connection) {
          if (outcome === "rejected") {
            // 条件写拒绝已证明版本不同；未接纳的读数必须重新取样。
            this.diskRevision++;
          } else if (outcome === "unknown" || (outcome === "acknowledged" && crossedBaseline)) {
            await this.reconcileWrite(write, outcome === "unknown" && (crossedBaseline || writeUnconfirmed));
          }
        }
      } finally {
        await this.finishFileWrite(write);
      }
    }
  }

  private reconcileWrite(write: ActiveFileWrite, writeUnconfirmed: boolean): Promise<void> {
    write.reconciliation = this.readDiskAfterWrite(write, writeUnconfirmed);
    return write.reconciliation;
  }

  /** 在原写入的队列位置复读，后续保存须等磁盘状态核实。 */
  private async readDiskAfterWrite(write: ActiveFileWrite, writeUnconfirmed: boolean): Promise<void> {
    if (this.disposed) return;
    // 已发写入可能比正在读取的重载或合并更晚落盘。
    this.diskRevision++;
    const connection = this.connection;
    while (!this.disposed && connection && connection === this.connection) {
      const generation = this.baselineGeneration;
      const diskRevision = this.diskRevision;
      const seq = this.loadSeq;
      const canReconcile = () =>
        this.isBaselineCurrent(generation) && seq === this.loadSeq && diskRevision === this.diskRevision;
      let file: NoteFile;
      try {
        file = await this.request<NoteFile>("notes.read", { path: this.id.path });
      } catch (error) {
        if (!canReconcile()) continue;
        this.acceptReconciledDisk(
          null,
          true,
          error instanceof Error ? error.message : String(error),
          write.submittedText,
          write.unconfirmed,
        );
        return;
      }
      if (!canReconcile()) continue;

      const changed = !this.matchesSavedFile(file);
      if (changed || writeUnconfirmed)
        this.acceptReconciledDisk(
          changed ? file : null,
          writeUnconfirmed,
          this.flushError,
          write.submittedText,
          write.unconfirmed,
        );
      return;
    }
  }

  protected acceptReconciledDisk(
    file: NoteFile | null,
    unknown: boolean,
    error: string | null,
    submittedText?: string,
    unconfirmed = false,
  ): void {
    const previous = this.lateWriteConflict;
    const ancestor = previous ? previous.ancestor : this.savedText;
    this.baselineGeneration++;
    this.clearAutosave();
    if (file) {
      this.version = file.version;
      this.savedVersion = file.version;
      this.savedText = file.text;
      this.format = detectTextFormat(file.text);
    }
    this.equivalentMarkdown = undefined;
    const unverified = unknown || previous?.unknown === true;
    // Whether a previous write had a missing receipt is independent of whether the baseline is safe to write.
    const missingReceipt = unconfirmed || previous?.unconfirmed === true;
    const submitted = submittedText ?? previous?.submittedText;
    this.lateWriteConflict =
      unverified || this.text !== this.savedText
        ? {
            ancestor,
            unknown: unverified,
            unconfirmed: missingReceipt,
            ...(unverified && submitted !== undefined && { submittedText: submitted }),
          }
        : null;
    this.state = this.lateWriteConflict ? "conflict" : "saved";
    this.flushError = error;
  }

  protected serializeWrite(write: () => Promise<boolean>): Promise<boolean> {
    const previous = this.inflight;
    const run = async () => {
      if (previous) await previous.catch(() => false);
      return write();
    };
    let start!: () => void;
    const pending = new Promise<boolean>((resolve, reject) => {
      start = () => void run().then(resolve, reject);
    });
    // 先发布队尾，保证订阅者在收到写入状态时追加的工作仍排在这笔之后。
    this.inflight = pending;
    const clear = () => {
      if (this.inflight === pending) this.inflight = null;
    };
    void pending.then(clear, clear);
    start();
    return pending;
  }

  /** The fifth-page confirmation permits exactly one revision, including while queued. */
  async saveRevision(permit: SavePermit): Promise<boolean> {
    const expected = permit.revision,
      generation = this.baselineGeneration;
    const valid = () =>
      this.isBaselineCurrent(generation) &&
      !this.reconnecting &&
      !this.lateWriteConflict &&
      !this.interruptedWrite &&
      !this.activeFileWrite?.unconfirmed &&
      this.state !== "conflict" &&
      !this.isEditorComposing() &&
      this.revision === expected &&
      permit.current();
    if (!valid()) return false;
    try {
      await this.drainForWrite(generation);
    } catch {
      return false;
    }
    if (!valid()) return false;
    const snapshot = this.captureSave();
    const saved = await this.queueSave(snapshot, async () => {
      if (!valid()) return false;
      return !this.hasUnsavedText() || this.doSave(snapshot, valid);
    });
    return saved && valid() && !this.hasUnsavedText();
  }

  /** 明确保存先锁定正文，轮到写入时再取上一笔回执的版本。 */
  save(): Promise<boolean> {
    const snapshot = this.captureSave();
    return this.queueSave(snapshot, () => this.doSave(snapshot));
  }

  private queueSave(snapshot: SaveSnapshot, write: () => Promise<boolean>): Promise<boolean> {
    this.queuedSaves.add(snapshot);
    return this.serializeWrite(async () => {
      this.queuedSaves.delete(snapshot);
      if (!this.isBaselineCurrent(snapshot.baselineGeneration) || this.lateWriteConflict) return false;
      if (snapshot.rebaseFailed) {
        this.setError("档案字段与待保存的正文冲突，请确认内容后重试");
        return false;
      }
      return write();
    });
  }

  /** 档案字段与正文共用队列。预检结束后用 submit 包住实际更新请求。 */
  async writeFields(
    write: (version: string, submit: SubmitFieldUpdate, signal: AbortSignal) => Promise<unknown>,
  ): Promise<boolean> {
    if (this.reconnecting) await this.reconnecting;
    const connection = this.connection;
    if (!connection) return false;
    const generation = this.baselineGeneration;
    const isCurrent = () => this.isBaselineCurrent(generation);
    try {
      await this.drainForWrite(generation);
    } catch {
      return false;
    }
    if (!isCurrent()) return false;
    const fieldSnapshot = this.captureSave();
    return this.queueSave(fieldSnapshot, async () => {
      if (this.savedText !== null && fieldSnapshot.text !== this.savedText && !(await this.doSave(fieldSnapshot)))
        return false;
      if (!isCurrent()) return false;
      const before = this.savedText ?? fieldSnapshot.text;
      const activity: ActiveFileWrite = {};
      let submitted = false;
      let acknowledged = false;
      let adoptedRead = false;
      let writeUnconfirmed = false;
      try {
        await write(
          this.version,
          async (update) => {
            if (!isCurrent()) return;
            this.beginFileWrite(activity);
            if (!isCurrent()) return;
            submitted = true;
            activity.submitted = true;
            await update(connection.signal);
            acknowledged = true;
            // Keep the write pending until the new field values have been read back.
            if (connection === this.connection) this.diskRevision++;
          },
          connection.signal,
        );
        if (!submitted || !isCurrent()) return false;
        const file = await this.request<NoteFile>("notes.read", { path: this.id.path });
        if (!isCurrent()) return false;
        const merged =
          this.text === before ? { text: file.text, conflicts: 0 } : mergeText(before, this.text, file.text);
        if (merged.conflicts) {
          this.state = "conflict";
          this.setError("档案已写入，仍有与磁盘版本冲突的未保存编辑");
          return false;
        }
        this.text = merged.text;
        this.savedText = file.text;
        this.equivalentMarkdown = undefined;
        this.version = file.version;
        this.savedVersion = file.version;
        this.format = detectTextFormat(file.text);
        this.loaded = true;
        const previousRevision = this.revision++;
        // 排队的保存也要吸收档案字段的变更，同时保留各次保存自己的正文。
        for (const snapshot of this.queuedSaves) {
          if (snapshot.baselineGeneration !== generation || snapshot.rebaseFailed) continue;
          const rebased = mergeText(before, snapshot.text, file.text);
          snapshot.rebaseFailed = rebased.conflicts > 0;
          snapshot.text = rebased.text;
          snapshot.equivalentMarkdown = undefined;
          if (snapshot.revision === previousRevision) snapshot.revision = this.revision;
        }
        this.state = this.text === file.text ? "saved" : "dirty";
        this.flushError = null;
        adoptedRead = true;
        if (this.state === "dirty") this.armAutosave();
        return true;
      } catch (error) {
        writeUnconfirmed = isUnconfirmedWriteError(error);
        activity.unconfirmed = !acknowledged && writeUnconfirmed;
        if (!isCurrent()) return false;
        this.state = this.text === this.savedText ? "saved" : "dirty";
        this.fail(error);
        return false;
      } finally {
        try {
          const crossedBaseline = !isCurrent();
          if (connection === this.connection && submitted && (!adoptedRead || crossedBaseline)) {
            await this.reconcileWrite(activity, !acknowledged && (crossedBaseline || writeUnconfirmed));
          }
        } finally {
          await this.finishFileWrite(activity);
        }
      }
    });
  }

  protected preserveDraft(generation: number): Promise<boolean> {
    // 文件与草稿共用写入队列。离开界面与退出重叠时，也按顺序取快照。
    return this.serializeWrite(async () => {
      if (!this.isBaselineCurrent(generation)) return false;
      if (!this.hasUnsavedText()) return false;
      try {
        if (this.browserDraft) {
          while (this.browserAccessPending && this.isBaselineCurrent(generation)) await this.browserAccessPending;
          if (!this.isBaselineCurrent(generation) || !this.hasUnsavedText()) return false;
          if (!this.browserAccessCurrent) throw new Error("无法确认文档访问权限，未保存的编辑仍保留在当前会话");
          const content = this.currentDraft();
          const version = this.browserDraft.write(content);
          this.browserCheckpoint = { content, version };
          this.draftVersionForBuffer = version;
          return true;
        }
        const ancestor = this.draftAncestor;
        if (this.wiki) {
          await this.wiki.confirmDraft(ancestor, () => this.request<NoteFile>("notes.read", { path: this.id.path }));
          if (!this.isBaselineCurrent(generation) || !this.hasUnsavedText()) return false;
          if (!this.wiki.samePage(ancestor, this.text)) throw new Error("草稿中的知识页身份有改动，请先检查差异");
        }
        const saved = await this.request<{ version?: string }>(
          "notes.draft.save",
          {
            path: this.id.path,
            text: this.text,
            baseVersion: this.version,
            ...(this.wiki && {
              wikiBaseText: ancestor ?? undefined,
              expectedDraftVersion: this.draftVersionForBuffer ?? null,
            }),
            withVersion: true,
            ...(this.lateWriteConflict?.unknown ? { outcome: "unknown" } : {}),
          },
          { write: true },
        );
        if (!this.isBaselineCurrent(generation)) return false;
        this.draftVersionForBuffer = saved?.version;
        return true;
      } catch (error) {
        if (!this.isBaselineCurrent(generation)) return false;
        throw error;
      }
    });
  }

  protected abstract drainForWrite(generation: number): Promise<void>;
  protected abstract discardKnownDraft(version: string | undefined): void;
}
