import { EVENT_PAYLOADS, type PluginStatus } from "@huhu/contracts";
import { browserSessionLifetime, EventStream, queryKey, type EngineClient, type useQueryClient } from "@huhu/workbench";

type Queries = ReturnType<typeof useQueryClient>;
type Vault = { id: string; readOnly: boolean };
type Catalog = { name: string }[];
export const confirmDeletion = "ledger.records.confirmBatch";
const required = ["ledger.records.list", "ledger.records.previewBatch", confirmDeletion];

export function deletionScope({ vaultId, endpoint: { host } }: EngineClient) {
  return host.kind === "desktop" ? "desktop:" + vaultId : "browser:" + JSON.stringify([vaultId, host.draftScopeId]);
}

function denial(plugins: PluginStatus[], vault: Pick<Vault, "readOnly">, capabilities: Catalog) {
  if (!plugins.some((p) => p.id === "ledger" && p.desiredEnabled && p.runtimeState === "active")) return "账本插件未启用";
  if (vault.readOnly !== false) return "资料库不可写";
  if (!required.every((name) => capabilities.some((entry) => entry.name === name))) return "账本删除权限不可用";
}

// PluginFilter and QuickActionsProvider own these queries across ordinary pages.
// Browser resync evicts vault.info. Only a fresh probe may fill that gap.
const missingVault = "无法确认资料库是否可写";
function cachedDenial(engine: EngineClient, queries: Queries, verifiedVault?: Vault) {
  const { vaultId, endpoint, connectionGeneration } = engine;
  if (browserSessionLifetime(endpoint)?.signal.aborted || (endpoint.host.kind === "browser" && !navigator.onLine)) return "账本连接不可用";
  const plugins = queries.getQueryState<PluginStatus[]>(queryKey(vaultId, "plugins.list"));
  const info = queries.getQueryState<{ id?: string; readOnly: boolean }>(queryKey(vaultId, "vault.info"));
  const capabilities = queries.getQueryState<Catalog>(queryKey(vaultId, "capabilities.discovered", { connection: connectionGeneration }));
  if (plugins?.status !== "success" || !plugins.data || capabilities?.status !== "success" || !capabilities.data) return "无法确认账本权限";
  if (info?.status === "error") return "无法读取资料库状态";
  const vault = info?.status === "success" ? info.data : verifiedVault;
  if (!vault) return missingVault;
  if (vault.id !== undefined && vault.id !== vaultId) return "原资料库已切换";
  return denial(plugins.data, vault, capabilities.data);
}

export function canDelete(engine: EngineClient, queries: Queries) {
  return !cachedDenial(engine, queries);
}

function isAuthorityQuery([vault, name]: readonly unknown[], engine: EngineClient) {
  return vault === engine.vaultId && (name === "plugins.list" || name === "capabilities.discovered" || name === "vault.info");
}

function providerGone(type: string, name: unknown, observers: number) {
  return type === "observerRemoved" && name === "plugins.list" && !observers;
}

// Detached receipts have no socket. Listen for the provider's successful
// reconnect reads, even if the user has since left Records.
export function watchDeletionRecovery(engine: EngineClient, queries: Queries, restore: () => void, refresh: boolean) {
  const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
  if (lifetime?.aborted) return;
  const unsubscribe = queries.getQueryCache().subscribe((event) => {
    if (!isAuthorityQuery(event.query.queryKey, engine)) return;
    if (providerGone(event.type, event.query.queryKey[1], event.query.getObserversCount())) stop();
    else if (event.type === "updated" && event.action.type === "success") restore();
  });
  function stop() {
    unsubscribe();
    lifetime?.removeEventListener("abort", stop);
    window.removeEventListener("online", restore);
  }
  lifetime?.addEventListener("abort", stop);
  window.addEventListener("online", restore);
  // An isolated socket failure need not reconnect the main workbench.
  // Refresh its active observer once, never loop on a failed handshake.
  if (refresh) void queries.refetchQueries({ queryKey: queryKey(engine.vaultId, "plugins.list"), exact: true, type: "active" });
  return stop;
}

export function watchDeletionConnection(engine: EngineClient, queries: Queries, invalidate: (reason: string, recovery?: "ended" | "refresh") => void) {
  const scope = deletionScope(engine);
  let verifiedVault: Vault | undefined;
  let probe: AbortController | undefined;
  let pending: Promise<void> | undefined;
  let closed = false;
  let connected = false;
  const valid = () => !closed && scope === deletionScope(engine) && !cachedDenial(engine, queries, verifiedVault);

  async function check(controller: AbortController) {
    const { signal } = controller;
    try {
      const [plugins, vault, catalog] = await Promise.all([engine.call<PluginStatus[]>("plugins.list", {}, { signal }), engine.call<Vault>("vault.info", {}, { signal }), engine.capabilities(signal)]);
      if (signal.aborted) return;
      verifiedVault = vault;
      const reason = denial(plugins, vault, catalog);
      if (reason || vault.id !== engine.vaultId || !valid()) invalidate(reason ?? "无法确认原资料库或账本权限");
    } catch {
      if (!signal.aborted) invalidate("无法确认账本连接或删除权限");
    } finally {
      controller.abort();
    }
  }

  function resync() {
    if (closed) return;
    if (scope !== deletionScope(engine)) return invalidate("原资料库或主体已切换", "ended");
    probe?.abort();
    const controller = new AbortController();
    probe = controller;
    // A superseded read may ignore its signal. Wake waiters immediately so
    // they recheck the latest probe, without moving the deletion deadline.
    pending = new Promise<void>((resolve) => {
      const timeout = setTimeout(() => invalidate("账本权限复核超时"), 5000);
      controller.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timeout);
          if (probe === controller) {
            probe = undefined;
            pending = undefined;
          }
          resolve();
        },
        { once: true },
      );
    });
    void check(controller);
  }

  const disconnected = () => invalidate("账本连接已断开");
  const ended = () => invalidate("原账本连接已失效", "ended");
  const stream = new EventStream(engine.endpoint, {
    onState: (state) => {
      if (state === "connected") connected = true;
      if (state === "reconnecting") invalidate("账本连接已断开", connected ? "refresh" : undefined);
    },
    onResync: resync,
    onEvent: (event) => {
      if (event.type === "engine.closing") ended();
      if (event.type === "plugin.stateChanged") {
        const change = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
        if (change.success && change.data.id === "ledger" && change.data.state !== "active") invalidate("账本插件已停用");
      }
    },
  });
  stream.start();
  const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
  lifetime?.addEventListener("abort", ended);
  if (lifetime) window.addEventListener("offline", disconnected);
  const unsubscribe = queries.getQueryCache().subscribe(({ type, query }) => {
    if (!isAuthorityQuery(query.queryKey, engine)) return;
    const name = query.queryKey[1];
    if (providerGone(type, name, query.getObserversCount())) return ended();
    if (name === "vault.info" && type === "removed" && engine.endpoint.host.kind === "browser") {
      verifiedVault = undefined;
      if (!probe) resync();
      return;
    }
    const reason = cachedDenial(engine, queries, verifiedVault);
    if (reason && !(probe && reason === missingVault)) invalidate(reason);
  });
  return {
    valid,
    get pending() {
      return pending;
    },
    close() {
      closed = true;
      unsubscribe();
      lifetime?.removeEventListener("abort", ended);
      window.removeEventListener("offline", disconnected);
      probe?.abort();
      stream.close();
    },
  };
}
