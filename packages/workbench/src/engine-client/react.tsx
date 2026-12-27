import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import type { HuhuEvent } from "@huhu/contracts";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { dashboardSession } from "../home/dashboard-session.js";
import { type EventCursor, browserSessionLifetime, EngineClient, EventStream, type EngineEndpoint } from "./client.js";
import {
  businessDay,
  clearMailCacheReadState,
  refreshDay,
  invalidateForEvent,
  invalidateVaultQueries,
  observeRead,
  reconcileSnapshots,
  queryKey,
} from "./query.js";

const Ctx = createContext<EngineClient | null>(null);
/** Keep invalidations on parked panels, but postpone fetching until they become visible. */
export const ModuleReadsActive = createContext(true);
const EventsCtx = createContext<{ subscribe(fn: (e: HuhuEvent) => void): () => void } | null>(null);

export type EngineEventStreamState = "connecting" | "connected" | "reconnecting";
function eventStreamObservation() {
  let state: EngineEventStreamState = "connecting";
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: EngineEventStreamState) {
      if (next === state) return;
      state = next;
      for (const listener of Array.from(listeners)) listener();
    },
  };
}
const StreamCtx = createContext<ReturnType<typeof eventStreamObservation> | null>(null);
const initialStreamState = (): EngineEventStreamState => "connecting";
const inactiveStream = () => () => undefined;

/** Read the existing EngineSession event-stream state. No additional WS or heartbeat. */
export function useEngineEventStreamState(): EngineEventStreamState {
  const stream = useContext(StreamCtx);
  return useSyncExternalStore(
    stream?.subscribe ?? inactiveStream,
    stream?.getSnapshot ?? initialStreamState,
    initialStreamState,
  );
}

/** 订阅 Engine 事件（例如主机密钥提示）。组件卸载时自动取消。 */
export function useEngineEvents(handler: (e: HuhuEvent) => void): void {
  const bus = useContext(EventsCtx);
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => bus?.subscribe((e) => ref.current(e)), [bus]);
}

/** 在没有 EngineProvider 的位置（引擎尚未连接时的外壳）取不到客户端，返回 null。 */
export function useOptionalEngine(): EngineClient | null {
  return useContext(Ctx);
}

export function useEngine(): EngineClient {
  const c = useContext(Ctx);
  if (!c) throw new Error("EngineProvider 缺失");
  return c;
}

export type EngineProviderProps = (
  | { endpoint: EngineEndpoint; client?: never }
  | { client: EngineClient; endpoint?: never }
) & {
  children: ReactNode;
  onConnection?(s: "connected" | "reconnecting", retry?: () => void): void;
  commitBoundary?(update: () => void): void;
};

/** 提供 Engine 客户端与 React Query；事件到达时让相关查询失效。 */
export function EngineProvider(props: EngineProviderProps) {
  const { endpoint, client: supplied, ...rest } = props;
  const client = useMemo(() => supplied ?? new EngineClient(endpoint!), [supplied, endpoint]);
  return <EngineSession key={client.connectionGeneration} client={client} {...rest} />;
}

