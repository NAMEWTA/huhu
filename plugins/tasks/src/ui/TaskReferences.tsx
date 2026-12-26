import { createCompactReferenceCatalog, type CompactReferenceResolution } from "@huhu/editor/compact-reference";
import {
  browserSessionLifetime,
  queryKey,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  useReferenceIndex,
  type ReferenceIndex,
} from "@huhu/workbench";
import { createContext, memo, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const snapshot = "vault.indexSnapshot";
// Run details can also be shown outside Tasks. Only the workbench retains a read.
const ReferenceScope = createContext<number | null | undefined>(undefined);

function KeepPendingSnapshot() {
  // A disabled observer keeps the last editor's in-flight read alive without
  // starting a read or participating in active refetches.
  useCapability(snapshot, {}, { enabled: false });
  return null;
}

export function TaskReferenceScope({ active, children }: { active: boolean; children: ReactNode }) {
  const engine = useEngine();
  const qc = useQueryClient();
  const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
  const [epoch, setEpoch] = useState(0);
  const [closed, setClosed] = useState<number>();
  const generation = engine.connectionGeneration;
  const available = active && closed !== generation && !lifetime?.aborted;

  // EngineSession owns the connection generation and resets observed snapshots
  // before publishing policy changes. A second reset here would schedule a
  // trailing fetch and discard the result of the first authorized read.
  useEngineEvents((event) => {
    if (event.type === "engine.closing") setClosed(generation);
  });

  useLayoutEffect(() => {
    if (!available) return;
    const stop = () => setClosed(generation);
    lifetime?.addEventListener("abort", stop);
    // Explicit eviction can still detach observers from a replacement of the same key.
    const { queryHash } = qc.defaultQueryOptions({ queryKey: queryKey(engine.vaultId, snapshot) });
    const unsubscribe = qc.getQueryCache().subscribe((event) => {
      if (event.type === "removed" && event.query.queryHash === queryHash) setEpoch((value) => value + 1);
    });
    return () => {
      lifetime?.removeEventListener("abort", stop);
      unsubscribe();
    };
  }, [available, engine, generation, lifetime, qc]);

  return (
    <ReferenceScope.Provider value={available ? epoch : null}>
      {available && <KeepPendingSnapshot key={epoch} />}
      {children}
    </ReferenceScope.Provider>
  );
}

type References = Pick<ReferenceIndex, "pages" | "search" | "status" | "retry">;
const emptyPages: References["pages"] = [];
const Subscribe = memo(function Subscribe({ publish }: { publish(value: References | null): void }) {
  const scoped = useContext(ReferenceScope) !== undefined;
  const { pages, search, status, retry } = useReferenceIndex();
  // Invalidate the stable search in the event itself. Query notifications for
  // the scope's reset are batched and may arrive after a selection attempt.
  useEngineEvents((event) => {
    if (scoped && (event.type === "knowledge.policyChanged" || event.type === "engine.closing")) publish(null);
  });
  useLayoutEffect(() => {
    publish({ pages, search, status, retry });
    return () => publish(null);
  }, [pages, search, status, retry, publish]);
  return null;
});

// Keep the editor, its port and its stable completion callback mounted while
// starting or replacing only the subscription.
export function useTaskReferences(ready: boolean) {
  const epoch = useContext(ReferenceScope);
  const [value, setValue] = useState<References | null>(null);
  const current = useRef<References | null>(null);
  const enabled = ready && epoch !== null;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const publish = useCallback((next: References | null) => {
    current.current = next;
    setValue(next);
  }, []);
  const search = useCallback<References["search"]>(
    (query) => (enabledRef.current && current.current?.status === "ready" ? current.current.search(query) : []),
    [],
  );
  const resolve = useCallback((target: string): CompactReferenceResolution => {
    const selected = enabledRef.current ? current.current : null;
    if (!selected) return { state: "loading" };
    if (selected.status !== "ready") return { state: selected.status };
    return createCompactReferenceCatalog(selected.pages).resolve(target);
  }, []);
  const status = enabled ? (value?.status ?? "loading") : "unavailable";
  const pages = status === "ready" ? (value?.pages ?? emptyPages) : emptyPages;
  return {
    pages,
    search,
    status,
    resolve,
    retry: () => {
      if (enabledRef.current) current.current?.retry();
    },
    subscription: enabled && <Subscribe key={epoch} publish={publish} />,
  };
}
