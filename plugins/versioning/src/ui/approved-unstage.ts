import type { CapabilityResult } from "@huhu/contracts";
import {
  CapabilityError,
  browserSessionLifetime,
  createPlanIntentId,
  verifySession,
  type EngineClient,
} from "@huhu/workbench";
import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import type { WorkbenchRepositoryBaseline } from "../engine/workbench-baseline.js";

const capability = "git.unstage.approved";
type Approval = { paths: string[]; expected: WorkbenchRepositoryBaseline };
type Target = { intentKey: string; count: number; operationId?: string };
type ReviewReason = "unknown" | "accepted" | "unavailable";
type TerminalPhase = "completed" | "not-accepted" | "failed";
type Snapshot =
  | { phase: "idle" }
  | { phase: "sending"; target: Target; key: string }
  | { phase: "review" | "checking"; target: Target; reason: ReviewReason; checked: boolean }
  | { phase: TerminalPhase; target: Target; needsRefresh: boolean; refreshing: boolean; refreshFailed: boolean };

type LookupReceipt = { capability: string; operationId: string; state: string; result?: CapabilityResult<unknown> };
const validOperationId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
const confirmed = (value: unknown) =>
  !!value &&
  typeof value === "object" &&
  "ok" in value &&
  value.ok === true &&
  "index" in value &&
  typeof value.index === "string" &&
  /^[0-9a-f]{64}$/.test(value.index);
const terminal = (value: Snapshot): value is Extract<Snapshot, { phase: TerminalPhase }> =>
  value.phase === "completed" || value.phase === "not-accepted" || value.phase === "failed";
const blocked = (value: Snapshot) => value.phase !== "idle" && (!terminal(value) || value.needsRefresh);
const notAccepted = (outcome: unknown) => outcome === "not-accepted" || outcome === "rejected";
function failure(error: unknown): TerminalPhase | null {
  return error instanceof CapabilityError ? rejection(error.code, error.details?.outcome) : null;
}

function rejection(code: string, outcome: unknown): TerminalPhase | null {
  if (notAccepted(outcome)) return "not-accepted";
  if (outcome === "unknown") return null;
  // These are definite pre-publication domain refusals in the approved handler;
  // unrecognized, interrupted or partial write responses require the original receipt.
  return [
    "VERSION_CONFLICT",
    "INVALID_INPUT",
    "PERMISSION_DENIED",
    "READ_ONLY_VAULT",
    "PLUGIN_DISABLED",
    "CAPABILITY_NOT_FOUND",
    "CAPABILITY_NOT_EXPOSED",
    "GIT_NOT_REPOSITORY",
    "PATH_OUTSIDE_VAULT",
  ].includes(code)
    ? "failed"
    : null;
}

class ApprovedUnstageSession {
  private snapshot: Snapshot = { phase: "idle" };
  private listeners = new Set<() => void>();
  private owner: object | null = null;
  private read: { controller: AbortController; timer: ReturnType<typeof setTimeout> } | null = null;
  private refreshAttempt: object | null = null;

  constructor(private readonly engine: EngineClient) {}
  get = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private set(next: Snapshot) {
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }
  private alive() {
    return !browserSessionLifetime(this.engine.endpoint)?.signal.aborted;
  }
  private end(phase: TerminalPhase, target: Target) {
    this.set({ phase, target, needsRefresh: true, refreshing: false, refreshFailed: false });
  }
  private review(target: Target, reason: ReviewReason, checked: boolean) {
    this.set({ phase: "review", target, reason, checked });
  }
  private cancelReads(interrupted = false) {
    const read = this.read;
    this.read = null;
    if (read) {
      clearTimeout(read.timer);
      read.controller.abort();
      const snapshot = this.get();
      if (snapshot.phase === "checking") this.review(snapshot.target, snapshot.reason, true);
    }
    if (this.refreshAttempt) {
      this.refreshAttempt = null;
      const snapshot = this.get();
      if (terminal(snapshot)) this.set({ ...snapshot, refreshing: false, refreshFailed: interrupted });
    }
  }
  attach(owner: object) {
    this.cancelReads();
    this.owner = owner;
    const unsubscribe = this.engine.onSessionObservation((event) => {
      if (
        this.owner === owner &&
        (!event ||
          event.type === "knowledge.policyChanged" ||
          event.type === "engine.closing" ||
          (event.type === "plugin.stateChanged" && "id" in event.payload && event.payload.id === "versioning"))
      )
        this.cancelReads(true);
    });
    const lifetime = browserSessionLifetime(this.engine.endpoint)?.signal;
    const revoked = () => {
      if (this.owner === owner) this.cancelReads(true);
    };
    lifetime?.addEventListener("abort", revoked, { once: true });
    return () => {
      unsubscribe();
      lifetime?.removeEventListener("abort", revoked);
      if (this.owner === owner) {
        this.owner = null;
        this.cancelReads();
      }
    };
  }
  submit(owner: object, approval: Approval, count: number, key: string): string | null {
    if (this.owner !== owner || !this.alive() || blocked(this.get())) return null;
    const target: Target = { intentKey: createPlanIntentId(), count };
    this.set({ phase: "sending", target, key });
    void this.execute(target, approval);
    return target.intentKey;
  }

