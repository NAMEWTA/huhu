import { useCrossfadePaneActive } from "@huhu/ui";
import {
  browserSessionLifetime,
  ModuleReadsActive,
  useEngine,
  useEngineEvents,
  type EngineClient,
} from "@huhu/workbench";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import type { Book, BookList } from "../shared/books.js";
import type { RecordView } from "../shared/entries.js";
import type { ReferenceView } from "../shared/references.js";

type ViewIntent = {
  generation: number;
  vaultId: string;
  display: string;
  lifetime: AbortSignal | undefined;
  bookId: string;
  bookRevision: string;
  recordId: string;
  recordRevision: string;
};
const retiring = new WeakMap<EngineClient, ViewIntent>();

function displayScope(engine: EngineClient) {
  const host = engine.endpoint.host;
  return host.kind === "desktop" ? "desktop" : JSON.stringify([host.sessionId, host.draftScopeId, host.generation]);
}

function isCurrent(engine: EngineClient, intent: ViewIntent) {
  const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
  return (
    engine.connectionGeneration === intent.generation &&
    engine.vaultId === intent.vaultId &&
    displayScope(engine) === intent.display &&
    lifetime === intent.lifetime &&
    !lifetime?.aborted
  );
}

function remember(engine: EngineClient, book: Book, row: RecordView) {
  // One ordinary route identity, not the record, title, amount, references, draft
  // or permissions. Only the same synchronous policy-remount turn may take it.
  const intent: ViewIntent = {
    generation: engine.connectionGeneration,
    vaultId: engine.vaultId,
    display: displayScope(engine),
    lifetime: browserSessionLifetime(engine.endpoint)?.signal,
    bookId: book.id,
    bookRevision: book.revision,
    recordId: row.record.id,
    recordRevision: row.record.revision,
  };
  if (!isCurrent(engine, intent)) return;
  retiring.set(engine, intent);
  queueMicrotask(() => {
    if (retiring.get(engine) === intent) retiring.delete(engine);
  });
}

function take(engine: EngineClient) {
  const intent = retiring.get(engine);
  retiring.delete(engine);
  return intent && isCurrent(engine, intent) ? intent : undefined;
}

/** Fresh read-only route recovery. Never copy a previous financial dialog or its disclosure state. */
export function useFinancialRecordRoute(book: Book, readOnly: boolean) {
  const engine = useEngine();
  const readsActive = useContext(ModuleReadsActive);
  const paneActive = useCrossfadePaneActive();
  const active = readsActive && paneActive;
  const [record, setRecord] = useState<RecordView>();
  const recovering = useRef<AbortController | undefined>(undefined);
  function choose(row: RecordView | undefined) {
    recovering.current?.abort();
    setRecord(row);
  }

  useEngineEvents((event) => {
    if (event.type !== "knowledge.policyChanged") return;
    recovering.current?.abort();
    if (active && record) remember(engine, book, record);
  });

  useLayoutEffect(() => {
    if (!active) return;
    const intent = take(engine);
    if (!intent || intent.bookId !== book.id || intent.bookRevision !== book.revision) return;

    const controller = new AbortController();
    recovering.current = controller;
    const signal = controller.signal;
    const stop = () => controller.abort();
    const timer = setTimeout(stop, 5_000);
    // Any new real input takes precedence over a late optional modal reopen.
    document.addEventListener("pointerdown", stop, true);
    document.addEventListener("keydown", stop, true);
    const unsubscribe = engine.onSessionObservation((event) => {
      if (!event || event.type === "knowledge.policyChanged" || event.type === "engine.closing") stop();
    });
    const cleanup = () => {
      signal.removeEventListener("abort", cleanup);
      clearTimeout(timer);
      document.removeEventListener("pointerdown", stop, true);
      document.removeEventListener("keydown", stop, true);
      unsubscribe();
      if (recovering.current === controller) recovering.current = undefined;
    };
    // Even a stalled read implementation must release listeners and the handoff at the deadline.
    signal.addEventListener("abort", cleanup, { once: true });
    const current = () => !signal.aborted && recovering.current === controller && isCurrent(engine, intent);
    let epoch: string | undefined;
    let readEpoch: string | undefined;
    const observe = (mark: { epoch: string } | undefined) => {
      readEpoch = mark?.epoch;
    };
    const qualified = () => {
      if (!current() || !readEpoch || (epoch && epoch !== readEpoch)) return false;
      epoch = readEpoch;
      readEpoch = undefined;
      return true;
    };
    void (async () => {
      // Existing authenticated read owners; never write, auto-link, change scope,
      // navigate or restore a picker. Fresh responses only, with one epoch.
      const list = await engine.call<BookList>("ledger.books.list", {}, { signal, observeCursor: observe });
      if (!qualified() || list.readOnly !== readOnly || list.activeBookId !== book.id) return;
      const currentBook = list.books.find(({ id }) => id === book.id);
      if (!currentBook || currentBook.revision !== book.revision || currentBook.status !== book.status) return;
      const row = await engine.call<RecordView>(
        "ledger.records.get",
        { bookId: book.id, recordId: intent.recordId },
        { signal, observeCursor: observe },
      );
      if (!qualified() || row.record.id !== intent.recordId || row.record.revision !== intent.recordRevision) return;
      const own = { kind: "record" as const, id: intent.recordId };
      const references = await engine.call<{ rows: ReferenceView[] }>(
        "ledger.references.list",
        { bookId: book.id, owner: own },
        { signal, observeCursor: observe },
      );
      if (!qualified() || !references.rows.every(({ owner }) => owner.kind === own.kind && owner.id === own.id)) return;
      // The new FinancialNotes mounts normally and queries its own live reference
      // data. Only this fresh, currently authorized row controls its identity.
      setRecord(row);
    })()
      .catch(() => {
        /* Denied, missing, canceled or unknown reads leave the modal closed. */
      })
      .finally(cleanup);
    return () => {
      stop();
      cleanup();
    };
  }, [active, engine, book.id, book.revision, book.status, readOnly]);

  return [record, choose] as const;
}
