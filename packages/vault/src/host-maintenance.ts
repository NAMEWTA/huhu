import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import lockfile from "proper-lockfile";

/** A renewable lease shared by Vault Engines running under one OS account. */
export async function withHostMaintenance<T>(
  directory: string,
  signal: AbortSignal,
  run: (lease: AbortSignal) => Promise<T>,
): Promise<T> {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const lost = new AbortController();
  let release: () => Promise<void>;
  while (true) {
    signal.throwIfAborted();
    try {
      release = await lockfile.lock(directory, {
        stale: 15_000,
        update: 5_000,
        onCompromised: (error) => lost.abort(error),
      });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ELOCKED") throw error;
      await delay(250, undefined, { signal });
    }
  }
  const lease = AbortSignal.any([signal, lost.signal]);
  try {
    lease.throwIfAborted();
    return await run(lease);
  } finally {
    if (!lost.signal.aborted) await release();
  }
}
