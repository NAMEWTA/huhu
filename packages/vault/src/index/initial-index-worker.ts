import { parentPort, workerData } from "node:worker_threads";
import { IndexSourceReader } from "./index-file-source.js";
import type { InitialRow } from "./initial-index-readers.js";

const { root, stop }: { root: string; stop: Int32Array } = workerData;
const reader = new IndexSourceReader(root, undefined);
const port = parentPort!;
const suppressed = new Set<string>();
const headers = new Map<string, readonly string[]>();

// Keep the original lstat, guarded read and parse on the same synchronous
// stack. A stale snapshot size must never authorize a large structured clone.
function read(path: string): InitialRow {
  const stat = reader.statPath(path);
  if (!stat) return { path, kind: "failed" };
  if (stat.size > 64 * 1024) return { path, kind: "local" };
  const row = reader.observe(path, stat, suppressed, headers);
  return row ? { path, kind: "ready", ...row } : { path, kind: "failed" };
}

port.on("message", (paths: string[]) => {
  const rows: InitialRow[] = [];
  for (const path of paths) {
    if (Atomics.load(stop, 0)) break;
    rows.push(read(path));
  }
  port.postMessage(rows);
});
