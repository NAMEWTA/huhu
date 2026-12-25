import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { appendJournal, canonicalJson, readJournal } from "@huhu/kernel";
import { z } from "zod";
import { ScopeRestorePointer } from "../shared/sync-scope-restore-pointer.js";

const bound = 1024 * 1024;
const Row = z.strictObject({ owner: z.string().min(1), pointer: ScopeRestorePointer, active: z.boolean() });
type Row = z.infer<typeof Row>;

/** Local pointer ONLY. The original Ledger preview/restore/status/cancel
 * capability remains the sole ledger writer and durable fact receipt. */
export class ScopeRestorePointerJournal {
  private damaged = false;
  private last: Row | undefined;

  constructor(private readonly file: string) {
    try {
      if (statSync(file).size > bound) throw new Error("pointer journal size");
      for (const line of readJournal(file).split("\n")) if (line.trim()) this.accept(Row.parse(JSON.parse(line)));
    } catch (error) {
      this.damaged = (error as NodeJS.ErrnoException).code !== "ENOENT";
    }
  }

  private unavailable() {
    return errors.invalidInput("无法核验本机原恢复指针，当前不准备新恢复");
  }

  private accept(row: Row) {
    if (this.last?.active) {
      if (
        row.active ||
        this.last.owner !== row.owner ||
        canonicalJson(this.last.pointer) !== canonicalJson(row.pointer)
      )
        throw this.unavailable();
    } else if (!row.active) throw this.unavailable();
    this.last = row;
  }

  private append(row: Row) {
    if (this.damaged) throw this.unavailable();
    const line = "\n" + JSON.stringify(row) + "\n";
    try {
      mkdirSync(path.dirname(this.file), { recursive: true });
      if (
        (statSync(this.file, { throwIfNoEntry: false })?.size ?? 0) +
          Buffer.byteLength(line) +
          (row.active ? 4096 : 0) >
        bound
      )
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
    if (this.last?.active) throw errors.invalidInput("上一次新账本恢复仍待回查");
  }

  current(owner: string) {
    if (this.damaged) throw this.unavailable();
    return this.last?.active && this.last.owner === owner ? this.last.pointer : null;
  }

  track(owner: string, pointer: ScopeRestorePointer) {
    if (this.damaged) throw this.unavailable();
    if (this.last?.active) {
      if (this.last.owner === owner && canonicalJson(this.last.pointer) === canonicalJson(pointer))
        return this.last.pointer;
      throw errors.invalidInput("上一次新账本恢复仍待回查");
    }
    const row = Row.parse({ owner, pointer, active: true });
    this.append(row);
    return row.pointer;
  }

  clear(owner: string, previewId: string) {
    const current = this.current(owner);
    if (!current || current.previewId !== previewId) throw this.unavailable();
    this.append({ owner, pointer: current, active: false });
    return { cleared: true as const };
  }
}
