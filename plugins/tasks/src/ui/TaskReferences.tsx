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
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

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
  const [connection, setConnection] = useState(engine);
  const [epoch, setEpoch] = useState(0);
  const [closed, setClosed] = useState<number>();
  const generation = engine.connectionGeneration;
  const available = active && connection === engine && closed !== generation && !lifetime?.aborted;

  // EngineProvider reuses its QueryClient across endpoints of the same vault.
  // Drop the old observers before resetting that exact query and admitting readers.
  useEffect(() => {
    if (connection === engine) return;
    if (connection.vaultId === engine.vaultId)
      void qc.resetQueries({ queryKey: queryKey(engine.vaultId, snapshot), exact: true });
    setConnection(engine);
  }, [connection, engine, qc]);

  useEngineEvents((event) => {
    if (event.type === "engine.closing") setClosed(generation);
    if (event.type === "knowledge.policyChanged") {
      void qc.resetQueries({ queryKey: queryKey(engine.vaultId, snapshot), exact: true });
    }
  });

  useLayoutEffect(() => {
    if (!available) return;
    const stop = () => setClosed(generation);
    lifetime?.addEventListener("abort", stop);
    // Browser resync removes the Query. Existing observers otherwise keep their
    // detached result and never subscribe to the replacement under the same key.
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

type References = Pick<ReferenceIndex, "pages" | "search">;
const emptyPages: References["pages"] = [];
const Subscribe = memo(function Subscribe({ publish }: { publish(value: References | null): void }) {
  const scoped = useContext(ReferenceScope) !== undefined;
  const { pages, search } = useReferenceIndex();
  // Invalidate the stable search in the event itself. Query notifications for
  // the scope's reset are batched and may arrive after a selection attempt.
  useEngineEvents((event) => {
    if (scoped && event.type === "knowledge.policyChanged") publish(null);
  });
  useLayoutEffect(() => {
    publish({ pages, search });
    return () => publish(null);
  }, [pages, search, publish]);
  return null;
});

// Keep the editor, its port and its stable completion callback mounted while
// starting or replacing only the subscription.
export function useTaskReferences(ready: boolean) {
  const epoch = useContext(ReferenceScope);
  const [pages, setPages] = useState(emptyPages);
  const current = useRef<References["search"] | null>(null);
  const enabled = ready && epoch !== null;
  const publish = useCallback((value: References | null) => {
    current.current = value?.search ?? null;
    setPages(value?.pages ?? emptyPages);
  }, []);
  const search = useCallback<References["search"]>((query) => current.current?.(query) ?? [], []);
  return {
    pages: enabled ? pages : emptyPages,
    search,
    subscription: enabled && <Subscribe key={epoch} publish={publish} />,
  };
}
