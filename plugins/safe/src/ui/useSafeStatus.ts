import { EVENT_PAYLOADS } from "@huhu/contracts";
import { showWorkbenchFeedback } from "@huhu/ui";
import { queryKey, useCapability, useEngine, useEngineEvents, useQueryClient, type EngineClient } from "@huhu/workbench";
import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";

export interface Session {
  instanceId: string;
  generation: number;
}

export interface SafeStatus extends Session {
  initialized: boolean;
  locked: boolean;
  corrupt: boolean;
  corruptFile?: "keyring.json" | "manifest.json";
  cooldownSeconds: number;
  autoLockMinutes: number;
  lockOnLeave: boolean;
}

export function damagedSafeMessage(status: SafeStatus) {
  return status.corruptFile === "manifest.json" ? "保险箱清单 manifest.json 缺失或损坏。请检查原始文件，无法打开保险箱。" : "保险箱密钥环 keyring.json 缺失、损坏或含旧格式。请检查原始文件，无法打开保险箱。";
}

function invalidates(session: Session, locked: Session): boolean {
  return session.instanceId === locked.instanceId && session.generation <= locked.generation;
}

type Lock = { session: Session; leave: boolean; result: Promise<string | null> };

// A lock outlives the exiting pane. Reject even a fresh cache hit for that generation.
function createLockState() {
  const listeners = new Set<() => void>();
  const views = new Map<Session, Promise<void>>();
  let current: Lock | undefined;
  return {
    views,
    snapshot: () => current,
    subscribe(update: () => void) {
      listeners.add(update);
      return () => listeners.delete(update);
    },
    publish(lock: Lock) {
      current = lock;
      for (const update of listeners) update();
    },
  };
}
const locks = new WeakMap<EngineClient["endpoint"], ReturnType<typeof createLockState>>();
function lockState(engine: EngineClient) {
  let state = locks.get(engine.endpoint);
  if (!state) {
    state = createLockState();
    locks.set(engine.endpoint, state);
  }
  return state;
}

export function requestLock(engine: EngineClient, { instanceId, generation }: Session, leave = false, isCurrent = () => true) {
  const state = lockState(engine);
  const session = { instanceId, generation };
  // React commits the removal of all sensitive views before the write, even during a crossfade.
  const cleared = [...state.views].filter(([view]) => invalidates(view, session)).map(([, cleared]) => cleared);
  const result = Promise.all(cleared)
    .then(() => {
      if (!isCurrent()) throw new Error("资料库连接或插件状态已改变");
      return engine.call("safe.lock", { session, ...(leave && { reason: "leave" }) }, { write: true });
    })
    .then(
      () => null,
      (cause: unknown) => (cause instanceof Error ? cause.message : "无法锁定保险箱"),
    );
  state.publish({ session, leave, result });
  return result;
}

export async function lockCurrentSafe(getEngine: () => EngineClient | null) {
  const engine = getEngine();
  if (!engine) return;
  try {
    const state = lockState(engine);
    const session = state.views.keys().next().value ?? (await engine.call<Session>("safe.status", {}));
    if (getEngine() !== engine) return;
    const error = await requestLock(engine, session, false, () => getEngine() === engine);
    if (getEngine() === engine) showWorkbenchFeedback(error ?? "保险箱已锁定", error ? "error" : "success");
  } catch {
    if (getEngine() === engine) showWorkbenchFeedback("无法确认保险箱状态，请重试。", "error");
  }
}

export function useSafeStatus() {
  const engine = useEngine();
  const qc = useQueryClient();
  const status = useCapability<SafeStatus>("safe.status", {});
  const state = lockState(engine);
  const pending = useSyncExternalStore(state.subscribe, state.snapshot);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: queryKey(engine.vaultId, "safe.status"), exact: true }), [engine, qc]);
  const [lastLock, setLastLock] = useState<Session | null>(null);
  const [failure, setFailure] = useState<{ lock: Lock; message: string }>();
  useEngineEvents((event) => {
    if (event.type !== "safe.locked" || event.vaultId !== engine.vaultId || !status.data) return;
    const lock = EVENT_PAYLOADS["safe.locked"].safeParse(event.payload);
    if (lock.success && invalidates(status.data, lock.data)) setLastLock(lock.data);
  });
  const st = status.data;
  const locked = !st || st.locked || (lastLock !== null && invalidates(st, lastLock));
  const lock = !locked && pending && invalidates(st, pending.session) ? pending : undefined;
  const unlocked = !!st?.initialized && !st.corrupt && !locked && !lock;
  useLayoutEffect(() => {
    if (!unlocked) return;
    const view = { instanceId: st.instanceId, generation: st.generation };
    let cleared: () => void;
    state.views.set(
      view,
      new Promise<void>((resolve) => {
        cleared = resolve;
      }),
    );
    return () => {
      cleared();
      state.views.delete(view);
    };
  }, [state, unlocked, st?.instanceId, st?.generation]);
  useEffect(() => {
    if (!lock) return;
    let live = true;
    void lock.result.then((message) => {
      if (live && message) setFailure({ lock, message });
      void refresh();
    });
    return () => {
      live = false;
    };
  }, [lock, refresh]);
  useEffect(() => {
    if (!unlocked) return;
    const id = setInterval(() => void refresh(), 5000);
    return () => clearInterval(id);
  }, [unlocked, refresh]);
  const lockError = failure && failure.lock === lock ? failure.message : undefined;
  return { status, refresh, unlocked, locked, setLastLock, lock, lockError };
}
