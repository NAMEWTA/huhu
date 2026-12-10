import { randomUUID } from "node:crypto";
import { errors } from "@huhu/contracts";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";

const file = "automations/schedule-gate.json";
export const ScheduleGateView = z.strictObject({
  paused: z.boolean(),
  revision: z.string(),
  changedAt: z.iso.datetime().nullable(),
  writable: z.boolean(),
});
const Store = z.object(ScheduleGateView.omit({ writable: true }).shape);
type Store = z.infer<typeof Store>;

/** A durable barrier for automatic admissions. Manual operations and receipt reconciliation have their own lifetimes. */
export class ScheduleGate {
  private changes: Promise<unknown> = Promise.resolve();
  private state: Store;

  serialize<T>(operation: () => Promise<T> | T): Promise<T> {
    const next = this.changes.then(operation);
    this.changes = next.catch(() => undefined);
    return next;
  }
  private version: string | null;

  constructor(
    private readonly files: VaultFiles,
    private readonly now: () => Date,
  ) {
    const stored = files.read(file);
    this.state = stored
      ? Store.parse(JSON.parse(stored.bytes.toString("utf8")))
      : {
          paused: false,
          revision: "initial",
          changedAt: null,
        };
    this.version = stored?.version ?? null;
  }

  view() {
    const { paused, revision, changedAt } = this.state;
    return { paused, revision, changedAt, writable: !this.files.readOnly };
  }

  allows = (slot: string): boolean => !this.state.paused && (!this.state.changedAt || slot > this.state.changedAt);

  /** Called under the same configuration queue used for schedule admission. */
  async set(paused: boolean, revision: string, signal: AbortSignal) {
    signal.throwIfAborted();
    this.files.assertWritable();
    if (revision !== this.state.revision) throw errors.versionConflict(this.state.revision);
    if (paused === this.state.paused) return this.view();
    const changedAt = this.now().toISOString();
    const next = { paused, revision: randomUUID(), changedAt };
    const { version } = await this.files.write(file, Buffer.from(JSON.stringify(next) + "\n"), {
      expectedVersion: this.version,
      beforeCommit: () => signal.throwIfAborted(),
    });
    this.state = next;
    this.version = version;
    return this.view();
  }
}
