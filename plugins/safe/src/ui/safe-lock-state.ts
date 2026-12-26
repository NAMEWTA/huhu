import { EVENT_PAYLOADS } from "@huhu/contracts";
import type { EngineClient } from "@huhu/workbench";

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

export function invalidates(session: Session, locked: Session): boolean {
  return session.instanceId === locked.instanceId && session.generation <= locked.generation;
}

export type Command = { engine: EngineClient; isCurrent: () => boolean };
export type Lock = { session: Session; leave: boolean } & (
  | { phase: "pending"; queue: (command: Command) => void; observe: (session: Session) => void; message?: never }
  | { phase: "read"; message: string; awaitGeneration?: number; form?: "blocked" | "ready" | "clearing" }
  | { phase: "rejected"; message: string }
);
export type View = Session & {
  locked: boolean;
  refresh: () => Promise<void>;
  recovery: Extract<Lock, { phase: "read" }> | undefined;
  basis: FormBasis | undefined;
};
// The original lock's presentation metadata only. No status, secret or write authority.
export type FormBasis = Session & { initialized: boolean };
type EventForm = { basis: Session; session: Session; initialized: boolean };
type FormView = { request: Extract<Lock, { phase: "read" }>; refresh: View["refresh"] };
export type Lookup = {
  phase: "lookup";
  command: Command;
  message?: never;
  observe(session: Session | undefined, refresh: View["refresh"]): void;
};

export function sameSession(a: Session, b: Session) {
  return a.instanceId === b.instanceId && a.generation === b.generation;
}

export function confirmedBasis(
  status: SafeStatus | undefined,
  session: Session | undefined = status,
): FormBasis | undefined {
  if (!status || !session || status.corrupt || typeof status.initialized !== "boolean" || !sameSession(status, session))
    return;
  return { instanceId: status.instanceId, generation: status.generation, initialized: status.initialized };
}

export function covers(lock: Lock, session: Session) {
  if (lock.phase === "read" && lock.awaitGeneration !== undefined)
    return session.instanceId === lock.session.instanceId && session.generation < lock.awaitGeneration;
  return invalidates(session, lock.session);
}

// Events and direct reads can advance before the pane's query. Keep its old cache covered across remounts.
export function waitForStatus(session: Session, latest: Session): Lock {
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
        if (event.type !== "safe.locked") return;
        const lock = EVENT_PAYLOADS["safe.locked"].safeParse(event.payload);
        if (!lock.success) return;
        const next = { instanceId: lock.data.instanceId, generation: lock.data.generation };
        const last = events.get(next.instanceId);
        if (!formBasis) {
          // The provider purges safe.status before publishing a remote lock. Only
          // a confirmed, mounted, unlocked view can identify the adjacent form.
          // A second event cannot use the disabled hint as its own evidence.
          if (eventForm) {
            if (lock.data.reason === "corrupt" || !invalidates(next, eventForm.session)) {
              clearFormEvidence();
              recordEvent(next);
            }
            return;
          }
          if (current || lock.data.reason === "corrupt" || (last && invalidates(next, last))) return;
          const mounted = [...views.keys()];
          const source = mounted[0]?.basis;
          if (
            !source?.initialized ||
            source.instanceId !== next.instanceId ||
            source.generation + 1 !== next.generation ||
            mounted.some((view) => view.locked || !view.basis?.initialized || !sameSession(view.basis, source))
          )
            return;
          const { initialized, ...basis } = source;
          eventForm = { basis, session: next, initialized };
          current = waitForStatus(basis, next);
          recordEvent(next);
          return;
        }
        if (!current || current.phase === "lookup" || current.phase === "rejected" || !covers(current, formBasis))
          return;
        if (!invalidates(formBasis, next)) return;
        if (lock.data.reason === "corrupt") clearFormEvidence();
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
      const basis = formBasis ?? eventForm?.basis;
      if (basis && (!lock || lock.phase === "lookup" || lock.phase === "rejected" || !sameSession(lock.session, basis)))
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
export type LockState = ReturnType<typeof createLockState>;

const locks = new WeakMap<EngineClient["endpoint"], LockState>();
export function lockState(engine: EngineClient) {
  let state = locks.get(engine.endpoint);
  if (!state) {
    state = createLockState();
    locks.set(engine.endpoint, state);
  }
  return state;
}
