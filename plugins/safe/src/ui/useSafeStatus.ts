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

type Command = { engine: EngineClient; isCurrent: () => boolean };
type Lock = { session: Session; leave: boolean } & (
  | { phase: "pending"; queue: (command: Command) => void; observe: (session: Session) => void; message?: never }
  | { phase: "read"; message: string; awaitGeneration?: number; form?: "blocked" | "ready" | "clearing" }
  | { phase: "rejected"; message: string }
);
type View = Session & {
  locked: boolean;
  refresh: () => Promise<void>;
  recovery: Extract<Lock, { phase: "read" }> | undefined;
};
type Lookup = {
  phase: "lookup";
  command: Command;
  message?: never;
  observe(session: Session | undefined, refresh: View["refresh"]): void;
};

function sameSession(a: Session, b: Session) {
  return a.instanceId === b.instanceId && a.generation === b.generation;
}

function covers(lock: Lock, session: Session) {
  if (lock.phase === "read" && lock.awaitGeneration !== undefined)
    return session.instanceId === lock.session.instanceId && session.generation < lock.awaitGeneration;
  return invalidates(session, lock.session);
}

// Events and direct reads can advance before the pane's query. Keep its old cache covered across remounts.
function waitForStatus(session: Session, latest: Session): Lock {
  return {
    session,
    leave: false,
    phase: "read",
    message: "正在核对保险箱状态…",
    ...(latest.instanceId === session.instanceId &&
      latest.generation > session.generation && {
        awaitGeneration: latest.generation,
      }),
  };
}