const commitImmediately = (update: () => void) => update();
function EngineSession({
  client,
  children,
  onConnection,
  commitBoundary = commitImmediately,
}: EngineProviderProps & { client: EngineClient }) {
  const endpoint = client.endpoint;
  const lifetime = browserSessionLifetime(endpoint)?.signal;
  const dashboard = dashboardSession(client);
  useLayoutEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (!dashboard.pending()) return;
      event.preventDefault();
      event.returnValue = true;
    };
    if (endpoint.host.kind === "browser") window.addEventListener("beforeunload", protect);
    return () => {
      window.removeEventListener("beforeunload", protect);
      dashboard.boundary();
      client.resetDiscovery();
      client.observeSession();
    };
  }, [dashboard, client, endpoint]);
  const notify = useRef(onConnection);
  useLayoutEffect(() => {
    notify.current = onConnection;
  }, [onConnection]);
  const listeners = useMemo(() => new Set<(e: HuhuEvent) => void>(), []);
  const streamObservation = useMemo(eventStreamObservation, []);
  const bus = useMemo(
    () => ({
      subscribe: (fn: (e: HuhuEvent) => void) => {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
    }),
    [listeners],
  );
  const qc = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: 5_000,
            // Focus, wake and online are reconciled below against stream health, even inside staleTime.
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
          },
        },
      }),
    [],
  );
  const subscribe = useMemo(
    () => (changed: () => void) => {
      const revoke = () =>
        commitBoundary(() => {
          dashboard.boundary();
          client.resetDiscovery();
          client.observeSession();
          qc.clear();
          changed();
        });
      lifetime?.addEventListener("abort", revoke);
      return () => lifetime?.removeEventListener("abort", revoke);
    },
    [qc, lifetime, commitBoundary, dashboard, client],
  );
  const revoked = useSyncExternalStore(
    subscribe,
    () => !!lifetime?.aborted,
    () => false,
  );
  useEffect(() => {
    if (revoked) return;
    const { vaultId } = endpoint;
    let refreshes = new AbortController();
    let first = true;
    const publish = (event: HuhuEvent) => {
      // Lifetime observers have no pane to mount; receive the same event after
      // any synchronous purge and before component listeners.
      // A pane mounted by a listener starts with the next event.
      const current = Array.from(listeners);
      client.observeSession(event);
      for (const listener of current) listener(event);
    };
    const refresh = () => {
      if (lifetime?.aborted) return;
      client.reconcileSnapshot();
      void invalidateVaultQueries(qc, vaultId, refreshes.signal);
    };
    const purge = (safeOnly: boolean, recovering = false) => {
      const cache = qc.getQueryCache();
      // Knowledge changes do not affect workbench metadata. Refresh it in place without losing write status.
      const metadata = cache.find({ queryKey: queryKey(vaultId, "vault.info", { view: "metadata" }), exact: true });
      const data = metadata?.state.data as VaultMetadata | undefined;
      const fields = ["view", "id", "name", "readOnly", "indexing", "formatVersion"];
      const keepMetadata =
        data?.view === "metadata" &&
        data.id === vaultId &&
        typeof data.readOnly === "boolean" &&
        Object.keys(data).every((key) => fields.includes(key));
      for (const query of cache.findAll({ queryKey: [vaultId] })) {
        if (query === metadata && keepMetadata) continue;
        const name = String(query.queryKey[1]);
        if (recovering && ["home.dashboard.get", "home.habits.get", "home.focus.get", "vault.info"].includes(name))
          continue;
        if (
          name.startsWith("safe.") ||
          (!safeOnly && /^(?:notes|vault|archives|knowledge|memory|wiki|home|comments|ledger\.references)\./.test(name))
        ) {
          if (query.getObserversCount()) query.reset();
          else cache.remove(query);
        }
      }
    };
    const resync = (gap?: EventCursor, eventContinuityLost = false) => {
      if (lifetime?.aborted) return;
      refreshes.abort();
      refreshes = new AbortController();
      commitBoundary(() => {
        client.resetDiscovery();
        dashboard.boundary(gap);
        client.observeSession();
        purge(false);
        if (eventContinuityLost) clearMailCacheReadState(qc, vaultId);
        publish({
          id: "knowledge-resync",
          vaultId,
          at: new Date().toISOString(),
          type: "knowledge.policyChanged",
          payload: {},
        });
      });
      refresh();
      void dashboard.resume(client, qc);
    };
    // A network interruption is not a revocation. Drop restricted query data on Web,
    // but keep the mounted dashboard and its original pending write key.
    const recover = () => {
      commitBoundary(() => {
        client.observeSession();
        if (endpoint.host.kind === "browser") purge(false, true);
      });
      refresh();
    };
    let today: string | undefined,
      serverDay: string | undefined,
      hiddenDay = false,
      needsBaseline = false;
    let waking = false;
    function checkDay(serverTime?: number) {
      if (lifetime?.aborted || refreshes.signal.aborted) return;
      const local = businessDay(qc, vaultId);
      const remote = serverTime === undefined ? undefined : businessDay(qc, vaultId, serverTime);
      const changed = local !== today || needsBaseline || !!(remote && remote !== (serverDay ?? local));
      today = local;
      if (remote) serverDay = remote;
      needsBaseline = !local;
      if (document.visibilityState === "hidden") {
        hiddenDay ||= changed;
        return;
      }
      if ((local && (changed || hiddenDay)) || (!local && serverTime === undefined))
        void refreshDay(qc, vaultId, refreshes.signal);
      hiddenDay = false;
    }
    const stream = new EventStream(endpoint, {
      onHeartbeat: checkDay,
      onEvent: (e) => {
        if (lifetime?.aborted) return;
        if (e.type === "engine.closing") {
          refreshes.abort();
          void qc.cancelQueries({ queryKey: [vaultId] });
        }
        if (e.type === "knowledge.policyChanged") {
          resync();
          return;
        }
        if (e.type === "safe.locked") {
          commitBoundary(() => {
            purge(true);
            publish(e);
          });
          void invalidateForEvent(qc, vaultId, e, refreshes.signal);
          return;
        }
        const scope = refreshes.signal;
        const refreshed = invalidateForEvent(qc, vaultId, e, scope);
        if (
          e.type === "entity.changed" &&
          "kind" in e.payload &&
          e.payload.kind === "settings" &&
          "id" in e.payload &&
          e.payload.id === "date-time-zone"
        ) {
          today = serverDay = undefined;
          needsBaseline = true;
          void refreshed.then(() => {
            if (scope.aborted) return;
            today = businessDay(qc, vaultId);
            needsBaseline = !today;
          });
        }
        publish(e);
      },
      onResync: (gap) => resync(gap, true),
      onState: (state, hello) => {
        if (lifetime?.aborted) return;
        streamObservation.set(state);
        if (state === "connected") {
          if (refreshes.signal.aborted) refreshes = new AbortController();
          today = businessDay(qc, vaultId);
          needsBaseline = !today;
          serverDay = undefined;
          if (first && hello) {
            const scope = refreshes.signal;
            reconcileSnapshots(qc, vaultId, hello, scope, () => resync(undefined, true));
            if (!scope.aborted) client.reconcileSnapshot(hello);
          } else recover();
        } else commitBoundary(() => client.observeSession());
        first = false;
        if (state === "reconnecting" && endpoint.host.kind === "browser") {
          notify.current?.(state, () => {
            if (!lifetime?.aborted) stream.retryNow();
          });
        } else notify.current?.(state);
      },
    });
    const wake = () => {
      stream.checkHeartbeat();
      if (!stream.healthy) recover();
      else if (!waking) {
        waking = true;
        queueMicrotask(() => {
          waking = false;
          if (stream.healthy) checkDay();
        });
      }
    };
    const visible = () => {
      if (document.visibilityState === "visible") wake();
    };
    const online = () => {
      stream.checkHeartbeat();
      recover();
    };
    stream.start();
    const heartbeat = setInterval(() => stream.checkHeartbeat(), 15_000);
    window.addEventListener("pageshow", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(heartbeat);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", visible);
      refreshes.abort();
      client.observeSession();
      stream.close();
      if (endpoint.host.kind === "browser") qc.clear();
      else {
        // A detached desktop observer can still inspect its last committed
        // board. No other session uses this QueryClient or any pending read.
        void qc.cancelQueries();
        qc.removeQueries({
          predicate: (query) => {
            if (query.queryKey[0] !== vaultId || query.queryKey[1] !== "home.dashboard.get") return true;
            const view = query.state.data as { vaultId?: string; source?: string } | undefined;
            return view?.vaultId !== vaultId || view.source !== "stored";
          },
        });
        qc.getMutationCache().clear();
      }
    };
  }, [client, endpoint, qc, lifetime, revoked, listeners, commitBoundary, dashboard, streamObservation]);
  if (revoked) return null;
  return (
    <Ctx.Provider value={client}>
      <EventsCtx.Provider value={bus}>
        <StreamCtx.Provider value={streamObservation}>
          <QueryClientProvider client={qc}>{children}</QueryClientProvider>
        </StreamCtx.Provider>
      </EventsCtx.Provider>
    </Ctx.Provider>
  );
}

