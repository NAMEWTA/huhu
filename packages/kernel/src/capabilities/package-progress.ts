import type { CapabilityContext } from "./define.js";
import type { WebSessionPrincipal } from "../server/web-sessions.js";
import { packageId } from "./package-paths.js";
import {
  errors,
  isWorkbenchCaller,
  PackageProgressSnapshotSchema,
  type PackageByteProgress,
  type PackageProgressSnapshot,
} from "@huhu/contracts";

export interface PackageProgressOwner {
  caller: string;
  subject: string;
  sessionId: string | null;
}
export interface PackageProgressHandle {
  update(value: PackageByteProgress): void;
  close(): void;
}
type Kind = PackageProgressSnapshot["kind"];
interface ActiveProgress {
  expires: number;
  signal: AbortSignal;
  current?(): void;
  snapshot?: PackageProgressSnapshot;
  close(): void;
}

/** Only the live operation owns a small latest snapshot; never a record of
 * paths, data, history or other principals. Display failure does not own an
 * export/restore transaction. */
export class PackageProgressRegistry {
  private readonly active = new Map<string, ActiveProgress>();
  constructor(private readonly now: () => number = Date.now) {}

  private key(owner: PackageProgressOwner, operationId: string): string {
    return JSON.stringify([owner.caller, owner.subject, owner.sessionId, operationId]);
  }

  private alive(entry: ActiveProgress): boolean {
    if (entry.signal.aborted || this.now() >= entry.expires) {
      entry.close();
      return false;
    }
    return true;
  }

  start(
    owner: PackageProgressOwner,
    operationId: string,
    kind: Kind,
    signal: AbortSignal,
    current?: () => void,
  ): PackageProgressHandle | undefined {
    for (const entry of this.active.values()) this.alive(entry);
    const key = this.key(owner, operationId);
    if (signal.aborted || this.active.has(key) || this.active.size >= 24) return;
    const entry: ActiveProgress = {
      expires: this.now() + 30 * 60_000,
      signal,
      ...(current && { current }),
      close: () => {
        signal.removeEventListener("abort", entry.close);
        if (this.active.get(key) === entry) this.active.delete(key);
      },
    };
    this.active.set(key, entry);
    signal.addEventListener("abort", entry.close, { once: true });
    return {
      close: entry.close,
      update: (value) => {
        if (this.active.get(key) !== entry || !this.alive(entry)) return;
        const sequence = (entry.snapshot?.sequence ?? 0) + 1;
        const parsed = PackageProgressSnapshotSchema.safeParse({ operationId, kind, sequence, progress: value });
        if (!parsed.success) return;
        const previous = entry.snapshot?.progress;
        if (
          previous &&
          previous.phase === value.phase &&
          previous.phase !== "finalize" &&
          value.phase !== "finalize" &&
          (value.processedBytes < previous.processedBytes || value.totalBytes !== previous.totalBytes)
        )
          return;
        entry.snapshot = parsed.data;
      },
    };
  }

  read(owner: PackageProgressOwner, operationId: string): PackageProgressSnapshot | null {
    const entry = this.active.get(this.key(owner, operationId));
    if (!entry || !this.alive(entry) || !entry.snapshot) return null;
    try {
      entry.current?.();
    } catch {
      entry.close();
      return null;
    }
    if (!this.alive(entry)) return null;
    return { ...entry.snapshot, progress: { ...entry.snapshot.progress } };
  }

  dispose(): void {
    for (const entry of this.active.values()) entry.close();
  }
}

export function createPackageProgress(webSession: (context: CapabilityContext) => WebSessionPrincipal) {
  const progress = new PackageProgressRegistry();

  // Idempotency keys are already carried by authenticated workbench calls.
  // No new field or progress choice is added to the external CLI/MCP schemas.
  function progressOwner(c: CapabilityContext, session?: WebSessionPrincipal): PackageProgressOwner | undefined {
    if (!isWorkbenchCaller(c.caller) || !c.subject || c.delegatedBy) return;
    if (c.caller === "desktop") return { caller: c.caller, subject: c.subject, sessionId: null };
    const principal = session ?? webSession(c);
    if (
      principal.caller !== c.caller ||
      principal.subject !== c.subject ||
      principal.signal.aborted ||
      principal.expiresAt <= Date.now()
    )
      return;
    return { caller: c.caller, subject: c.subject, sessionId: principal.sessionId };
  }

  function beginProgress(
    c: CapabilityContext,
    kind: "export" | "import",
    signal: AbortSignal,
    session?: WebSessionPrincipal,
  ) {
    const operationId = packageId.safeParse(c.idempotencyKey);
    if (!operationId.success) return;
    // Presentation is optional; preserve the pre-existing write policy and
    // error/receipt path if its observer cannot be attached.
    try {
      const owner = progressOwner(c, session);
      if (!owner) return;
      return progress.start(
        owner,
        operationId.data,
        kind,
        signal,
        session
          ? () => {
              session.signal.throwIfAborted();
              if (session.expiresAt <= Date.now()) throw errors.permissionDenied("当前 Web 会话");
            }
          : c.assertCapabilityCurrent,
      );
    } catch {
      return;
    }
  }

  return { progress, progressOwner, beginProgress };
}
