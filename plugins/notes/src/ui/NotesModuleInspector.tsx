import type { DocTab } from "@huhu/contracts";
import type { RichEditorPort, OutlineHeading } from "@huhu/editor/rich";
import { Button } from "@huhu/ui";
import type { ModuleProps } from "@huhu/workbench";
import { PanelRight } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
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

/** 订阅正文或批注面板实际使用的事件源。隐藏的清退只能复用已请求的模块。 */
export function useNotesInspectorComments(
  { inspector, inspectorTab, setInspector, setInspectorTab, visitedInspector }: InspectorOwner,
  inspectable: boolean,
  markdown: boolean,
) {
  const needed = markdown || (inspectable && visitedInspector && inspectorTab === "comments");
  const requested = useRef<Promise<typeof import("@huhu/editor/rich")> | null>(null);
  /** 工具栏“添加批注”：触发 OK 的选区入口（选区 / 取消 / 上下文冻结都在编辑器里；引用文字在已保存文本上由引擎解析）。 */
  const addComment = () => {
    setInspector(true);
    setInspectorTab("comments");
    void import("@huhu/editor/rich").then((m) => m.startComment());
  };
  // 发布或从正文打开批注时，显示详情栏的批注页。
  useEffect(() => {
    if (!needed) return;
    let off: (() => void) | null = null;
    let live = true;
    requested.current = import("@huhu/editor/rich");
    void requested.current.then((m) => {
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
  }, [needed]);
  const commentsVisible = needed && inspector && inspectorTab === "comments";
  useEffect(() => {
    if (commentsVisible || !requested.current) return;
    let live = true;
    void requested.current.then((m) => {
      if (live) m.dismissOpenCommentThread();
    });
    return () => {
      live = false;
    };
  }, [commentsVisible, needed]);
  return addComment;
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
