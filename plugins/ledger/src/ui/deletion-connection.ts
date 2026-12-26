import { EVENT_PAYLOADS, type PluginStatus } from "@huhu/contracts";
import {
  browserSessionLifetime,
  CapabilityError,
  EventStream,
  queryKey,
  type EngineClient,
  type useQueryClient,
} from "@huhu/workbench";

type Queries = ReturnType<typeof useQueryClient>;
type Vault = { id: string; readOnly: boolean };
const vaultView = { view: "metadata" } as const;
type Catalog = { name: string }[];
export const confirmDeletion = "ledger.records.confirmBatch";
const required = ["ledger.records.list", "ledger.records.previewBatch", confirmDeletion];

export function deletionScope({ vaultId, endpoint: { host } }: EngineClient) {
  return host.kind === "desktop" ? "desktop:" + vaultId : "browser:" + JSON.stringify([vaultId, host.draftScopeId]);
}

function denial(vaultId: string, plugins?: PluginStatus[], vault?: Vault, capabilities?: Catalog) {
  if (plugins && !plugins.some((p) => p.id === "ledger" && p.desiredEnabled && p.runtimeState === "active"))
    return "账本插件未启用";
  if (vault && vault.id !== vaultId) return "原资料库已切换";
  if (vault && vault.readOnly !== false) return "资料库不可写";
  if (capabilities && !required.every((name) => capabilities.some((entry) => entry.name === name)))
    return "账本删除权限不可用";
}

class DeletionDenied extends Error {}

export function accessFailure(error: unknown) {
  if (
    error instanceof DeletionDenied ||
    (error instanceof CapabilityError && ["PERMISSION_DENIED", "UNAUTHENTICATED", "FORBIDDEN"].includes(error.code))
  )
    return error.message || "账本删除权限不可用";
}

export async function verifyDeletionAccess(engine: EngineClient, signal: AbortSignal) {
  const [plugins, vault, catalog] = await Promise.all([
    engine.call<PluginStatus[]>("plugins.list", {}, { signal }),
    engine.call<Vault>("vault.info", vaultView, { signal }),
    engine.capabilities(signal),
  ]);
  signal.throwIfAborted();
  if (!plugins || !vault || !catalog) throw new Error("账本权限信息不完整");
  const reason = denial(engine.vaultId, plugins, vault, catalog);
  if (reason) throw new DeletionDenied(reason);
  return vault;
}

export function deletionAuthorityKeys({ vaultId, connectionGeneration }: EngineClient) {
  return {
    plugins: queryKey(vaultId, "plugins.list"),
    info: queryKey(vaultId, "vault.info", vaultView),
    capabilities: queryKey(vaultId, "capabilities.discovered", { connection: connectionGeneration }),
  };
}

// PluginFilter and QuickActionsProvider own these queries across ordinary pages.
// Browser resync evicts vault.info. Only a fresh probe may fill that gap.
const missingVault = "无法确认资料库是否可写";
export function deletionAccess(
  engine: EngineClient,
  queries: Queries,
  verifiedVault?: Vault,
): { denied?: string; pending?: string } {
  const { vaultId, endpoint } = engine;
  if (browserSessionLifetime(endpoint)?.signal.aborted || (endpoint.host.kind === "browser" && !navigator.onLine))
    return { denied: "账本连接不可用" };
  const keys = deletionAuthorityKeys(engine);
  const plugins = queries.getQueryState<PluginStatus[]>(keys.plugins);
  const info = queries.getQueryState<Vault>(keys.info);
  const capabilities = queries.getQueryState<Catalog>(keys.capabilities);
  const failure = accessFailure(plugins?.error) ?? accessFailure(info?.error) ?? accessFailure(capabilities?.error);
  if (failure) return { denied: failure };
  const vault = info?.status === "success" ? info.data : info?.status === "error" ? undefined : verifiedVault;
  const denied = denial(vaultId, plugins?.data, vault, capabilities?.data);
  if (denied) return { denied };
  if (plugins?.status !== "success" || !plugins.data || capabilities?.status !== "success" || !capabilities.data)
    return { pending: "无法确认账本权限" };
  if (info?.status === "error") return { pending: "无法读取资料库状态" };
  if (!vault) return { pending: missingVault };
  return {};
}

function cachedDenial(engine: EngineClient, queries: Queries, verifiedVault?: Vault) {
  const access = deletionAccess(engine, queries, verifiedVault);
  return access.denied ?? access.pending;
}

export function isAuthorityQuery([vault, name, input]: readonly unknown[], engine: EngineClient) {
  if (vault !== engine.vaultId) return false;
  if (name !== "vault.info") return name === "plugins.list" || name === "capabilities.discovered";
  // The settings pages' full counts query cannot grant or revoke deletion access.
  return (
    typeof input === "object" &&
    input !== null &&
    "view" in input &&
    input.view === vaultView.view &&
    Object.keys(input).length === 1
  );
}

function providerGone(type: string, name: unknown, observers: number) {
  return type === "observerRemoved" && name === "plugins.list" && !observers;
}

// Only the cancellable preparation phase needs a separate event stream.
export function watchDeletionConnection(engine: EngineClient, queries: Queries, invalidate: (reason: string) => void) {
  const scope = deletionScope(engine);
  let verifiedVault: Vault | undefined;
  let probe: AbortController | undefined;
  let pending: Promise<void> | undefined;
  let closed = false;
  const valid = () => !closed && scope === deletionScope(engine) && !cachedDenial(engine, queries, verifiedVault);

  async function check(controller: AbortController) {
    const { signal } = controller;
    try {
      verifiedVault = await verifyDeletionAccess(engine, signal);
      if (!signal.aborted && !valid()) invalidate("无法确认原资料库或账本权限");
    } catch (error) {
      if (!signal.aborted) invalidate(accessFailure(error) ?? "无法确认账本连接或删除权限");
    } finally {
      controller.abort();
    }
  }

  function resync() {
    if (closed) return;
    if (scope !== deletionScope(engine)) return invalidate("原资料库或主体已切换");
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

  const ended = () => invalidate("原账本连接已失效");
  const stream = new EventStream(engine.endpoint, {
    onState: (state) => {
      if (state === "reconnecting") invalidate("账本连接已断开");
    },
    onResync: resync,
    onEvent: (event) => {
      if (event.type === "engine.closing") ended();
      if (event.type === "plugin.stateChanged") {
        const change = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
        if (change.success && change.data.id === "ledger" && change.data.state !== "active")
          invalidate("账本插件已停用");
      }
    },
  });
  stream.start();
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
      probe?.abort();
      stream.close();
    },
  };
}
