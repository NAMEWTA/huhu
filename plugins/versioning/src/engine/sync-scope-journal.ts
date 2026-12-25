import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import { appendJournal, canonicalJson, readJournal } from "@huhu/kernel";
import { z } from "zod";
import { ScopeSendReceipt, type ScopeSendConfirmation } from "../shared/sync-scope-confirmation.js";

const MaxJournalBytes = 2 * 1024 * 1024;
const scoped = z.strictObject({ owner: z.string().min(1), receipt: ScopeSendReceipt });
type Scoped = z.infer<typeof scoped>;
const identity = ({ owner, receipt }: Scoped) => canonicalJson({ owner, ...receipt, phase: undefined });

/** Durable local metadata only. A candidate record is fsynced BEFORE the
 * transport may send it; after restart an unknown record can only be checked.
 * The file belongs to the Engine's runtime directory, not synchronized data. */
export class ScopeSendJournal {
  private damaged = false;
  private last: Scoped | undefined;
  private readonly seen = new Set<string>();

  constructor(private readonly file: string) {
    try {
      if (statSync(file).size > MaxJournalBytes) throw new Error("Explicit scope receipt limit");
      for (const line of readJournal(file).split("\n")) {
        if (!line.trim()) continue;
        const row = scoped.parse(JSON.parse(line));
        this.accept(row);
      }
    } catch (error) {
      this.damaged = (error as NodeJS.ErrnoException).code !== "ENOENT";
    }
  }

  private unavailable() {
    return new HuhuError("INTERNAL", "显式同步回执需要检查，当前不执行发送", { retryable: false });
  }

  private accept(row: Scoped) {
    if (this.last?.receipt.phase === "unknown") {
      if (row.receipt.phase === "unknown" || identity(row) !== identity(this.last)) throw this.unavailable();
    } else {
      if (row.receipt.phase !== "unknown" || this.seen.has(row.receipt.id)) throw this.unavailable();
      this.seen.add(row.receipt.id);
    }
    this.last = row;
  }

  private append(row: Scoped) {
    if (this.damaged) throw this.unavailable();
    const line = "\n" + JSON.stringify(row) + "\n";
    try {
      mkdirSync(path.dirname(this.file), { recursive: true });
      const actual = statSync(this.file, { throwIfNoEntry: false })?.size ?? 0;
      // Keep room for the terminal row too. Never compact/discard a pending approval.
      if (actual + Buffer.byteLength(line) + (row.receipt.phase === "unknown" ? 4096 : 0) > MaxJournalBytes)
        throw this.unavailable();
      appendJournal(this.file, line);
      this.accept(row);
    } catch {
      this.damaged = true;
      throw this.unavailable();
    }
  }

  assertCanPrepare() {
    if (this.damaged) throw this.unavailable();
    if (this.last?.receipt.phase === "unknown") throw errors.invalidInput("上一次显式同步结果待回查，不能再次发送");
  }

  receipt(owner: string) {
    if (this.damaged) throw this.unavailable();
    return this.last?.owner === owner ? this.last.receipt : null;
  }

  stage(owner: string, approval: ScopeSendConfirmation, candidate: string) {
    this.assertCanPrepare();
    if (this.seen.has(approval.id)) throw errors.invalidInput("该确认已使用，不能再次发送");
    const receipt = ScopeSendReceipt.parse({
      id: approval.id,
      remote: approval.remote,
      ref: approval.ref,
      previous: approval.previous,
      candidate,
      selection: approval.selection,
      files: approval.planned.length,
      phase: "unknown",
    });
    this.append({ owner, receipt });
    return receipt;
  }

  finish(owner: string, id: string, phase: "confirmed" | "not-sent") {
    const current = this.receipt(owner);
    if (!current || current.id !== id || current.phase !== "unknown") throw this.unavailable();
    const receipt = { ...current, phase };
    this.append({ owner, receipt });
    return receipt;
  }
}
