import type { DocTab, KnowledgeRef } from "@huhu/contracts";
import type { RichEditorPort } from "@huhu/editor/rich";
import {
  takeAutomationSource,
  useCapability,
  useHasCapability,
  useEngineEvents,
  navigateToAutomationPlan,
  type ModuleProps,
  type useEngine,
} from "@huhu/workbench";
import { BookOpen, Brain } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type RefObject } from "react";
import type { WikiPages } from "../shared/wiki.js";
import type { RememberDraft } from "./RememberMemory.js";
import { KnowledgeRestoreNotice } from "./KnowledgeRestoreNotice.js";
import {
  knowledgeStatusAssets,
  memoryViewAssets,
  rememberViewAssets,
  wikiViewAssets,
} from "./knowledge-view-assets.js";
import { usePendingMemories } from "./pending-memories.js";
import { tabFilePath } from "./tabs/docTabs.js";
import { useNotesFeatureIntent } from "./useNotesFeatureIntent.js";

type Navigate = ModuleProps["onNavigate"];
interface RememberSource {
  editorPort: RichEditorPort | null;
  flushForComments(): Promise<boolean>;
  activeTabRef: RefObject<DocTab | null>;
  vaultRef: RefObject<string>;
}
interface SecondaryActions {
  openKnowledgePath(path: string, quote?: string): void;
  manageKnowledgeSource(path: string, action: "purposes" | "delete"): void;
  onNavigate: Navigate;
}

/** Wiki/memory visit state, lazy intent arbitration and their presentation.
 * The document/tab/buffer owner remains in NotesModule. */
