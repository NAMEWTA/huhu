import { errors } from "@huhu/contracts";
import type { GitRunner } from "./git.js";

type ObjectInfo = { oid: string; size: number };
type Member = { path: string; size: number };

const invalid = () => errors.invalidInput("无法核验完整的显式资料快照，请重新预览");

/** ls-tree -l checks the actual Git object sizes before requesting any payloads.
 * Keep each NUL-delimited path intact; duplicate or lossy keys cannot be approved. */
export async function scopeObjects(git: GitRunner, commit: string, maximum: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const raw = await git.runBuffer(["ls-tree", "-rzl", commit], { signal });
  const entries = new Map<string, ObjectInfo>();
  let offset = 0;
  while (offset < raw.length) {
    const end = raw.indexOf(0, offset);
    if (end === -1 || entries.size >= maximum) throw invalid();
    const row = raw.subarray(offset, end);
    const tab = row.indexOf(9);
    if (tab < 0) throw invalid();
    const header = /^100644 blob ([a-f0-9]{40}|[a-f0-9]{64}) +([0-9]+)$/u.exec(row.toString("utf8", 0, tab));
    const size = Number(header?.[2]);
    const name = row.subarray(tab + 1);
    const path = name.toString("utf8");
    if (!header?.[1] || !Number.isSafeInteger(size) || !path || !Buffer.from(path).equals(name) || entries.has(path))
      throw invalid();
    entries.set(path, { oid: header[1], size });
    offset = end + 1;
  }
  return entries;
}

export async function readScopeBlob(git: GitRunner, info: ObjectInfo, signal: AbortSignal, failure = invalid) {
  signal.throwIfAborted();
  const bytes = await git.runBuffer(["cat-file", "blob", info.oid], { signal });
  if (bytes.length !== info.size) throw failure();
  return bytes;
}

// Bound framing overhead and live payload independently of the 64 MiB snapshot.
// A single large blob goes through unframed cat-file, so a maximum-size payload
// still fits GitRunner's output limit.
const batchBytes = 4 * 1024 * 1024;
export const blobBatchCount = 512;

export async function readScopeMembers<T extends Member>(
  git: GitRunner,
  entries: ReadonlyMap<string, ObjectInfo>,
  rows: readonly T[],
  signal: AbortSignal,
  accept: (row: T, bytes: Buffer) => void,
) {
  const objects = rows.map((row) => {
    const info = entries.get(row.path);
    if (!info || info.size !== row.size) throw invalid();
    return { ...info, row };
  });
  await readGitBlobs(git, objects, signal, (info, bytes) => accept(info.row, bytes), invalid);
}

/** The caller determines membership and sizes. Keep the caller's path identity
 * and order even when multiple paths have the same object ID. */
export async function readGitBlobs<T extends ObjectInfo>(
  git: GitRunner,
  objects: readonly T[],
  signal: AbortSignal,
  accept: (object: T, bytes: Buffer) => void,
  failure: typeof invalid,
  locateFailure?: (failed: readonly T[], error: unknown) => Promise<never>,
) {
  let first = 0;
  while (first < objects.length) {
    signal.throwIfAborted();
    const item = objects[first]!;
    if (item.size > batchBytes) {
      const bytes = await readScopeBlob(git, item, signal, failure);
      signal.throwIfAborted();
      accept(item, bytes);
      first++;
      continue;
    }
    let size = 0;
    let next = first;
    while (next < objects.length && next - first < blobBatchCount && size + objects[next]!.size <= batchBytes) {
      size += objects[next]!.size;
      next++;
    }
    const batch = objects.slice(first, next);
    const input = batch.map((object) => object.oid + "\n").join("");
    const raw = await git.runBuffer(["cat-file", "--batch"], { signal, input }).catch((error: unknown) => {
      if (locateFailure) return locateFailure(batch, error);
      throw error;
    });
    let offset = 0;
    for (let index = first; index < next; index++) {
      signal.throwIfAborted();
      const info = objects[index]!;
      // Match the exact expected header. Missing objects, other types, reordered
      // responses, truncated records and extra output are all fatal.
      const header = Buffer.from(info.oid + " blob " + info.size + "\n");
      if (!raw.subarray(offset, offset + header.length).equals(header)) throw failure();
      offset += header.length;
      const end = offset + info.size;
      if (raw[end] !== 10) throw failure();
      accept(info, raw.subarray(offset, end));
      offset = end + 1;
    }
    if (offset !== raw.length) throw failure();
    first = next;
  }
}
