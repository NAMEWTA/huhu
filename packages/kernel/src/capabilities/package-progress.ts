import { PackageProgressSnapshotSchema, type PackageByteProgress, type PackageProgressSnapshot } from "@huhu/contracts";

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