  private async execute(target: Target, approval: Approval) {
    // Do not cancel a submitted mutation when its pane leaves; it may already
    // be durable. Retain only the intent, not the previous paths or approval.
    try {
      const response = await this.engine.call<unknown>(capability, approval, {
        write: true,
        intentKey: target.intentKey,
      });
      if (this.alive() && confirmed(response)) {
        this.end("completed", target);
        return;
      }
      this.review(target, "unknown", false);
    } catch (error) {
      const operationId = error instanceof CapabilityError ? error.details?.operationId : undefined;
      const original = validOperationId(operationId) ? { ...target, operationId } : target;
      const phase = this.alive() ? failure(error) : null;
      if (phase) this.end(phase, original);
      else this.review(original, "unknown", false);
    }
  }

  async check(owner: object) {
    const snapshot = this.get();
    if (this.owner !== owner || !this.alive() || snapshot.phase !== "review") return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (this.read?.controller === controller) {
        this.read = null;
        controller.abort();
        this.review(snapshot.target, "unavailable", true);
      }
    }, 5000);
    this.read = { controller, timer };
    const current = () =>
      this.owner === owner && this.read?.controller === controller && !controller.signal.aborted && this.alive();
    this.set({ ...snapshot, phase: "checking", checked: true });
    try {
      if ((await verifySession(this.engine.endpoint)) !== "same" || !current()) return;
      const receipt = await this.engine.readOperation<LookupReceipt>(
        { capability, intentKey: snapshot.target.intentKey },
        controller.signal,
      );
      if (!current() || (await verifySession(this.engine.endpoint)) !== "same" || !current()) return;
      if (
        receipt?.capability !== capability ||
        !validOperationId(receipt.operationId) ||
        (snapshot.target.operationId && snapshot.target.operationId !== receipt.operationId)
      )
        return;
      const target = { ...snapshot.target, operationId: receipt.operationId };
      if (
        receipt.state === "completed" &&
        receipt.result?.ok === true &&
        (!receipt.result.opId || receipt.result.opId === receipt.operationId) &&
        confirmed(receipt.result.data)
      ) {
        this.end("completed", target);
      } else if (receipt.state === "failed" && receipt.result?.ok === false) {
        // A ledger failure with unknown outcome is deliberately not a failure
        // that permits another mutation; paused/invalid-output are uncertain too.
        const error = receipt.result.error;
        const phase =
          error &&
          typeof error.code === "string" &&
          typeof error.message === "string" &&
          (error.details?.operationId === undefined || error.details.operationId === receipt.operationId)
            ? rejection(error.code, error.details?.outcome)
            : null;
        if (phase) this.end(phase, target);
        else this.review(target, "unknown", true);
      } else {
        this.review(target, receipt.state === "accepted" ? "accepted" : "unknown", true);
      }
    } catch {
      // Missing, revoked, or interrupted lookup does not prove no write occurred.
    } finally {
      clearTimeout(timer);
      if (this.read?.controller === controller) {
        this.read = null;
        if (this.get().phase === "checking") this.review(snapshot.target, "unavailable", true);
      }
    }
  }

  async refresh(owner: object, reload: () => Promise<unknown>) {
    const snapshot = this.get();
    if (this.owner !== owner || !this.alive() || !terminal(snapshot) || !snapshot.needsRefresh || snapshot.refreshing)
      return;
    const attempt = {};
    this.refreshAttempt = attempt;
    this.set({ ...snapshot, refreshing: true, refreshFailed: false });
    const current = () => this.owner === owner && this.refreshAttempt === attempt && this.alive();
    let success = false;
    try {
      if ((await verifySession(this.engine.endpoint)) === "same" && current()) {
        await reload();
        success = (await verifySession(this.engine.endpoint)) === "same" && current();
      }
    } catch {
      // The write outcome was already confirmed. This is only a view refresh.
    } finally {
      if (this.refreshAttempt === attempt) {
        this.refreshAttempt = null;
        if (this.owner === owner)
          this.set({ ...snapshot, refreshing: false, needsRefresh: !success, refreshFailed: !success });
      }
    }
  }
}

const sessions = new WeakMap<EngineClient, ApprovedUnstageSession>();
function sessionFor(engine: EngineClient) {
  let session = sessions.get(engine);
  if (!session) sessions.set(engine, (session = new ApprovedUnstageSession(engine)));
  return session;
}

export function useApprovedUnstage(engine: EngineClient, active: boolean, reload: () => Promise<unknown>) {
  const session = useMemo(() => sessionFor(engine), [engine]);
  const owner = useMemo(() => ({}), [session]);
  const value = useSyncExternalStore(session.subscribe, session.get, session.get);
  useLayoutEffect(() => (active ? session.attach(owner) : undefined), [active, owner, session]);
  useEffect(() => {
    if (!active) return;
    if (value.phase === "review" && !value.checked) void session.check(owner);
    else if (terminal(value) && value.needsRefresh && !value.refreshing && !value.refreshFailed)
      void session.refresh(owner, reload);
  }, [active, owner, reload, session, value]);
  return {
    value,
    blocked: blocked(value),
    isBlocked: () => blocked(session.get()),
    submit: (approval: Approval, count: number, key: string) => session.submit(owner, approval, count, key),
    check: () => session.check(owner),
    refresh: () => session.refresh(owner, reload),
  };
}
