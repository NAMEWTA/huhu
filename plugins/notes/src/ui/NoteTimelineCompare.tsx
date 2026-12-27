import { Button, Dialog } from "@huhu/ui";
import { host, useEngine, type EngineClient } from "@huhu/workbench";
import { ComparisonFocus } from "./documents/comparison-focus.js";
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DocumentSession, SessionSnapshot } from "./documents/DocumentSession.js";
import { NoteReviewDiff } from "./documents/NoteReviewDiff.js";

import type { HistoryFileContent } from "@huhu/contracts/git-history";
export type NoteVersionSelection =
  | { kind: "saved"; id: string; label: string }
  | { kind: "git"; id: string; head: string; limit: number; cursor?: string; label: string };
type Loaded = {
  owner: ReturnType<typeof useEngine>;
  selection: NoteVersionSelection;
  session: DocumentSession;
  before: string;
  snapshot: SessionSnapshot;
};

// Both the list and the selected body are imperative reads. Their replies can beat plugin rediscovery.
export function watchHistoryAccess(engine: EngineClient, controller: AbortController, retire: () => void) {
  return engine.onSessionObservation((event) => {
    if (controller.signal.aborted || (event && event.vaultId !== engine.vaultId)) return;
    if (
      !event ||
      event.type === "knowledge.policyChanged" ||
      event.type === "engine.closing" ||
      (event.type === "plugin.stateChanged" &&
        "id" in event.payload &&
        (event.payload.id === "versioning" || event.payload.id === "notes") &&
        "state" in event.payload &&
        event.payload.state !== "active")
    ) {
      controller.abort();
      retire();
    }
  });
}

/** The historical bytes belong to this selection only. Never acquire another editor or place its body into a query cache. */
export function NoteTimelineCompare({
  path,
  session,
  selection,
  onClose,
}: {
  path: string;
  session: DocumentSession;
  selection: NoteVersionSelection;
  onClose(): void;
}) {
  const engine = useEngine();
  const live = useSyncExternalStore(session.subscribe, session.getComparisonSnapshot, session.getComparisonSnapshot);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState("");
  const [retry, setRetry] = useState(0);
  const attempt = useRef(0);
  const resolveEditorFocus = useContext(ComparisonFocus),
    returnFocus = useRef<HTMLElement | null>(null);
  const returnToDocument = () => {
    returnFocus.current =
      session.getComparisonSnapshot() && session.id.path === path ? (resolveEditorFocus?.() ?? null) : null;
    onClose();
  };
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const eligible = live !== null && session.id.path === path && session.id.vaultId === engine.vaultId;
  useEffect(() => {
    if (!eligible) {
      onCloseRef.current();
      return;
    }
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted && session.getComparisonSnapshot() !== null;
    const unsubscribe = watchHistoryAccess(engine, controller, () => {
      attempt.current++;
      onCloseRef.current();
    });
    setFailed("");
    setLoaded(null);
    void (async () => {
      const snapshot = await session.captureComparison(isCurrent);
      if (!isCurrent()) return;
      if (!snapshot) {
        setFailed("当前文稿已变化，请重新获取快照。");
        return;
      }
      let before: string;
      if (selection.kind === "saved") {
        const result = await engine.call<{ text: string }>(
          "history.read",
          { path, entryId: selection.id, currentDocument: true },
          { signal: controller.signal },
        );
        if (typeof result.text !== "string") throw Error("所选版本不再可用");
        before = result.text;
      } else {
        const result = await engine.call<{ kind: string; id: string; content: HistoryFileContent }>(
          "git.history",
          {
            request: {
              kind: "document-file",
              path,
              limit: selection.limit,
              id: selection.id,
              head: selection.head,
              ...(selection.cursor ? { cursor: selection.cursor } : {}),
            },
          },
          { signal: controller.signal },
        );
        if (!isCurrent()) return;
        if (result.kind !== "document-file" || result.id !== selection.id) throw Error("所选版本不再可用");
        if (result.content.kind !== "text") {
          setFailed(
            {
              absent: "该提交中没有此文件。",
              binary: "所选版本是二进制文件，无法显示文本比较。",
              truncated: "所选文本超出安全预览大小。",
              restricted: "此文件的所选版本不可读。",
              unavailable: "所选文件版本不可用。",
            }[result.content.kind],
          );
          return;
        }
        before = result.content.text;
      }
      if (isCurrent()) setLoaded({ owner: engine, session, selection, before, snapshot });
    })().catch(() => {
      if (isCurrent()) setFailed("无法读取此文件的所选版本。");
    });
    return () => {
      unsubscribe();
      attempt.current++;
      controller.abort();
    };
  }, [engine, engine.connectionGeneration, path, selection, session, eligible, retry]);
  if (!eligible || !live) return null;
  const shown =
    loaded?.owner === engine && loaded.session === session && loaded.selection === selection ? loaded : null;
  const changed =
    shown &&
    (shown.snapshot.dirtyRevision !== live.dirtyRevision ||
      shown.snapshot.baseVersion !== live.baseVersion ||
      shown.snapshot.hasUnsaved !== live.hasUnsaved ||
      shown.snapshot.writeUnconfirmed !== live.writeUnconfirmed);
  async function refresh() {
    if (!shown) return;
    const generation = ++attempt.current;
    const snapshot = await session.captureComparison(() => attempt.current === generation).catch(() => null);
    if (!snapshot || attempt.current !== generation || !session.getComparisonSnapshot()) return;
    setLoaded((value) => (value === shown ? { ...value, snapshot } : value));
  }
  return (
    <Dialog
      open
      wide
      title="所选版本与当前文稿"
      testId="note-timeline-comparison"
      returnFocusRef={returnFocus}
      onClose={returnToDocument}
      actions={<Button onClick={returnToDocument}>返回文稿</Button>}
    >
      {failed ? (
        <>
          <p role="alert">{failed}</p>
          <Button onClick={() => setRetry((n) => n + 1)}>重试读取所选版本</Button>
        </>
      ) : shown ? (
        <>
          {changed && (
            <p role="status">
              文稿已变化，当前仍显示先前快照。<Button onClick={() => void refresh()}>刷新文稿快照</Button>
            </p>
          )}
          <NoteReviewDiff
            path={path}
            before={shown.before}
            after={shown.snapshot.text}
            writeClipboard={host()?.copyText}
            comparison={{
              labels: [
                selection.label,
                shown.snapshot.writeUnconfirmed
                  ? "当前文稿（写入未确认）"
                  : shown.snapshot.hasUnsaved
                    ? "当前文稿（未保存）"
                    : "当前文稿（已保存）",
              ],
            }}
          />
        </>
      ) : (
        <p role="status">正在读取所选版本与文稿快照…</p>
      )}
    </Dialog>
  );
}
