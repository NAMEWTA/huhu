import { ToolAccessSnapshotSchema, type ToolAccessResources, type ToolAccessSnapshot } from "@huhu/contracts";
import { browserSessionLifetime, CapabilityError, type EngineClient } from "../engine-client/client.js";

type Target = { revision: number; before: readonly string[]; ids: readonly string[] };
type Result = { kind: "verified"; revision: number; authorityConfirmed: boolean } | { kind: "error"; text: string };
type Snapshot = { busy: boolean; clearDraft: boolean; target?: Target; result?: Result };
const idle: Snapshot = { busy: false, clearDraft: false };
const timeoutMs = 30_000;
const resultLifetimeMs = 30_000;
const notVerified = "授权修改已有写入回执，当前状态尚未核实。请刷新核对后再修改。";
const unknown = "授权修改结果未知。请刷新核对当前授权后再修改。";
const conflict = "授权策略已变化。请核对当前授权后重新选择。";
const matching = (ids: readonly string[], expected: readonly string[]) =>
  ids.length === expected.length && ids.every((id) => expected.includes(id));

/** The operation is owned by the authenticated EngineClient, never by a replaceable form.
 * Only one explicit save is in flight. A later pane can observe that same result, not replay it. */
class SelectedHostGrantOperation {
  private snapshot: Snapshot = idle;
  private readonly listeners = new Set<() => void>();
  private expiry: ReturnType<typeof setTimeout> | undefined;
  private highestRevision = -1;
  private invalidated = false;
  private observedPending = false;

  private readonly generation: number;
  private readonly vaultId: string;
  constructor(private readonly engine: EngineClient) {
    this.generation = engine.connectionGeneration;
    this.vaultId = engine.vaultId;
  }

  get = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(value: Snapshot) {
    this.snapshot = value;
    for (const listener of this.listeners) listener();
  }

  private current() {
    return (
      this.engine.connectionGeneration === this.generation &&
      this.engine.vaultId === this.vaultId &&
      (!this.engine.endpoint || !browserSessionLifetime(this.engine.endpoint)?.signal.aborted)
    );
  }

  clear() {
    if (this.snapshot.busy) return;
    clearTimeout(this.expiry);
    this.publish(idle);
  }

  private invalidate() {
    this.invalidated = true;
    if (!this.snapshot.busy) this.clear();
  }

  observe(policy: ToolAccessSnapshot | undefined, writable: boolean, pending: boolean) {
    const { target, result } = this.snapshot;
    if (!target) return;
    if (pending) this.observedPending = true;
    // Unknown observation never authorizes editing. Only a definitive
    // refusal or a changed identity/revision invalidates this exact live operation.
    if (!this.current() || (!pending && (!writable || policy?.state !== "ready"))) {
      this.invalidate();
      return;
    }
    if (policy?.state !== "ready") return;
    this.highestRevision = Math.max(this.highestRevision, policy.revision);
    const ids = policy.resources?.["ssh.hosts"] ?? [];
    if (
      policy.revision > target.revision + 1 ||
      (policy.revision === target.revision && !matching(ids, target.before)) ||
      (policy.revision === target.revision + 1 && !matching(ids, target.ids)) ||
      (result?.kind === "verified" &&
        (policy.revision > result.revision || (policy.revision === result.revision && !matching(ids, target.ids))))
    )
      this.invalidate();
  }

  result(policy: ToolAccessSnapshot | undefined, writable: boolean): Result | undefined {
    const { target, result } = this.snapshot;
    if (!target || !result || !writable || this.invalidated || !this.current() || policy?.state !== "ready") return;
    if (result.kind === "error") return result;
    if (this.observedPending && !result.authorityConfirmed) return;
    const ids = policy.resources?.["ssh.hosts"] ?? [];
    if (policy.revision === result.revision && matching(ids, target.ids)) return result;
    // A real direct read verified this revision; the original matching query
    // may still be awaiting its secondary refresh. A newer observed revision
    // must never be replaced by a stale query.
    if (this.highestRevision <= target.revision && policy.revision === target.revision && matching(ids, target.before))
      return result;
  }

