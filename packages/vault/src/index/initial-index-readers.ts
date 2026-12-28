import { Worker } from "node:worker_threads";
import type { NoteMeta, IndexSourceReader } from "./index-file-source.js";
import type { SearchDoc, SearchSource, SearchIndex } from "./search.js";

export type InitialRow =
  | { path: string; kind: "local" | "failed" }
  | { path: string; kind: "ready"; doc: SearchDoc; source: SearchSource; note?: NoteMeta };

const text = (v: unknown) => typeof v === "string";
const optional = (v: unknown) => v === null || text(v);
function matches(row: InitialRow | undefined, path: string) {
  if (!row || row.path !== path) return false;
  if (row.kind !== "ready") return row.kind === "failed" || row.kind === "local";
  const { doc, source, note } = row;
  if (
    doc?.path !== path ||
    ![doc.kind, doc.title, doc.body, doc.tags].every(text) ||
    (doc.id !== undefined && !text(doc.id))
  )
    return false;
  if (!source || !text(source.fileKey) || !/^-?\d+(?:\0-?\d+){5}$/.test(source.fileKey)) return false;
  if (source.kind === "text") {
    if (!text(source.sha256) || !/^[0-9a-f]{64}$/.test(source.sha256)) return false;
  } else {
    if (source.kind !== "path" && source.kind !== "oversize") return false;
    if (note !== undefined || doc.body !== "" || doc.tags !== "") return false;
  }
  return (
    note === undefined ||
    (note?.path === path &&
      note.title === doc.title &&
      Array.isArray(note.tags) &&
      note.tags.every(text) &&
      note.tags.join(" ") === doc.tags &&
      Array.isArray(note.links) &&
      note.links.every((v) => text(v?.target) && optional(v.alias) && optional(v.heading)))
  );
}

// One outstanding request per thread. A clean exit without a reply fails it.
// On abort the owner can release the wait even if the reader never replies.
class Reader {
  private pending: { resolve: (rows: InitialRow[]) => void; reject: (e: Error) => void } | undefined;
  failure?: Error;
  closing = false;
  constructor(
    readonly worker: Worker,
    private readonly stop: Int32Array,
  ) {
    const fail = (e: unknown) => {
      const error = e instanceof Error ? e : new Error(String(e));
      this.failure ??= error;
      this.pending?.reject(error);
      this.pending = undefined;
    };
    worker.on("error", fail);
    worker.on("messageerror", fail);
    worker.once("exit", () => {
      if (!this.closing) fail(new Error("索引读取线程提前退出"));
    });
    worker.on("message", (rows: InitialRow[]) => {
      if (Atomics.load(stop, 0)) return;
      if (!this.pending) return fail(new Error("索引读取线程重复回复"));
      this.pending.resolve(rows);
      this.pending = undefined;
    });
  }
  cancel() {
    this.pending?.resolve([]);
    this.pending = undefined;
  }
  async read(paths: string[]) {
    if (this.failure) throw this.failure;
    if (paths.length === 0) return [];
    const rows = await new Promise<InitialRow[]>((resolve, reject) => {
      this.pending = { resolve, reject };
      this.worker.postMessage(paths);
    });
    if (Atomics.load(this.stop, 0)) return [];
    if (!Array.isArray(rows) || rows.length !== paths.length || paths.some((path, i) => !matches(rows[i], path)))
      throw new Error("索引读取线程返回的行数、路径或内容不一致");
    return rows;
  }
}

/** Private rows in source order, shared by the synchronous path and the
 * first writable snapshot. Nothing here can publish the live projection. */