/** Workbench-only vault.info projection. Counts and version receipts require the full query. */
export interface VaultMetadata {
  view: "metadata";
  id: string;
  name: string;
  readOnly: boolean;
  indexing: boolean;
  formatVersion: number;
}

export function useCapability<T>(capability: string, input: unknown = {}, options: { enabled?: boolean } = {}) {
  const client = useEngine();
  const active = useContext(ModuleReadsActive);
  return useQuery({
    queryKey: queryKey(client.vaultId, capability, input),
    queryFn: ({ signal, client: qc, queryKey: key }) =>
      observeRead(qc, key, (observeCursor) => client.call<T>(capability, input, { signal, observeCursor })),
    enabled: active && options.enabled !== false,
  });
}

export function useDiscoveredCapabilities() {
  const engine = useEngine();
  return useQuery({
    queryKey: queryKey(engine.vaultId, "capabilities.discovered", { connection: engine.connectionGeneration }),
    queryFn: ({ signal, client, queryKey: key }) =>
      observeRead(client, key, (observeCursor) => engine.capabilities(signal, observeCursor)),
  });
}

export function useHasCapability(name: string): boolean {
  const { data, isError } = useDiscoveredCapabilities();
  return !isError && data?.some((entry) => entry.name === name) === true;
}

export function useCapabilityMutation<T, V>(
  capability: (v: V) => { name: string; input: unknown },
  opts: Omit<UseMutationOptions<T, Error, V>, "mutationFn"> = {},
) {
  const client = useEngine();
  return useMutation<T, Error, V>({
    ...opts,
    mutationFn: (v) => {
      const c = capability(v);
      return client.call<T>(c.name, c.input, { write: true });
    },
  });
}

export { useQueryClient };