  async save(target: Target, maySubmit: () => boolean, refresh: () => Promise<unknown>, sameEngine: () => boolean) {
    if (this.snapshot.busy || !maySubmit() || !this.current()) return;
    clearTimeout(this.expiry);
    this.highestRevision = target.revision;
    this.invalidated = false;
    this.observedPending = false;
    this.publish({ busy: true, clearDraft: false, target });
    const controller = new AbortController();
    let rejectTimeout!: (error: Error) => void;
    const timeout = new Promise<never>((_, reject) => {
      rejectTimeout = reject;
    });
    const timer = setTimeout(() => {
      const error = new CapabilityError("INTERNAL", "授权状态读取超时。", { outcome: "unknown" });
      controller.abort(error);
      rejectTimeout(error);
    }, timeoutMs);
    const call = <T>(capability: string, input: unknown, write = false) =>
      Promise.race([
        this.engine.call<T>(capability, input, { signal: controller.signal, ...(write && { write }) }),
        timeout,
      ]);
    let attempted = false;
    let acknowledged = false;
    let result: Result | undefined;
    try {
      const resources: ToolAccessResources = { "ssh.hosts": [...target.ids] };
      const preview = await call<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
        resources,
        expectedRevision: target.revision,
      });
      // A preview is not an accepted write. Never start one from a discarded
      // view or a changed authorization/selection.
      if (!maySubmit() || !this.current() || this.invalidated || preview.revision !== target.revision) return;
      attempted = true;
      const receipt = await call<{ revision: number; changed: boolean }>(
        "gateway.policy.update",
        {
          resources,
          expectedRevision: preview.revision,
          catalogRevision: preview.catalogRevision,
        },
        true,
      );
      if (
        !Number.isSafeInteger(receipt.revision) ||
        typeof receipt.changed !== "boolean" ||
        receipt.revision !== preview.revision + (receipt.changed ? 1 : 0)
      )
        throw new CapabilityError("INTERNAL", "未收到有效的授权写入回执。", { outcome: "unknown" });
      acknowledged = true;
      this.publish({ busy: true, clearDraft: true, target });
      if (!this.current() || this.invalidated || !sameEngine()) return;
      const response = await call<{ toolAccess: unknown; canManageToolPolicy?: boolean }>("gateway.get", {});
      if (!this.current() || this.invalidated || !sameEngine()) return;
      const parsed = ToolAccessSnapshotSchema.safeParse(response.toolAccess);
      const actual = parsed.success && parsed.data.state === "ready" ? parsed.data : null;
      const authorityConfirmed = response.canManageToolPolicy === true;
      result =
        response.canManageToolPolicy !== false &&
        (!this.observedPending || authorityConfirmed) &&
        actual &&
        actual.revision === receipt.revision &&
        matching(actual.resources?.["ssh.hosts"] ?? [], target.ids)
          ? { kind: "verified", revision: receipt.revision, authorityConfirmed }
          : { kind: "error", text: notVerified };
    } catch (failure) {
      if (!sameEngine() || !this.current() || this.invalidated) return;
      if (acknowledged) result = { kind: "error", text: notVerified };
      else if (attempted && (!(failure instanceof CapabilityError) || failure.details?.["outcome"] === "unknown")) {
        this.publish({ busy: true, clearDraft: true, target });
        result = { kind: "error", text: unknown };
      } else
        result = {
          kind: "error",
          text:
            failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT"
              ? conflict
              : failure instanceof Error
                ? failure.message
                : String(failure),
        };
    } finally {
      clearTimeout(timer);
      // An old view may be gone, but no state/refresh from it enters a new
      // Engine. Release the live operation even if the cache refresh stalls.
      if (sameEngine() && this.current() && !this.invalidated) {
        if (result) {
          this.publish({ busy: false, clearDraft: this.snapshot.clearDraft, target, result });
          this.expiry = setTimeout(() => this.clear(), resultLifetimeMs);
        } else this.publish(idle);
        if (attempted || result)
          void Promise.resolve()
            .then(refresh)
            .catch(() => undefined);
      } else this.publish(idle);
    }
  }
}

const operations = new WeakMap<EngineClient, SelectedHostGrantOperation>();
export function selectedHostGrantOperation(engine: EngineClient) {
  let operation = operations.get(engine);
  if (!operation) {
    operation = new SelectedHostGrantOperation(engine);
    operations.set(engine, operation);
  }
  return operation;
}
