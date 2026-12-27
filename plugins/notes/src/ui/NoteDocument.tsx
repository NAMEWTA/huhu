import type { EditorAssetOpenOrigin, EditorViewMode, RichEditorPort } from "@huhu/editor/rich";
import type { VaultIndexSnapshot } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Banner, Button, controlMotion, Dialog } from "@huhu/ui";
import { NoteReviewDiff } from "./documents/NoteReviewDiff.js";
import { useConflictComparison } from "./documents/useConflictComparison.js";
import { useWorkbenchTimeZone, createRequestId, host, useCapability, useEngine } from "@huhu/workbench";
import { Save } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DocumentSession, MarkdownEquivalence } from "./documents/DocumentSession.js";
import {
  desktopWikiPage,
  documentSessions,
  useDocumentSession,
  useNoteEditorPort,
} from "./documents/useDocumentSession.js";
import { useFlushedMode } from "./documents/useFlushedMode.js";
import type { NoteRef } from "./NoteExplorer.js";
import { n, t } from "./i18n.js";
import { unsupportedEncoding } from "../shared/text-encoding.js";
import { EncodingConversion } from "./viewers/EncodingConversion.js";
import { useSourceMemories } from "./SourceMemories.js";
import { NoteDocumentToolbar, type NoteToolbarProps, type Mode } from "./NoteDocumentToolbar.js";
import { editorSurface, NoteEditorGate } from "./documents/NoteEditorGate.js";

/** F09：打开或创建正文时即并行载入编辑器块，不等待文档内容回读。 */
export function preloadEditorSurface(): void {
  void editorSurface.load().catch(() => undefined); // 正文入口处理加载错误和同页重试。
}

/** 超过这个字符数的文档默认用源码模式打开：富文本要为整份文档建节点视图，1 MiB 级别会让“打开到可编辑”超过 500 ms。 */
const LARGE_DOC_CHARS = 256 * 1024;

export type SaveState = "saved" | "dirty" | "saving" | "conflict";
export interface NoteDocumentProps extends NoteToolbarProps {
  detail: React.ReactNode;
  notes: readonly NoteRef[];
  referenceEntries: VaultIndexSnapshot["entries"] | undefined;
  onOpen(path: string, origin?: EditorAssetOpenOrigin): void;
  onRevealPath(path: string): void;
  onClose(): void;
  onText(text: string): void;
  onSelectionChange(): void;
  sourceLocation: { quote: string } | undefined;
  onSourceLocationHandled(): void;
  /** 批注提交前，父级用它将选区对应的正文落盘。 */
  registerFlush(fn: (() => Promise<boolean>) | null): void;
  registerEditor(h: RichEditorPort | null): void;
}

const VIEW: Record<Mode, EditorViewMode> = { live: "rich", source: "source", preview: "read" };
function admitNoteMode(next: Mode): Promise<void> | undefined {
  if (next === "source") return editorSurface.load().then((surface) => surface.preloadSourceMode());
  return undefined;
}

function NoteLoading() {
  return (
    <div className={`notes-document-skeleton ${controlMotion.fadeIn}`} role="status" aria-label={t.loading}>
      <span />
      <span />
      <span />
    </div>
  );
}

