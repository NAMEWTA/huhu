import { Button, Dialog } from "@huhu/ui";
import { host, useEngine } from "@huhu/workbench";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DocumentSession, SessionSnapshot } from "./documents/DocumentSession.js";
import { NoteReviewDiff } from "./documents/NoteReviewDiff.js";

export type NoteVersionSelection = { kind: "saved"; id: string; label: string };
type Loaded = {
  owner: ReturnType<typeof useEngine>;
  selection: NoteVersionSelection;
  session: DocumentSession;
  before: string;
  snapshot: SessionSnapshot;
};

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
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const attempt = useRef(0);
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
    setFailed(false);
    setLoaded(null);
    void (async () => {
      const snapshot = await session.captureComparison(isCurrent);
      if (!snapshot || !isCurrent()) return;
      const result = await engine.call<{ kind: string; id: string; text: string }>(
        "git.history",
        { request: { kind: "document-saved", path, entryId: selection.id } },
        { signal: controller.signal },
      );
      if (!isCurrent()) return;
      if (result.kind !== "document-saved" || result.id !== selection.id || typeof result.text !== "string")
        throw Error("所选版本不再可用");
      setLoaded({ owner: engine, session, selection, before: result.text, snapshot });
    })().catch(() => {
      if (isCurrent()) setFailed(true);
    });
    return () => {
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
      onClose={onClose}
      actions={<Button onClick={onClose}>返回文稿</Button>}
    >
      {failed ? (
        <>
          <p role="alert">无法读取此文件的所选版本。</p>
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
