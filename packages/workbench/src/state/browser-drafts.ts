import { createRequestId, type EngineEndpoint } from "../engine-client/client.js";

const PREFIX = "huhu:web-draft:";
const PREVIOUS = "huhu:previous-draft-scope";
let active: EngineEndpoint | null = null;
let generation = 0;
let owned = new Set<string>();
// Storage enumeration is not atomic across tabs. Remember only random revision
// IDs so a same-tab re-login can also probe its own writes by exact resource.
const revisions = new Set<string>();
function removeRevision(key: string) {
  localStorage.removeItem(key);
  revisions.delete(key.slice(key.lastIndexOf(":") + 1));
}
let storageErrors = 0;
export function draftStorageErrors() {
  return storageErrors;
}

function guarded<T>(action: () => T): T {
  try {
    return action();
  } catch (error) {
    storageErrors++;
    throw error;
  }
}

function scopeOf(endpoint: EngineEndpoint): string | undefined {
  return endpoint.host.kind === "browser"
    ? PREFIX + JSON.stringify([endpoint.vaultId, endpoint.host.draftScopeId]) + ":"
    : undefined;
}

export function browserDraftStorage(
  endpoint: EngineEndpoint,
  resource: string,
): { read(): string | null; write(value: string): void; remove(): void } | undefined {
  const scope = scopeOf(endpoint);
  if (!scope) return undefined;
  // Never overwrite a physical key. A delayed clear in another tab may name only
  // the immutable revisions it actually captured, even for equal-valued edits.
  const prefix = scope + encodeURIComponent(resource) + ":";
  let indexed = 0;
  const current = () => {
    if (indexed !== generation) {
      for (const id of revisions) {
        const key = prefix + id;
        if (!owned.has(key) && localStorage.getItem(key) !== null) owned.add(key);
      }
      indexed = generation;
    }
    return [...owned].filter((key) => key.startsWith(prefix) && localStorage.getItem(key) !== null);
  };
  const retire = (keys: string[]) => {
    for (const key of keys) {
      removeRevision(key);
      owned.delete(key);
    }
  };
  return {
    read: () =>
      guarded(() => {
        if (active !== endpoint) return null;
        const keys = current();
        if (keys.length > 1) throw new Error("存在多个并发草稿，请先导出核对。");
        return keys.length ? localStorage.getItem(keys[0]!) : null;
      }),
    write: (value) =>
      guarded(() => {
        if (active !== endpoint) return;
        const before = current();
        if (before.length > 1) throw new Error("存在多个并发草稿，请先导出核对。");
        const id = createRequestId();
        const key = prefix + id;
        localStorage.setItem(key, value);
        revisions.add(id);
        owned.add(key);
        retire(before);
      }),
    remove: () =>
      guarded(() => {
        if (active !== endpoint) return;
        const keys = current();
        if (keys.length === 1) retire(keys);
      }),
  };
}

function storedKeys(scope: string): string[] {
  return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
    (key): key is string =>
      key !== null && key.startsWith(scope) && /^[^:]+:[a-f0-9-]{32,36}$/i.test(key.slice(scope.length)),
  );
}

function previousScope(): string | null {
  const scope = sessionStorage.getItem(PREVIOUS);
  if (!scope?.startsWith(PREFIX) || !scope.endsWith(":")) return null;
  try {
    const parts: unknown = JSON.parse(scope.slice(PREFIX.length, -1));
    if (
      Array.isArray(parts) &&
      parts.length === 2 &&
      parts.every((part) => typeof part === "string" && part.length > 0) &&
      scope === PREFIX + JSON.stringify(parts) + ":"
    )
      return scope;
  } catch {
    // A damaged tab record cannot authorize deletion of a broader prefix.
  }
  return null;
}

/** Only an authenticated bootstrap exposes the matching draft namespace. Expiry freezes every stale editor. */
export function switchBrowserDraftScope(current: EngineEndpoint | null): (() => void) | undefined {
  owned = new Set();
  if (current?.host.kind !== "browser") {
    active = null;
    return;
  }
  active = current;
  const lease = ++generation;
  const scope = scopeOf(current)!;
  try {
    owned = new Set(storedKeys(scope));
  } catch {
    storageErrors++;
  }
  try {
    const previous = previousScope();
    sessionStorage.setItem(PREVIOUS, scope);
    if (previous && previous !== scope) {
      const previousKeys = storedKeys(previous);
      if (!previousKeys.length) return;
      return () => {
        if (active === current && generation === lease) for (const key of previousKeys) removeRevision(key);
      };
    }
  } catch {
    // An unavailable tab store does not affect online authentication.
  }
}

export function browserDraftEntries(endpoint: EngineEndpoint): { resource: string; value: string }[] {
  const scope = scopeOf(endpoint);
  if (!scope || active !== endpoint) return [];
  return sealBrowserDrafts(endpoint).entries;
}

export function sealBrowserDrafts(owner: EngineEndpoint) {
  const scope = scopeOf(owner);
  if (!scope || owner !== active) throw new Error("草稿会话已失效");
  const lease = generation;
  const records = new Map<string, string>();
  const entries: { resource: string; value: string }[] = [];
  for (const key of owned) {
    const value = localStorage.getItem(key);
    if (value === null) continue;
    records.set(key, value);
    entries.push({ resource: decodeURIComponent(key.slice(scope.length, key.lastIndexOf(":"))), value });
  }
  return {
    entries,
    clearUnchanged() {
      if (lease !== generation) throw new Error("草稿会话已切换");
      for (const [key, value] of records) {
        if (localStorage.getItem(key) === value) removeRevision(key);
        records.delete(key);
      }
    },
  };
}

/** The signed-out tab can discard its previous local drafts without revealing any draft contents. */
export function preparePreviousDraftClear() {
  const scope = !active && previousScope();
  const lease = generation;
  const keys = scope ? storedKeys(scope) : [];
  return () => {
    if (!scope || active || generation !== lease || previousScope() !== scope) return;
    for (const key of keys) removeRevision(key);
    if (!storedKeys(scope).length) sessionStorage.removeItem(PREVIOUS);
  };
}

export function hasPreviousBrowserDrafts(): boolean {
  try {
    const scope = !active && previousScope();
    return !!scope && storedKeys(scope).length > 0;
  } catch {
    return false;
  }
}