export function useNotesSecondaryViews(
  engine: ReturnType<typeof useEngine>,
  active: boolean,
  paneActive: boolean,
  selected: string | null,
  setError: (error: string | null) => void,
) {
  const vaultId = engine.vaultId;
  const [knowledgeView, commitKnowledgeView] = useState<"files" | "wiki" | "memory">("files");
  const connectionScope = JSON.stringify([vaultId, engine.connectionGeneration]);
  const featureScope = JSON.stringify([connectionScope, active, paneActive]);
  const routeIntent = useNotesFeatureIntent(featureScope, setError);
  const inspectorIntent = useNotesFeatureIntent(featureScope, setError);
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
  const [visitedViews, setVisitedViews] = useState<ReadonlySet<typeof knowledgeView>>(() => new Set(["files"]));
  if (!visitedViews.has(knowledgeView)) setVisitedViews(new Set([...visitedViews, knowledgeView]));
  const [wikiPage, setWikiPage] = useState<string | null>(null);
  const [wikiProject, setWikiProject] = useState("");
  const configureGranted = useHasCapability("knowledge.sources.configure");
  const writable = engine.endpoint.host.kind === "desktop" && configureGranted;
  const reviewGranted = useHasCapability("memory.review");
  const vault = useCapability<{ name: string; readOnly: boolean }>("vault.info", { view: "metadata" });
  const canWrite = writable && !vault.error && vault.data?.readOnly === false;
  const canReview = canWrite && reviewGranted;
  const documentFeatureScope = JSON.stringify([featureScope, selected, knowledgeView, canWrite]);
  const rememberIntent = useNotesFeatureIntent(documentFeatureScope, setError);
  const pendingMemories = usePendingMemories(active && paneActive && canReview && knowledgeView === "memory");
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
    if (draft && !canWrite) return;
    rememberIntent.run(draft ? rememberViewAssets : null, () => commitRememberDraft(draft));
  };
  const rememberVersion = useRef(0);
  const [rememberPending, setRememberPending] = useState(false);
  const [rememberError, setRememberError] = useState("");
  // 已展示的草稿和在途的来源查询，都不能带到另一资料库或授权周期。
  useLayoutEffect(() => {
    commitRememberDraft(null);
    setRememberPending(false);
    setRememberError("");
    return () => {
      rememberVersion.current++;
    };
  }, [vaultId, engine.connectionGeneration, canWrite]);
  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged" && event.type !== "engine.closing") return;
    rememberVersion.current++;
    rememberIntent.cancel();
    setRememberPending(false);
    setRememberError("");
    commitRememberDraft((draft) =>
      event.type === "engine.closing" || draft?.sourcePath || draft?.sourceRef ? null : draft,
    );
  });
  const [memoryPanelVersion, resetMemoryPanel] = useReducer((value: number) => value + 1, 0);
  const [memoryRef, setMemoryRef] = useState<KnowledgeRef>();
  const [searchRequest, setSearchRequest] = useState<{ vaultId: string; query: string; sequence: number }>();
  useEffect(() => {
    if (!active) return;
    const source = takeAutomationSource(engine, "notes");
    if (source) setKnowledgeView(source.source.object.kind === "wiki" ? "wiki" : "memory");
  }, [active, engine]);
  const views = [
    { id: "wiki", label: "Wiki", icon: BookOpen, count: wikiNeedsAttention },
    { id: "memory", label: "记忆", icon: Brain, count: pendingMemories, emphasis: true },
  ] as const;
  const rememberFromEditor = async ({ editorPort, flushForComments, activeTabRef, vaultRef }: RememberSource) => {
    if (!canWrite) return;
    setRememberError("");
    const selection = editorPort?.getSourceSelection();
    const text = selection?.quote.trim();
    if (!text || !selection || !selected) {
      setRememberDraft({ text: "" });
      return;
    }
    const version = ++rememberVersion.current;
    setRememberPending(true);
    try {
      const flushed = await flushForComments();
      if (version !== rememberVersion.current) return;
      if (!flushed) {
        setRememberError("请先处理笔记的保存问题，再记住所选内容。");
        return;
      }
      const current = activeTabRef.current;
      if (vaultRef.current === vaultId && current && tabFilePath(current) === selected) {
        setRememberDraft({ text, sourcePath: selected, selection });
      }
    } catch (failure) {
      if (version === rememberVersion.current)
        setRememberError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (version === rememberVersion.current) setRememberPending(false);
    }
  };
  const availableViews = () => {
    const KnowledgeWiki = wikiViewAssets.peek()?.KnowledgeWiki;
    const KnowledgeMemoryPanel = memoryViewAssets.peek()?.KnowledgeMemoryPanel;
    const RememberMemory = rememberViewAssets.peek()?.RememberMemory;
    return { KnowledgeWiki, KnowledgeMemoryPanel, RememberMemory };
  };
  type AvailableViews = ReturnType<typeof availableViews>;
  const status = visitedViews.size > 1 ? knowledgeStatusAssets.peek() : undefined;
  const renderStatus = (onNavigate: Navigate) => ({
    header: status && (
      <div key={connectionScope} className="notes-kn-head" hidden={knowledgeView === "files"}>
        <div className="notes-kn-head-actions">
          <status.VaultTextIndex />
        </div>
        {knowledgeView !== "files" && writable && (
          <status.KnowledgeJobs
            writable={canWrite}
            {...(onNavigate && {
              openAutomations: (planId: string) => navigateToAutomationPlan(engine, planId, onNavigate),
            })}
          />
        )}
      </div>
    ),
    rememberError: rememberError && knowledgeView === "files" && (
      <p role="alert" className="hu-field-error">
        {rememberError}
      </p>
    ),
    restoreNotice: writable && <KnowledgeRestoreNotice writable={canWrite} />,
  });
  const renderPanes = (
    { KnowledgeWiki, KnowledgeMemoryPanel }: AvailableViews,
    { openKnowledgePath, manageKnowledgeSource, onNavigate }: SecondaryActions,
  ) => [
    ...(KnowledgeWiki && visitedViews.has("wiki")
      ? [
          {
            key: "wiki",
            node: (
              <KnowledgeWiki
                key={connectionScope}
                writable={canWrite}
                selectedFile={selected}
                pageId={wikiPage}
                select={setWikiPage}
                project={wikiProject}
                setProject={setWikiProject}
                open={openKnowledgePath}
                {...(onNavigate && {
                  openAutomations: (planId: string) => navigateToAutomationPlan(engine, planId, onNavigate),
                })}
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
                writable={canWrite}
                canReview={canReview}
                pendingCount={pendingMemories}
                active={active && paneActive}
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
  ];
  const renderRememberDialog = ({ RememberMemory }: AvailableViews, refresh: () => Promise<unknown>) =>
    RememberMemory &&
    canWrite &&
    rememberDraft && (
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
    );
  return {
    knowledgeView,
    setKnowledgeView,
    inspectorIntent,
    writable: canWrite,
    vault,
    rememberPending,
    setSearchRequest,
    setMemoryRef,
    setWikiPage,
    setWikiProject,
    views,
    rememberFromEditor,
    availableViews,
    renderStatus,
    renderPanes,
    renderRememberDialog,
  };
}
