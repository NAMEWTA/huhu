import { Worker } from "node:worker_threads";
import type { NoteMeta } from "./index-file-source.js";
import type { SearchDoc, SearchSource } from "./search.js";

export type InitialRow =
  | { path: string; kind: "local" | "failed" }
  | { path: string; kind: "ready"; doc: SearchDoc; source: SearchSource; note?: NoteMeta };

// One outstanding request per thread. Both idle and in-flight errors must be
// observed. A clean exit without the reply is a failure too.
class Reader {
  private pending?: { resolve: (rows: InitialRow[]) => void; reject: (e: Error) => void } | undefined;
  failure?: Error;
  closing = false;
  constructor(readonly worker: Worker) {
    worker.on("error", (e) => this.fail(e instanceof Error ? e : new Error(String(e))));
    worker.once("exit", () => {
      if (!this.closing) this.fail(new Error("索引读取线程提前退出"));
    });
    worker.on("message", (rows: InitialRow[]) => {
      const waiting = this.pending;
      if (!waiting) return this.fail(new Error("索引读取线程重复回复"));
      this.pending = undefined;
      waiting.resolve(rows);
    });
  }
  private fail(error: Error) {
    this.failure ??= error;
    this.pending?.reject(error);
    this.pending = undefined;
  }
  async read(paths: string[], stop: Int32Array) {
    if (this.failure) throw this.failure;
    if (paths.length === 0) return [];
    const rows = await new Promise<InitialRow[]>((resolve, reject) => {
      this.pending = { resolve, reject };
      this.worker.postMessage(paths);
    });
    if (Atomics.load(stop, 0)) return [];
    if (
      !Array.isArray(rows) ||
      rows.length !== paths.length ||
      paths.some((path, i) => {
        const row = rows[i];
        if (!row || row.path !== path) return true;
        if (row.kind === "ready")
          return row.doc?.path !== path || !row.source || (row.note !== undefined && row.note.path !== path);
        return row.kind !== "failed" && row.kind !== "local";
      })
    )
      throw new Error("索引读取线程返回的行数或路径不一致");
    return rows;
  }
}

/** Two bounded synchronous readers. SQLite, FTS insertion order, purges,
 * dirty-path reconciliation and the only publication stay with VaultIndex. */
export class InitialIndexReaders {
  private readonly stop = new Int32Array(new SharedArrayBuffer(4));
  cancel = () => {
    Atomics.store(this.stop, 0, 1);
  };
  async run(
    entry: URL,
    root: string,
    paths: string[],
    signal: AbortSignal | undefined,
    local: (path: string) => void,
    accept: (row: InitialRow) => void,
  ) {
    const readers: Reader[] = [];
    let problem: unknown;
    signal?.addEventListener("abort", this.cancel, { once: true });
    try {
      if (signal?.aborted) return false;
      for (let i = 0; i < 2; i++) {
        readers.push(new Reader(new Worker(entry, { workerData: { root, stop: this.stop }, execArgv: [], env: {} })));
      }
      // Let the writer read a smaller share while both remote slices run.
      // No SQLite statement is sent to a reader or executed out of order.
      for (let start = 0; start < paths.length; start += 50) {
        if (Atomics.load(this.stop, 0)) return false;
        const end = Math.min(start + 50, paths.length);
        const ownEnd = Math.min(start + 12, end);
        const mid = Math.min(start + 31, end);
        const [first, second] = await Promise.all([
          readers[0]!.read(paths.slice(ownEnd, mid), this.stop),
          readers[1]!.read(paths.slice(mid, end), this.stop),
          (async () => {
            for (let i = start; i < ownEnd; i++) local(paths[i]!);
          })(),
        ]);
        if (Atomics.load(this.stop, 0)) return false;
        for (const row of first) accept(row);
        for (const row of second) accept(row);
      }
      return true;
    } catch (error) {
      problem = error;
      throw error;
    } finally {
      signal?.removeEventListener("abort", this.cancel);
      this.cancel();
      const exits = await Promise.allSettled(
        readers.map(async (r) => {
          r.closing = true;
          await r.worker.terminate();
        }),
      );
      const failures: unknown[] = [];
      for (const r of readers) if (r.failure && r.failure !== problem) failures.push(r.failure);
      for (const e of exits) if (e.status === "rejected") failures.push(e.reason);
      if (failures.length)
        throw new AggregateError(problem ? [problem, ...failures] : failures, "索引读取或关闭失败", { cause: problem });
    }
  }
}
