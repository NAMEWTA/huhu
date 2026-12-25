import { isValidVaultTimeZone } from "@huhu/contracts/vault-time";
import type { EventCursor } from "./client.js";
import type { Query, QueryClient, QueryFilters, QueryKey } from "@tanstack/react-query";
import {
  ARCHIVE_ROOT,
  todayInZone,
  KINDS,
  NoteIndexDeltaSchema,
  type HuhuEvent,
  type NoteIndexDelta,
  type VaultIndexSnapshot,
} from "@huhu/contracts";

/** 查询键 `[vaultId, capability, input]`。 */
export const queryKey = (vaultId: string, capability: string, input: unknown = {}): readonly unknown[] => [
  vaultId,
  capability,
  input,
];

// Mail cache/summary reads have their own event-producing domain.
const MAILBOX_READS = ["mail.messages.latest", "mail.sync.status", "mail.conversations."] as const;
const MAIL_CACHE_READS = ["mail.accounts.list", ...MAILBOX_READS];
const mailCacheStores = new WeakMap<QueryClient, Map<string, ReturnType<typeof createMailCacheStore>>>();
function createMailCacheStore() {
  let revision = 0;
  const listeners = new Set<() => void>();
  const observation = {
    getSnapshot: () => revision,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return {
    observation,
    advance() {
      revision++;
      for (const listener of Array.from(listeners)) listener();
    },
  };
}
function mailCacheStore(qc: QueryClient, vaultId: string) {
  let vaults = mailCacheStores.get(qc);
  if (!vaults) mailCacheStores.set(qc, (vaults = new Map()));
  let store = vaults.get(vaultId);
  if (!store) vaults.set(vaultId, (store = createMailCacheStore()));
  return store;
}
/** One session-local read observation. Inactive React panels read the latest revision on revival. */
export function mailCacheObservation(qc: QueryClient, vaultId: string) {
  return mailCacheStore(qc, vaultId).observation;
}
/** An explicit cache reset or a proven event gap invalidates cached and retained Mail reads. */
export function clearMailCacheReadState(qc: QueryClient, vaultId: string) {
  mailCacheStore(qc, vaultId).advance();
  for (const query of qc.getQueryCache().findAll({ queryKey: [vaultId] })) {
    const capability = query.queryKey[1];
    if (typeof capability === "string" && MAILBOX_READS.some((prefix) => capability.startsWith(prefix))) query.reset();
  }
}
const ENTITY_CAPS: Record<string, string[]> = {
  task: ["tasks.", "automations.plans."],
  "task-folder": ["tasks."],
  "task-run": ["tasks.", "automations.plans."],
  "automation-state": ["automations.plans."],
  "homecli-catalog": [
    "homecli.runtime.catalog.detect",
    "homecli.runtime.settings.get",
    "automations.plans.list",
    "automations.plans.read",
    "automations.plans.actions",
    "automations.plans.summary",
  ],
  "homecli-session": ["homecli.sessions.list", "homecli.history.local.list"],
  "homecli-workspace": ["homecli.layout.local.get"],
  note: ["notes.", "vault.", "archives.", "ledger.references."], // 档案的 index.md 就是笔记：笔记变了，档案视图也要刷新
  archive: ["archives.", "notes.", "vault.", "ledger.references."],
  comment: ["comments."],
  "ssh-host": ["ssh.hosts.", "ssh.outboundProxies.preview"],
  "ssh-known-hosts": ["ssh.knownHosts."],
  "ssh-outbound-proxy": ["ssh.outboundProxies.", "ssh.hosts.list"],
  "ssh-shortcuts": ["ssh.shortcuts."],
  "home-dashboard": ["home.dashboard.get"],
  "home-habits": ["home.habits.get"],
  "home-focus": ["home.focus.get", "automations.plans."],
  "tool-access": ["gateway.get", "capabilities.", "mcp.catalog."],
  "mcp-source": ["mcp.sources.", "mcp.catalog.", "mcp.diagnostics."],
  ledger: ["ledger."],
  gateway: ["gateway.get", "host.status", "access.keys.list"],
  "automation-plan": ["automations.plans.", "automations.terminal.approval.review"],
  "automation-occurrence": ["automations.plans."],
  "mail-ai-settings": ["mail.ai.getSettings"],
  "mail-account": MAIL_CACHE_READS,
  "mail-message": MAIL_CACHE_READS,
  "mail-mailbox": MAIL_CACHE_READS,
  "mail-sync": ["mail.sync.settings"],
  "knowledge-model": ["knowledge.model.", "knowledge.jobs.", "knowledge.describe"],
};
const PLAN_SOURCE_CAPS: Record<string, string[]> = {
  tasks: ["tasks.list", "tasks.read"],
  kernel: ["home.focus.get"],
  ledger: ["ledger.recurring.", "ledger.overview.activity"],
  mail: ["mail.sync.settings"],
  versioning: ["sync.get"],
  ssh: ["ssh.monitor.panels.list", "ssh.monitor.panels.run"],
  notes: ["knowledge.jobs."],
};

type RefreshScope = AbortSignal | undefined;
type PendingRefresh = { scopes: Set<RefreshScope>; promise: Promise<void> };

// One trailing refresh per cache entry, shared by the scopes that requested it.
const pendingRefreshes = new WeakMap<Query, PendingRefresh>();
const scopedWaits = new WeakMap<Promise<void>, WeakMap<AbortSignal, Promise<void>>>();
const isOpen = (scope: RefreshScope): boolean => !scope?.aborted;

function waitForRefresh(work: Promise<void>, signal: RefreshScope): Promise<void> {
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

function refreshQueries(qc: QueryClient, filters: QueryFilters, scopes: readonly RefreshScope[]): Promise<void> {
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

/** Reconcile one exact capability read without cancelling another observer.
 * A request already in flight gets a trailing read only while an originating
 * view remains live; disabled observers retain invalidation, not background IO.
 */
export function refreshCapabilityRead(
  qc: QueryClient,
  vaultId: string,
  capability: string,
  input: unknown,
  signal: AbortSignal,
): Promise<void> {
  return waitForRefresh(
    refreshQueries(qc, { queryKey: queryKey(vaultId, capability, input), exact: true }, [signal]),
    signal,
  );
}

export function invalidateVaultQueries(qc: QueryClient, vaultId: string, signal: AbortSignal): Promise<void> {
  return waitForRefresh(refreshQueries(qc, { queryKey: [vaultId] }, [signal]), signal);
}

// Bind the observation to this cache entry and this fetch, never just to the capability name.
// A late HTTP header can arrive after hello. Compare it then, without blocking any other query.
type Observation = { cursor?: EventCursor; pending: boolean; compare?: () => void };
const observations = new WeakMap<Query, Observation>();

export function observeRead<T>(
  qc: QueryClient,
  key: QueryKey,
  read: (observe: (cursor: EventCursor | undefined) => void) => Promise<T>,
): Promise<T> {
  const query = qc.getQueryCache().find({ queryKey: key, exact: true });
  const startDay = query && dependsOnDay(key) ? businessDay(qc, String(key[0])) : undefined;
  const observation: Observation = { pending: true };
  if (query) observations.set(query, observation);
  const finish = (cursor?: EventCursor) => {
    if (!observation.pending) return;
    if (cursor) observation.cursor = cursor;
    observation.pending = false;
    observation.compare?.();
    delete observation.compare;
  };
  const settled = () => {
    finish();
    if (
      query &&
      startDay &&
      startDay !== businessDay(qc, String(key[0])) &&
      observations.get(query) === observation &&
      qc.getQueryCache().get(query.queryHash) === query
    )
      void refreshQueries(qc, { predicate: (q) => q === query }, [undefined]);
  };
  // Observe without interposing another Promise between a decoded read and
  // React Query's retryer. A later write may already be cancelling older reads.
  const result = read(finish);
  void result.then(settled, settled);
  return result;
}

// The same event cursor says nothing about a calendar rollover. Open tasks
// carry a date-dependent nextGroup even when a filter didn't mention today.
function dependsOnDay([, name, input]: QueryKey) {
  if (name === "tasks.list") {
    const filter = input as { category?: string; status?: string[] } | undefined;
    if (filter?.category === "today") return true;
    if (filter?.category === "completed") return false;
    return !(
      Array.isArray(filter?.status) &&
      filter.status.length > 0 &&
      filter.status.every((s) => s === "completed")
    );
  }
  return name === "tasks.read" || name === "home.habits.get" || name === "home.focus.get" || name === "home.summary";
}
export function businessDay(qc: QueryClient, vault: string, ms = Date.now()) {
  const state = qc.getQueryState<{ dateTime?: { zone?: string } }>(queryKey(vault, "settings.get"));
  const zone = state?.data?.dateTime?.zone;
  if (state?.status !== "success" || state.isInvalidated || state.fetchStatus !== "idle" || !isValidVaultTimeZone(zone))
    return;
  return zone + "/" + todayInZone(new Date(ms), zone);
}
export function refreshDay(qc: QueryClient, vault: string, signal: AbortSignal) {
  return waitForRefresh(
    refreshQueries(qc, { queryKey: [vault], predicate: (q) => dependsOnDay(q.queryKey) }, [signal]),
    signal,
  );
}

// Only skip a read when both the producing writes and the receiving invalidations are known.
// Unknown plugin reads (and e.g. storage, time-dependent reports and drafts) keep their own fallback.
const eventBacked = new Set([
  "settings.get",
  "tasks.list",
  "notes.list",
  "notes.read",
  "home.notes.recent",
  "home.dashboard.get",
  "plugins.list",
  "capabilities.discovered",
]);
export function reconcileSnapshots(
  qc: QueryClient,
  vaultId: string,
  hello: EventCursor,
  signal: AbortSignal,
  reset: () => void,
) {
  const stale = new Set<Query>();
  let resetNeeded = false;
  for (const query of qc.getQueryCache().findAll({ queryKey: [vaultId] })) {
    if (query.state.fetchStatus === "idle" && query.state.status === "pending") continue;
    const observed = observations.get(query);
    const covered = eventBacked.has(String(query.queryKey[1])) && !dependsOnDay(query.queryKey);
    if (observed?.pending) {
      observed.compare = () => {
        if (signal.aborted || observations.get(query) !== observed || qc.getQueryCache().get(query.queryHash) !== query)
          return;
        if (observed.cursor && observed.cursor.epoch !== hello.epoch) reset();
        else if (!covered || observed.cursor?.seq !== hello.seq)
          void refreshQueries(qc, { predicate: (candidate) => candidate === query }, [signal]);
      };
    } else if (observed?.cursor && observed.cursor.epoch !== hello.epoch) resetNeeded = true;
    else if (!covered || observed?.cursor?.seq !== hello.seq) stale.add(query);
  }
  if (resetNeeded) reset();
  else if (stale.size) void refreshQueries(qc, { predicate: (query) => stale.has(query) }, [signal]);
}

function patchIndexSnapshot(qc: QueryClient, vaultId: string, delta: NoteIndexDelta): boolean {
  const key = queryKey(vaultId, "vault.indexSnapshot");
  const state = qc.getQueryState<VaultIndexSnapshot>(key);
  const current = state?.data;
  if (!state || !current || state.isInvalidated || state.fetchStatus !== "idle") return false;
  if (current.revision >= delta.revision) return true;
  if (current.revision !== delta.before || delta.revision !== delta.before + 1) return false;
  const index = current.entries.findIndex(({ path, type }) => path === delta.entry.path && type === delta.entry.type);
  if (index < 0) return false;
  qc.setQueryData<VaultIndexSnapshot>(key, {
    revision: delta.revision,
    entries: current.entries.with(index, delta.entry),
  });
  return true;
}

function refreshNoteCommit(
  qc: QueryClient,
  vaultId: string,
  delta: NoteIndexDelta,
  signal: RefreshScope,
): Promise<void> {
  const patched = patchIndexSnapshot(qc, vaultId, delta);
  const { path } = delta.entry;
  const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  return waitForRefresh(
    refreshQueries(
      qc,
      {
        predicate: ({ queryKey: [id, capability, input] }) => {
          if (id !== vaultId || typeof capability !== "string") return false;
          const parameters = input as { path?: string; dir?: string; prefix?: string } | undefined;
          if (capability === "vault.indexSnapshot") return !patched;
          if (capability === "vault.indexEntries") {
            const prefix = parameters?.prefix ?? "";
            return !prefix || path === prefix || path.startsWith(`${prefix}/`);
          }
          if (capability === "vault.list") return (parameters?.dir ?? "") === parent;
          if (capability === "notes.list" || capability === "notes.tags") return delta.tagsChanged;
          if (
            ["notes.read", "notes.textEncoding", "notes.previewEncoding", "vault.readFile", "vault.readRange"].includes(
              capability,
            )
          )
            return parameters?.path === path;
          if (capability.startsWith("tasks.")) return path.startsWith(KINDS.task.dir + "/");
          if (capability.startsWith("automations.")) return path.startsWith("Automations/");
          // A note outside Archives can add or remove a backlink to a record or attachment.
          if (capability === "archives.read" && /\.md$/i.test(path)) return true;
          if (capability.startsWith("archives.")) return path.startsWith(ARCHIVE_ROOT + "/");
          return ["notes.backlinks", "vault.search", "home.notes.recent", "home.summary", "health.run"].includes(
            capability,
          );
        },
      },
      [signal],
    ),
    signal,
  );
}

/** 事件到达时让相关查询失效。 */
export function invalidateForEvent(
  qc: QueryClient,
  vaultId: string,
  e: Pick<HuhuEvent, "type" | "payload">,
  signal?: AbortSignal,
): Promise<void> {
  if (e.type === "safe.locked") {
    qc.removeQueries({
      predicate: ({ queryKey: [id, capability] }) =>
        id === vaultId &&
        typeof capability === "string" &&
        ["safe.entries.", "safe.accounts.", "safe.tags."].some((prefix) => capability.startsWith(prefix)),
    });
  }
  if (signal?.aborted) return Promise.resolve();
  if (e.type === "safe.locked" || e.type === "safe.unlocked") {
    return waitForRefresh(
      refreshQueries(qc, { queryKey: queryKey(vaultId, "safe.status"), exact: true }, [signal]),
      signal,
    );
  }
  const prefixes: string[] = [];
  const p = e.payload as Record<string, unknown>;
  if (e.type === "vault.fileChanged" && p["change"] === "modified") {
    const parsed = NoteIndexDeltaSchema.safeParse(p["noteIndex"]);
    if (parsed.success && parsed.data.entry.path === p["path"] && parsed.data.entry.type === "file")
      return refreshNoteCommit(qc, vaultId, parsed.data, signal);
  }
  const entityKind = e.type === "entity.changed" ? String(p["kind"]) : "";
  if (entityKind === "mail-cache") {
    // Clear once before the ordinary active-only refresh. Parked local body
    // selections also observe this revision when React revives them.
    clearMailCacheReadState(qc, vaultId);
    return waitForRefresh(
      refreshQueries(
        qc,
        {
          predicate: ({ queryKey: [id, capability] }) =>
            id === vaultId &&
            typeof capability === "string" &&
            MAIL_CACHE_READS.some((prefix) => capability.startsWith(prefix)),
        },
        [signal],
      ),
      signal,
    );
  }
  if (entityKind === "ssh-workspace-run") {
    // 创建回执可能先于首次空列表返回。两处观察者共用一次后继读取，不刷新首页汇总。
    return waitForRefresh(refreshQueries(qc, { queryKey: [vaultId, "ssh.workspace.runs.list"] }, [signal]), signal);
  }
  if (entityKind === "settings") {
    const prefixes =
      p["id"] === "date-time-zone"
        ? ["settings.get", "ledger.", "automations.", "tasks.", "home.", "notes."]
        : ["settings.get"];
    const filters: QueryFilters = {
      predicate: ({ queryKey: [id, capability] }) =>
        id === vaultId && typeof capability === "string" && prefixes.some((prefix) => capability.startsWith(prefix)),
    };
    // A pre-change response must not replace results derived from the current zone.
    const refresh = qc.cancelQueries(filters).then(() => {
      if (!signal?.aborted) return refreshQueries(qc, filters, [signal]);
    });
    return waitForRefresh(refresh, signal);
  }
  const planEvent = entityKind === "automation-plan" || entityKind === "automation-occurrence";
  if (e.type === "entity.changed") {
    prefixes.push(...(ENTITY_CAPS[entityKind] ?? []));
    if (entityKind === "plugins") prefixes.push("plugins.", "capabilities.");
    if (planEvent && typeof p["sourcePlugin"] === "string" && Object.hasOwn(PLAN_SOURCE_CAPS, p["sourcePlugin"])) {
      prefixes.push(...PLAN_SOURCE_CAPS[p["sourcePlugin"]]!);
    }
  } else if (e.type === "vault.dirChanged") prefixes.push("vault.", "notes.", "ledger.references.");
  else if (e.type === "task.statusChanged" || e.type === "task.inputChanged") prefixes.push(...ENTITY_CAPS.task!);
  else if (e.type === "vault.fileChanged")
    prefixes.push("vault.", "notes.", "tasks.", "automations.", "archives.", "ledger.references.");
  else if (e.type === "plugin.stateChanged") {
    prefixes.push("plugins.", "capabilities.");
    if (p["id"] === "tasks") prefixes.push("tasks.", "automations.plans.");
    if (p["id"] === "homecli") prefixes.push("automations.plans.");
    if (p["id"] === "notes") prefixes.push("ledger.references.");
    if (p["id"] === "ssh") prefixes.push("ssh.hosts.");
    if (p["id"] === "mcp") prefixes.push("mcp.", "gateway.get");
    if (p["id"] === "automations") prefixes.push("automations.plans.", ...Object.values(PLAN_SOURCE_CAPS).flat());
    else if (typeof p["id"] === "string" && Object.hasOwn(PLAN_SOURCE_CAPS, p["id"])) {
      prefixes.push("automations.plans.", ...PLAN_SOURCE_CAPS[p["id"]]!);
    }
  } else if (e.type === "sync.statusChanged") prefixes.push("sync.", "conflicts.");
  else if (e.type === "notification.created") prefixes.push("notifications.");
  else if (e.type === "run.stateChanged") prefixes.push("automations.", "tasks.");
  if (prefixes.length === 0) return Promise.resolve();
  // 首页卡片与健康检查汇总了各模块的数据，任何实体/文件变化都可能影响它们
  // 插件启停同样会改变首页卡片（停用插件的卡片隐藏）和健康检查
  const matches = (prefixes: readonly string[]): QueryFilters => ({
    predicate: ({ queryKey: [id, capability, input] }) => {
      if (id !== vaultId || typeof capability !== "string" || !prefixes.some((prefix) => capability.startsWith(prefix)))
        return false;
      if (["mail-account", "mail-message", "mail-mailbox"].includes(entityKind) && capability.startsWith("mail.")) {
        const account = (input as { accountId?: string } | undefined)?.accountId;
        if (account && typeof p["id"] === "string" && account !== p["id"]) return false;
      }
      if (!planEvent) return true;
      const parameters = input as { planId?: string; occurrenceId?: string; sourcePlugin?: string } | undefined;
      const changedPlan = p["planId"] ?? (entityKind === "automation-plan" ? p["id"] : undefined);
      if (capability === "automations.plans.readOccurrence")
        return entityKind === "automation-occurrence" && parameters?.occurrenceId === p["id"];
      if (capability === "automations.terminal.approval.review")
        return !!parameters?.planId && parameters.planId === changedPlan;
      if (
        (capability === "automations.plans.read" || capability === "automations.plans.history") &&
        parameters?.planId &&
        changedPlan
      )
        return parameters.planId === changedPlan;
      if (capability === "automations.plans.list" && parameters?.sourcePlugin && p["sourcePlugin"])
        return parameters.sourcePlugin === p["sourcePlugin"];
      return capability !== "automations.plans.actions";
    },
  });
  // A notification, SSH configuration or mail preference cannot change the dashboard layout,
  // the focus timer or the habit list. Only re-read aggregates that consume the changed source.
  const summaries = ["health.events", "health.run"];
  if (
    prefixes.some((prefix) => ["tasks.", "notes.", "archives.", "automations.", "automations.plans."].includes(prefix))
  )
    summaries.push("home.summary");
  if (prefixes.includes("notes.")) summaries.push("home.notes.recent");
  if (
    e.type === "plugin.stateChanged" ||
    (e.type === "entity.changed" && (entityKind === "tool-access" || entityKind === "plugins"))
  ) {
    // Cancel a background permission read immediately. An initial read without a previous value
    // must finish with a trailing read, even when TanStack shares its pending promise.
    const permissions = matches(prefixes);
    void qc.cancelQueries({ predicate: (q) => q.state.data !== undefined && permissions.predicate!(q) });
    return waitForRefresh(refreshQueries(qc, matches([...prefixes, "home.", "health."]), [signal]), signal);
  }
  return waitForRefresh(
    refreshQueries(qc, matches(planEvent ? [...prefixes, "home.summary"] : [...prefixes, ...summaries]), [signal]),
    signal,
  );
}
