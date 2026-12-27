import type { DocTab } from "@huhu/contracts";
import type { RichEditorPort, OutlineHeading } from "@huhu/editor/rich";
import { Button } from "@huhu/ui";
import type { ModuleProps } from "@huhu/workbench";
import { PanelRight } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { notesFeature } from "./notes-feature-intent.js";
import { documentSessions } from "./documents/useDocumentSession.js";
import { n } from "./i18n.js";
import { inspectorViewAssets } from "./knowledge-view-assets.js";
import type { NoteRef } from "./NoteExplorer.js";
import type { InspectorTab } from "./NoteInspector.js";
import type { useNotesFeatureIntent } from "./useNotesFeatureIntent.js";

/** One drawer intent, visibility and focus owner. It does not own the live
 * editor, durable session, or comparison focus buffer. */
export function useNotesInspector(inspectorIntent: ReturnType<typeof useNotesFeatureIntent>) {
  const [inspector, commitInspector] = useState(false);
  const [visitedInspector, setVisitedInspector] = useState(false);
  const inspectorId = useId();
  const inspectorTrigger = useRef<HTMLButtonElement | null>(null);
  const focusOnOpen = useRef<Element | null>(null);
  const setInspector = (open: boolean, trigger?: HTMLButtonElement) => {
    const origin = trigger?.ownerDocument.activeElement ?? null;
    inspectorIntent.run(open ? inspectorViewAssets : null, () => {
      if (open) setVisitedInspector(true);
      if (trigger) inspectorTrigger.current = trigger;
      focusOnOpen.current = origin;
      commitInspector(open);
    });
  };
  // 冷加载完成时面板还未挂载。只在手动打开的那次提交移交焦点。
  useLayoutEffect(() => {
    if (!inspector || !focusOnOpen.current) return;
    const origin = focusOnOpen.current;
    focusOnOpen.current = null;
    const trigger = inspectorTrigger.current;
    if (!trigger?.isConnected || trigger.ownerDocument.activeElement !== origin) return;
    const close = trigger.ownerDocument
      .getElementById(inspectorId)
      ?.querySelector<HTMLButtonElement>('[data-testid="note-inspector-close"]');
    if (close && !close.closest("[inert], [hidden]")) close.focus();
  }, [inspector, inspectorId]);

  const closeInspector = () => {
    setInspector(false);
    inspectorTrigger.current?.focus();
    inspectorTrigger.current = null;
  };
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("outline");
  const toggleInspector = (trigger: HTMLButtonElement) => {
    if (inspector || inspectorIntent.pending() || focusOnOpen.current) {
      inspectorTrigger.current = trigger;
      closeInspector();
      return;
    }
    setInspector(true, trigger);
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
  return {
    inspector,
    setInspector,
    inspectorTab,
    setInspectorTab,
    inspectorId,
    visitedInspector,
    closeInspector,
    toggleInspector,
    attachmentInspector,
  };
}

type InspectorOwner = ReturnType<typeof useNotesInspector>;

const commentEvents = notesFeature(() => import("@huhu/editor/rich"));

/** 正文和已访问的批注面板共享编辑器自己的事件源，不因挂载或隐藏附件而加载它。 */
export function useNotesInspectorComments(
  { inspector, inspectorTab, setInspector, setInspectorTab, visitedInspector }: InspectorOwner,
  scope: string | null,
  markdown: boolean,
  canStart: boolean,
) {
  const needed = scope !== null && (markdown || (visitedInspector && inspectorTab === "comments"));
  const commentsVisible = needed && inspector && inspectorTab === "comments";
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const command = useRef<(() => void) | null>(null);
  const startRequested = useRef(false);
  const visible = useRef(false);
  const loaded = useRef<ReturnType<typeof commentEvents.peek>>(undefined);

  useLayoutEffect(() => {
    if (!canStart) startRequested.current = false;
  }, [canStart]);

  useLayoutEffect(() => {
    visible.current = commentsVisible;
    if (!commentsVisible) loaded.current?.dismissOpenCommentThread();
  }, [commentsVisible]);

  useLayoutEffect(() => {
    setFailed(false);
    if (!needed) return;
    let current = true;
    let stopPosted: (() => void) | undefined;
    let stopOpened: (() => void) | undefined;
    const showComments = () => {
      if (!current) return;
      setInspector(true);
      setInspectorTab("comments");
    };
    // 冷加载期间的点击只交付给本次挂载，失败后的重试不重放旧选区。
    command.current = () => {
      startRequested.current = true;
    };
    void commentEvents.load().then(
      (events) => {
        if (!current) return;
        loaded.current = events;
        stopPosted = events.onCommentPosted(showComments);
        stopOpened = events.onCommentThreadOpened(showComments);
        if (!visible.current) events.dismissOpenCommentThread();
        const start = () => {
          showComments();
          events.startComment();
        };
        command.current = start;
        if (startRequested.current) {
          startRequested.current = false;
          start();
        }
      },
      () => {
        if (!current) return;
        startRequested.current = false;
        command.current = null;
        setFailed(true);
      },
    );
    return () => {
      current = false;
      startRequested.current = false;
      command.current = null;
      stopPosted?.();
      stopOpened?.();
    };
  }, [scope, needed, attempt]);

  return {
    needsEditor: needed,
    addComment: () => {
      if (canStart) command.current?.();
    },
    error: needed && failed && (
      <div role="alert">
        <p>无法加载批注。</p>
        <Button onClick={() => setAttempt((value) => value + 1)}>重试加载批注</Button>
      </div>
    ),
  };
}

export function useNotesInspectorHeadings(editorPort: RichEditorPort | null, docText: string, outlineVisible: boolean) {
  const headings = useMemo(
    () => (outlineVisible ? (editorPort?.getOutline(docText) ?? []) : []),
    [docText, editorPort, outlineVisible],
  );
  return headings;
}

interface InspectorDocument {
  selected: string | null;
  tab: DocTab | null;
  restrictedFile: boolean;
  inspectorActive: boolean;
  headings: readonly OutlineHeading[];
  every: { readonly data: readonly NoteRef[] | undefined };
  flushForComments(): Promise<boolean>;
  historyGeneration: number;
  editorPort: RichEditorPort | null;
  vaultId: string;
  vault: { readonly data: { readOnly: boolean } | undefined };
  openLinked(path: string): void;
  onNavigate: ModuleProps["onNavigate"];
}

/** Produce the same detail element, with the real session/focus callbacks. */
export function renderNotesInspector(
  { inspector, inspectorTab, setInspectorTab, inspectorId, visitedInspector, closeInspector }: InspectorOwner,
  {
    selected,
    tab,
    restrictedFile,
    inspectorActive,
    headings,
    every,
    flushForComments,
    historyGeneration,
    editorPort,
    vaultId,
    vault,
    openLinked,
    onNavigate,
  }: InspectorDocument,
) {
  const NoteInspector = inspectorViewAssets.peek()?.NoteInspector;
  return NoteInspector && visitedInspector && selected && tab?.kind === "file" && !restrictedFile ? (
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
}
