import { EVENT_PAYLOADS, type PluginStatus } from "@huhu/contracts";
import { browserSessionLifetime, EventStream, queryKey, type EngineClient, type useQueryClient } from "@huhu/workbench";

type Queries = ReturnType<typeof useQueryClient>;
export const confirmDeletion = "ledger.records.confirmBatch";
const required = ["ledger.records.list", "ledger.records.previewBatch", confirmDeletion];

// PluginFilter and QuickActionsProvider own these queries across ordinary page
// changes. A reset on disconnect must revoke the old action even for the same vault.
export function canDelete(engine: EngineClient, queries: Queries) {
  const { vaultId, endpoint, connectionGeneration } = engine;
  if (browserSessionLifetime(endpoint)?.signal.aborted || (endpoint.host.kind === "browser" && !navigator.onLine)) return false;
  const plugins = queries.getQueryState<PluginStatus[]>(queryKey(vaultId, "plugins.list"));
  const vault = queries.getQueryState<{ readOnly: boolean }>(queryKey(vaultId, "vault.info"));
  const capabilities = queries.getQueryState<{ name: string }[]>(queryKey(vaultId, "capabilities.discovered", { connection: connectionGeneration }));
  return (
    plugins?.status === "success" &&
    plugins.data?.some((p) => p.id === "ledger" && p.desiredEnabled && p.runtimeState === "active") &&
    vault?.status === "success" &&
    vault.data?.readOnly === false &&
    capabilities?.status === "success" &&
    required.every((name) => capabilities.data?.some((entry) => entry.name === name))
  );
}

export function watchDeletionConnection(engine: EngineClient, queries: Queries, invalidate: () => void) {
  // The workbench's useEngineEvents subscription ends with the page. Bind the
  // same event protocol only for the lifetime of an outstanding operation.
  const stream = new EventStream(engine.endpoint, {
    onState: (state) => {
      if (state === "reconnecting") invalidate();
    },
    onResync: invalidate,
    onEvent: (event) => {
      if (event.type === "engine.closing") invalidate();
      if (event.type === "plugin.stateChanged") {
        const change = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
        if (change.success && change.data.id === "ledger" && change.data.state !== "active") invalidate();
      }
    },
  });
  stream.start();
  const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
  lifetime?.addEventListener("abort", invalidate);
  if (lifetime) window.addEventListener("offline", invalidate);
  const unsubscribe = queries.getQueryCache().subscribe(({ type, query }) => {
    const [vault, name] = query.queryKey;
    if (vault !== engine.vaultId || (name !== "plugins.list" && name !== "capabilities.discovered" && name !== "vault.info")) return;
    if ((type === "observerRemoved" && !query.getObserversCount() && name === "plugins.list") || !canDelete(engine, queries)) invalidate();
  });
  return () => {
    unsubscribe();
    lifetime?.removeEventListener("abort", invalidate);
    window.removeEventListener("offline", invalidate);
    stream.close();
  };
}
