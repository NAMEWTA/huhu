import { EVENT_PAYLOADS } from "@huhu/contracts";
import { showWorkbenchFeedback } from "@huhu/ui";
import {
  CapabilityError,
  queryKey,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  type EngineClient,
} from "@huhu/workbench";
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
  return status.corruptFile === "manifest.json"
    ? "保险箱清单 manifest.json 缺失或损坏。请检查原始文件，无法打开保险箱。"
    : "保险箱密钥环 keyring.json 缺失、损坏或含旧格式。请检查原始文件，无法打开保险箱。";
}

function invalidates(session: Session, locked: Session): boolean {
  return session.instanceId === locked.instanceId && session.generation <= locked.generation;
}

type Lock = { session: Session; leave: boolean } & (
  | { phase: "pending"; message?: never }
  | { phase: "read" | "rejected"; message: string }
);
type View = Session & { locked: boolean; refresh: () => Promise<void> };

// A lock outlives the exiting pane. Reject even a fresh cache hit for that generation.
function createLockState() {
  const listeners = new Set<() => void>();
  const views = new Map<View, Promise<void>>();
  const recovering = new Set<View["refresh"]>();
  let current: Lock | undefined;
  return {
    views,
    recovering,
    snapshot: () => current,
    subscribe(update: () => void) {
      listeners.add(update);
      return () => listeners.delete(update);
    },
    publish(lock: Lock | undefined) {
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

const readFailed = "无法确认保险箱状态，请重试。";

async function requestLock(
  engine: EngineClient,
  { instanceId, generation }: Session,
  options: { leave?: boolean; refresh?: () => Promise<void>; isCurrent?: () => boolean; readFirst?: boolean },
) {
  const { leave = false, refresh, isCurrent, readFirst } = options;
  const state = lockState(engine);
  const session = { instanceId, generation };
  const prior = state.snapshot();
  if (prior && invalidates(session, prior.session) && prior.phase !== "rejected") {
    if (prior.phase === "read") void refresh?.().catch(() => undefined);
    return prior.message ?? "正在锁定保险箱…";
  }
  const lock: Lock = { session, leave, phase: "pending" };
  // Commit removal of every sensitive view before even the global command's status read.
  const cleared = [...state.views].filter(([view]) => invalidates(view, session)).map(([, cleared]) => cleared);
  state.publish(lock);
  await Promise.all(cleared);
  const current = () => state.snapshot() === lock && (!isCurrent || isCurrent());
  if (readFirst) {
    const latest = current() ? await engine.call<Session>("safe.status", {}).catch(() => null) : null;
    if (!current() || latest?.instanceId !== instanceId || latest.generation !== generation || state.views.size) {
      // Only the original locked/setup form may reopen empty. A replacement view owns its own draft.
      if (state.snapshot() === lock) state.publish(undefined);
      return readFailed;
    }
  }
  const finish = (next: Lock | undefined) => {
    if (state.snapshot() === lock) state.publish(next);
    void refresh?.().catch(() => undefined);
  };
  if (!current()) {
    const message = "资料库连接或插件状态已改变";
    finish({ ...lock, phase: "rejected", message });
    return message;
  }
  const unconfirmed = "锁定结果尚未确认，请重新读取状态。";
  try {
    const receipt = await engine.call<Pick<SafeStatus, "locked" | "generation">>(
      "safe.lock",
      { session, ...(leave && { reason: "leave" }) },
      { write: true },
    );
    if (leave && receipt.locked === false && receipt.generation === generation) {
      // Only this request's authoritative skip can reopen the same generation.
      finish(undefined);
      return null;
    }
    const message = receipt.locked ? "保险箱已锁定，请重新读取状态。" : unconfirmed;
    finish({ ...lock, phase: "read", message });
    return receipt.locked ? null : message;
  } catch (cause) {
    // A transport failure cannot establish that the write was rejected.
    const outcome = cause instanceof CapabilityError ? cause.details?.["outcome"] : undefined;
    const rejected = cause instanceof CapabilityError && (outcome === "rejected" || outcome === "not-accepted");
    const message = rejected ? cause.message : unconfirmed;
    finish({ ...lock, phase: rejected ? "rejected" : "read", message });
    return message;
  }
}

export async function lockCurrentSafe(getEngine: () => EngineClient | null) {
  const engine = getEngine();
  if (!engine) return;
  try {
    const state = lockState(engine);
    const views = [...state.views.keys()];
    const view = views.find((candidate) => !candidate.locked) ?? views[0];
    // A hidden form may still be reconciling a write. A fresh direct read could authorize a second lock.
    if (!view) {
      if (state.snapshot()?.phase === "pending") return;
      const recover = state.recovering.values().next().value;
      if (recover) {
        await recover();
        return;
      }
    }
    const session = view ?? (await engine.call<Session>("safe.status", {}));
    if (getEngine() !== engine || (!view && state.views.size)) return;
    const error = await requestLock(engine, session, {
      isCurrent: () => getEngine() === engine,
      ...(view && { readFirst: view.locked, refresh: view.refresh }),
    });
    if (getEngine() === engine) showWorkbenchFeedback(error ?? "保险箱已锁定", error ? "error" : "success");
  } catch {
    if (getEngine() === engine) showWorkbenchFeedback(readFailed, "error");
  }
}

export function useSafeStatus() {
  const engine = useEngine();
  const qc = useQueryClient();
  const status = useCapability<SafeStatus>("safe.status", {});
  const state = lockState(engine);
  const pending = useSyncExternalStore(state.subscribe, state.snapshot);
  const refresh = useCallback(
    () => qc.invalidateQueries({ queryKey: queryKey(engine.vaultId, "safe.status"), exact: true }),
    [engine, qc],
  );
  const lockSession = useCallback(
    (session: Session, leave = false) => requestLock(engine, session, { leave, refresh }),
    [engine, refresh],
  );
  const [lastLock, updateLastLock] = useState<Session | null>(null);
  function setLastLock(session: Session) {
    updateLastLock((last) => (last && invalidates(session, last) ? last : session));
  }
  useEngineEvents((event) => {
    if (event.type !== "safe.locked" || event.vaultId !== engine.vaultId || !status.data) return;
    const lock = EVENT_PAYLOADS["safe.locked"].safeParse(event.payload);
    if (lock.success && invalidates(status.data, lock.data)) setLastLock(lock.data);
  });
  const st = status.data;
  const observed = st && lastLock && invalidates(st, lastLock) ? lastLock : null;
  const locked = !st || st.locked || !!observed;
  const session = observed ?? st;
  const lock = session && pending && invalidates(session, pending.session) ? pending : undefined;
  const visible = !!st && !st.corrupt && !lock;
  const unlocked = visible && st.initialized && !locked;
  const awaitingStatus = !!observed && !!st && (!st.locked || st.generation < observed.generation);
  // Session loss can surface before the new generation arrives. Reserve its form key only, never a write token.
  const unlockGeneration =
    observed && st && !st.locked ? Math.max(observed.generation, st.generation + 1) : session?.generation;
  useLayoutEffect(() => {
    if (lock?.phase === "read") {
      state.recovering.add(refresh);
      return () => {
        state.recovering.delete(refresh);
      };
    }
    if (!visible || !session) return;
    const view = { instanceId: session.instanceId, generation: session.generation, locked, refresh };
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
  }, [state, visible, locked, session?.instanceId, session?.generation, refresh, lock?.phase]);
  useEffect(() => {
    if (!unlocked) return;
    const id = setInterval(() => void refresh(), 5000);
    return () => clearInterval(id);
  }, [unlocked, refresh]);
  return {
    status,
    refresh,
    unlocked,
    locked,
    unlockGeneration,
    awaitingStatus,
    setLastLock,
    lock,
    lockError:
      lock?.phase === "read" ? (status.isFetching ? undefined : `${lock.message}此时重试只会核对状态。`) : lock?.message,
    lockSession,
  };
}