// A lock outlives the exiting pane. Reject even a fresh cache hit for that generation.
function createLockState() {
  const listeners = new Set<() => void>();
  const views = new Map<View, Promise<void>>();
  const recovering = new Set<View["refresh"]>();
  const events = new Map<string, Session>();
  const notify = () => {
    for (const update of listeners) update();
  };
  let current: Lock | Lookup | undefined;
  return {
    views,
    recovering,
    snapshot: () => current,
    subscribe(update: () => void) {
      listeners.add(update);
      return () => listeners.delete(update);
    },
    publish(lock: Lock | Lookup | undefined) {
      current = lock;
      notify();
    },
    // Keep validated lock events independent of the pane lifetime and any local write.
    lastEvent: (instanceId: string) => events.get(instanceId),
    recordEvent(session: Session) {
      const last = events.get(session.instanceId);
      if (last && invalidates(session, last)) return false;
      events.set(session.instanceId, session);
      notify();
      return true;
    },
    acknowledge(status: SafeStatus) {
      const last = events.get(status.instanceId);
      if (!last || status.generation < last.generation || (status.generation === last.generation && !status.locked))
        return;
      events.delete(status.instanceId);
      notify();
    },
    reconcile(request: Lock, latest: SafeStatus) {
      if (request !== current || request.phase !== "read" || request.awaitGeneration !== undefined) return;
      if (latest.instanceId !== request.session.instanceId || latest.generation > request.session.generation) {
        this.publish(waitForStatus(request.session, latest));
      } else if (
        request.form === "blocked" &&
        latest.generation === request.session.generation &&
        latest.locked &&
        !latest.corrupt
      ) {
        // This proves the form is safe to reopen, not what happened to the original write.
        this.publish({ ...request, form: "ready" });
      }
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
  { instanceId, generation, locked }: Session & { locked?: boolean },
  options: { leave?: boolean; refresh?: () => Promise<void>; command?: Command; readFirst?: boolean },
) {
  const { leave = false, refresh, command, readFirst } = options;
  const state = lockState(engine);
  const session = { instanceId, generation };
  const cleared = [...state.views].filter(([view]) => invalidates(view, session)).map(([, cleared]) => cleared);
  const prior = state.snapshot();
  if (prior?.phase === "lookup" && prior.command !== command) return;
  if (prior && prior.phase !== "lookup" && covers(prior, session) && prior.phase !== "rejected") {
    if (prior.phase === "pending" && command) prior.queue(command);
    if (prior.phase === "read") {
      if (prior.form === "ready") {
        const blocked = { ...prior, form: "blocked" as const };
        state.publish(blocked);
        await Promise.all(cleared);
        if (state.snapshot() !== blocked || (command && !command.isCurrent())) return;
      }
      void refresh?.().catch(() => undefined);
    }
    return;
  }
  let manual = command;
  let newest = generation;
  const lock: Lock = {
    session,
    leave,
    phase: "pending",
    queue(next) {
      if (leave) manual ??= next;
    },
    // A view can advance past the lock and unmount before the HTTP reply arrives.
    observe(next) {
      if (state.snapshot() !== lock) return;
      if (next.instanceId !== instanceId) state.publish(undefined);
      else newest = Math.max(newest, next.generation);
    },
  };
  // Commit removal of every sensitive view before even the global command's status read.
  state.publish(lock);
  await Promise.all(cleared);
  const current = () => state.snapshot() === lock && newest === generation && (!command || command.isCurrent());
  const finish = (next: Lock | undefined, feedback?: string | null, through = generation) => {
    if (state.snapshot() !== lock) return;
    if (newest > through) return state.publish(waitForStatus(session, { instanceId, generation: newest }));
    state.publish(next);
    if (manual && !manual.isCurrent()) return;
    void refresh?.().catch(() => undefined);
    if (manual && feedback !== undefined)
      showWorkbenchFeedback(feedback ?? "保险箱已锁定", feedback ? "error" : "success");
  };
  if (!current()) return finish(undefined);
  if (readFirst) {
    const latest = await engine.call<SafeStatus>("safe.status", {}).catch(() => null);
    if (!current() || state.views.size) return finish(undefined);
    if (!latest) {
      state.publish(undefined);
      showWorkbenchFeedback(readFailed, "error");
      return;
    }
    if (latest.instanceId !== instanceId || latest.generation !== generation)
      return finish(waitForStatus(session, latest));
    locked = latest.locked;
  }
  const unconfirmed = "锁定结果尚未确认，请重新读取状态。";
  const unknown = (): Lock => ({
    session,
    leave: leave && !manual,
    phase: "read",
    message: unconfirmed,
    ...(locked && { form: "blocked" as const }),
  });
  try {
    let receipt = await engine.call<Pick<SafeStatus, "locked" | "generation">>(
      "safe.lock",
      { session, ...(leave && { reason: "leave" }) },
      { write: true },
    );
    if (leave && receipt.locked === false && receipt.generation === generation) {
      // Keep the pane covered while handing an explicit skip to a queued manual command.
      if (!manual?.isCurrent() || !current()) return finish(undefined);
      const latest = await manual.engine.call<SafeStatus>("safe.status", {}).catch(() => null);
      if (!current() || !manual.isCurrent() || state.views.size) return finish(undefined);
      if (!latest) return finish({ session, leave: false, phase: "rejected", message: readFailed }, readFailed);
      if (
        latest.instanceId !== instanceId ||
        latest.generation !== generation ||
        latest.locked !== false ||
        latest.corrupt
      )
        return finish(waitForStatus(session, latest));
      receipt = await manual.engine.call<typeof receipt>("safe.lock", { session }, { write: true });
    }
    if (!receipt.locked) return finish(unknown(), unconfirmed);
    finish(
      {
        session,
        leave,
        phase: "read",
        message: "保险箱已锁定，请重新读取状态。",
        awaitGeneration: receipt.generation,
      },
      null,
      receipt.generation,
    );
  } catch (cause) {
    // A transport failure cannot establish that the write was rejected.
    const outcome = cause instanceof CapabilityError ? cause.details?.["outcome"] : undefined;
    const rejected = cause instanceof CapabilityError && (outcome === "rejected" || outcome === "not-accepted");
    if (rejected)
      finish({ session, leave: leave && !manual, phase: "rejected", message: cause.message }, cause.message);
    else finish(unknown(), unconfirmed);
  }
}

async function lockFromHome(command: Command, prior: Lock | undefined) {
  const state = lockState(command.engine);
  // A returning pane must stay covered even if it leaves again before the direct read completes.
  const pane: { observed?: Session; refresh?: View["refresh"]; changed?: boolean } = {};
  const lookup: Lookup = {
    phase: "lookup",
    command,
    observe(session, refreshView) {
      pane.refresh = refreshView;
      if (!session) return;
      if (pane.observed && !sameSession(pane.observed, session)) pane.changed = true;
      pane.observed = session;
    },
  };
  state.publish(lookup);
  const latest = await command.engine.call<SafeStatus>("safe.status", {}).catch(() => null);
  if (state.snapshot() !== lookup) return;
  if (!command.isCurrent()) return state.publish(prior);
  const { observed, changed, refresh } = pane;
  if (!latest || changed || (observed && !sameSession(observed, latest))) {
    if (latest && observed && latest.instanceId === observed.instanceId && latest.generation > observed.generation)
      state.publish(waitForStatus(observed, latest));
    else state.publish(prior);
    showWorkbenchFeedback(readFailed, "error");
    void refresh?.().catch(() => undefined);
    return;
  }
  if (prior?.phase === "read" && covers(prior, latest)) return state.publish(prior);
  await requestLock(command.engine, latest, { command, ...(refresh && { refresh }) });
}

export async function lockCurrentSafe(getEngine: () => EngineClient | null) {
  const engine = getEngine();
  if (!engine) return;
  try {
    const state = lockState(engine);
    const command = { engine, isCurrent: () => getEngine() === engine };
    const pending = state.snapshot();
    if (pending?.phase === "read" && pending.form === "clearing") return;
    const views = [...state.views.keys()];
    const view = views.find((candidate) => !candidate.locked) ?? views[0];
    // A hidden form may still be reconciling a write. A fresh direct read could authorize a second lock.
    if (!view) {
      if (pending?.phase === "lookup") return;
      if (pending?.phase === "pending") return pending.queue(command);
      const recover = state.recovering.values().next().value;
      if (recover) {
        await recover();
        return;
      }
      if (pending?.phase === "read" && pending.awaitGeneration === undefined) {
        const latest = await engine.call<SafeStatus>("safe.status", {});
        if (command.isCurrent()) state.reconcile(pending, latest);
        return;
      }
      return await lockFromHome(command, pending);
    }
    // An event can show a new locked form while the pane's query still belongs to the old write.
    const prior = view.recovery;
    if (prior && !covers(prior, view)) {
      if (pending !== prior) return;
      const cleared = [...state.views].filter(([candidate]) => candidate.recovery === prior).map(([, done]) => done);
      const clearing = { ...prior, form: "clearing" as const };
      state.publish(clearing);
      try {
        await Promise.all(cleared);
        if (state.snapshot() === clearing && command.isCurrent()) await view.refresh();
      } finally {
        if (state.snapshot() === clearing) state.publish(prior);
      }
      return;
    }
    await requestLock(engine, view, { command, readFirst: view.locked, refresh: view.refresh });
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
    async (refetch?: () => Promise<unknown>) => {
      const request = state.snapshot();
      const key = queryKey(engine.vaultId, "safe.status");
      // An invalidation can finish without fetching or with the previous cached value on failure.
      const before = request?.phase === "read" ? qc.getQueryState<SafeStatus>(key) : undefined;
      if (refetch) await refetch();
      else await qc.invalidateQueries({ queryKey: key, exact: true });
      if (!before || request?.phase !== "read") return;
      const after = qc.getQueryState<SafeStatus>(key);
      if (after?.status === "success" && after.data && after.dataUpdateCount > before.dataUpdateCount)
        state.reconcile(request, after.data);
    },
    [engine, qc, state],
  );
  const lockSession = useCallback(
    (session: Session, leave = false) => requestLock(engine, session, { leave, refresh }),
    [engine, refresh],
  );
  const st = status.data;
  const lastEvent = useSyncExternalStore(state.subscribe, () => st && state.lastEvent(st.instanceId));
  const [ended, updateLastLock] = useState<Session | null>(null);
  function setLastLock(session: Session) {
    updateLastLock((last) => (last && invalidates(session, last) ? last : session));
  }
  useEngineEvents((event) => {
    if (event.type !== "safe.locked" || event.vaultId !== engine.vaultId || !status.data) return;
    const lock = EVENT_PAYLOADS["safe.locked"].safeParse(event.payload);
    if (lock.success && invalidates(status.data, lock.data) && state.recordEvent(lock.data)) {
      const request = state.snapshot();
      if (request?.phase === "pending") request.observe(lock.data);
      if (request?.phase === "lookup") request.observe(lock.data, refresh);
    }
  });
  const lastLock = ended && (!lastEvent || invalidates(lastEvent, ended)) ? ended : lastEvent;
  const observed = st && lastLock && invalidates(st, lastLock) ? lastLock : null;
  const locked = !st || st.locked || !!observed;
  const session = observed ?? st;
  useLayoutEffect(() => {
    if (st && lastEvent) state.acknowledge(st);
    if (pending?.phase === "lookup") pending.observe(session, refresh);
    if (session && pending?.phase === "pending") pending.observe(session);
    if (st && pending?.phase === "read" && !covers(pending, st) && state.snapshot() === pending)
      state.publish(undefined);
  }, [state, pending, session, st, refresh, lastEvent]);
  const recovery = pending?.phase === "read" && st && covers(pending, st) ? pending : undefined;
  const formReady =
    pending?.phase === "read" && pending.form === "ready" && st?.locked && st.generation === pending.session.generation;
  const lock =
    pending?.phase === "lookup" ||
    recovery?.form === "clearing" ||
    (session && pending && covers(pending, session) && !formReady)
      ? pending
      : undefined;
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
    const view = { instanceId: session.instanceId, generation: session.generation, locked, refresh, recovery };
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
  }, [state, visible, locked, session?.instanceId, session?.generation, refresh, lock?.phase, recovery]);
  useEffect(() => {
    if (!unlocked) return;
    const id = setInterval(() => void refresh(), 5000);
    return () => clearInterval(id);
  }, [unlocked, refresh]);
  return {
    status,
    refresh,
    reread: () => refresh(status.refetch),
    unlocked,
    locked,
    unlockGeneration,
    awaitingStatus,
    setLastLock,
    lock,
    lockSession,
  };
}
