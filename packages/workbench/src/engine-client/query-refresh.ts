import type { Query, QueryClient, QueryFilters } from "@tanstack/react-query";

export type RefreshScope = AbortSignal | undefined;
type PendingRefresh = { scopes: Set<RefreshScope>; promise: Promise<void> };

// One trailing refresh per cache entry, shared by the scopes that requested it.
const pendingRefreshes = new WeakMap<Query, PendingRefresh>();
const scopedWaits = new WeakMap<Promise<void>, WeakMap<AbortSignal, Promise<void>>>();
const isOpen = (scope: RefreshScope): boolean => !scope?.aborted;

export function waitForRefresh(work: Promise<void>, signal: RefreshScope): Promise<void> {
  if (!signal) return work;
  if (signal.aborted) return Promise.resolve();
  let waits = scopedWaits.get(work);
  if (!waits) {
    waits = new WeakMap();
    scopedWaits.set(work, waits);
  }
  const existing = waits.get(signal);
  if (existing) return existing;
  const wait = new Promise<void>((resolve, reject) => {
    const onAbort = () => resolve();
    signal.addEventListener("abort", onAbort, { once: true });
    void work.then(resolve, reject).then(() => signal.removeEventListener("abort", onAbort));
  });
  waits.set(signal, wait);
  return wait;
}

function refreshAfterFetch(qc: QueryClient, query: Query, fetch: Promise<unknown>): PendingRefresh {
  const scopes = new Set<RefreshScope>();
  const refresh = () => {
    pendingRefreshes.delete(query);
    // An evicted entry must not refresh a replacement with the same key.
    if (qc.getQueryCache().get(query.queryHash) === query)
      return refreshQueries(qc, { predicate: (candidate) => candidate === query }, [...scopes]);
  };
  const pending = { scopes, promise: fetch.then(refresh, refresh) };
  pendingRefreshes.set(query, pending);
  return pending;
}

export function refreshQueries(qc: QueryClient, filters: QueryFilters, scopes: readonly RefreshScope[]): Promise<void> {
  if (!scopes.some(isOpen)) return Promise.resolve();
  void qc.invalidateQueries({ ...filters, refetchType: "none" });
  const liveScopes = scopes.filter(isOpen);
  if (liveScopes.length === 0) return Promise.resolve();
  const idle = new Set<Query>();
  const refreshes: Promise<void>[] = [];
  for (const query of qc.getQueryCache().findAll(filters)) {
    if (query.isStatic()) continue;
    const active = query.isActive();
    const fetch = query.state.fetchStatus === "idle" ? undefined : query.promise;
    const pending = pendingRefreshes.get(query) ?? (fetch ? refreshAfterFetch(qc, query, fetch) : undefined);
    if (pending) {
      for (const scope of liveScopes) pending.scopes.add(scope);
      // Inactive queries keep their stale marker without refetching; paused reads may still be offline.
      if (active && query.state.fetchStatus !== "paused") refreshes.push(pending.promise);
    } else if (active) idle.add(query);
  }
  if (idle.size > 0)
    refreshes.push(
      qc.refetchQueries({ type: "active", predicate: (query) => idle.has(query) }, { cancelRefetch: false }),
    );
  return refreshes.length > 1 ? Promise.all(refreshes).then(() => {}) : (refreshes[0] ?? Promise.resolve());
}