/** 文档区（原型 knowledge-document-area）包含面包屑、编辑工具条、实时预览 / 源码 / 阅读视图和状态栏。 */
export function NoteDocument(props: NoteDocumentProps) {
  const { zone } = useWorkbenchTimeZone();
  const { path } = props;
  const settings = useCapability<{
    editor: {
      fontSize: number;
      lineHeight: number;
      autosave: boolean;
      lineNumbers: boolean;
      spellcheck: boolean;
      linkPreviews: boolean;
      readableWidth: "680" | "760" | "880" | "full";
    };
  }>("settings.get", {});
  const ed = settings.data?.editor;
  // 保存 / 冲突 / 草稿 / flush 全部在 DocumentSession 里（按 (vaultId, path) 引用计数，生命周期长于本组件）
  const { session, snap } = useDocumentSession(path, ed?.autosave !== false);
  // 策略变更会清空读取结果。只有当前库和路径重新允许读取后，才能显示和保存原会话中的草稿。
  const wiki = desktopWikiPage(useEngine(), path);
  const currentPage = useCapability<{ version: string }>("notes.read", { path }, { enabled: wiki });
  const hidden = wiki && !currentPage.isSuccess;
  useLayoutEffect(() => {
    if (!wiki || !session) return;
    if (hidden) return session.holdAutosave();
    const latest = session.getSnapshot();
    if (latest.hasUnsaved && latest.state !== "conflict" && currentPage.data?.version !== latest.baseVersion)
      session.notifyExternalChange("modified", undefined, currentPage.data?.version);
  }, [wiki, session, hidden, currentPage.data?.version]);
  const text: string | null = snap.loaded && !hidden ? snap.text : null;
  const state: SaveState = snap.state === "error" ? "dirty" : snap.state;
  const committedState = snap.preeditOnly ? "saved" : state;
  const saveStatusId = useId();
  const draft = snap.draft;
  const flushError = snap.flushError;
  const encodingUnsupported = flushError === unsupportedEncoding;
  const { editor, draining, readOnly, notice, retry } = useNoteEditorPort(session, encodingUnsupported || hidden);
  const encodingNotice = encodingUnsupported ? (
    <EncodingConversion path={path} onConverted={() => session?.notifyExternalChange()} />
  ) : null;
  const deferredText = useDeferredValue(text);
  const memories = useSourceMemories(path);
  const passages = useMemo(
    () =>
      memories.error || memories.isFetching
        ? []
        : (memories.data?.hits ?? [])
            .filter((hit) => hit.trust.status !== "candidate")
            .flatMap(({ sourcePassages }) => sourcePassages ?? []),
    [memories.data, memories.error, memories.isFetching],
  );
  const located = useMemo(
    () =>
      snap.state === "saved" && !snap.hasUnsaved && !snap.writeUnconfirmed
        ? passages.flatMap((entry) =>
            entry.state === "located" && text?.slice(entry.passage.start, entry.passage.end) === entry.passage.exact
              ? [entry.passage]
              : [],
          )
        : [],
    [passages, snap.state, snap.hasUnsaved, snap.writeUnconfirmed, text],
  );
  // 字数 / 行数：对延后的文本单遍统计（5,000 行文档每次按键都做正则 + split 会占掉输入延迟预算）
  const stats = useMemo(() => {
    const t = deferredText ?? "";
    let chars = 0;
    let lines = 1;
    for (let i = 0; i < t.length; i++) {
      const c = t.charCodeAt(i);
      if (c === 10) lines++;
      // ASCII 空白快速判断；非 ASCII 才用正则（全角空格 U+3000、NBSP 等也不算字数）
      if (c > 127 ? !/\s/.test(t[i] as string) : c !== 32 && c !== 10 && c !== 13 && c !== 9) chars++;
    }
    return { chars, lines };
  }, [deferredText]);

  const prepareModeChange = useCallback((next: Mode) => editor.current?.prepareModeChange?.(VIEW[next]), []);
  const {
    mode: selectedMode,
    setMode,
    changeMode: changeEditorMode,
    requestMode: requestEditorMode,
    admission,
    cancelAdmission,
  } = useFlushedMode<Mode>("live", session, {
    admit: admitNoteMode,
    prepare: prepareModeChange,
  });
  // 热预载可在正文到达的同一帧挂载编辑器。首次大快照不能先建富文本池。
  const [initialized, setInitialized] = useState<DocumentSession | null>(null);
  const firstSnapshot = !!session && snap.loaded && initialized !== session;
  const sourceFirst = firstSnapshot && selectedMode === "live" && snap.text.length > LARGE_DOC_CHARS;
  const mode = sourceFirst ? "source" : selectedMode;
  useLayoutEffect(() => {
    if (!firstSnapshot) return;
    setInitialized(session);
    if (sourceFirst) setMode("source");
  }, [firstSnapshot, session, sourceFirst, setMode]);

  const comparison = useConflictComparison(session, path, mode, snap);
  const closeComparison = comparison.close;
  const changeMode = useCallback(
    (next: Mode) => {
      if (next !== mode) closeComparison();
      return changeEditorMode(next);
    },
    [changeEditorMode, closeComparison, mode],
  );
  const requestMode = useCallback(
    (next: Mode) => {
      if (next !== mode) closeComparison();
      return requestEditorMode(next);
    },
    [requestEditorMode, closeComparison, mode],
  );
  const revealSource = useCallback(() => {
    void changeMode("source");
  }, [changeMode]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);
  const { presentedDiff } = comparison;
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editedText = useRef<string | null>(null); // 编辑器最近一次交给会话的全文：与之不同的文本变化 = 载入 / 合并 / 恢复草稿
  const { registerFlush, registerEditor, onText, sourceLocation, onSourceLocationHandled } = props;
  const destination = useRef<{ request: NonNullable<NoteDocumentProps["sourceLocation"]>; line: number } | undefined>(
    undefined,
  );
  const [locationError, setLocationError] = useState<string>();
  useEffect(() => {
    if (!sourceLocation || text === null) return;
    setLocationError(undefined);
    const quote = sourceLocation.quote.replace(/\r\n/g, "\n");
    const normalized = text.replace(/\r\n/g, "\n");
    const offset = normalized.indexOf(quote);
    if (offset < 0 || normalized.indexOf(quote, offset + 1) !== -1) {
      destination.current = undefined;
      setLocationError("当前文件中无法唯一定位此原句。请查阅引用所绑定的原文修订。");
      onSourceLocationHandled();
      return;
    }
    const line = normalized.slice(0, offset).split("\n").length;
    if (mode === "source" && editor.current) {
      destination.current = undefined;
      editor.current.gotoLine(line);
      onSourceLocationHandled();
      return;
    }
    if (destination.current?.request === sourceLocation) return;
    destination.current = { request: sourceLocation, line };
    if (mode !== "source") {
      void requestMode("source").then((result) => {
        if (result === "changed" || result === "admission-failed" || destination.current?.request !== sourceLocation)
          return;
        destination.current = undefined;
        if (result === "save-failed") setLocationError("请先处理笔记保存或冲突，再定位来源。");
        onSourceLocationHandled();
      });
    }
  }, [sourceLocation, text, mode, requestMode, onSourceLocationHandled]);
  /** 立即把全文交给父组件（载入 / 合并 / 恢复草稿等），并取消还在等待的防抖，避免旧文本稍后覆盖新文本。 */
  const pushText = (t: string) => {
    if (textTimer.current) clearTimeout(textTimer.current);
    textTimer.current = null;
    onText(t);
  };
  useEffect(
    () => () => {
      if (textTimer.current) clearTimeout(textTimer.current); // 卸载（切换笔记）后不再回调
    },
    [],
  );
  const detachDrainer = useRef<(() => void) | undefined>(undefined);

  // 非编辑器来源的文本变化（载入 / 合并 / 恢复草稿）立即交给父组件
  useEffect(() => {
    if (hidden) {
      editedText.current = null;
      pushText("");
      return;
    }
    if (!session || !snap.loaded) return;
    if (snap.text !== editedText.current) pushText(snap.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pushText 只用 ref 与稳定的 onText
  }, [session, snap.loaded, snap.text, hidden]);

  const save = useCallback(() => !readOnly && session?.flush(), [readOnly, session]);
  const flushForComments = useCallback(
    (): Promise<boolean> =>
      hidden ? Promise.resolve(false) : (session?.flush({ untilClean: true }) ?? Promise.resolve(true)),
    [session, hidden],
  );
  useEffect(() => {
    registerFlush(flushForComments);
    return () => registerFlush(null);
  }, [flushForComments, registerFlush]);
  const onPort = useCallback(
    (port: RichEditorPort | null) => {
      detachDrainer.current?.();
      detachDrainer.current = port && !port.readOnly ? session?.attachDrainer(() => port.flush(), port) : undefined;
      editor.current = port;
      registerEditor(port);
      if (port && mode === "source" && destination.current) {
        const target = destination.current;
        requestAnimationFrame(() => {
          if (editor.current !== port || destination.current !== target) return;
          destination.current = undefined;
          port.gotoLine(target.line);
          onSourceLocationHandled();
        });
      }
    },
    [registerEditor, session, mode, onSourceLocationHandled],
  );
  useEffect(() => () => registerEditor(null), [registerEditor]);
  const [menuDocument] = useState(createRequestId);
  const closeDocument = useRef(props.onClose);
  closeDocument.current = props.onClose;
  useEffect(() => {
    const menu = host()?.appMenu;
    if (!menu || !snap.loaded) return;
    const dispose = menu.onAction((action) => {
      if (!("document" in action) || action.document !== menuDocument) return;
      if (action.kind === "close-document") closeDocument.current();
      else void save();
    });
    void menu.document(menuDocument);
    return () => {
      dispose();
      void menu.document(null);
    };
  }, [menuDocument, save, snap.loaded]);
  const retainSession = () => {
    if (!session) throw new Error("文档会话尚未就绪");
    const release = documentSessions.retainForPark(session);
    return () => void release().catch((error: unknown) => console.error(`释放停放的文档会话失败：${path}`, error));
  };
  const load = useCallback(async () => {
    await session?.load();
  }, [session]);

  /** 查看差异：读出磁盘上的新内容，与我的未保存修改并排对比。 */
  const viewDiff = () =>
    comparison.read(
      (error) => session?.setError(error instanceof Error ? error.message : String(error)),
      () => session?.clearError(),
    );
  const verifySave = async (): Promise<void> => {
    if (verifying || !session) return;
    comparison.close();
    setVerifying(true);
    try {
      await session.verifyPendingWrite();
    } finally {
      setVerifying(false);
    }
  };
  const keepMine = async (): Promise<void> => {
    comparison.close();
    await session?.keepMine();
  };
  const merge = async (): Promise<void> => {
    const ticket = comparison.close();
    const conflicts = await session?.merge();
    if (!comparison.isCurrent(ticket)) return;
    setConfirmReload(false);
    if (conflicts && conflicts > 0) await viewDiff();
  };

  // 编辑器按事务批交出全文：立即进会话（保存 / 退出 flush 看到的永远是最新文本）；
  // 大纲 / 属性面板用的全文：按键路径上不同步给父组件（会让整个笔记模块重渲染），停手 300 ms 后再给
  const onChange = (next: string, equivalentMarkdown: MarkdownEquivalence) => {
    if ((readOnly && !draining.current) || !session || next === session.currentText()) return;
    editedText.current = next;
    session.setText(next, mode === "source" ? "source" : "editor", equivalentMarkdown, editor.current ?? undefined);
    if (textTimer.current) clearTimeout(textTimer.current);
    textTimer.current = setTimeout(() => onText(next), 300);
  };

  // 撤销 / 重做按钮的可用状态：编辑器没有逐键事件出口，跟随会话快照（每次文本变化）与模式刷新
  useEffect(() => {
    const e = editor.current;
    setCanUndo(e?.canUndo() ?? false);
    setCanRedo(e?.canRedo() ?? false);
  }, [snap.text, mode]);

  if (hidden && !currentPage.isError) return <NoteLoading />;
  if (wiki && (currentPage.isError || (!snap.loaded && flushError && !encodingUnsupported))) {
    const retryRead = async () => {
      if (!session || !(await currentPage.refetch()).isSuccess) return;
      // 首次打开时授权查询和会话可能同时失败。仅未载入的空会话需要重新读取正文和草稿。
      const latest = session.getSnapshot();
      if (!latest.loaded && !latest.hasUnsaved) session.notifyExternalChange();
    };
    return (
      <Banner tone="danger" action={<Button onClick={() => void retryRead()}>重试</Button>}>
        {currentPage.error?.message ?? flushError}
      </Banner>
    );
  }
  if (text === null)
    return encodingNotice ?? (flushError ? <Banner tone="danger">{flushError}</Banner> : <NoteLoading />);
  const reading = mode === "preview";
  return (
    <section className={`notes-document-area notes-doc-container ${controlMotion.fadeIn}`} data-testid="note-document">
      {/* 单行工具栏按文档容器宽度收纳，详情面板仅覆盖编辑区。 */}
      <NoteDocumentToolbar
        props={props}
        mode={mode}
        changeMode={changeMode}
        editor={editor}
        currentText={() => session?.currentText() ?? ""}
        readOnly={readOnly}
        canUndo={canUndo}
        canRedo={canRedo}
      />
      {state === "conflict" || snap.writeUnconfirmed ? (
        <Banner
          data-testid="note-save-conflict"
          tone={snap.writeUnconfirmed ? "warning" : "danger"}
          action={
            confirmReload ? (
              <>
                <Button
                  variant="danger"
                  onClick={() => (comparison.close(), setConfirmReload(false), void session?.discardEditsAndReload())}
                >
                  {n.discardReload}
                </Button>
                <Button onClick={() => setConfirmReload(false)}>{n.keepEditing}</Button>
              </>
            ) : (
              <>
                {snap.writeUnconfirmed ? (
                  <Button
                    variant="primary"
                    data-testid="note-verify-save"
                    disabled={verifying}
                    onClick={() => void verifySave()}
                  >
                    {verifying ? n.verifyingSave : n.verifySave}
                  </Button>
                ) : null}
                {state === "conflict" && snap.hasUnsaved ? (
                  <>
                    <Button variant="primary" data-testid="note-merge" disabled={readOnly} onClick={() => void merge()}>
                      {n.merge}
                    </Button>
                    <Button data-testid="note-view-diff" onClick={() => void viewDiff()}>
                      {n.viewDiff}
                    </Button>
                    <Button data-testid="note-keep-mine" disabled={readOnly} onClick={() => void keepMine()}>
                      {n.keepMine}
                    </Button>
                  </>
                ) : null}
                {state === "conflict" ? (
                  <Button onClick={() => (comparison.close(), snap.hasUnsaved ? setConfirmReload(true) : void load())}>
                    {t.reload}
                  </Button>
                ) : null}
              </>
            )
          }
        >
          {confirmReload ? n.discardReloadHint : snap.writeUnconfirmed ? n.saveUnconfirmed : t.conflict}
          {snap.writeUnconfirmed && flushError ? <small className="notes-save-detail">{flushError}</small> : null}
        </Banner>
      ) : null}
      <Dialog
        open={comparison.open}
        wide
        title={n.diffTitle}
        onClose={comparison.close}
        testId="note-diff-dialog"
        actions={<Button onClick={comparison.close}>关闭</Button>}
      >
        {presentedDiff !== null && (
          <NoteReviewDiff
            before={presentedDiff}
            after={session?.currentText() ?? ""}
            path={path}
            writeClipboard={host()?.copyText}
          />
        )}
      </Dialog>
      {draft ? (
        <Banner
          tone="blue"
          action={
            <>
              <Button
                variant="primary"
                data-testid="note-draft-restore"
                disabled={readOnly}
                onClick={() => (comparison.close(), session?.restoreDraft())}
              >
                {n.restoreDraft}
              </Button>
              <Button onClick={() => (comparison.close(), session?.discardDraft())}>{n.discardDraft}</Button>
            </>
          }
        >
          {n.draftFound(formatVaultInstant(draft.savedAt, zone))}
        </Banner>
      ) : null}
      {encodingNotice ??
        (flushError && !snap.writeUnconfirmed ? (
          <Banner
            tone="danger"
            data-testid="note-save-failed"
            action={
              state === "dirty" && snap.hasUnsaved && !readOnly ? (
                <Button data-testid="note-retry-save" onClick={() => void save()}>
                  {n.retrySave}
                </Button>
              ) : null
            }
          >
            {n.saveFailed(flushError)}
          </Banner>
        ) : null)}
      {admission && (
        <Banner
          tone={admission.state === "failed" ? "danger" : "blue"}
          action={
            <>
              {admission.state === "failed" ? (
                <Button onClick={() => void changeMode(admission.mode)}>重试</Button>
              ) : null}
              <Button
                onClick={() => {
                  cancelAdmission();
                  if (sourceLocation && destination.current?.request === sourceLocation) {
                    destination.current = undefined;
                    onSourceLocationHandled();
                  }
                }}
              >
                取消
              </Button>
            </>
          }
        >
          {admission.state === "failed"
            ? "未能加载源码编辑器。当前文档仍可使用。"
            : "正在打开源码编辑器，当前视图仍可使用。"}
        </Banner>
      )}
      {locationError && <Banner tone="warning">{locationError}</Banner>}
      {notice && (
        <Banner tone="blue" action={retry && <Button onClick={retry}>重试</Button>}>
          {notice}
        </Banner>
      )}
      <div className="notes-editor-layout">
        <div
          className="notes-editor-body"
          data-testid="markdown-editor"
          data-editor-mode={mode}
          onPointerUp={props.onSelectionChange}
          onKeyUp={props.onSelectionChange}
          onKeyDownCapture={(e) => {
            // Mod+S 立即保存（捕获阶段：富文本 / 源码编辑器内部不会吞掉它）
            if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "s") {
              e.preventDefault();
              void save();
            }
          }}
        >
          <NoteEditorGate fallback={<NoteLoading />}>
            {(NoteEditorSurface) => (
              <div
                className="notes-editor-surface"
                {...(reading ? { "data-testid": "notes-reading-pane" } : {})}
                data-editor-mode={mode}
              >
                <NoteEditorSurface
                  path={path}
                  value={text}
                  onChange={onChange}
                  mode={VIEW[mode]}
                  persistedPropertySource={session?.getPersistedText() ?? text}
                  rememberedPassages={located}
                  readOnly={readOnly}
                  retainSession={retainSession}
                  notes={props.notes}
                  referenceEntries={props.referenceEntries}
                  flush={flushForComments}
                  onOpen={props.onOpen}
                  onRevealPath={props.onRevealPath}
                  onPort={onPort}
                  linkPreviewsEnabled={ed?.linkPreviews === true}
                  onRevealSource={revealSource}
                  contentWidth={ed?.readableWidth && ed.readableWidth !== "full" ? Number(ed.readableWidth) : null}
                  {...(ed ? { fontSize: ed.fontSize } : {})}
                />
              </div>
            )}
          </NoteEditorGate>
        </div>
        {props.detail}
      </div>
      <div className="notes-document-status">
        {located.length > 0 && <span role="status">已记住 {located.length} 处正文</span>}
        {state === "saved" && passages.some(({ state }) => state === "unavailable") && (
          <span role="status">部分已记住的正文选区已无法定位</span>
        )}
        <span
          aria-hidden
          className={`notes-save-dot ${controlMotion.highlight}`}
          data-save-state={flushError || snap.writeUnconfirmed ? "conflict" : state}
        />
        <span role="group" aria-label={n.status.group} data-testid="note-save-status-group">
          {snap.preeditOnly && <span id={`${saveStatusId}-committed`}>{n.status.confirmedPrefix}</span>}
          <span
            role="status"
            data-testid="save-state"
            aria-labelledby={snap.preeditOnly ? `${saveStatusId}-committed` : undefined}
            aria-describedby={snap.preeditOnly ? `${saveStatusId}-pending` : undefined}
          >
            {snap.writeUnconfirmed
              ? n.status.unknown
              : flushError && state === "dirty"
                ? n.status.error
                : n.status[committedState]}
          </span>
          {snap.preeditOnly && "；"}
          <span role="status" data-testid="note-preedit-pending" id={`${saveStatusId}-pending`}>
            {snap.preeditOnly ? n.status.preeditPending : ""}
          </span>
        </span>
        <span>{n.words(stats.chars)}</span>
        <span>{n.lines(stats.lines)}</span>
        <span className="hu-flex-fill" />
        {ed?.autosave === false && !readOnly ? (
          <Button
            variant="primary"
            icon={Save}
            disabled={state !== "dirty" || snap.writeUnconfirmed}
            data-testid="note-save"
            onClick={() => void save()}
          >
            {t.save}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
