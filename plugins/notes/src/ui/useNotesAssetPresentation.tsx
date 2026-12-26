import { isKnowledgeWikiPath } from "@huhu/contracts";
import type { EditorAssetOpenOrigin } from "@huhu/editor/rich";
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { hasProtectedSegment } from "../shared/attachments.js";
import type { NoteRef } from "./NoteExplorer.js";
import {
  DocumentImageIntents,
  type DocumentImageIntent,
  type DocumentImageSource,
} from "./viewers/document-image-intents.js";

const DocumentImageViewer = lazy(() =>
  import("./viewers/ImageAndUnknown.js").then(({ ImageView }) => ({ default: ImageView })),
);

interface NotesAssetPresentationOptions {
  vaultId: string;
  generation: unknown;
  documentSourceKey: string | null;
  selected: string | null;
  active: boolean;
  paneActive: boolean;
  knowledgeView: "files" | "wiki" | "memory";
  restrictedFile: boolean;
  documentCanRead: boolean;
  vaultRef: RefObject<string>;
  notesRoot: RefObject<HTMLDivElement | null>;
  fileRefs: readonly NoteRef[];
}

/** The Notes shell owns tabs, editors, and file actions. This owner controls only
 * attachment presentation: a tree/file open intent and the document image overlay.
 * The overlay remains at the original sibling position in the mounted Notes root.
 */
export function useNotesAssetPresentation({
  vaultId,
  generation,
  documentSourceKey,
  selected,
  active,
  paneActive,
  knowledgeView,
  restrictedFile,
  documentCanRead,
  vaultRef,
  notesRoot,
  fileRefs,
}: NotesAssetPresentationOptions) {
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

  useLayoutEffect(() => {
    if (
      viewerOpenIntent &&
      (viewerOpenIntent.vaultId !== vaultId || viewerOpenIntent.path !== selected || restrictedFile)
    ) {
      ++viewerSequence.current;
      setViewerOpenIntent(null);
    }
  }, [viewerOpenIntent, vaultId, selected, restrictedFile]);
  const documentImageSource = useMemo<DocumentImageSource>(
    () => ({
      vaultId,
      generation,
      key: documentSourceKey,
      path: selected,
      active: active && paneActive && knowledgeView === "files" && !restrictedFile,
      canRead: documentCanRead,
    }),
    [
      vaultId,
      generation,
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

  const prepareViewerOpen = (path: string, restricted: boolean, presentation: "detail" | "catalog") => {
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
  };

  /** Use the existing document asset open action, without remounting its editor or moving its cursor. */
  const openDocumentResource = (
    source: DocumentImageSource,
    target: string,
    captured: EditorAssetOpenOrigin | undefined,
    openLinked: (path: string) => void,
  ) => {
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

  const renderDocumentImageOverlay = (
    openNote: (path: string, restricted?: boolean, presentation?: "detail" | "catalog") => void,
    openLinked: (path: string) => void,
  ) =>
    liveDocumentImage ? (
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
    ) : null;

  return {
    viewerOpenIntent,
    documentImageSource,
    prepareViewerOpen,
    openDocumentResource,
    renderDocumentImageOverlay,
  };
}
