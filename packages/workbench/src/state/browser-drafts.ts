import type { EngineEndpoint } from "../engine-client/client.js";

const PREFIX = "huhu:web-draft:";
const PREVIOUS = "huhu:previous-draft-scope";
let active: EngineEndpoint | null = null;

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
  const key = scope + encodeURIComponent(resource);
  return {
    read: () => (active === endpoint ? localStorage.getItem(key) : null),
    write: (value) => {
      if (active === endpoint) localStorage.setItem(key, value);
    },
    remove: () => {
      if (active === endpoint) localStorage.removeItem(key);
    },
  };
}

function storedKeys(scope: string): string[] {
  return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
    (key): key is string => key !== null && key.startsWith(scope),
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
  if (current?.host.kind !== "browser") {
    active = null;
    return;
  }
  active = current;
  try {
    const previous = previousScope();
    const scope = scopeOf(current)!;
    sessionStorage.setItem(PREVIOUS, scope);
    if (previous && previous !== scope && storedKeys(previous).length) {
      return () => {
        if (active === current) for (const key of storedKeys(previous)) localStorage.removeItem(key);
      };
    }
  } catch {
    // An unavailable tab store does not affect online authentication.
  }
}

export function browserDraftEntries(endpoint: EngineEndpoint): { resource: string; value: string }[] {
  const scope = scopeOf(endpoint);
  if (!scope || active !== endpoint) return [];
  return storedKeys(scope).map((key) => ({
    resource: decodeURIComponent(key.slice(scope.length)),
    value: localStorage.getItem(key) ?? "",
  }));
}

/** The signed-out tab can discard its previous local drafts without revealing any draft contents. */
export function clearBrowserDrafts(endpoint?: EngineEndpoint): void {
  if (endpoint && endpoint !== active) return;
  const scope = endpoint ? scopeOf(endpoint) : !active && previousScope();
  if (!scope) return;
  for (const key of storedKeys(scope)) localStorage.removeItem(key);
  if (!active) sessionStorage.removeItem(PREVIOUS);
}

export function hasPreviousBrowserDrafts(): boolean {
  try {
    const scope = !active && previousScope();
    return !!scope && storedKeys(scope).length > 0;
  } catch {
    return false;
  }
}
