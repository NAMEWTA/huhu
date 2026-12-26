import { open, type FileHandle } from "node:fs/promises";

const blockBytes = 64 * 1024;

function parseRecord<T>(bytes: Buffer): T {
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch {
    // Never copy audit contents into an exception returned to a caller.
    throw new Error("SSH 审计日志记录无效");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("SSH 审计日志记录无效");
  const row = value as Record<string, unknown>;
  if (
    typeof row.at !== "string" ||
    typeof row.hostId !== "string" ||
    typeof row.action !== "string" ||
    typeof row.detail !== "string" ||
    !["ok", "failed", "cancelled", "unknown"].some((result) => row.result === result)
  )
    throw new Error("SSH 审计日志记录无效");
  return value as T;
}

/** Read newest matching rows from one open month. Appends after the initial
 * stat are outside this snapshot. Reverse traversal carries undecoded bytes
 * across ranges, so a multibyte character or long record is never split.
 * Memory is one range, the longest single record encountered, and the result. */
export async function readAuditTail<T>(
  filename: string,
  limit: number,
  matches: (record: T) => boolean,
  signal?: AbortSignal,
): Promise<T[]> {
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw new RangeError("SSH 审计条数无效");
  const handle = await open(filename, "r").catch((error: NodeJS.ErrnoException) => {
    signal?.throwIfAborted();
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!handle) {
    signal?.throwIfAborted();
    return [];
  }
  let rows: T[];
  try {
    rows = await readSnapshot(handle, limit, matches, signal);
  } catch (reading) {
    try {
      await handle.close();
    } catch (closing) {
      throw new AggregateError([reading, closing], "SSH 审计读取与文件关闭均失败");
    }
    throw reading;
  }
  await handle.close();
  // Closing a handle is asynchronous too. Do not publish a successful
  // snapshot after cancellation during that final boundary.
  signal?.throwIfAborted();
  return rows;
}

async function readSnapshot<T>(
  handle: FileHandle,
  limit: number,
  matches: (record: T) => boolean,
  signal?: AbortSignal,
): Promise<T[]> {
  signal?.throwIfAborted();
  const { size } = await handle.stat();
  const rows: T[] = [];
  const tail: Buffer[] = [];
  function consume(head: Buffer) {
    const line = tail.length ? Buffer.concat([head, ...tail.reverse()]) : head;
    tail.length = 0;
    if (line.length) {
      const row = parseRecord<T>(line);
      if (matches(row)) rows.push(row);
    }
  }
  for (let end = size; end > 0;) {
    signal?.throwIfAborted();
    const start = Math.max(0, end - blockBytes);
    const chunk = Buffer.allocUnsafe(end - start);
    let filled = 0;
    while (filled < chunk.length) {
      const { bytesRead } = await handle.read(chunk, filled, chunk.length - filled, start + filled);
      signal?.throwIfAborted();
      // A shrink while this handle is in use is not a complete older snapshot.
      if (bytesRead === 0) throw new Error("SSH 审计日志在读取期间改变，请重试");
      filled += bytesRead;
    }
    let right = chunk.length;
    for (let offset = chunk.length - 1; offset >= 0; offset--) {
      if (chunk[offset] !== 0x0a) continue;
      consume(chunk.subarray(offset + 1, right));
      if (rows.length === limit) return rows;
      right = offset;
    }
    if (right) tail.push(chunk.subarray(0, right));
    end = start;
  }
  signal?.throwIfAborted();
  if (tail.length) consume(Buffer.alloc(0));
  return rows;
}
