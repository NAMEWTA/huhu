import type { EngineClient } from "@huhu/workbench";

export type Pending = { intentKey: string; action: "replace" | "clear"; operationId?: string };
const sessions = new WeakMap<EngineClient, ReturnType<typeof createSession>>();

// Reconnect only within the same tab, vault and workbench principal.
// Keep the opaque lookup and action, never arguments, credentials, tokens or replies.
function read(storageKey: string): Pending | undefined {
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (!saved) return;
    const [intentKey, action, operationId]: unknown[] = JSON.parse(saved);
    if (
      typeof intentKey !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(intentKey) ||
      (action !== "replace" && action !== "clear")
    )
      return;
    return { intentKey, action, ...(typeof operationId === "string" && operationId ? { operationId } : {}) };
  } catch {
    return;
  }
}
function createSession(engine: EngineClient, receiptScope?: string) {
  const { host, vaultId } = engine.endpoint;
  const scope = JSON.stringify([
    "huhu:tools:deepseek",
    vaultId,
    receiptScope,
    host.kind,
    host.kind === "browser" ? host.draftScopeId : null,
  ]);
  let pending = receiptScope ? read(scope) : undefined;
  const listeners = new Set<() => void>();
  function remember() {
    try {
      if (pending)
        sessionStorage.setItem(scope, JSON.stringify([pending.intentKey, pending.action, pending.operationId]));
      else sessionStorage.removeItem(scope);
    } catch {
      // Storage may be disabled. The engine session still owns the unresolved operation.
    }
  }
  return {
    receiptScope,
    read: () => pending,
    remember,
    set(value?: Pending) {
      pending = value;
      remember();
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
export function sessionFor(engine: EngineClient, receiptScope?: string) {
  let session = sessions.get(engine);
  if (!session || (receiptScope && session.receiptScope !== receiptScope))
    sessions.set(engine, (session = createSession(engine, receiptScope)));
  return session;
}
