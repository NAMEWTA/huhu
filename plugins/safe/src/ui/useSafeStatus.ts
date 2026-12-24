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
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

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
  basis: FormBasis | undefined;
};
// The original lock's presentation metadata only. No status, secret or write authority.
type FormBasis = Session & { initialized: boolean };
type EventForm = { basis: Session; session: Session; initialized: boolean };
type FormView = { request: Extract<Lock, { phase: "read" }>; refresh: View["refresh"] };
type Lookup = {
  phase: "lookup";
  command: Command;
  message?: never;
  observe(session: Session | undefined, refresh: View["refresh"]): void;
};

function sameSession(a: Session, b: Session) {
  return a.instanceId === b.instanceId && a.generation === b.generation;
}

function confirmedBasis(status: SafeStatus | undefined, session: Session | undefined = status): FormBasis | undefined {
  if (!status || !session || status.corrupt || typeof status.initialized !== "boolean" || !sameSession(status, session))
    return;
  return { instanceId: status.instanceId, generation: status.generation, initialized: status.initialized };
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
  const formViews = new Map<FormView, Promise<void>>();
  const events = new Map<string, Session>();
  const notify = () => {
    for (const update of listeners) update();
  };
  let current: Lock | Lookup | undefined;
  let formBasis: FormBasis | undefined;
  let eventForm: EventForm | undefined;
  let connection: number | undefined;
  let detach: (() => void) | undefined;
  const clearFormEvidence = () => {
    formBasis = undefined;
    if (!eventForm) return;
    eventForm = undefined;
    notify();
  };
  const recordEvent = (session: Session) => {
    const last = events.get(session.instanceId);
    if (last && invalidates(session, last)) return false;
    events.set(session.instanceId, session);
    notify();
    return true;
  };
  return {
    views,
    recovering,
    formViews,
    bind(engine: EngineClient) {
      const generation = engine.connectionGeneration;
      if (connection !== undefined && generation <= connection) return generation === connection;
      detach?.();
      connection = generation;
      clearFormEvidence();
      // The client owns this observer independently of any mounted Safe pane.
      // A later client with the same endpoint cannot reuse the earlier evidence.
      detach = engine.onSessionObservation((event) => {
        if (connection !== generation) return;
        if (!event) return clearFormEvidence();
        if (event.vaultId !== engine.vaultId) return;
        if (
          event.type === "engine.closing" ||
          event.type === "knowledge.policyChanged" ||
          event.type === "safe.unlocked"
        )
          return clearFormEvidence();
        if (event.type === "plugin.stateChanged") {
          const plugin = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
          if (plugin.success && plugin.data.id === "safe") clearFormEvidence();
        }
        if (
          event.type !== "safe.locked" ||
          !formBasis ||
          !current ||
          current.phase === "lookup" ||
          current.phase === "rejected" ||
          !covers(current, formBasis)
        )
          return;
        const lock = EVENT_PAYLOADS["safe.locked"].safeParse(event.payload);
        if (!lock.success || !invalidates(formBasis, lock.data)) return;
        const next = { instanceId: lock.data.instanceId, generation: lock.data.generation };
        if (lock.data.reason === "corrupt") clearFormEvidence();
        const last = events.get(next.instanceId);
        if (last && invalidates(next, last)) return;
        if (formBasis && next.generation > formBasis.generation) {
          const { initialized, ...basis } = formBasis;
          eventForm = { basis, session: next, initialized };
        }
        // The late event can arrive after the original pane has unmounted.
        // The mounted listener still handles unrelated lock/lookup events.
        if (recordEvent(next) && current?.phase === "pending") current.observe(next);
      });
      return true;
    },
    beginForm(engine: EngineClient, session: Session, basis: FormBasis | undefined) {
      if (connection !== engine.connectionGeneration) return;
      clearFormEvidence();
      if (basis && sameSession(basis, session)) formBasis = basis;
    },
    eventForm: (engine: EngineClient) => (connection === engine.connectionGeneration ? eventForm : undefined),
    discardForm(engine: EngineClient) {
      if (connection === engine.connectionGeneration) clearFormEvidence();
    },
    snapshot: () => current,
    subscribe(update: () => void) {
      listeners.add(update);
      return () => listeners.delete(update);
    },
    publish(lock: Lock | Lookup | undefined) {
      current = lock;
      if (
        formBasis &&
        (!lock || lock.phase === "lookup" || lock.phase === "rejected" || !sameSession(lock.session, formBasis))
      )
        clearFormEvidence();
      notify();
    },
    // Keep validated lock events independent of the pane lifetime and any local write.
    lastEvent: (instanceId: string) => events.get(instanceId),
    recordEvent,
    acknowledge(status: SafeStatus) {
      const last = events.get(status.instanceId);
      if (!last || status.generation < last.generation || (status.generation === last.generation && !status.locked))
        return;
      events.delete(status.instanceId);
      if (eventForm?.session.instanceId === status.instanceId) clearFormEvidence();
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
  options: {
    leave?: boolean;
    refresh?: () => Promise<void>;
    command?: Command;
    readFirst?: boolean;
    basis?: FormBasis;
  },
) {
  const { leave = false, refresh, command, readFirst } = options;
  const state = lockState(engine);
  if (!state.bind(engine)) return;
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
  // Capture the original confirmed form kind once. A boundary can erase it,
  // never rearm it from a cached status while this operation remains pending.
  state.beginForm(engine, session, options.basis);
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
  const basis = confirmedBasis(latest);
  await requestLock(command.engine, latest, { command, ...(refresh && { refresh }), ...(basis && { basis }) });
}

export async function lockCurrentSafe(getEngine: () => EngineClient | null) {
  const engine = getEngine();
  if (!engine) return;
  try {
    const state = lockState(engine);
    if (!state.bind(engine)) return;
    const command = { engine, isCurrent: () => getEngine() === engine };
    const pending = state.snapshot();
    if (pending?.phase === "read" && pending.form === "clearing") return;
    // A hint is explicitly read-only. It never enters state.views or requestLock.
    const forms = [...state.formViews].filter(([form]) => form.request === pending);
    const form = forms[0]?.[0];
    if (form && pending?.phase === "read") {
      await verifyOnly(
        state,
        pending,
        form.refresh,
        forms.map(([, done]) => done),
        command,
      );
      return;
    }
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
      if (pending?.phase === "read") {
        // Reconcile the existing write, even if a late event proved a newer
        // generation. A hidden/invalidated hint cannot authorize a second lock.
        const latest = await engine.call<SafeStatus>("safe.status", {});
        if (command.isCurrent() && state.snapshot() === pending) {
          if (pending.awaitGeneration !== undefined && !covers(pending, latest)) state.publish(undefined);
          else state.reconcile(pending, latest);
        }
        return;
      }
      return await lockFromHome(command, pending);
    }
    // An event can show a new locked form while the pane's query still belongs to the old write.
    const prior = view.recovery;
    if (prior && !covers(prior, view)) {
      if (pending !== prior) return;
      const cleared = [...state.views].filter(([candidate]) => candidate.recovery === prior).map(([, done]) => done);
      await verifyOnly(state, prior, view.refresh, cleared, command);
      return;
    }
    await requestLock(engine, view, {
      command,
      readFirst: view.locked,
      refresh: view.refresh,
      ...(view.basis && { basis: view.basis }),
    });
  } catch {
    if (getEngine() === engine) showWorkbenchFeedback(readFailed, "error");
  }
}

async function verifyOnly(
  state: ReturnType<typeof createLockState>,
  prior: Extract<Lock, { phase: "read" }>,
  refresh: View["refresh"],
  cleared: readonly Promise<void>[],
  command: Command,
) {
  const clearing = { ...prior, form: "clearing" as const };
  state.publish(clearing);
  try {
    await Promise.all(cleared);
    if (state.snapshot() === clearing && command.isCurrent()) await refresh();
  } finally {
    if (state.snapshot() === clearing) state.publish(prior);
  }
}

export function useSafeStatus() {
  const engine = useEngine();
  const qc = useQueryClient();
  const status = useCapability<SafeStatus>("safe.status", {});
  const state = lockState(engine);
  useLayoutEffect(() => {
    state.bind(engine);
  }, [state, engine]);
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
  const st = status.data;
  const basisRef = useRef<FormBasis | undefined>(undefined);
  useLayoutEffect(() => {
    basisRef.current = status.error ? undefined : confirmedBasis(st);
    if (st?.corrupt || status.error instanceof CapabilityError) state.discardForm(engine);
  }, [st, status.error, state, engine]);
  const lockSession = useCallback(
    (session: Session, leave = false) => {
      const basis = basisRef.current;
      return requestLock(engine, session, { leave, refresh, ...(basis && { basis }) });
    },
    [engine, refresh],
  );
  const evidence = useSyncExternalStore(state.subscribe, () => state.eventForm(engine));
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
  const formHint =
    !st &&
    !(status.error instanceof CapabilityError) &&
    pending?.phase === "read" &&
    evidence &&
    covers(pending, evidence.basis) &&
    !covers(pending, evidence.session)
      ? evidence
      : undefined;
  const basis = st ?? formHint?.basis;
  const recovery = pending?.phase === "read" && basis && covers(pending, basis) ? pending : undefined;
  const formReady =
    pending?.phase === "read" && pending.form === "ready" && st?.locked && st.generation === pending.session.generation;
  const lock =
    pending?.phase === "lookup" ||
    recovery?.form === "clearing" ||
    (session && pending && covers(pending, session) && !formReady)
      ? pending
      : undefined;
  const visible = (st ? !st.corrupt : !!formHint) && !lock;
  const unlocked = !!st && visible && st.initialized && !locked;
  const awaitingStatus = !!formHint || (!!observed && !!st && (!st.locked || st.generation < observed.generation));
  // Session loss can surface before the new generation arrives. Reserve its form key only, never a write token.
  const unlockGeneration =
    observed && st && !st.locked
      ? Math.max(observed.generation, st.generation + 1)
      : (session?.generation ?? formHint?.session.generation);
  const basisInitialized = status.error ? undefined : confirmedBasis(st, session)?.initialized;
  useLayoutEffect(() => {
    if (lock?.phase === "read") {
      state.recovering.add(refresh);
      return () => {
        state.recovering.delete(refresh);
      };
    }
    if (!visible) return;
    if (formHint && recovery) {
      const form = { request: recovery, refresh };
      let cleared: () => void;
      state.formViews.set(
        form,
        new Promise<void>((resolve) => {
          cleared = resolve;
        }),
      );
      return () => {
        cleared();
        state.formViews.delete(form);
      };
    }
    // Only a real status can register a view from which a lock may be sent.
    if (!session) return;
    const view = {
      instanceId: session.instanceId,
      generation: session.generation,
      locked,
      refresh,
      recovery,
      basis:
        typeof basisInitialized === "boolean"
          ? { instanceId: session.instanceId, generation: session.generation, initialized: basisInitialized }
          : undefined,
    };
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
  }, [
    state,
    visible,
    locked,
    session?.instanceId,
    session?.generation,
    refresh,
    lock?.phase,
    recovery,
    formHint,
    basisInitialized,
  ]);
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
    formHint,
    setLastLock,
    lock,
    lockSession,
  };
}
