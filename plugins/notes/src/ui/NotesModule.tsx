import { ContentButton } from "@huhu/ui/controls";
import { useWebSelection } from "@huhu/workbench/web-location";
import { useDiscoveredCapabilities, useHasCapability, SystemDeleteDialog } from "@huhu/workbench";
import {
  useCrossfadePaneActive,
  useTextCopy,
  ActionMenu,
  Button,
  Dialog,
  EmptyState,
  IconButton,
  SlideDrawer,
  useNarrowNavigation,
  stripTabId,
  useWorkbenchFeedback,
  CrossfadeSwitch,
  useRetainedValue,
} from "@huhu/ui";
import {
  ARCHIVE_ROOT,
  archiveSegments,
  isKnowledgeWikiPath,
  type EventPayload,
  type KnowledgeRef,
  type Settings,
  type VaultIndexSnapshot,
} from "@huhu/contracts";
import type { EditorAssetOpenOrigin, RichEditorPort } from "@huhu/editor/rich";
import {
  host,
  onOpenRequest,
  takeAutomationSource,
  takeOpenRequest,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  type ModuleProps,
} from "@huhu/workbench";
import { BookOpen, Brain, FileText, Folder, PanelLeft, PanelRight, Plus, X } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { n, t } from "./i18n.js";
import { a } from "./archives/i18n.js";
import { NoteContextMenu, type NoteContextMenuProps } from "./NoteContextMenu.js";
import { MoveDialog, NameDialog, NewNoteDialog } from "./NoteDialogs.js";
import { activeTab, tabFilePath, tabKey } from "./tabs/docTabs.js";
import {
  archiveRecordTab,
  archiveSelectionOf,
  archiveTypeTab,
  archivesHomeTab,
  fileTab,
  loadTabs,
  restoreShellState,
  saveTabs,
  shellReducer,
} from "./tabs/shellState.js";
import { TabStrip } from "./tabs/TabStrip.js";
import { documentSessions } from "./documents/useDocumentSession.js";
import type { DocumentSession } from "./documents/DocumentSession.js";
import { useKnowledgeLocale } from "./useKnowledgeLocale.js";
import { NoteDocument, preloadEditorSurface } from "./NoteDocument.js";
import { NoteExplorer, type FileTreeCommand, type NoteRef, type Section } from "./NoteExplorer.js";
import { docNameOf } from "./comments/commentAdapter.js";
import type { InspectorTab } from "./NoteInspector.js";
import { inspectorViewAssets, memoryViewAssets, wikiViewAssets } from "./knowledge-view-assets.js";
import { useNotesFeatureIntent } from "./useNotesFeatureIntent.js";
import { ArchivesHome } from "./archives/ArchivesViews.js";
import { ArchiveBrowser } from "./archives/ArchiveBrowser.js";
import { ArchiveRecordView } from "./archives/ArchiveRecordView.js";
import { ArchivesSidebar } from "./archives/ArchivesSidebar.js";
import { archiveFolderRoute, archiveNoteRoute, archiveOfFile, folderName } from "./archives/route.js";
import { validateName } from "../shared/templates.js";
import { hasProtectedSegment } from "../shared/attachments.js";
import { unsupportedEncoding } from "../shared/text-encoding.js";
import { dailyNoteDate, dailyNotePath } from "../shared/daily.js";
import { noteTemplateInput, todayInZone } from "@huhu/contracts";
import type { RememberDraft } from "./KnowledgeMemory.js";
import { usePendingMemories } from "./pending-memories.js";
import { KnowledgeRestoreNotice } from "./KnowledgeRestoreNotice.js";
import { KnowledgeTabs } from "./KnowledgeControls.js";
import type { WikiPages } from "../shared/wiki.js";
import { VaultTextIndex } from "./VaultTextIndex.js";
import { KnowledgeJobs } from "./KnowledgeJobs.js";
import {
  DocumentImageIntents,
  type DocumentImageIntent,
  type DocumentImageSource,
} from "./viewers/document-image-intents.js";

const FileViewer = lazy(() => import("./viewers/FileViewer.js").then(({ FileViewer }) => ({ default: FileViewer })));
const DocumentImageViewer = lazy(() =>
  import("./viewers/ImageAndUnknown.js").then(({ ImageView }) => ({ default: ImageView })),
);
const AgentsTextViewer = lazy(() =>
  import("./viewers/AgentsTextViewer.js").then((m) => ({ default: m.AgentsTextViewer })),
);
const UnindexedFileViewer = lazy(() =>
  import("./viewers/FileViewer.js").then(({ UnindexedFileViewer }) => ({ default: UnindexedFileViewer })),
);

export type DialogState =
  | { kind: "new"; folder: string; quick?: boolean }
  | { kind: "folder"; parent: string }
  | { kind: "rename"; note: NoteRef }
  | { kind: "move"; note: NoteRef }
  | { kind: "delete"; paths: string[] }
  | { kind: "version"; note: NoteRef }
  | { kind: "daily"; date: string }
  | null;

/** 知识库（原型 NotesView）：左侧文件资源管理器 + 文档区 + 右侧详情抽屉。 */
type NotesModuleProps = ModuleProps & { onCreateReady?(open: () => void): () => void };

