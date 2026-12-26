import type { EditorAssetOpenOrigin, EditorViewMode, RichEditorPort } from "@huhu/editor/rich";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Banner, Button, controlMotion, Dialog, IconButton, Segmented, Select } from "@huhu/ui";
import { NoteReviewDiff } from "./documents/NoteReviewDiff.js";
import { useConflictComparison } from "./documents/useConflictComparison.js";
import { useWorkbenchTimeZone, createRequestId, host, useCapability } from "@huhu/workbench";
import {
  ChevronRight,
  MessageSquarePlus,
  Download,
  MoreHorizontal,
  PanelRight,
  Redo2,
  Save,
  Search,
  Star,
  Undo2,
} from "lucide-react";
import {
  Suspense,
  lazy,
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { DocumentSession, MarkdownEquivalence } from "./documents/DocumentSession.js";
import { documentSessions, useDocumentSession } from "./documents/useDocumentSession.js";
import { useFlushedMode } from "./documents/useFlushedMode.js";
import type { NoteMenuAction } from "./NoteContextMenu.js";
import type { NoteRef } from "./NoteExplorer.js";
import { n, t } from "./i18n.js";
import { unsupportedEncoding } from "../shared/text-encoding.js";
import { EncodingConversion } from "./viewers/EncodingConversion.js";
import { useSourceMemories } from "./SourceMemories.js";

/** 新编辑器闭包（OK 编辑器 + Tailwind 作用域样式）按需加载，不进首屏（design §12 懒加载）。 */
const loadEditorSurface = () => import("./documents/NoteEditorSurface.js");
const NoteEditorSurface = lazy(loadEditorSurface);

/** 知识库界面一出现就在后台载入编辑器块（含 OK 内核），打开第一篇笔记时不再等待块的下载与求值（F09）。 */
export function preloadEditorSurface(): void {
  void loadEditorSurface();
}

/** 超过这个字符数的文档默认用源码模式打开：富文本要为整份文档建节点视图，1 MiB 级别会让“打开到可编辑”超过 500 ms。 */
const LARGE_DOC_CHARS = 256 * 1024;

export type SaveState = "saved" | "dirty" | "saving" | "conflict";
export interface NoteDocumentProps {
  path: string;
  favorite: boolean;
  inspectorOpen: boolean;
  inspectorId: string;
  detail: ReactNode;
  onToggleInspector(trigger: HTMLButtonElement): void;
  onToggleFavorite(): void;
  onOpen(path: string, origin?: EditorAssetOpenOrigin): void;
  onRevealPath(path: string): void;
  onClose(): void;
  onMenu(anchor: HTMLElement, actions: readonly NoteMenuAction[]): void;
  onText(text: string): void;
  onSelectionChange(): void;
  sourceLocation: { quote: string } | undefined;
  onSourceLocationHandled(): void;
  /** 批注提交前，父级用它将选区对应的正文落盘。 */
  registerFlush(fn: (() => Promise<boolean>) | null): void;
  registerEditor(h: RichEditorPort | null): void;
  onAddComment: (() => void) | undefined;
}

/** 视图模式：富文本（实时预览）/ 源码 / 阅读；三者共用同一份 Y.Text 与同一个会话。 */
type Mode = "live" | "source" | "preview";
const MODES: Mode[] = ["live", "preview", "source"];
const VIEW: Record<Mode, EditorViewMode> = { live: "rich", source: "source", preview: "read" };
function admitNoteMode(next: Mode): Promise<void> | undefined {
  if (next === "source") return loadEditorSurface().then((surface) => surface.preloadSourceMode());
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

/** 文档区（原型 knowledge-document-area）：面包屑 + 模式切换 + 编辑工具条 → 编辑 / 阅读（含双栏）→ 状态栏。 */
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
  const vaultReadOnly = useCapability<{ readOnly: boolean }>("vault.info", {}).data?.readOnly === true;
  // 保存 / 冲突 / 草稿 / flush 全部在 DocumentSession 里（按 (vaultId, path) 引用计数，生命周期长于本组件）
  const { session, snap } = useDocumentSession(path, ed?.autosave !== false);
  const text: string | null = snap.loaded ? snap.text : null;
  const state: SaveState = snap.state === "error" ? "dirty" : snap.state;
  const committedState = snap.preeditOnly ? "saved" : state;
  const saveStatusId = useId();
  const draft = snap.draft;
  const flushError = snap.flushError;
  const encodingUnsupported = flushError === unsupportedEncoding;
  const readOnly = vaultReadOnly || encodingUnsupported;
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

  const editor = useRef<RichEditorPort | null>(null);
  const prepareModeChange = useCallback((next: Mode) => editor.current?.prepareModeChange?.(VIEW[next]), []);
  const {
    mode,
    setMode,
    changeMode: changeEditorMode,
    requestMode: requestEditorMode,
    admission,
    cancelAdmission,
  } = useFlushedMode<Mode>("live", session, {
    admit: admitNoteMode,
    prepare: prepareModeChange,
  });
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
  const find = () => editor.current?.openFind?.();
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
  const all = useCapability<NoteRef[]>("notes.list", { filter: "all" });

  // 超大文档默认源码模式（每次载入）；非编辑器来源的文本变化（载入 / 合并 / 恢复草稿）立即交给父组件
  const loadedOnce = useRef<DocumentSession | null>(null);
  useEffect(() => {
    if (!session || !snap.loaded) return;
    if (loadedOnce.current !== session) {
      loadedOnce.current = session;
      if (snap.text.length > LARGE_DOC_CHARS) setMode((m) => (m === "live" ? "source" : m));
    }
    if (snap.text !== editedText.current) pushText(snap.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pushText 只用 ref 与稳定的 onText
  }, [session, snap.loaded, snap.text, setMode]);

  const save = useCallback((): Promise<boolean> => session?.flush() ?? Promise.resolve(true), [session]);
  const flushForComments = useCallback(
    (): Promise<boolean> => session?.flush({ untilClean: true }) ?? Promise.resolve(true),
    [session],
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
    if (readOnly || !session || next === session.currentText()) return;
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

  if (text === null)
    return encodingNotice ?? (flushError ? <Banner tone="danger">{flushError}</Banner> : <NoteLoading />);
  const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "根目录";
  const filename = path.split("/").at(-1) ?? path;
  const reading = mode === "preview";
  const undo = () => editor.current?.undo();
  const redo = () => editor.current?.redo();
  const exportMarkdown = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([session?.currentText() ?? ""], { type: "text/markdown" }));
    link.download = filename;
    const url = link.href;
    try {
      link.click();
    } finally {
      // The browser can start consuming the download after the click returns.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  };
  const undoDisabled = readOnly || !canUndo || reading;
  const redoDisabled = readOnly || !canRedo || reading;
  const secondaryActions = [
    { label: "查找文字", run: find },
    {
      label: "选择附件",
      disabled: readOnly || reading || mode === "source",
      run: () => editor.current?.pickAttachment?.(),
    },
    { label: n.undoEdit, disabled: undoDisabled, run: undo },
    { label: n.redoEdit, disabled: redoDisabled, run: redo },
    { label: n.exportMd, run: exportMarkdown },
  ];

  return (
    <section className={`notes-document-area notes-doc-container ${controlMotion.fadeIn}`} data-testid="note-document">
      {/* 单行工具栏按文档容器宽度收纳，详情面板仅覆盖编辑区。 */}
      <div className="notes-document-toolbar" data-testid="note-toolbar">
        <div className="row hu-flex-fill">
          <span className="notes-breadcrumb" title={folder}>
            {folder}
          </span>
          <ChevronRight size={12} aria-hidden />
          <span className="notes-filename" title={path}>
            {filename}
          </span>
        </div>
        <div className="row notes-toolbar-optional">
          {/* 格式化由 OK 编辑器自带的气泡菜单与 `/` 命令提供（design §3.4）；这里只保留撤销 / 重做 */}
          <IconButton icon={Search} label="查找文字" onClick={find} />
          <IconButton icon={Undo2} label={n.undoEdit} disabled={undoDisabled} onClick={undo} />
          <IconButton icon={Redo2} label={n.redoEdit} disabled={redoDisabled} onClick={redo} />
          <IconButton icon={Download} label={n.exportMd} onClick={exportMarkdown} />
        </div>
        <div className="notes-toolbar-modes">
          <Segmented<Mode>
            label="编辑模式"
            value={mode}
            onChange={changeMode}
            options={MODES.map((m) => ({ value: m, label: n.modes[m] }))}
          />
        </div>
        <div className="notes-toolbar-mode-select">
          <Select
            controlSize="compact"
            aria-label="编辑模式"
            title={n.modes[mode]}
            value={mode}
            onChange={(event) => changeMode(event.currentTarget.value as Mode)}
          >
            {MODES.map((option) => (
              <option key={option} value={option}>
                {option === "live" ? n.compactLiveMode : n.modes[option]}
              </option>
            ))}
          </Select>
        </div>
        <IconButton
          icon={MessageSquarePlus}
          label={n.addComment}
          disabled={reading || readOnly || !props.onAddComment}
          onClick={props.onAddComment}
        />
        <IconButton
          icon={Star}
          label={props.favorite ? n.unstar : n.star}
          aria-pressed={props.favorite}
          onClick={props.onToggleFavorite}
        />
        <IconButton
          icon={PanelRight}
          label={n.inspector}
          aria-expanded={props.inspectorOpen}
          aria-controls={props.inspectorOpen ? props.inspectorId : undefined}
          onClick={(event) => props.onToggleInspector(event.currentTarget)}
        />
        <IconButton
          icon={MoreHorizontal}
          label={n.noteActions}
          aria-haspopup="menu"
          onClick={(e) => (e.stopPropagation(), props.onMenu(e.currentTarget, secondaryActions))}
        />
      </div>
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
                    <Button variant="primary" data-testid="note-merge" onClick={() => void merge()}>
                      {n.merge}
                    </Button>
                    <Button data-testid="note-view-diff" onClick={() => void viewDiff()}>
                      {n.viewDiff}
                    </Button>
                    <Button data-testid="note-keep-mine" onClick={() => void keepMine()}>
                      {n.keepMine}
                    </Button>
                  </>
                ) : null}
                {state === "conflict" ? (
                  <Button onClick={() => (comparison.close(), snap.hasUnsaved ? setConfirmReload(true) : void load())}>{t.reload}</Button>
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
              <Button variant="primary" data-testid="note-draft-restore" onClick={() => (comparison.close(), session?.restoreDraft())}>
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
      {vaultReadOnly ? <Banner tone="blue">此资料库以只读方式打开，不能编辑或保存文档。</Banner> : null}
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
          <Suspense fallback={<NoteLoading />}>
            {/* 阅读视图 = 同一个编辑器 editable:false；保留既有的阅读区测试标识 */}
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
                notes={all.data ?? []}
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
          </Suspense>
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