export class IndexBuildRows {
  readonly notes = new Map<string, NoteMeta>();
  readonly failures = new Set<string>();
  private readonly headers = new Map<string, readonly string[]>();
  constructor(
    private readonly source: IndexSourceReader,
    private readonly search: SearchIndex,
    private readonly suppressed: ReadonlySet<string>,
  ) {}
  // Only private FTS rows share this transaction. Never keep the
  // in-memory writer open across a worker response or an event-loop turn.
  batch(write: () => undefined) {
    this.search.commitCreationBatch(write);
  }
  // Preserve the original local rebuild's yields just before the
  // 50th, 100th, ... row. Never insert a row after cancellation.
  localSlice(paths: readonly string[], start: number, stopped: () => boolean): number | false {
    if (stopped()) return false;
    const end = Math.min(paths.length, start === 0 ? 49 : start + 50);
    let next = start;
    this.batch(() => {
      while (next < end && !stopped()) this.local(paths[next++]!);
    });
    return next === end ? next : false;
  }
  local(path: string) {
    if (!this.source.indexFile(path, this.notes, this.search, undefined, this.suppressed, this.headers))
      this.failures.add(path);
  }
  accept(row: InitialRow) {
    if (row.kind === "ready") {
      if (row.note) this.notes.set(row.path, row.note);
      this.search.upsert(row.doc, row.source);
    } else if (row.kind === "failed") this.failures.add(row.path);
    else this.local(row.path);
  }
}

/** Two bounded synchronous readers. SQLite, FTS insertion order, purges,
 * dirty-path reconciliation and the only publication stay with VaultIndex. */
export class InitialIndexReaders {
  private readonly stop = new Int32Array(new SharedArrayBuffer(4));
  private readonly readers: Reader[] = [];
  cancel = () => {
    Atomics.store(this.stop, 0, 1);
    for (const reader of this.readers) reader.cancel();
  };
  private async collect(
    entry: URL,
    root: string,
    paths: string[],
    rows: Pick<IndexBuildRows, "batch" | "local" | "accept">,
  ) {
    const stop = this.stop;
    if (Atomics.load(stop, 0)) return false;
    for (let i = 0; i < 2; i++) {
      this.readers.push(new Reader(new Worker(entry, { workerData: { root, stop }, execArgv: [], env: {} }), stop));
    }
    // Let the writer read a smaller share while both other slices run.
    // Never issue an SQLite statement from a reader or insert out of order.
    for (let start = 0; start < paths.length; start += 50) {
      if (Atomics.load(stop, 0)) return false;
      const end = Math.min(start + 50, paths.length);
      const ownEnd = Math.min(start + 12, end);
      const mid = Math.min(start + 31, end);
      const [first, second] = await Promise.all([
        this.readers[0]!.read(paths.slice(ownEnd, mid)),
        this.readers[1]!.read(paths.slice(mid, end)),
        (async () => {
          // Register the owning build promise before any local read can
          // synchronously request close. The two requests are already in flight.
          if (start === 0) await Promise.resolve();
          if (Atomics.load(stop, 0)) return;
          rows.batch(() => {
            for (let i = start; i < ownEnd && !Atomics.load(stop, 0); i++) rows.local(paths[i]!);
          });
        })(),
      ]);
      if (Atomics.load(stop, 0)) return false;
      if (first.length || second.length)
        rows.batch(() => {
          for (const slice of [first, second])
            for (const row of slice) {
              if (Atomics.load(stop, 0)) return;
              rows.accept(row);
            }
        });
    }
    return !Atomics.load(stop, 0);
  }
  async run(
    entry: URL,
    root: string,
    paths: string[],
    signal: AbortSignal | undefined,
    rows: Pick<IndexBuildRows, "batch" | "local" | "accept">,
  ) {
    if (signal?.aborted) return false;
    signal?.addEventListener("abort", this.cancel, { once: true });
    const errors = new Set<unknown>();
    let complete = false;
    try {
      complete = await this.collect(entry, root, paths, rows);
    } catch (error) {
      errors.add(error);
    }
    signal?.removeEventListener("abort", this.cancel);
    this.cancel();
    const exits = await Promise.allSettled(
      this.readers.map(async (r) => {
        r.closing = true;
        await r.worker.terminate();
      }),
    );
    for (const r of this.readers) if (r.failure) errors.add(r.failure);
    for (const e of exits) if (e.status === "rejected") errors.add(e.reason);
    if (errors.size === 1) throw errors.values().next().value;
    if (errors.size) throw new AggregateError(errors, "索引读取或关闭失败");
    return complete;
  }
}