export function useDailyClock(daily: boolean) {
  const paneActive = useCrossfadePaneActive();
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (!paneActive || !daily) return;
    setClock(new Date());
    const timer = window.setInterval(() => setClock(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, [daily, paneActive]);
  return clock;
}

export function NotesModule({ active = true, onNavigate, onCreateReady }: NotesModuleProps) {
  const paneActive = useCrossfadePaneActive();
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback("reminders");
  const [section, setSection] = useState<Section>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [archiveQuery, setArchiveQuery] = useState("");
  const [textQuery, setTextQuery] = useState("");
  const canSearch = useHasCapability("vault.search");
  const vaultId = engine.vaultId;
  /** 标签 + 侧栏上下文的组合状态（同一个纯 reducer，没有互相触发的 effect，E02）。 */
  const [shell, dispatch] = useReducer(shellReducer, vaultId, (v) => restoreShellState(v, loadTabs(v)));
  const vaultRef = useRef(vaultId);
  vaultRef.current = vaultId;
  const viewerSequence = useRef(0);
  const [viewerOpenIntent, setViewerOpenIntent] = useState<{
    vaultId: string;
    path: string;
    serial: number;
    origin: HTMLElement | null;
    presentation?: "detail" | "catalog";
    consume(): boolean;
  } | null>(null);
  const [documentImage, setDocumentImage] = useState<{
    intent: DocumentImageIntent;
    path: string;
    size: number;
    mtimeMs: number;
    ext: string;
    origin: HTMLElement | null;
    restoreFocus?: (() => boolean) | undefined;
    isCurrent(): boolean;
    canRead(): boolean;
  } | null>(null);
  const [documentImageIntents] = useState(() => new DocumentImageIntents());
  const tab = activeTab(shell.tabs);
  /** 当前标签对应的真实文件：文件标签 = 其路径；档案记录标签 = 该档案的 index.md（同一文件同一会话，E04）。 */
  const selected = tab ? tabFilePath(tab) : null;
  const narrow = useNarrowNavigation();
  const [browse, setBrowse] = useState(false);
  const browseTrigger = useRef<HTMLButtonElement>(null);

  const activeTabRef = useRef(tab);
  activeTabRef.current = tab;
  const archiveTab = tab && tab.kind !== "file" ? tab : null;
  const [directories, setDirectories] = useState<ReadonlyMap<string, { path: string; expanded: readonly string[] }>>(
    new Map(),
  );
  const recordRoot =
    archiveTab?.kind === "archive-record" ? `${ARCHIVE_ROOT}/${archiveTab.type}/${archiveTab.name}/` : "";
  const browseState = directories.get(recordRoot);
  const directory = browseState?.path ?? "";
  const rememberDirectory = (record: string, path: string, expanded?: readonly string[]) => {
    setDirectories((previous) =>
      new Map(previous).set(record, { path, expanded: expanded ?? previous.get(record)?.expanded ?? [] }),
    );
  };
  const [requestedDialog, setRequestedDialog] = useState<DialogState>(null);
  const dialog = useRetainedValue(requestedDialog);
  const [dialogVersion, setDialogVersion] = useState(0);
  const setDialog = (next: DialogState) => {
    if (next) {
      setDialogVersion((version) => version + 1);
      setError(null);
    }
    setRequestedDialog(next);
  };
  const [menu, setMenu] = useState<NoteContextMenuProps["menu"]>(null);
  const [treeRequest, setTreeRequest] = useState<{ tab: typeof tab; command: FileTreeCommand }>();
  // 切走后丢弃临时目标。标签对象会复用，不能在切回来时重新执行旧请求。
  if (treeRequest && treeRequest.tab !== tab) setTreeRequest(undefined);
  const documentTabId = useId();
  const notesRoot = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [knowledgeView, commitKnowledgeView] = useState<"files" | "wiki" | "memory">("files");
  const featureScope = JSON.stringify([vaultId, engine.connectionGeneration, active, paneActive]);
  const routeIntent = useNotesFeatureIntent(featureScope, setError);
  const documentFeatureScope = JSON.stringify([featureScope, selected, knowledgeView]);
  const inspectorIntent = useNotesFeatureIntent(featureScope, setError);
  const rememberIntent = useNotesFeatureIntent(documentFeatureScope, setError);
  const setKnowledgeView = useCallback(
    (view: typeof knowledgeView) => {
      // A user requesting the file view while a cold wiki/memory view loads wins.
      inspectorIntent.cancel();
      routeIntent.run(view === "files" ? null : view === "wiki" ? wikiViewAssets : memoryViewAssets, () =>
        commitKnowledgeView(view),
      );
    },
    [inspectorIntent, routeIntent],
  );
  const [viewsOpen, setViewsOpen] = useState(false);
  const [viewsAnchor, setViewsAnchor] = useState<HTMLButtonElement | null>(null);
  const [visitedViews, setVisitedViews] = useState<ReadonlySet<typeof knowledgeView>>(() => new Set(["files"]));
  if (!visitedViews.has(knowledgeView)) setVisitedViews(new Set([...visitedViews, knowledgeView]));
  const [wikiPage, setWikiPage] = useState<string | null>(null);
  const [wikiProject, setWikiProject] = useState("");
  const configureGranted = useHasCapability("knowledge.sources.configure");
  const writable = engine.endpoint.host.kind === "desktop" && configureGranted;
  const reviewGranted = useHasCapability("memory.review");
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info", {});
  const canReview = writable && reviewGranted && !vault.error && vault.data?.readOnly === false;
  const pendingMemories = usePendingMemories(canReview && knowledgeView === "memory");
  const wikiBadges = useCapability<WikiPages>(
    "wiki.pages",
    wikiProject.trim() ? { scope: { projectId: wikiProject.trim() } } : {},
  );
  const wikiNeedsAttention = wikiBadges.error
    ? 0
    : (wikiBadges.data?.pages.filter(
        (page) =>
          ["entity", "topic", "relation", "metric", "open-question"].includes(page.category) &&
          (page.freshness.state !== "current" || page.gapCount > 0 || page.conflictCount > 0),
      ).length ?? 0);
  const [rememberDraft, commitRememberDraft] = useState<RememberDraft | null>(null);
  const setRememberDraft = (draft: RememberDraft | null) => {
    rememberIntent.run(draft ? memoryViewAssets : null, () => commitRememberDraft(draft));
  };
  const [rememberPending, setRememberPending] = useState(false);
  const [historyGeneration, invalidateHistory] = useReducer((n: number) => n + 1, 0);
  const [rememberError, setRememberError] = useState("");
  const [memoryPanelVersion, resetMemoryPanel] = useReducer((value: number) => value + 1, 0);
  const [sourceLocation, setSourceLocation] = useState<{ path: string; quote: string }>();
  const completeSourceLocation = useCallback(() => setSourceLocation(undefined), []);
  const [memoryRef, setMemoryRef] = useState<KnowledgeRef>();
  const [searchRequest, setSearchRequest] = useState<{ vaultId: string; query: string; sequence: number }>();
  useEffect(() => {
    if (!active) return;
    const source = takeAutomationSource(engine, "notes");
    if (source) setKnowledgeView(source.source.object.kind === "wiki" ? "wiki" : "memory");
  }, [active, engine]);
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged") {
      invalidateHistory();
      setSearchRequest(undefined);
      setMemoryRef(undefined);
      documentSessions.revalidateBrowserAccess(vaultId);
      void qc.resetQueries({
        predicate: ({ queryKey: [id, name] }) =>
          id === vaultId &&
          typeof name === "string" &&
          ([
            "history.timeline",
            "git.history",
            "knowledge.search",
            "knowledge.read",
            "knowledge.context.get",
            "knowledge.describe",
            "knowledge.sources.list",
            "knowledge.sessions.search",
            "memory.timeline",
          ].includes(name) ||
            name.startsWith("wiki.") ||
            name.startsWith("memory.skills.")),
      });
    }
    if (
      event.type === "vault.fileChanged" ||
      event.type === "vault.dirChanged" ||
      (event.type === "entity.changed" && (event.payload as EventPayload<"entity.changed">).kind === "wiki-build")
    ) {
      void qc.invalidateQueries({ queryKey: [vaultId, "wiki.pages"] });
    }
    if (event.type !== "vault.fileChanged") return;
    const { path, change, from, writeId } = event.payload as EventPayload<"vault.fileChanged">;
    if (/(?:^|\/)mem-[0-9a-f]{32}\.md$/.test(path))
      void qc.invalidateQueries({ queryKey: [vaultId, "knowledge.search"] });
    const removed = change === "deleted" ? path : change === "renamed" ? from : undefined;
    if (removed) {
      const session = documentSessions.get(vaultId, removed);
      if (session) {
        session.notifyExternalChange("deleted");
        if (selected === removed) setError(`文件已移走或删除：${removed}`);
      }
    }
    if (change !== "deleted") documentSessions.get(vaultId, path)?.notifyExternalChange(change, writeId);
  });
  const locale = useKnowledgeLocale();
  const parkedDocument = useRef<{
    session: DocumentSession;
    locale: typeof locale;
    checkpoint: Promise<boolean>;
  } | null>(null);
  useEffect(() => {
    const session = selected ? documentSessions.get(vaultId, selected) : undefined;
    const parked = parkedDocument.current;
    if (active) {
      parkedDocument.current = null;
      // 语言即时切换继续使用原编辑缓冲，普通返回则提供草稿恢复。
      if (!parked || parked.session !== session || parked.locale !== locale) return;
      const revision = parked.session.getSnapshot().dirtyRevision;
      let cancelled = false;
      void parked.checkpoint
        .then((hasDraft) => {
          if (!cancelled && hasDraft) return parked.session.reopenDraft(revision, () => !cancelled);
        })
        .catch((error: unknown) => setError(String(error)));
      return () => {
        cancelled = true;
      };
    }
    if (!session || parked?.session === session) return;
    // 设置页隐藏知识库时，编辑器仍挂载以即时应用语言变化。交付正文与草稿独立于卸载。
    const checkpoint = session.flushForExit().then(
      () => session.getSnapshot().hasUnsaved,
      (error: unknown) => {
        setError(String(error));
        return false;
      },
    );
    parkedDocument.current = { session, locale, checkpoint };
  }, [active, locale, selected, vaultId]);
  const [inspector, commitInspector] = useState(false);
  const [visitedInspector, setVisitedInspector] = useState(false);
  const setInspector = (open: boolean, onReady?: () => void) => {
    inspectorIntent.run(open ? inspectorViewAssets : null, () => {
      if (open) setVisitedInspector(true);
      commitInspector(open);
      onReady?.();
    });
  };
  const inspectorId = useId();
  const inspectorTrigger = useRef<HTMLElement | null>(null);
  const closeInspector = () => {
    setInspector(false);
    inspectorTrigger.current?.focus();
  };
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("outline");
  const [docText, setDocText] = useState("");
  const settings = useCapability<Settings>("settings.get", {});
  const calendarClock = useDailyClock(section === "daily");
  const [creatingDaily, setCreatingDaily] = useState(false);
  const dailyInFlight = useRef(false);
  const flushRef = useRef<(() => Promise<boolean>) | null>(null);
  const [editorPort, setEditorPort] = useState<RichEditorPort | null>(null);
  const newNote = useRef<{ path: string } | null>(null);
  const creatingNote = useRef(false);
  const permissions = useDiscoveredCapabilities();
  const canCreate = !permissions.error && !!permissions.data?.some((entry) => entry.name === "notes.create");
  useLayoutEffect(() => {
    const target = newNote.current;
    const root = notesRoot.current;
    if (!active || !root || !target || target.path !== selected || knowledgeView !== "files") return;
    let observer: MutationObserver | undefined;
    const focus = () => {
      const editor = root.querySelector<HTMLElement>(
        '[data-testid="markdown-editor"] :is(.ProseMirror, .cm-content)[contenteditable="true"]',
      );
      if (!editor || editor.closest("[hidden], [inert]")) return false;
      newNote.current = null;
      observer?.disconnect();
      editor.focus();
      return true;
    };
    if (focus()) return;
    observer = new MutationObserver(focus);
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["contenteditable", "hidden", "inert"],
    });
    return () => observer?.disconnect();
  }, [active, knowledgeView, selected]);
  const registerFlush = useCallback((flush: (() => Promise<boolean>) | null) => {
    flushRef.current = flush;
  }, []);
  const filter = section === "tags" ? { tag } : section;
  const list = useCapability<NoteRef[]>("notes.list", { filter });
  const every = useCapability<NoteRef[]>("notes.list", { filter: "all" });
  const dailyDates = useMemo(
    () =>
      new Set(
        (every.data ?? []).flatMap(({ path }) => {
          const date = dailyNoteDate(path);
          return date ? [date] : [];
        }),
      ),
    [every.data],
  );
  const calendarZone = settings.data?.dateTime.zone;
  const calendarToday = useMemo(() => todayInZone(calendarClock, calendarZone), [calendarClock, calendarZone]);
  const calendarDate = (selected && dailyNoteDate(selected)) || calendarToday;
  const folders = useCapability<string[]>("notes.folders", {});
  const tags = useCapability<{ tag: string; count: number }[]>("notes.tags", {});
  useEffect(() => {
    if (tag && tags.data && !tags.data.some((item) => item.tag === tag)) setTag(null);
  }, [tag, tags.data]);
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });

  async function run<T>(capability: string, input: unknown): Promise<T | null> {
    setError(null);
    try {
      const r = await engine.call<T>(capability, input, { write: true });
      await refresh();
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
  }
  const beforeMove = async (note: NoteRef): Promise<boolean> => {
    const flushed = await documentSessions.flushPaths(vaultId, [note.path]);
    if (!flushed) setError("打开的文档有未保存的修改且无法落盘，已取消操作（草稿未丢失）");
    return flushed;
  };

  /** 工具栏“添加批注”：触发 OK 的选区入口（选区 / 取消 / 上下文冻结都在编辑器里；引用文字在已保存文本上由引擎解析）。 */
  const addComment = () => {
    setInspector(true);
    setInspectorTab("comments");
    void import("@huhu/editor/rich").then((m) => m.startComment());
  };
  // 发布或从正文打开批注时，显示详情栏的批注页。
  useEffect(() => {
    let off: (() => void) | null = null;
    let live = true;
    void import("@huhu/editor/rich").then((m) => {
      if (!live) return;
      const showComments = () => {
        setInspector(true);
        setInspectorTab("comments");
      };
      const stopPosted = m.onCommentPosted(showComments);
      const stopOpened = m.onCommentThreadOpened(showComments);
      off = () => {
        stopPosted();
        stopOpened();
      };
    });
    return () => {
      live = false;
      off?.();
    };
  }, []);
  const commentsVisible = inspector && inspectorTab === "comments";
  useEffect(() => {
    if (commentsVisible) return;
    let live = true;
    void import("@huhu/editor/rich").then((m) => {
      if (live) m.dismissOpenCommentThread();
    });
    return () => {
      live = false;
    };
  }, [commentsVisible]);
  const flushForComments = (): Promise<boolean> => (flushRef.current ? flushRef.current() : Promise.resolve(true));
  const [hasSourceSelection, setHasSourceSelection] = useState(false);
  useEffect(() => {
    setHasSourceSelection(false);
  }, [editorPort, selected, knowledgeView]);
  const updateSourceSelection = () => setHasSourceSelection(!!editorPort?.getSourceSelection()?.quote.trim());
  const rememberFromEditor = async () => {
    setRememberError("");
    const selection = editorPort?.getSourceSelection();
    const text = selection?.quote.trim();
    if (!text || !selection || !selected) {
      setRememberDraft({ text: "" });
      return;
    }
    setRememberPending(true);
    try {
      if (!(await flushForComments())) {
        setRememberError("请先处理笔记的保存问题，再记住所选内容。");
        return;
      }
      const current = activeTabRef.current;
      if (vaultRef.current === vaultId && current && tabFilePath(current) === selected) {
        setRememberDraft({ text, sourcePath: selected, selection });
      }
    } catch (failure) {
      setRememberError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setRememberPending(false);
    }
  };
  const q = query.trim().toLowerCase();
  const searching = !!q && canSearch && textQuery === query && shell.sidebar.context === "files";
  const fullText = useCapability<{ hits: { path: string }[]; indexing: boolean }>(
    "vault.search",
    { query: textQuery.trim(), limit: 200 },
    { enabled: searching },
  );
  // 文件树按需列举目录，未展开子树的文件数与附件元信息来自同一索引快照。
  const indexEntries = useCapability<VaultIndexSnapshot>("vault.indexSnapshot");
  const fileRefs: NoteRef[] = useMemo(
    () =>
      (indexEntries.data?.entries ?? [])
        .filter(
          (e) =>
            e.type === "file" &&
            !/\.md$/i.test(e.path) &&
            (archiveSegments(e.path) || !e.path.split("/").some((seg) => seg.startsWith("."))),
        )
        .map((f) => ({
          path: f.path,
          id: null,
          title: f.path.split("/").at(-1) ?? f.path,
          file: { size: f.size ?? 0, mtimeMs: f.mtimeMs ?? 0 },
        })),
    [indexEntries.data],
  );
  const notes = useMemo(() => {
    const source = section === "all" && !tag ? [...(list.data ?? []), ...fileRefs] : (list.data ?? []);
    const items = source.filter(
      (item) =>
        (section !== "all" || !tag || item.tags?.includes(tag)) &&
        // Search can reach record files without exposing the vault's internal folders or template metadata.
        (!item.path
          .split("/")
          .slice(0, -1)
          .some((segment) => segment.startsWith(".")) ||
          (q && (archiveSegments(item.path)?.length ?? 0) >= 3 && !/\/index\.md$/i.test(item.path))),
    );
    if (searching) {
      if (fullText.error || !fullText.data) return [];
      const paths = new Map(items.map((item) => [item.path, item]));
      return fullText.data.hits.flatMap(({ path }) => paths.get(path) ?? []);
    }
    return q
      ? items.filter((item) =>
          [item.title, item.path, ...(item.tags ?? [])].some((part) => part.toLowerCase().includes(q)),
        )
      : items;
  }, [list.data, fileRefs, section, tag, searching, fullText.data, fullText.error, q]);
  const current = (every.data ?? []).find((x) => x.path === selected) ?? null;
  const restrictedFile =
    tab?.kind === "file" &&
    (tab.view === "viewer" || (hasProtectedSegment(tab.path) && !isKnowledgeWikiPath(tab.path)));
  const inspectorActive = active && paneActive && knowledgeView === "files" && tab?.kind === "file" && !restrictedFile;
  const outlineVisible = inspector && inspectorActive && inspectorTab === "outline";
  const headings = useMemo(
    () => (outlineVisible ? (editorPort?.getOutline(docText) ?? []) : []),
    [docText, editorPort, outlineVisible],
  );
  const selectedFile =
    tab?.kind === "file" && !restrictedFile ? (fileRefs.find((f) => f.path === tab.path) ?? null) : null;
  useLayoutEffect(() => {
    if (
      viewerOpenIntent &&
      (viewerOpenIntent.vaultId !== vaultId || viewerOpenIntent.path !== selected || restrictedFile)
    ) {
      ++viewerSequence.current;
      setViewerOpenIntent(null);
    }
  }, [viewerOpenIntent, vaultId, selected, restrictedFile]);
  const documentCanRead =
    !permissions.error &&
    !permissions.isPending &&
    !!permissions.data?.some((entry) => entry.name === "vault.readBinary") &&
    !indexEntries.error;
  const documentSourceKey = tab ? tabKey(tab) : null;
  const documentImageSource = useMemo<DocumentImageSource>(
    () => ({
      vaultId,
      generation: engine.connectionGeneration,
      key: documentSourceKey,
      path: selected,
      active: active && paneActive && knowledgeView === "files" && !restrictedFile,
      canRead: documentCanRead,
    }),
    [
      vaultId,
      engine.connectionGeneration,
      documentSourceKey,
      selected,
      active,
      paneActive,
      knowledgeView,
      restrictedFile,
      documentCanRead,
    ],
  );
  const documentImageContext = useRef({ source: documentImageSource, fileRefs });
  documentImageContext.current = { source: documentImageSource, fileRefs };
  const liveDocumentImage = documentImage && documentImage.isCurrent() ? documentImage : null;
  useLayoutEffect(() => {
    // Cleanup of the superseded state must never consume a newer, still-pending intent.
    if (documentImage && !documentImage.isCurrent()) {
      documentImageIntents.retire(documentImage.intent);
      setDocumentImage((current) => (current?.intent === documentImage.intent ? null : current));
    }
  }, [documentImage, documentImageIntents, documentImageSource, fileRefs]);
  const folderOptions = useMemo(() => {
    const dirs = [
      ...(folders.data ?? []),
      ...(every.data ?? []).flatMap((x) => (x.path.includes("/") ? [x.path.slice(0, x.path.lastIndexOf("/"))] : [])),
    ];
    return ["", ...new Set(dirs.filter((dir) => !dir.split("/").some((part) => part.startsWith("."))))].sort();
  }, [folders.data, every.data]);
  // 知识库界面出现就预载编辑器块（F09：打开第一篇笔记不再等块下载与求值）
  useEffect(() => preloadEditorSurface(), []);

  // 打开的文档标签（DocTab 联合标签）；文件已不存在（回收 / 永久删除 / 改名后）的文件标签自动消失。
  // 只在两份列表都已加载后才裁剪（否则恢复出来的标签会在加载前被清空）。
  const listsReady = every.data !== undefined && indexEntries.data !== undefined;
  const aliveKey = useMemo(
    () =>
      listsReady ? [...(every.data ?? []).map((x) => x.path), ...fileRefs.map((f) => f.path)].sort().join("\n") : null,
    [listsReady, every.data, fileRefs],
  );
  const pathsBeingMoved = useRef(new Set<string[]>());
  const notesMain = useRef<HTMLDivElement>(null);
  const [moveRevision, setMoveRevision] = useState(0);
  useLayoutEffect(() => {
    if (notesMain.current) notesMain.current.inert = pathsBeingMoved.current.size > 0;
  }, [moveRevision]);
  async function holdOpenPaths<T>(from: string, move: () => Promise<T>): Promise<T> {
    const held = shell.tabs.tabs
      .map(tabFilePath)
      .filter((path): path is string => path !== null && (path === from || path.startsWith(`${from}/`)));
    pathsBeingMoved.current.add(held);
    // Pause input before the flusher drains editor buffers, including paste and IME.
    if (notesMain.current) notesMain.current.inert = true;
    setMoveRevision((revision) => revision + 1);
    try {
      return await move();
    } finally {
      pathsBeingMoved.current.delete(held);
      // React commits the remapped tab before the layout effect restores input.
      setMoveRevision((revision) => revision + 1);
    }
  }
  useEffect(() => {
    if (aliveKey === null) return;
    const alive = new Set(aliveKey ? aliveKey.split("\n") : []);
    // 索引可能先看到旧路径消失。保留正在移动的标签，直到操作回执把它们重定位。
    for (const held of pathsBeingMoved.current) for (const path of held) alive.add(path);
    dispatch({ type: "prune", alive });
  }, [aliveKey]);
  // 标签随 Vault 记录；切 Vault 时重新读取该库的标签
  const restoredVault = useRef(vaultId);
  useEffect(() => {
    if (restoredVault.current === vaultId) return;
    restoredVault.current = vaultId;
    setSearchRequest(undefined);
    setQuery("");
    setArchiveQuery("");
    setDirectories(new Map());
    setTextQuery("");
    setTag(null);
    setSection("all");
    setDialog(null);
    setMenu(null);
    setTreeRequest(undefined);
    setKnowledgeView("files");
    setMemoryRef(undefined);
    setWikiPage(null);
    setWikiProject("");
    setSourceLocation(undefined);
    const saved = loadTabs(vaultId);
    dispatch({ type: "restore", vaultId, tabs: saved?.tabs ?? [], activeKey: saved?.activeKey ?? null });
  }, [vaultId]);
  useEffect(() => {
    if (shell.tabs.vaultId === vaultId) saveTabs(vaultId, shell.tabs);
  }, [shell.tabs, vaultId]);
  // 从已提交的标签集合判断文件生命周期。切到后台仍保留标签，同一文件的档案视图也占一个标签。
  const openDocuments = useRef<{ vaultId: string; names: Set<string> } | null>(null);
  useEffect(() => {
    if (shell.tabs.vaultId !== vaultId) return;
    const previous = openDocuments.current;
    const names = new Set<string>();
    for (const tab of shell.tabs.tabs) {
      const file = tabFilePath(tab);
      if (file && /\.(md|mdx)$/i.test(file)) names.add(docNameOf(file));
    }
    openDocuments.current = { vaultId, names };
    if (previous?.vaultId !== vaultId) return;
    const closed = [...previous.names].filter((name) => !names.has(name));
    if (closed.length === 0) return;
    void import("@huhu/editor/rich").then(({ dropProvider }) => {
      const current = openDocuments.current;
      if (vaultRef.current !== vaultId || current?.vaultId !== vaultId) return;
      for (const name of closed) if (!current.names.has(name)) dropProvider(name);
    });
  }, [shell.tabs, vaultId]);
  const pendingArchive = useRef<{ key: string } | null>(null);
  useEffect(
    () => () => {
      pendingArchive.current = null;
    },
    [],
  );
  const closeTab = (key: string) => {
    if (pendingArchive.current?.key === key) pendingArchive.current = null;
    dispatch({ type: "close", key });
  };
  const clipboard = useTextCopy(host()?.copyText);
  const runFileCommand = (command: FileTreeCommand) => {
    if (command.kind === "locate") {
      setSection("all");
      setQuery("");
      setTextQuery("");
      if (tag && !every.data?.some((note) => note.path === command.path && note.tags?.includes(tag))) setTag(null);
      dispatch({ type: "sidebar", action: { type: "choose", context: "files" } });
      if (narrow) setBrowse(true);
    }
    setTreeRequest({ tab, command });
  };
  const revealFile = (path: string) => runFileCommand({ kind: "locate", path });
  const remapSelected = (from: string, to: string) => {
    dispatch({ type: "remap", from, to });
    setDirectories((previous) => {
      if (!previous.size) return previous;
      const relocate = (path: string) =>
        path === from || path.startsWith(from + "/") ? to + path.slice(from.length) : path;
      return new Map(
        [...previous].map(
          ([root, branch]) =>
            [relocate(root), { path: relocate(branch.path), expanded: branch.expanded.map(relocate) }] as const,
        ),
      );
    });
  };
  const expandTo = (dir: string) => {
    const parts = dir.split("/").filter(Boolean);
    parts.forEach((_, i) =>
      dispatch({
        type: "sidebar",
        action: { type: "expand", path: parts.slice(0, i + 1).join("/"), open: true, context: "files" },
      }),
    );
  };
  const revealInArchives = (key: string | null) => {
    const type = key && archiveSegments(key)?.[0];
    if (type)
      dispatch({
        type: "sidebar",
        action: { type: "expand", path: `${ARCHIVE_ROOT}/${type}`, open: true, context: "archives" },
      });
  };
  function showDocuments() {
    setTreeRequest(undefined);
    setBrowse(false);
    setKnowledgeView("files");
  }
  /** 打开档案首页（唯一的标签，重复点击只聚焦）。 */
  const openArchivesHome = () => {
    showDocuments();
    pendingArchive.current = null;
    dispatch({ type: "open", tab: archivesHomeTab(vaultRef.current) });
  };
  /** 打开档案类型页（真实标签）。 */
  const openArchiveType = (typePath: string) => {
    showDocuments();
    pendingArchive.current = null;
    const t = archiveTypeTab(vaultRef.current, typePath);
    if (!t) return openArchivesHome();
    dispatch({ type: "open", tab: t });
    revealInArchives(archiveSelectionOf(t));
  };
  /** 档案以文件夹路径标识；打开的是真实的档案记录标签（同一 index.md 与 Markdown 视图共用会话）。 */
  const openArchive = (dir: string): void => {
    pendingArchive.current = null;
    const t = archiveRecordTab(vaultRef.current, dir);
    if (!t) return openTarget(dir);
    const show = () => {
      showDocuments();
      dispatch({ type: "open", tab: t });
      revealInArchives(archiveSelectionOf(t));
    };
    const current = activeTabRef.current;
    if (current?.kind !== "file" || current.path !== tabFilePath(t)) {
      show();
      return;
    }
    const request = { key: tabKey(t) };
    pendingArchive.current = request;
    void (async () => {
      try {
        await documentSessions.get(t.vaultId, current.path)?.drainEditors();
        if (pendingArchive.current === request && activeTabRef.current === current && vaultRef.current === t.vaultId)
          show();
      } catch (e) {
        if (pendingArchive.current === request) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (pendingArchive.current === request) pendingArchive.current = null;
      }
    })();
  };
  const openArchiveFolder = (dir: string) => {
    const route = archiveFolderRoute(dir);
    if (route?.kind === "archive") return openArchive(route.path);
    if (route?.kind === "type") return openArchiveType(route.path);
    if (route?.kind === "home") openArchivesHome();
  };
  /** 双链 / 出链 / 反链的目标：文件夹按文件夹打开，其余在笔记里找；档案的 index.md 打开为档案记录标签。 */
  const openTarget = (target: string): void => {
    if (target.endsWith("/")) {
      const dir = target.replace(/\/+$/, "");
      const idx = (every.data ?? []).find((x) => x.path.toLowerCase() === `${dir.toLowerCase()}/index.md`);
      if (idx) return openLinked(idx.path);
      return archiveFolderRoute(dir) ? openArchiveFolder(dir) : (setSection("all"), expandTo(dir));
    }
    const hit = (every.data ?? []).find((x) => x.path === target || x.path === `${target}.md`);
    if (hit) openLinked(hit.path);
    else if (/\.[A-Za-z0-9]+$/.test(target) && target.includes("/")) openLinked(target); // 刚创建、列表还没刷新的文件
  };
  /** 文件树 / 标签条的打开：永远是文件标签（Markdown 视图）；档案的 index.md 在这里也是 Markdown（E04）。 */
  const openNote = (
    path: string,
    restricted = false,
    presentation: "detail" | "catalog" = "detail",
    agentsTree = false,
  ) => {
    // An explicit file open supersedes the previous folder cursor, including
    // reopening the same document/tab.
    setFolderSelection(null);
    showDocuments();
    pendingArchive.current = null;
    const serial = ++viewerSequence.current;
    if (!restricted && !/\.md$/i.test(path) && (!hasProtectedSegment(path) || isKnowledgeWikiPath(path))) {
      const currentVault = vaultRef.current;
      let source = document.activeElement;
      while (source?.shadowRoot?.activeElement) source = source.shadowRoot.activeElement;
      let used = false;
      setViewerOpenIntent({
        vaultId: currentVault,
        path,
        serial,
        presentation,
        origin: source instanceof HTMLElement ? source : null,
        consume: () => {
          if (used || viewerSequence.current !== serial || vaultRef.current !== currentVault) return false;
          used = true;
          return true;
        },
      });
    } else setViewerOpenIntent(null);
    dispatch({
      type: "open",
      tab: fileTab(vaultRef.current, path, agentsTree ? "agents" : restricted ? "viewer" : "rich"),
    });
    if (!archiveSegments(path) && !isKnowledgeWikiPath(path)) expandTo(path.split("/").slice(0, -1).join("/"));
  };
  const [folderSelection, setFolderSelection] = useState<{
    folder: string;
    tab: typeof tab;
    vaultId: string;
    generation: number;
  } | null>(null);
  const selectedFolder =
    folderSelection &&
    folderSelection.tab === tab &&
    folderSelection.vaultId === vaultId &&
    folderSelection.generation === engine.connectionGeneration
      ? folderSelection.folder
      : null;
  const currentFolder =
    selectedFolder ?? (directory || (selected?.includes("/") ? selected.slice(0, selected.lastIndexOf("/")) : ""));
  const allowCreate = canCreate && !vault.isError && vault.data?.readOnly === false;
  useLayoutEffect(() => {
    if (!active || !paneActive || permissions.isPending || (!vault.data && !vault.error)) return;
    return onCreateReady?.(() => {
      if (!allowCreate || creatingNote.current || requestedDialog) return;
      showDocuments();
      setDialog({ kind: "new", folder: currentFolder, quick: true });
    });
  });
  const createNote = (folder: string) => {
    if (!allowCreate || creatingNote.current || requestedDialog) return;
    setError(null);
    setDialog({ kind: "new", folder, quick: true });
  };
  function selectDaily(date: string) {
    setError(null);
    if (dailyDates.has(date)) {
      openNote(dailyNotePath(date));
    } else if (vault.data?.readOnly === false) {
      setDialog({ kind: "daily", date });
    } else if (vault.data?.readOnly) {
      setError(
        locale === "en" ? "This vault is read-only. A daily note cannot be created." : "知识库为只读，无法创建日记。",
      );
    }
  }

  async function createDaily(date: string) {
    if (dailyInFlight.current) return;
    dailyInFlight.current = true;
    setCreatingDaily(true);
    try {
      const result = await run<{ path: string }>("notes.openDaily", { date });
      if (result && vaultRef.current === vaultId) {
        setDialog(null);
        openNote(result.path);
      }
    } finally {
      dailyInFlight.current = false;
      setCreatingDaily(false);
    }
  }

  /** 链接 / 请求 / 命令面板的打开：档案的 index.md 就是档案记录标签，其余是文件标签。 */
  const openLinked = (path: string): void => (archiveNoteRoute(path) ? openArchive(path) : openNote(path));

  /** Use the existing document asset open action, without remounting its editor or moving its cursor. */
  const openDocumentResource = (source: DocumentImageSource, target: string, captured?: EditorAssetOpenOrigin) => {
    const initial = documentImageContext.current;
    // The source token is captured at the real editor callback. Validate before allocating any new serial.
    if (!documentImageIntents.matches(source, initial.source)) return;
    if (
      captured &&
      (!captured.isCurrent() ||
        !notesRoot.current?.contains(captured.target) ||
        !captured.target.closest('[data-testid="note-document"]'))
    )
      return;
    const record = initial.fileRefs.find((item) => item.path === target)?.file;
    if (!record || !initial.source.canRead || hasProtectedSegment(target)) return openLinked(target);
    const intent = documentImageIntents.begin(source, initial.source);
    if (!intent) return;
    const origin = captured
      ? captured.target
      : (() => {
          const original = document.activeElement;
          const editor = notesRoot.current?.querySelector<HTMLElement>(
            '[data-testid="note-document"] [data-testid="markdown-editor"] :is(.ProseMirror,.cm-content)',
          );
          return original instanceof HTMLElement && editor?.contains(original) ? original : (editor ?? null);
        })();
    const current = () => {
      const now = documentImageContext.current,
        metadata = now.fileRefs.find((item) => item.path === target)?.file;
      return (
        documentImageIntents.isCurrent(intent, now.source) &&
        (!captured || captured.isCurrent()) &&
        metadata?.size === record.size &&
        metadata?.mtimeMs === record.mtimeMs
      );
    };
    const canRead = () => current() && documentImageIntents.canRead(intent, documentImageContext.current.source);
    void import("./viewers/dispatch.js")
      .then(({ chooseViewer }) => {
        if (!canRead()) return;
        const choice = chooseViewer(target, record.size);
        if (choice.kind !== "image") {
          if (documentImageIntents.retire(intent)) openLinked(target);
          return;
        }
        setDocumentImage({
          intent,
          path: target,
          size: record.size,
          mtimeMs: record.mtimeMs,
          ext: choice.ext,
          origin,
          ...(captured ? { restoreFocus: () => captured.restoreFocus() } : {}),
          isCurrent: current,
          canRead,
        });
      })
      .catch(() => {
        if (canRead() && documentImageIntents.retire(intent)) openLinked(target);
      });
  };
  const finishDocumentImage = (image: NonNullable<typeof documentImage>) => {
    if (!image.isCurrent() || !documentImageIntents.finish(image.intent, documentImageContext.current.source))
      return false;
    setDocumentImage((current) => (current?.intent === image.intent ? null : current));
    return true;
  };
  useWebSelection(
    "notes",
    browse ? null : selected,
    (path) => {
      if (!path) {
        setBrowse(true);
        return;
      }
      if (every.data?.some((note) => note.path === path) || fileRefs.some((file) => file.path === path))
        openLinked(path);
      else {
        setBrowse(true);
        setError("此文件不存在或当前身份无法访问。");
      }
    },
    active && listsReady,
  );
  const openKnowledgePath = (path: string, quote?: string) => {
    if (quote && /\.md$/i.test(path)) {
      setSourceLocation({ path, quote });
      openNote(path);
    } else {
      setSourceLocation(undefined);
      openLinked(path);
    }
  };
  const manageKnowledgeSource = (path: string, action: "purposes" | "delete") => {
    if (action === "delete") setDialog({ kind: "delete", paths: [path] });
    else {
      openNote(path);
      setInspectorTab("sources");
      setInspector(true);
    }
  };
  const focusTab = (key: string) => {
    showDocuments();
    pendingArchive.current = null;
    const next = shell.tabs.tabs.find((x) => tabKey(x) === key);
    if (next?.kind === "archive-record" && tab?.kind === "file" && tab.path === tabFilePath(next)) {
      openArchive(tab.path);
      return;
    }
    dispatch({ type: "focus", key });
  };
  /** 档案记录标签 → 同一文件的 Markdown 标签。 */
  const openAsMarkdown = (path: string) => openNote(path);

  const everyRef = useRef(every.data);
  everyRef.current = every.data;
  // 其他模块（例如任务里的 [[路径]]）请求打开某个路径：文件直接打开，文件夹在文件树里展开并定位
  useEffect(() => {
    const take = () => {
      const r = takeOpenRequest();
      if (!r) return;
      if (r.kind === "knowledge-search") {
        if (r.vaultId === vaultRef.current) {
          setSearchRequest((previous) => ({
            vaultId: r.vaultId,
            query: r.query,
            sequence: (previous?.sequence ?? 0) + 1,
          }));
          setMemoryRef(undefined);
          setKnowledgeView("memory");
        }
        return;
      }
      setKnowledgeView("files");
      if (!r.folder) return openLinked(r.path);
      const folderNote = (everyRef.current ?? []).find(
        (x) => x.path.toLowerCase() === `${r.path.toLowerCase()}/index.md`,
      );
      if (folderNote) return openLinked(folderNote.path); // 文件夹笔记：直接打开 index.md（档案则是档案记录标签）
      if (archiveFolderRoute(r.path)) return openArchiveFolder(r.path);
      setSection("all");
      expandTo(r.path);
    };
    take();
    return onOpenRequest(take);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const owningArchive = tab?.kind === "file" ? archiveOfFile(tab.path) : null;
  const archiveReturn =
    owningArchive && tab?.kind === "file" ? (
      <div className="notes-archive-crumb-bar">
        <Folder size={13} aria-hidden />
        <ContentButton
          variant="link"
          data-testid="archive-breadcrumb"
          onClick={() => {
            rememberDirectory(owningArchive, tab.path.slice(0, tab.path.lastIndexOf("/")));
            openArchive(owningArchive);
          }}
        >
          {a.breadcrumbBack(folderName(owningArchive))}
        </ContentButton>
        <small>{tab.path.slice(owningArchive.length)}</small>
      </div>
    ) : null;
  const archiveIndexOfTab = tab?.kind === "file" && archiveNoteRoute(tab.path) ? tab.path : null;
  const archivesActive = shell.sidebar.context === "archives";
  const toggleInspector = (trigger: HTMLButtonElement) => {
    inspectorTrigger.current = trigger;
    if (inspector || inspectorIntent.pending()) {
      closeInspector();
      return;
    }
    setInspector(true, () => {
      requestAnimationFrame(() =>
        document
          .getElementById(inspectorId)
          ?.querySelector<HTMLButtonElement>('[data-testid="note-inspector-close"]')
          ?.focus(),
      );
    });
  };
  const attachmentInspector = (
    <Button
      icon={PanelRight}
      title={n.inspector}
      aria-label={n.inspector}
      aria-expanded={inspector}
      aria-controls={inspector ? inspectorId : undefined}
      onClick={(event) => {
        if (!inspector) setInspectorTab("sources");
        toggleInspector(event.currentTarget);
      }}
    >
      <span className="notes-file-action-label">{n.inspector}</span>
    </Button>
  );
  const NoteInspector = inspectorViewAssets.peek()?.NoteInspector;
  const KnowledgeWiki = wikiViewAssets.peek()?.KnowledgeWiki;
  const memoryViews = memoryViewAssets.peek();
  const KnowledgeMemoryPanel = memoryViews?.KnowledgeMemoryPanel;
  const RememberMemory = memoryViews?.RememberMemory;
  const detail =
    NoteInspector && visitedInspector && selected && tab?.kind === "file" && !restrictedFile ? (
      <NoteInspector
        id={inspectorId}
        path={selected}
        open={inspector}
        active={inspectorActive}
        headings={headings}
        tab={inspectorTab}
        onTab={setInspectorTab}
        notePaths={(every.data ?? []).map((x) => x.path)}
        flush={flushForComments}
        historyGeneration={historyGeneration}
        getHistoryFocus={() => (inspectorActive ? (editorPort?.comparisonFocusTarget?.() ?? null) : null)}
        getHistoryBuffer={() => documentSessions.get(vaultId, selected)}
        readOnly={vault.data?.readOnly !== false}
        onClose={closeInspector}
        onOpen={openLinked}
        onJump={(line) => editorPort?.gotoLine(line)}
        onOpenHistory={(entryId) =>
          onNavigate?.(
            "versioning",
            entryId ? ["history", "revision", entryId, selected].join("/") : "history/file/" + selected,
          )
        }
        {...(onNavigate ? { onNavigate } : {})}
      />
    ) : null;
  const explorer = (
    <NoteExplorer
      section={section}
      onSection={(s) => {
        setSection(s);
        setTag(null);
        setTreeRequest(undefined);
        setQuery("");
        setTextQuery("");
        setArchiveQuery("");
        // 点“文件”分类只切显示上下文，不关闭任何标签（E02）
        dispatch({ type: "sidebar", action: { type: "choose", context: "files" } });
      }}
      notes={notes}
      indexEntries={indexEntries.error ? undefined : indexEntries.data?.entries}
      allCount={(every.data ?? []).length}
      beforeMutate={(paths) => documentSessions.flushPaths(vaultId, paths)}
      holdOpenPaths={holdOpenPaths}
      onMoved={(moved) => {
        // 内部改名 / 移动：标签与选中项按映射重定位（文件夹按前缀）
        for (const [from, to] of Object.entries(moved)) remapSelected(from, to);
        void refresh();
      }}
      isFavorite={(path) => (every.data ?? []).find((x) => x.path === path)?.favorite === true}
      onMenuAction={(action, path, kind) => {
        const note: NoteRef = (every.data ?? []).find((x) => x.path === path) ?? {
          path,
          id: null,
          title: path.split("/").at(-1) ?? path,
          ...(kind === "folder" ? { folder: true } : {}),
        };
        if (action === "favorite") void run("notes.setFavorite", { path, favorite: !(note.favorite === true) });
        else setDialog({ kind: action, note });
      }}
      onDelete={(paths) => setDialog({ kind: "delete", paths })}
      tags={tags.data ?? []}
      tag={tag}
      onTag={setTag}
      query={archivesActive ? archiveQuery : query}
      onQuery={
        archivesActive
          ? setArchiveQuery
          : (value) => {
              setTextQuery("");
              setTreeRequest(undefined);
              setQuery(value);
            }
      }
      {...(canSearch && { onFullText: () => (searching ? void fullText.refetch() : setTextQuery(query)) })}
      searchError={searching ? fullText.error?.message : undefined}
      searchStatus={
        searching && !fullText.error
          ? fullText.isFetching
            ? "正在查找全文…"
            : `全文结果 · ${notes.length}（库内前 200 条中筛选）${fullText.data?.indexing ? " · 正在索引" : ""}`
          : undefined
      }
      selected={tab?.kind === "file" ? tab.path : null}
      selectedFolder={selectedFolder}
      fileCommand={treeRequest?.command}
      onFileCommand={runFileCommand}
      onOpen={openNote}
      onOpenAgentsFile={(path) => openNote(path, true, "detail", true)}
      onFolderClick={(folder) => {
        setTreeRequest(undefined);
        setFolderSelection({ folder, tab, vaultId, generation: engine.connectionGeneration });
      }}
      onOpenArchives={() => {
        setTreeRequest(undefined);
        setArchiveQuery("");
        openArchivesHome();
      }}
      archivesActive={archivesActive}
      archiveSelected={!!archiveTab}
      archivesPanel={(command) => (
        <ArchivesSidebar
          command={command}
          onExpand={(paths) => dispatch({ type: "sidebar", action: { type: "expandArchives", paths } })}
          query={archiveQuery}
          expanded={shell.sidebar.views.archives.expanded}
          selected={archiveSelectionOf(archiveTab)}
          onToggle={(key) =>
            dispatch({
              type: "sidebar",
              action: {
                type: "expand",
                path: key,
                open: !shell.sidebar.views.archives.expanded.includes(key),
                context: "archives",
              },
            })
          }
          onOpenHome={openArchivesHome}
          onOpenType={openArchiveType}
          onOpenArchive={openArchive}
        />
      )}
      canCreate={allowCreate}
      onNewNote={(folder) => createNote(folder ?? currentFolder)}
      onNewFromTemplate={() => setDialog({ kind: "new", folder: currentFolder })}
      onNewFolder={(parent) => setDialog({ kind: "folder", parent: parent ?? currentFolder })}
      onMenu={(note, anchor, point) => setMenu({ note, anchor, open: true, ...(point && { point }) })}
      menuAnchor={menu?.open ? menu.anchor : null}
      onOpenDaily={selectDaily}
      onImport={(files) =>
        void (async () => {
          const pending = Array.from(files);
          if (pending.length === 0) return;
          const progress = feedback(`正在导入 0/${pending.length} 篇笔记`, "info", { duration: Infinity });
          let imported = 0;
          for (const [index, f] of pending.entries()) {
            try {
              const data = await f.arrayBuffer();
              let body: string;
              try {
                body = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);
              } catch {
                throw new Error(unsupportedEncoding);
              }
              await engine.call(
                "notes.create",
                { name: f.name.replace(/\.(md|markdown|txt)$/i, ""), body },
                { write: true },
              );
              imported++;
            } catch (e) {
              feedback(`${f.name}：${e instanceof Error ? e.message : String(e)}`, "error");
            }
            feedback(`正在导入 ${index + 1}/${pending.length} 篇笔记`, "info", { id: progress, duration: Infinity });
          }
          feedback(`已导入 ${imported}/${pending.length} 篇笔记`, imported === pending.length ? "success" : "warning", {
            id: progress,
          });
          void refresh();
        })()
      }
      calendarDate={calendarDate}
      calendarToday={calendarToday}
      calendarLanguage={locale}
      calendarWeekStart={settings.data?.dateTime.weekStartsOn ?? 1}
      calendarAvailableDates={dailyDates}
    />
  );
  const views = [
    { id: "wiki", label: "Wiki", icon: BookOpen, count: wikiNeedsAttention },
    { id: "memory", label: "记忆", icon: Brain, count: pendingMemories, emphasis: true },
  ] as const;
  function chooseView(view: typeof knowledgeView) {
    pendingArchive.current = null;
    setKnowledgeView(view);
  }
  return (
    <div
      ref={notesRoot}
      className="hu-module-layout hu-knowledge-root notes-notes"
      data-testid="notes-module"
      data-notes-find-pane
      data-knowledge-view={knowledgeView}
    >
      {narrow ? (
        <SlideDrawer
          open={browse && active}
          onClose={() => setBrowse(false)}
          title="笔记列表"
          variant="navigation"
          side="left"
          returnFocusRef={browseTrigger}
        >
          {explorer}
        </SlideDrawer>
      ) : (
        explorer
      )}
      <div className="notes-main" ref={notesMain}>
        <header className="notes-document-bar">
          {narrow && (
            <IconButton
              ref={browseTrigger}
              label="笔记列表"
              icon={PanelLeft}
              aria-haspopup="dialog"
              aria-expanded={browse}
              onClick={() => setBrowse(true)}
            />
          )}
          <TabStrip
            idBase={documentTabId}
            tabs={shell.tabs.tabs}
            activeKey={knowledgeView === "files" ? shell.tabs.activeKey : null}
            onFocus={focusTab}
            onCloseMany={(keys) => keys.forEach(closeTab)}
            onCopyPath={(path) => void clipboard.copy(path)}
            onRevealPath={revealFile}
            onNew={allowCreate ? () => createNote(currentFolder) : undefined}
          />

          <div className="notes-kn-views">
            <KnowledgeTabs<typeof knowledgeView>
              label="知识库视图"
              value={knowledgeView}
              tabs={views}
              appearance="underline"
              onChange={chooseView}
            />
            <div className="notes-kn-menu">
              <IconButton
                ref={setViewsAnchor}
                label="知识库视图"
                icon={knowledgeView === "memory" ? Brain : BookOpen}
                aria-expanded={viewsOpen}
                aria-haspopup="menu"
                onClick={() => setViewsOpen(!viewsOpen)}
              />
              <ActionMenu
                anchor={viewsAnchor}
                label="知识库视图"
                open={viewsOpen}
                onOpenChange={setViewsOpen}
                align="end"
                items={views.map(({ id, label, icon, count }) => ({
                  id,
                  icon,
                  label: count ? `${label}（${count}）` : label,
                  run: () => chooseView(id),
                }))}
              />
            </div>
            {knowledgeView !== "files" ? (
              <IconButton
                icon={X}
                label="返回文档"
                controlSize="compact"
                onClick={() => {
                  showDocuments();
                  const target = tab && document.getElementById(stripTabId(documentTabId, tabKey(tab)));
                  (
                    target ??
                    notesMain.current?.querySelector<HTMLElement>(
                      '.notes-kn-views [role="tab"][aria-selected="true"]',
                    ) ??
                    viewsAnchor
                  )?.focus();
                }}
              />
            ) : writable && vault.data?.readOnly === false ? (
              <Button
                layout="pill"
                controlSize="compact"
                icon={Brain}
                loading={rememberPending}
                aria-label={hasSourceSelection ? "记住所选" : "记住…"}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => void rememberFromEditor()}
              >
                <span className="notes-remember-label">{hasSourceSelection ? "记住所选" : "记住…"}</span>
              </Button>
            ) : null}
          </div>
        </header>
        {visitedViews.size > 1 && (
          <div className="notes-kn-head" hidden={knowledgeView === "files"}>
            <div className="notes-kn-head-actions">
              <VaultTextIndex key={vaultId} />
            </div>
            {knowledgeView !== "files" && writable && (
              <KnowledgeJobs
                writable={vault.data?.readOnly === false}
                {...(onNavigate && { openAutomations: () => onNavigate("automations") })}
              />
            )}
          </div>
        )}
        {rememberError && knowledgeView === "files" && (
          <p role="alert" className="hu-field-error">
            {rememberError}
          </p>
        )}
        {writable && <KnowledgeRestoreNotice writable={vault.data?.readOnly === false} />}
        {error ? (
          <div role="alert" className="hu-field-error">
            {error}
          </div>
        ) : null}
        <CrossfadeSwitch
          className="notes-view-switch"
          paneClassName="notes-view-pane"
          activeKey={knowledgeView}
          panes={[
            {
              key: "files",
              node: (
                <div
                  className="hu-tabstrip-panel"
                  role={tab ? "tabpanel" : undefined}
                  aria-labelledby={tab ? stripTabId(documentTabId, tabKey(tab)) : undefined}
                >
                  {archiveTab ? (
                    archiveTab.kind === "archives-home" ? (
                      <ArchivesHome onOpenType={openArchiveType} />
                    ) : (
                      <ArchiveBrowser
                        key={`archive-browser:${archiveTab.type}`}
                        navigation={{ shell, dispatch, vaultRef, holdOpenPaths, remapSelected }}
                        typePath={`${ARCHIVE_ROOT}/${archiveTab.type}/`}
                        activePath={
                          archiveTab.kind === "archive-record"
                            ? `${ARCHIVE_ROOT}/${archiveTab.type}/${archiveTab.name}/`
                            : null
                        }
                        onOpenArchive={openArchive}
                        onOpenHome={openArchivesHome}
                        onArchiveRemoved={(removed) => {
                          const gone = archiveRecordTab(vaultRef.current, removed);
                          if (gone) dispatch({ type: "close", key: tabKey(gone) });
                        }}
                        onBack={() => openArchiveType(`${ARCHIVE_ROOT}/${archiveTab.type}/`)}
                        record={
                          archiveTab.kind === "archive-record" ? (
                            <>
                              <div className="notes-archive-crumb-bar">
                                <Folder size={13} aria-hidden />
                                <ContentButton
                                  variant="link"
                                  data-testid="archive-open-markdown"
                                  onClick={() => openAsMarkdown(tabFilePath(archiveTab) ?? "")}
                                >
                                  {a.openAsMarkdown}
                                </ContentButton>
                              </div>
                              <ArchiveRecordView
                                key={tabKey(archiveTab)}
                                indexPath={tabFilePath(archiveTab) ?? ""}
                                path={recordRoot}
                                directory={{
                                  path: directory,
                                  expanded: browseState?.expanded ?? [],
                                  navigate: (path, expanded) => rememberDirectory(recordRoot, path, expanded),
                                  rename: (entry) =>
                                    setDialog({
                                      kind: "rename",
                                      note: {
                                        id: null,
                                        path: entry.path,
                                        title: entry.name,
                                        folder: entry.kind === "folder",
                                      },
                                    }),
                                  remove: (path) => setDialog({ kind: "delete", paths: [path] }),
                                  open: openNote,
                                }}
                                onOpenType={openArchiveType}
                                onOpenFile={openTarget}
                                onOpenFolder={(p) => {
                                  // 改名 / 移动：记录标签随之替换（旧名字的标签不留）；档案里的子文件夹仍按文件夹打开
                                  const next = archiveRecordTab(vaultRef.current, p);
                                  if (next && tabKey(next) !== tabKey(archiveTab)) {
                                    remapSelected(recordRoot.slice(0, -1), p.replace(/\/+$/, ""));
                                    openArchive(p);
                                  } else openTarget(p);
                                }}
                                onGone={() => {
                                  dispatch({ type: "close", key: tabKey(archiveTab) });
                                  openArchiveType(`${ARCHIVE_ROOT}/${archiveTab.type}/`);
                                }}
                              />
                            </>
                          ) : null
                        }
                      />
                    )
                  ) : tab?.kind === "file" && tab.view === "agents" ? (
                    <Suspense fallback={<p role="status">{t.loading}</p>}>
                      <AgentsTextViewer key={`${vaultId}\u0000${tab.path}`} path={tab.path} />
                    </Suspense>
                  ) : selectedFile?.file ? (
                    <>
                      {archiveReturn}
                      <Suspense fallback={<p role="status">{t.loading}</p>}>
                        <FileViewer
                          inspector={attachmentInspector}
                          ownsCommands={active && knowledgeView === "files"}
                          path={selectedFile.path}
                          openIntent={
                            viewerOpenIntent?.vaultId === vaultId && viewerOpenIntent.path === selectedFile.path
                              ? viewerOpenIntent
                              : null
                          }
                          size={selectedFile.file.size}
                          mtimeMs={selectedFile.file.mtimeMs}
                          onOpenFile={openLinked}
                        />
                      </Suspense>
                      {detail}
                    </>
                  ) : tab?.kind === "file" && (restrictedFile || !/\.md$/i.test(tab.path)) ? (
                    <>
                      {archiveReturn}
                      <Suspense fallback={<p role="status">{t.loading}</p>}>
                        <UnindexedFileViewer
                          inspector={!restrictedFile && attachmentInspector}
                          ownsCommands={active && knowledgeView === "files"}
                          key={`${vaultId}\u0000${tab.path}`}
                          path={tab.path}
                          openIntent={
                            !restrictedFile &&
                            viewerOpenIntent?.vaultId === vaultId &&
                            viewerOpenIntent.path === tab.path
                              ? viewerOpenIntent
                              : null
                          }
                          onOpenFile={openLinked}
                        />
                      </Suspense>
                      {detail}
                    </>
                  ) : tab?.kind === "file" ? (
                    <>
                      {archiveIndexOfTab ? (
                        <div className="notes-archive-crumb-bar">
                          <Folder size={13} aria-hidden />
                          <ContentButton
                            variant="link"
                            data-testid="archive-open-record-view"
                            onClick={() => openArchive(archiveIndexOfTab)}
                          >
                            {a.openAsArchive}
                          </ContentButton>
                        </div>
                      ) : null}
                      {archiveReturn}
                      <NoteDocument
                        key={tab.path}
                        path={tab.path}
                        favorite={current?.favorite === true}
                        inspectorOpen={inspector && detail !== null}
                        inspectorId={inspectorId}
                        detail={detail}
                        onToggleInspector={toggleInspector}
                        onToggleFavorite={() =>
                          void run("notes.setFavorite", { path: tab.path, favorite: !(current?.favorite === true) })
                        }
                        onOpen={(target, origin) => openDocumentResource(documentImageSource, target, origin)}
                        onRevealPath={revealFile}
                        onClose={() => closeTab(tabKey(tab))}
                        onMenu={(el, actions) => {
                          if (current) setMenu({ note: current, anchor: el, actions, open: true });
                        }}
                        onText={setDocText}
                        onSelectionChange={updateSourceSelection}
                        sourceLocation={sourceLocation?.path === tab.path ? sourceLocation : undefined}
                        onSourceLocationHandled={completeSourceLocation}
                        registerFlush={registerFlush}
                        registerEditor={setEditorPort}
                        onAddComment={vault.data?.readOnly === false ? addComment : undefined}
                      />
                    </>
                  ) : (
                    <section className="notes-document-area">
                      <EmptyState
                        icon={FileText}
                        title={n.noDoc}
                        hint={n.noDocHint}
                        action={
                          <Button
                            variant="primary"
                            icon={Plus}
                            disabled={!canCreate || vault.data?.readOnly !== false}
                            onClick={() => createNote(currentFolder)}
                          >
                            {n.newNote}
                          </Button>
                        }
                      />
                    </section>
                  )}
                </div>
              ),
            },
            ...(KnowledgeWiki && visitedViews.has("wiki")
              ? [
                  {
                    key: "wiki",
                    node: (
                      <KnowledgeWiki
                        writable={writable && vault.data?.readOnly === false}
                        selectedFile={selected}
                        pageId={wikiPage}
                        select={setWikiPage}
                        project={wikiProject}
                        setProject={setWikiProject}
                        open={openKnowledgePath}
                        {...(onNavigate && { openAutomations: () => onNavigate("automations") })}
                      />
                    ),
                  },
                ]
              : []),
            ...(KnowledgeMemoryPanel && visitedViews.has("memory")
              ? [
                  {
                    key: "memory",
                    node: (
                      <KnowledgeMemoryPanel
                        key={[vaultId, engine.connectionGeneration, memoryPanelVersion].join(":")}
                        sourceAction={manageKnowledgeSource}
                        writable={writable && vault.data?.readOnly === false}
                        canReview={canReview}
                        pendingCount={pendingMemories}
                        selection={memoryRef}
                        searchRequest={searchRequest?.vaultId === vaultId ? searchRequest : undefined}
                        select={setMemoryRef}
                        remember={() => setRememberDraft({ text: "" })}
                        open={openKnowledgePath}
                        {...(onNavigate && { openGateway: () => onNavigate("gateway") })}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>
      {liveDocumentImage ? (
        <Suspense fallback={null}>
          <DocumentImageViewer
            key={liveDocumentImage.intent.serial}
            path={liveDocumentImage.path}
            ext={liveDocumentImage.ext}
            size={liveDocumentImage.size}
            mtimeMs={liveDocumentImage.mtimeMs}
            overlay={{
              origin: liveDocumentImage.origin,
              restoreFocus: liveDocumentImage.restoreFocus,
              isCurrent: liveDocumentImage.isCurrent,
              canRead: liveDocumentImage.canRead,
              onBeginClose: () =>
                liveDocumentImage.isCurrent() &&
                documentImageIntents.beginClose(liveDocumentImage.intent, documentImageContext.current.source),
              onDismiss: () => {
                finishDocumentImage(liveDocumentImage);
              },
              onCatalog: () => {
                if (finishDocumentImage(liveDocumentImage)) openNote(liveDocumentImage.path, false, "catalog");
              },
            }}
            onOpenFile={(path) => {
              if (finishDocumentImage(liveDocumentImage)) openLinked(path);
            }}
          />
        </Suspense>
      ) : null}
      {RememberMemory && rememberDraft && (
        <RememberMemory
          draft={rememberDraft}
          close={() => setRememberDraft(null)}
          saved={(ref) => {
            setRememberDraft(null);
            setSearchRequest(undefined);
            resetMemoryPanel();
            setMemoryRef(ref);
            setKnowledgeView("memory");
            void refresh();
          }}
        />
      )}
      <NoteContextMenu
        menu={menu}
        onOpen={openNote}
        onDialog={setDialog}
        onCreate={(folder) => createNote(folder)}
        onClose={() => setMenu((current) => (current?.open ? { ...current, open: false } : current))}
        onClosed={() => setMenu((current) => (current?.open ? current : null))}
        onDuplicate={(path) =>
          void run<{ path: string }>("notes.duplicate", { path }).then((r) => r && openNote(r.path))
        }
        onFavorite={(note) => void run("notes.setFavorite", { path: note.path, favorite: note.favorite !== true })}
      />

      {dialog?.kind === "daily" ? (
        <Dialog
          open={requestedDialog?.kind === "daily"}
          testId="create-daily-note"
          title={locale === "en" ? "Create daily note" : "创建日记"}
          error={error}
          onClose={() => {
            if (!dailyInFlight.current) setDialog(null);
          }}
          actions={
            <>
              <Button disabled={creatingDaily} onClick={() => setDialog(null)}>
                {locale === "en" ? "Cancel" : "取消"}
              </Button>
              <Button variant="primary" disabled={creatingDaily} onClick={() => void createDaily(dialog.date)}>
                {creatingDaily ? (locale === "en" ? "Creating…" : "正在创建…") : locale === "en" ? "Create" : "创建"}
              </Button>
            </>
          }
        >
          <p>{locale === "en" ? `Create a daily note for ${dialog.date}?` : `创建 ${dialog.date} 的日记？`}</p>
        </Dialog>
      ) : null}
      {dialog?.kind === "new" ? (
        <NewNoteDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "new"}
          quick={dialog.quick === true}
          folder={dialog.folder}
          folders={folderOptions.includes(dialog.folder) ? folderOptions : [...folderOptions, dialog.folder]}
          error={allowCreate ? error : "当前资料库不可写，无法新建笔记。"}
          disabled={!allowCreate}
          onClose={() => setDialog(null)}
          onCreate={async (v) => {
            if (!allowCreate || creatingNote.current) return;
            creatingNote.current = true;
            const r = await run<{ path: string }>("notes.create", {
              name: v.name,
              ...(v.folder ? { folder: v.folder } : {}),
              ...noteTemplateInput(v.template),
            });
            creatingNote.current = false;
            if (r && vaultRef.current === vaultId) {
              newNote.current = r;
              setDialog(null);
              openNote(r.path);
            }
          }}
        />
      ) : null}
      {dialog?.kind === "folder" ? (
        <NameDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "folder"}
          title={n.newFolderTitle}
          description={`保存到 ${dialog.parent || "资料库根目录"}`}
          label={n.fileName}
          submit={n.createFolder}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            const invalid = validateName(name);
            if (invalid) return setError(invalid);
            const path = dialog.parent ? `${dialog.parent}/${name}` : name;
            if (await run("folders.create", { path })) {
              setDialog(null);
              expandTo(path);
            }
          }}
        />
      ) : null}
      {dialog?.kind === "rename" ? (
        <NameDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "rename"}
          title={n.renameTitle}
          description={n.renameDesc}
          label={t.rename}
          initial={dialog.note.path.split("/").at(-1)?.replace(/\.md$/, "") ?? ""}
          submit={n.renameTitle}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={(name) =>
            holdOpenPaths(dialog.note.path, async () => {
              if (!(await beforeMove(dialog.note))) return;
              const r = await run<{ moved: Record<string, string> }>("notes.rename", {
                path: dialog.note.path,
                newName: name,
              });
              if (r) {
                for (const [from, to] of Object.entries(r.moved)) remapSelected(from, to);
                setDialog(null);
              }
            })
          }
        />
      ) : null}
      {dialog?.kind === "version" ? (
        <NameDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "version"}
          title={n.saveVersionTitle}
          description={n.saveVersionDesc}
          label={n.versionName}
          initial=""
          submit={n.menu.saveVersion}
          error={error}
          onClose={() => setDialog(null)}
          onSubmit={async (title) => {
            if (!(await beforeMove(dialog.note))) return; // 先把未保存的修改落盘，版本里才是眼前这份内容
            if (await run("history.checkpoint", { path: dialog.note.path, title })) setDialog(null);
          }}
        />
      ) : null}
      {dialog?.kind === "move" ? (
        <MoveDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "move"}
          note={dialog.note}
          folders={folderOptions}
          error={error}
          onClose={() => setDialog(null)}
          onMove={(dir) =>
            holdOpenPaths(dialog.note.path, async () => {
              if (!(await beforeMove(dialog.note))) return;
              const r = await run<{ moved: Record<string, string> }>("notes.move", {
                path: dialog.note.path,
                targetDir: dir,
              });
              if (r) {
                for (const [from, to] of Object.entries(r.moved)) remapSelected(from, to);
                setDialog(null);
              }
            })
          }
        />
      ) : null}
      {requestedDialog?.kind === "delete" ? (
        <SystemDeleteDialog
          capability="notes.delete"
          entries={requestedDialog.paths.map((path) => ({ path, input: { path } }))}
          beforeDelete={(paths) => documentSessions.flushPaths(vaultId, paths)}
          onClose={() => setDialog(null)}
          onRemoved={(result) => {
            feedback(result.disposition === "trash" ? `${result.path} 已移到系统回收站` : `${result.path} 已永久删除`);
            void refresh();
          }}
          testId="notes-delete-dialog"
          confirmTestId="notes-delete-confirm"
        />
      ) : null}
      {clipboard.dialog}
    </div>
  );
}
