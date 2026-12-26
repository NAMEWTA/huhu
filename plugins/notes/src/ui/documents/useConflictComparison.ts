import { useRetainedValue } from "@huhu/ui";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { DocumentSession, SessionSnapshot } from "./DocumentSession.js";

const noSubscribe = () => () => undefined;
const noSnapshot = () => null;

function isConflict(snapshot: SessionSnapshot | null): snapshot is SessionSnapshot {
  return !!snapshot?.loaded && snapshot.state === "conflict" && snapshot.hasUnsaved;
}

type DiskReader = Pick<DocumentSession, "getComparisonSnapshot" | "getSnapshot" | "readDisk">;

/** Only a current, still conflicting document may accept a disk-preview read. */
export async function readConflictComparison(
  session: DiskReader,
  current: () => boolean,
  accept: (before: string, baseVersion: string) => void,
  failed: (error: unknown) => void,
  prepare?: () => void,
): Promise<void> {
  const initial = session.getComparisonSnapshot();
  if (!current() || !isConflict(initial)) return;
  const relevant = () => {
    if (!current()) return false;
    const latest = session.getSnapshot();
    return isConflict(latest) && latest.baseVersion === initial.baseVersion;
  };
  prepare?.();
  try {
    const before = await session.readDisk();
    if (relevant() && isConflict(session.getComparisonSnapshot())) accept(before, initial.baseVersion);
  } catch (error) {
    if (relevant() && !(error instanceof Error && error.name === "AbortError")) failed(error);
  }
}

type ReadOwner = { session: DocumentSession | null; path: string; view: string };
type Comparison = { owner: ReadOwner; baseVersion: string; before: string };

/** The view owns read intent and retained display only, never the document or its writer. */
export function useConflictComparison(
  session: DocumentSession | null,
  path: string,
  view: string,
  snap: SessionSnapshot,
) {
  const candidate = isConflict(snap) ? session : null;
  const live = useSyncExternalStore(
    candidate?.subscribe ?? noSubscribe,
    candidate?.getComparisonSnapshot ?? noSnapshot,
    candidate?.getComparisonSnapshot ?? noSnapshot,
  );
  const eligible = isConflict(live);
  const version = live?.baseVersion;
  const committed = useRef<ReadOwner | null>(null);
  const attempt = useRef(0);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const close = useCallback(() => {
    const ticket = ++attempt.current;
    setComparison(null);
    return ticket;
  }, []);

  useLayoutEffect(() => {
    const owner = { session, path, view };
    committed.current = owner;
    close();
    return () => {
      if (committed.current === owner) committed.current = null;
      attempt.current++;
    };
  }, [session, path, view, eligible, version, close]);

  const isCurrent = (ticket: number) =>
    attempt.current === ticket &&
    committed.current?.session === session &&
    committed.current?.path === path &&
    committed.current?.view === view;

  const read = async (failed: (error: unknown) => void, prepare?: () => void) => {
    if (!session || !committed.current) return;
    const owner = committed.current;
    const ticket = close();
    await readConflictComparison(
      session,
      () => isCurrent(ticket) && committed.current === owner,
      (before, baseVersion) => setComparison({ owner, before, baseVersion }),
      failed,
      prepare,
    );
  };
  const matches = (value: Comparison | null): value is Comparison =>
    !!value &&
    eligible &&
    value.owner === committed.current &&
    value.owner.session === session &&
    value.owner.path === path &&
    value.owner.view === view &&
    value.baseVersion === version;
  const active = matches(comparison) ? comparison : null;
  const retained = useRetainedValue(active);
  return {
    open: active !== null,
    presentedDiff: matches(retained) ? retained.before : null,
    read,
    close,
    isCurrent,
  };
}
