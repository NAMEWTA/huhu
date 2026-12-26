// RichMarkdownEditor：封装 vendor 的 TiptapEditor / SourceEditor（design §3.2 / §3.3 / §3.4）。
// 数据流：宿主传入 `value`（DocumentSession 的缓冲）→ LocalDocProvider 装载 Y.Doc（Y.Text('source') 为真源）；
// 编辑 → Y.Text 变化 → 同步 → `onChange(全文)` 交给会话；会话把外部版本（载入 / 合并 / 恢复草稿）经 `value` 带回，
// 只有与“最近交给会话的文本”不同的 `value` 才会被当作外部变化，用 replaceRawBody 写回（不进撤销栈）。
// 无编辑 = Y.Text 不变 = 不触发 onChange = 不写盘（B10）。
import {
  hasMixedMarkdownLineEndings,
  markdownFileBody,
  observeMarkdownFileHistory,
  restoreMarkdownFileEnvelope,
} from "../host/markdown-file-envelope";
import { managedKnowledgePropertyKeys, type EditorPort, type KnowledgePassage } from "@huhu/contracts";
import { readFmRegionWithError } from "@inkeep/open-knowledge-core/bridge";
import { useLingui } from "@lingui/react/macro";
import {
  Component,
  type ErrorInfo,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";
import type { Editor } from "@tiptap/core";
import type * as Y from "yjs";
import { getEditorForDoc, subscribeEditorRegistry } from "@/editor/active-editor";
import { EmojiInsertPopover } from "@/editor/components/EmojiInsertPopover";
import { captureModeSwitchAnchor, requestViewInSource } from "@/editor/mode-switch-anchor";
import { peekPendingSourceNavigation } from "@/editor/source-editor-navigation";
import { VIEW_IN_SOURCE_EVENT, type ViewInSourceDetail } from "@/editor/view-in-source-event";
import { matchesKeyboardShortcut } from "@/lib/keyboard-shortcuts";
import { isOverlayLayerOpen } from "@/lib/overlay-layers";
import { InlineFind, type FindHandle } from "./InlineFind";
import { Button } from "@huhu/ui";
import { getMarkdownSourceViewForDoc } from "@/editor/full-page-cm-views";
import { DeferredPropertyPanel, DeferredReadonlyPropertyPanel } from "@/components/DeferredPropertyPanel";
import { documentHistory } from "@/editor/document-history";
import { getSharedMarkdownManager } from "@/editor/utils/md-singleton";
import { stripFrontmatter } from "../vendor/open-knowledge/core/src/extensions/frontmatter";
import { useSourceView } from "./use-source-view";
import { TiptapEditor } from "@/editor/TiptapEditor";
import { openFilePickerAndUpload } from "@/editor/slash-command/component-items";
import { replaceRawBody } from "../vendor/open-knowledge/server-bridge/bridge-intake";
import { acquireProvider } from "../host/provider-pool";
import { registerAtReference, type ReferenceCandidate } from "./at-reference";
import { EditorAssetMenu, type EditorAssetActions } from "./EditorAssetMenu";
import { FILE_LOAD_ORIGIN } from "../host/doc-source";
import type { LocalDocProvider } from "../host/hocuspocus-provider";
import { DocumentProvider, useDocumentContext } from "../host/document-context";
import { useRememberedPassages } from "./remembered-passages";

export type EditorViewMode = "rich" | "source" | "read";
export type EditorVariant = "document" | "compact";

export interface OutlineHeading {
  level: number;
  title: string;
  line: number;
}

function outlineHeadings(source: string): OutlineHeading[] {
  const { frontmatter, body } = stripFrontmatter(source);
  const lineOffset = (frontmatter.match(/\n/g) ?? []).length;
  const headings: OutlineHeading[] = [];
  visit(getSharedMarkdownManager().parseToEditorMdast(body), "heading", (node) => {
    if (node.position)
      headings.push({ level: node.depth, title: toString(node), line: lineOffset + node.position.start.line });
  });
  return headings;
}

function ReadonlyProperties({
  provider,
  heading,
  managedKeys,
  managedHint,
}: {
  provider: LocalDocProvider;
  heading: string;
  managedKeys: readonly string[];
  managedHint: string;
}) {
  const ytext = provider.document.getText("source");
  const subscribe = useCallback(
    (onChange: () => void) => {
      ytext.observe(onChange);
      return () => ytext.unobserve(onChange);
    },
    [ytext],
  );
  const snapshot = useCallback(() => stripFrontmatter(ytext.toString()).frontmatter, [ytext]);
  const frontmatter = useSyncExternalStore(subscribe, snapshot, snapshot);
  return (
    <DeferredReadonlyPropertyPanel
      text={frontmatter}
      heading={heading}
      managedKeys={managedKeys}
      managedHint={managedHint}
    />
  );
}

/** EditorPort + 大纲跳转 / 撤销重做。批注锚点不经由这里：富文本选区不会被换算成源码偏移（S4，D05）。 */
export interface RichEditorPort extends EditorPort {
  comparisonFocusTarget?(): HTMLElement | null;
  openFind?(): void;
  pickAttachment?(): void;
  getSourceSelection(): { quote: string; prefix: string; suffix: string; start?: number; end?: number } | null;
  prepareModeChange?(next: EditorViewMode): void;
  /** 把源码偏移所在行设为光标（大纲跳转） */
  gotoLine(line: number): void;
  getOutline(source: string): OutlineHeading[];
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  /** 组合开始至最终文本交付期间为 true。 */
  isComposing(): boolean;
  onCompositionStarted(listener: () => void): () => void;
  onCompositionSettled(listener: () => void): () => void;
}

export interface RichMarkdownEditorProps {
  /** 会话内唯一名（建议 `${vaultId}:${path}`） */
  docName: string;
  value: string;
  onChange(text: string): void;
  retainSession?: () => () => void;
  mode?: EditorViewMode;
  onRevealSource?(): void;
  assetActions?: EditorAssetActions;
  variant?: EditorVariant;
  readOnly?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  /** 顶部 YAML 属性面板（OK PropertyPanel；默认：document 变体开启）。属性与正文共用同一 Y.Text，只改 frontmatter 段。 */
  properties?: boolean;
  persistedPropertySource?: string;
  rememberedPassages?: readonly KnowledgePassage[] | undefined;
  readOnlyPropertyKeys?: readonly string[];
  /** 字号（px）与正文可读宽度（px，null = 不限制）：来自笔记设置 */
  fontSize?: number;
  contentWidth?: number | null;
  /** `@` 引用候选（提供则启用 `@` 补全，插入 wikiLink 节点） */
  referenceSearch?: (query: string) => readonly ReferenceCandidate[];
  /** 稳定的搜索函数背后的候选列表变化时，原地刷新展开的补全。 */
  referencePages?: readonly { path: string }[];
  onPort?(port: RichEditorPort | null): void;
  onError?(error: Error): void;
  className?: string;
}

export class Boundary extends Component<
  { value: string; mode: EditorViewMode; onError?(e: Error): void; children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error, _info: ErrorInfo) {
    this.props.onError?.(error);
  }
  override componentDidUpdate(previous: Readonly<typeof this.props>) {
    if (this.state.error && (previous.value !== this.props.value || previous.mode !== this.props.mode))
      this.setState({ error: null });
  }
  override render() {
    return this.state.error ? (
      <div role="alert" className="ok-editor-error">
        {this.state.error.message}
        <Button onClick={() => this.setState({ error: null })}>重新打开编辑器</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}

export function RichMarkdownEditor(props: RichMarkdownEditorProps) {
  const { t, i18n } = useLingui();
  const {
    docName,
    value,
    onChange,
    mode: requestedMode = "rich",
    variant = "document",
    readOnly = false,
    placeholder,
    properties,
    onPort,
    className,
    fontSize,
    contentWidth,
    referenceSearch,
    ariaLabel,
  } = props;
  const composing = useRef(false);
  const compositionStartListeners = useRef(new Set<() => void>());
  const compositionListeners = useRef(new Set<() => void>());
  const compositionDoc = useRef<string | null>(null);
  const compositionGate = useMemo(
    () => ({
      active: (name: string) => composing.current && compositionDoc.current === name,
      subscribe(update: () => void) {
        const listeners = compositionListeners.current;
        listeners.add(update);
        return () => {
          listeners.delete(update);
        };
      },
    }),
    [],
  );
  const {
    Frame: SourceFrame,
    mode,
    waiting: sourceWaiting,
    failed: sourceFailed,
    retry: retrySource,
  } = useSourceView(requestedMode, docName, compositionGate);
  const [owned, setOwned] = useState<{ docName: string; provider: LocalDocProvider } | null>(null);
  const provider = owned?.docName === docName ? owned.provider : null;
  useRememberedPassages(docName, mode, value, props.rememberedPassages);
  const find = useRef<FindHandle>(null);
  const editorScope = useRef<HTMLDivElement>(null);
  const { onRevealSource } = props;
  const enableEmojiPicker = mode === "rich" && !readOnly;
  const documentHost = useDocumentContext();
  const documentEditor = variant === "document" && mode === "rich";
  const linkShortcut = documentEditor && !readOnly;
  const activeDocumentHost = useMemo(
    () => ({ ...documentHost, activeDocName: documentEditor ? docName : null }),
    [documentHost, documentEditor, docName],
  );
  // The vendor shortcut edits a collapsed Markdown link through its property dialog.
  // Select the current link first so the same shortcut uses the selection toolbar.
  useLayoutEffect(() => {
    if (!linkShortcut) return;
    function selectCurrentLink(event: KeyboardEvent): void {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        !matchesKeyboardShortcut(event, "add-link") ||
        isOverlayLayerOpen()
      )
        return;
      if (!(event.target instanceof Element) || !editorScope.current?.contains(event.target)) return;
      const editor = getEditorForDoc(docName);
      if (!editor?.isFocused || !editor.state.selection.empty || !editor.isActive("link")) return;
      editor.commands.extendMarkRange("link");
    }
    window.addEventListener("keydown", selectCurrentLink, true);
    return () => window.removeEventListener("keydown", selectCurrentLink, true);
  }, [docName, linkShortcut]);
  const showProperties = (properties ?? variant === "document") && mode !== "source";
  const propertyKeys = useMemo(() => {
    if (props.readOnlyPropertyKeys) return props.readOnlyPropertyKeys;
    if (props.persistedPropertySource === undefined) return [];
    return managedKnowledgePropertyKeys(readFmRegionWithError(props.persistedPropertySource).map);
  }, [props.readOnlyPropertyKeys, props.persistedPropertySource]);
  const isChinese = i18n.locale.startsWith("zh");
  const propertyHeading = isChinese ? "笔记属性" : "Note properties";
  const managedHint = isChinese ? "由记忆服务维护" : "Managed by the memory service";
  const propertiesReadOnly = readOnly || mode === "read";
  useEffect(() => {
    if (!onRevealSource || !enableEmojiPicker) return;
    const revealSource = (event: Event) => {
      const { detail } = event as CustomEvent<ViewInSourceDetail>;
      if (detail?.docName === docName) onRevealSource();
    };
    const requestSource = (event: KeyboardEvent) => {
      if (!matchesKeyboardShortcut(event, "view-source-at-cursor") || isOverlayLayerOpen()) return;
      if (!(event.target instanceof Element) || !editorScope.current?.contains(event.target)) return;
      const editor = getEditorForDoc(docName);
      if (!editor?.isFocused || !provider) return;
      event.preventDefault();
      requestViewInSource({ editor, docName, ytext: provider.document.getText("source") });
    };
    window.addEventListener(VIEW_IN_SOURCE_EVENT, revealSource);
    window.addEventListener("keydown", requestSource, true);
    return () => {
      window.removeEventListener(VIEW_IN_SOURCE_EVENT, revealSource);
      window.removeEventListener("keydown", requestSource, true);
    };
  }, [docName, enableEmojiPicker, onRevealSource, provider]);
  // 滚动容器 / 内容挂载点：命令式创建（不归 React 管），由 TiptapEditor 的 chrome 搬进自己的 slot
  const [portal] = useState(() => {
    const el = document.createElement("div");
    el.style.display = "contents"; // OK 的栅格布局要求 portal 容器与 slot 两层都是 display:contents（globals.css .tiptap-editor-portal-content 注释）
    return el;
  });
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const retainSession = useRef(props.retainSession);
  retainSession.current = props.retainSession;
  const lastEmitted = useRef(markdownFileBody(value));
  const lastDeliveredFile = useRef<string | undefined>(undefined);
  const mixedEnvelope = useRef<string | null>(null);
  // 会话即时接收事务。组合结束通知只控制后台读盘和保存时机。

  const ytextRef = useRef<Y.Text | null>(null);
  const providerRef = useRef<LocalDocProvider | null>(null);
  // 源码优先打开的大文档：富文本表示（解析 + Y.XmlFragment）延后到第一次需要时才构建（P-S3：F09）
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const entryMode = useRef(requestedMode);
  entryMode.current = requestedMode;
  const [richReady, setRichReady] = useState(false);

  const deliver = useCallback(() => {
    const yt = ytextRef.current;
    if (!yt) return;
    const text = yt.toString();
    if (text === lastEmitted.current) return;
    lastEmitted.current = text;
    const mapped = mixedEnvelope.current;
    const fileText =
      mapped !== null && markdownFileBody(mapped) === text
        ? mapped
        : restoreMarkdownFileEnvelope(valueRef.current, text, modeRef.current !== "source");
    lastDeliveredFile.current = fileText;
    onChangeRef.current(fileText);
  }, []);
  const emitNow = useCallback(() => {
    providerRef.current?.settleNow();
    deliver();
  }, [deliver]);

  useEffect(() => {
    const inEditor = (e: Event) =>
      e.target instanceof Element &&
      e.target.closest(".ProseMirror, .cm-content") !== null &&
      editorScope.current?.contains(e.target);
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const start = (e: Event) => {
      if (!inEditor(e)) return;
      clearTimeout(settleTimer);
      // 先交付开始组合前已提交但仍在桥内的事务，不能将普通编辑算成输入法候选。
      if (!composing.current) emitNow();
      composing.current = true;
      compositionDoc.current = providerRef.current?.configuration.name ?? null;
      for (const listener of compositionStartListeners.current) listener();
    };
    const end = (e: Event) => {
      if (!inEditor(e)) return;
      clearTimeout(settleTimer);
      // 让编辑器先处理 compositionend 及随后的 DOM 变更，再恢复后台读写。
      settleTimer = setTimeout(() => {
        emitNow();
        composing.current = false;
        compositionDoc.current = null;
        for (const listener of compositionListeners.current) listener();
      }, 0);
    };
    document.addEventListener("compositionstart", start, true);
    document.addEventListener("compositionend", end, true);
    return () => {
      clearTimeout(settleTimer);
      document.removeEventListener("compositionstart", start, true);
      document.removeEventListener("compositionend", end, true);
    };
  }, [emitNow]);

  // 创建 / 销毁 provider（每个 docName 一个；park 的编辑器 DOM 由 vendor 的 editor-cache 管）
  useEffect(() => {
    const pooled = acquireProvider(docName, () => markdownFileBody(valueRef.current), {
      lazyRich: entryMode.current === "source",
      park: variant === "document",
      retainSession: retainSession.current,
    });
    const p = pooled.provider;
    providerRef.current = p;
    let disposeObserve: (() => void) | null = null;
    const onSynced = () => {
      if (disposeObserve) return;
      const yt = p.document.getText("source");
      ytextRef.current = yt;
      // 复用 park 住的 provider 时，Y.Doc 里可能是旧文本：以 Y.Doc 为准，随后由 value 副作用决定是否 replaceRawBody
      lastEmitted.current = yt.toString();
      const currentFile = valueRef.current;
      mixedEnvelope.current =
        hasMixedMarkdownLineEndings(currentFile) && markdownFileBody(currentFile) === lastEmitted.current
          ? currentFile
          : null;
      lastDeliveredFile.current = undefined;
      const stopFileHistory = observeMarkdownFileHistory(yt, mixedEnvelope, () => documentHistory(p.document));
      const observer = (_event: Y.YTextEvent, tr: Y.Transaction) => {
        if (tr.origin === FILE_LOAD_ORIGIN) return;
        deliver();
      };
      yt.observe(observer);
      disposeObserve = () => {
        stopFileHistory();
        yt.unobserve(observer);
      };
      setOwned({ docName, provider: p });
    };
    const cancelSync = pooled.whenSynced(onSynced);
    return () => {
      // 卸载前结算仍在桥内的编辑（防止“输入后立刻关闭丢最后字符”）
      emitNow();
      cancelSync();
      providerRef.current = null;
      disposeObserve?.();
      ytextRef.current = null;
      setOwned(null);
      setRichReady(false);
      pooled.release();
    };
  }, [docName, deliver, emitNow, variant]);

  // 需要富文本（非源码模式，或已构建过）时确保富文本表示就绪后再挂 Tiptap
  useEffect(() => {
    if (!provider) return;
    if (provider.richReady) {
      setRichReady(true);
      return;
    }
    if (requestedMode === "source") return;
    let live = true;
    void provider.ensureRich().then(() => live && setRichReady(true));
    return () => {
      live = false;
    };
  }, [provider, requestedMode]);

  // 切到源码前先结算被推迟的桥，使 CodeMirror 看到最新的 Y.Text
  useEffect(() => {
    if (mode === "source") providerRef.current?.settleNow();
  }, [mode]);

  // layout 阶段先于宿主 passive 清理执行：保证 flush 先于会话释放
  useLayoutEffect(() => () => emitNow(), [emitNow]);

  // 外部变化：value 与最近交给会话的文本不同 → replaceRawBody 写回（FILE_LOAD_ORIGIN：不进撤销栈、不触发 onChange）
  useEffect(() => {
    const yt = ytextRef.current;
    if (!provider || !yt) return;
    const body = markdownFileBody(value);
    if (value === lastDeliveredFile.current) return;
    mixedEnvelope.current = hasMixedMarkdownLineEndings(value) ? value : null;
    if (body === yt.toString()) return;
    lastDeliveredFile.current = undefined;
    provider.document.transact(() => {
      replaceRawBody(provider.document, body);
    }, FILE_LOAD_ORIGIN);
    lastEmitted.current = body;
  }, [value, provider]);

  // `@` 引用补全：编辑器出现（含 park 后重新出现）时注册，消失时注销
  const searchRef = useRef(referenceSearch);
  const atReference = useRef<ReturnType<typeof registerAtReference> | null>(null);
  useLayoutEffect(() => {
    searchRef.current = referenceSearch;
    atReference.current?.refresh();
  }, [referenceSearch, props.referencePages]);
  const wantsReference = referenceSearch !== undefined;
  useEffect(() => {
    if (!wantsReference) return;
    let bound: Editor | null = null;
    const sync = () => {
      const ed = getEditorForDoc(docName);
      if (ed === bound) return;
      atReference.current?.destroy();
      bound = ed && !ed.isDestroyed ? ed : null;
      atReference.current = bound ? registerAtReference(bound, (q) => searchRef.current?.(q) ?? []) : null;
    };
    sync();
    const unsub = subscribeEditorRegistry(sync);
    return () => {
      unsub();
      atReference.current?.destroy();
      atReference.current = null;
    };
  }, [docName, wantsReference, provider]);

  // selectionchange 异步分发。先用 ProseMirror 自己的 DOMObserver 读到
  // 最新浏览器选区，避免输入和命令在下一次同步前改写旧选区。
  useEffect(() => {
    type DOMSelectionRange = Pick<Selection, "anchorNode" | "anchorOffset" | "focusNode" | "focusOffset">;
    type SelectionObserver = { currentSelection: { eq(selection: DOMSelectionRange): boolean }; flush(): void };
    let bound: Editor | null = null;
    let detach: (() => void) | undefined;
    const sync = () => {
      const editor = getEditorForDoc(docName);
      const next = editor && !editor.isDestroyed ? editor : null;
      if (next === bound) return;
      detach?.();
      bound = next;
      detach = undefined;
      if (!next) return;

      const view = next.view;
      // Use the same snapshot and shadow-root handling as DOMObserver. Ordinary
      // keys with an already synchronized selection avoid a second flush.
      const selectionView = view as unknown as {
        domObserver?: SelectionObserver;
        domSelectionRange(): DOMSelectionRange;
      };
      const flushSelection = (event: Event) => {
        if (view.composing || (event as KeyboardEvent | InputEvent).isComposing) return;
        const observer = selectionView.domObserver;
        if (observer && !observer.currentSelection.eq(selectionView.domSelectionRange())) observer.flush();
      };
      view.dom.addEventListener("keydown", flushSelection, true);
      view.dom.addEventListener("beforeinput", flushSelection, true);
      detach = () => {
        view.dom.removeEventListener("keydown", flushSelection, true);
        view.dom.removeEventListener("beforeinput", flushSelection, true);
      };
    };
    sync();
    const unsub = subscribeEditorRegistry(sync);
    return () => {
      unsub();
      detach?.();
    };
  }, [docName, provider]);

  // 只读 / 阅读模式
  useEffect(() => {
    const apply = () => {
      const ed = getEditorForDoc(docName);
      if (ed && !ed.isDestroyed) {
        const editable = !(readOnly || mode === "read");
        if (ed.isEditable !== editable) ed.setEditable(editable, false);
        if (ariaLabel) {
          ed.view.dom.setAttribute("role", "textbox");
          ed.view.dom.setAttribute("aria-multiline", "true");
          ed.view.dom.setAttribute("aria-label", ariaLabel);
        }
      }
    };
    apply();
    return subscribeEditorRegistry(apply);
  }, [docName, readOnly, mode, provider, ariaLabel]);

  const portAvailable = mode !== "source" || SourceFrame !== undefined;
  // EditorPort
  useEffect(() => {
    if (!onPort) return;
    if (!provider || !portAvailable) {
      onPort(null);
      return;
    }
    const tip = (): Editor | null => {
      const ed = getEditorForDoc(docName);
      return ed && !ed.isDestroyed ? ed : null;
    };
    const cm = () => getMarkdownSourceViewForDoc(docName);
    const text = () => provider.document.getText("source").toString();
    const isRead = () => readOnly || mode === "read";
    const port: RichEditorPort = {
      prepareModeChange(next) {
        if (next === "source") {
          const nav = peekPendingSourceNavigation(docName);
          if (nav?.kind === "selection-offset" && nav.intent === "jump") return;
        }
        captureModeSwitchAnchor({
          from: mode === "source" ? "source" : "wysiwyg",
          to: next === "source" ? "source" : "wysiwyg",
          docName,
          ytext: provider.document.getText("source"),
        });
      },
      get readOnly() {
        return isRead();
      },
      comparisonFocusTarget() {
        return mode === "read"
          ? editorScope.current
          : mode === "source"
            ? (cm()?.contentDOM ?? null)
            : (tip()?.view.dom ?? null);
      },
      focus() {
        if (mode === "source") cm()?.focus();
        else tip()?.commands.focus();
      },
      openFind: () => find.current?.open(),
      pickAttachment() {
        const editor = tip();
        if (editor && !isRead() && mode !== "source") openFilePickerAndUpload({ editor });
      },
      getSelection() {
        if (mode === "source") {
          const v = cm();
          if (!v) return null;
          const r = v.state.selection.main;
          return { text: v.state.sliceDoc(r.from, r.to), from: r.from, to: r.to };
        }
        const ed = tip();
        if (!ed) return null;
        const { from, to } = ed.state.selection;
        return { text: ed.state.doc.textBetween(from, to, "\n"), from, to };
      },
      getSourceSelection() {
        if (mode === "source") {
          const view = cm();
          if (!view) return null;
          const { from, to } = view.state.selection.main;
          if (from === to) return null;
          return {
            quote: view.state.sliceDoc(from, to),
            prefix: view.state.sliceDoc(Math.max(0, from - 96), from),
            suffix: view.state.sliceDoc(to, Math.min(view.state.doc.length, to + 96)),
            start: from,
            end: to,
          };
        }
        const editor = tip();
        if (!editor) return null;
        const { from, to, empty } = editor.state.selection;
        if (empty) return null;
        const doc = editor.state.doc;
        return {
          quote: doc.textBetween(from, to, "\n"),
          prefix: doc.textBetween(Math.max(0, from - 96), from, "\n").slice(-96),
          suffix: doc.textBetween(to, Math.min(doc.content.size, to + 96), "\n").slice(0, 96),
        };
      },
      getOutline: outlineHeadings,
      gotoLine(line) {
        const v = cm();
        if (mode === "source" && v) {
          const l = v.state.doc.line(Math.max(1, Math.min(line, v.state.doc.lines)));
          v.dispatch({ selection: { anchor: l.from }, scrollIntoView: true });
          v.focus();
          return;
        }
        const ed = tip();
        if (!ed) return;
        provider.settleNow();
        const ordinal = outlineHeadings(text()).findIndex((heading) => heading.line === line);
        if (ordinal < 0) return;
        let index = 0;
        let target: number | null = null;
        ed.state.doc.descendants((node, pos) => {
          if (node.type.name === "heading" && index++ === ordinal) target = pos;
        });
        if (target !== null)
          ed.chain()
            .focus()
            .setTextSelection(target + 1)
            .scrollIntoView()
            .run();
      },
      execute(command, args) {
        const ed = tip();
        if (!ed || isRead()) return false;
        const fn = (ed.commands as unknown as Record<string, ((a?: unknown) => boolean) | undefined>)[command];
        return fn ? fn(args) : false;
      },
      canExecute(command) {
        const ed = tip();
        if (!ed || isRead()) return false;
        const fn = (ed.can() as unknown as Record<string, ((a?: unknown) => boolean) | undefined>)[command];
        return fn ? fn() : false;
      },
      reveal(target) {
        if (target.line !== undefined) port.gotoLine(target.line);
        else if (target.heading) {
          const ed = tip();
          let pos: number | null = null;
          ed?.state.doc.descendants((node, p) => {
            if (pos === null && node.type.name === "heading" && node.textContent.trim() === target.heading) pos = p;
          });
          const t = pos as number | null;
          if (ed && t !== null)
            ed.chain()
              .focus()
              .setTextSelection(t + 1)
              .scrollIntoView()
              .run();
        }
      },
      getDraft: text,
      async flush() {
        emitNow();
      },
      undo() {
        if (isRead()) return;
        if (mode === "source") {
          cm()?.focus();
          documentHistory(provider.document).undo();
          return;
        }
        tip()?.commands.undo();
      },
      redo() {
        if (isRead()) return;
        if (mode === "source") {
          cm()?.focus();
          documentHistory(provider.document).redo();
          return;
        }
        tip()?.commands.redo();
      },
      canUndo: () => !isRead() && documentHistory(provider.document).canUndo(),
      canRedo: () => !isRead() && documentHistory(provider.document).canRedo(),
      isComposing: () => composing.current,
      onCompositionStarted(listener) {
        compositionStartListeners.current.add(listener);
        return () => compositionStartListeners.current.delete(listener);
      },
      onCompositionSettled(listener) {
        compositionListeners.current.add(listener);
        return () => compositionListeners.current.delete(listener);
      },
    };
    onPort(port);
    return () => onPort(null);
  }, [provider, docName, mode, readOnly, onPort, emitNow, portAvailable]);

  const showSource = mode === "source";
  return (
    <div
      className={`editor-ok-surface editor-ok-${variant}${className ? ` ${className}` : ""}`}
      data-ok-editor
      data-editor-link-shortcut={linkShortcut ? "" : undefined}
      ref={editorScope}
      data-mode={mode}
      tabIndex={mode === "read" ? -1 : undefined}
      style={{
        height: "100%",
        minHeight: 0,
        position: "relative",
        ...(variant === "document" ? { display: "flex", flexDirection: "column" } : {}),
        ...(fontSize ? { ["--editor-ok-font-size" as string]: `${fontSize}px` } : {}),
        ...(contentWidth === undefined
          ? {}
          : { ["--editor-ok-measure" as string]: contentWidth === null ? "100%" : `${contentWidth}px` }),
      }}
    >
      <Boundary key={docName} value={value} mode={mode} {...(props.onError ? { onError: props.onError } : {})}>
        <Suspense fallback={null}>
          {sourceWaiting ? (
            <div role={sourceFailed ? "alert" : "status"}>
              {sourceFailed
                ? isChinese
                  ? "源码编辑器未能加载。"
                  : "The source editor could not load."
                : isChinese
                  ? "正在打开源码编辑器…"
                  : "Opening the source editor…"}
              {sourceFailed ? <Button onClick={retrySource}>{isChinese ? "重试" : "Retry"}</Button> : null}
            </div>
          ) : null}
          {variant === "document" && props.assetActions && mode !== "source" ? (
            <EditorAssetMenu key={docName} scope={editorScope} docName={docName} actions={props.assetActions} />
          ) : null}
          {provider && variant === "document" ? (
            <InlineFind
              key={`find:${docName}`}
              ref={find}
              scope={editorScope}
              docName={docName}
              source={showSource}
              readOnly={propertiesReadOnly}
              chinese={isChinese}
              separateUndo={() => documentHistory(provider.document).stopCapturing()}
            />
          ) : null}
          {provider ? (
            <div
              style={
                variant === "document" ? { flex: "1 1 0", minHeight: 0, position: "relative" } : { display: "contents" }
              }
            >
              <div
                className="editor-ok-scroll"
                hidden={showSource}
                data-testid={showSource ? undefined : "editor-scroll-container"}
              >
                {showProperties ? (
                  <div className="editor-ok-properties" data-testid="editor-properties">
                    {propertiesReadOnly ? (
                      <ReadonlyProperties
                        provider={provider}
                        heading={propertyHeading}
                        managedKeys={propertyKeys}
                        managedHint={managedHint}
                      />
                    ) : (
                      <DeferredPropertyPanel
                        provider={provider as never}
                        heading={propertyHeading}
                        readOnlyKeys={propertyKeys}
                        readOnlyHint={managedHint}
                        addLabel={isChinese ? "添加笔记属性" : "Add note property"}
                      />
                    )}
                  </div>
                ) : null}
                {richReady ? (
                  <DocumentProvider host={activeDocumentHost}>
                    <TiptapEditor
                      key={`t-${docName}`}
                      provider={provider as never}
                      isSourceMode={showSource}
                      compact={variant === "compact"}
                      portalTarget={portal}
                      {...(placeholder ? { placeholder } : {})}
                    />
                  </DocumentProvider>
                ) : mode !== "source" ? (
                  <div
                    role="status"
                    aria-label={isChinese ? "正在打开文档" : t`Loading document`}
                    className="editor-ok-loading"
                  />
                ) : null}
              </div>
              {richReady && enableEmojiPicker ? <EmojiInsertPopover scope={editorScope} /> : null}
              {showSource && SourceFrame ? (
                <div data-testid="editor-scroll-container" style={{ height: "100%", overflow: "auto" }}>
                  <SourceFrame
                    readOnly={readOnly}
                    key={`s-${docName}`}
                    docName={docName}
                    ytext={provider.document.getText("source")}
                    provider={provider as never}
                    isSourceModeActive
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </Suspense>
      </Boundary>
    </div>
  );
}
