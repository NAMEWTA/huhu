import type { EngineMode } from "@huhu/vault";
import { boot, type BootOptions, type RunningEngine } from "./boot.js";

export interface RunEngineOptions extends Omit<BootOptions, "lifecycle"> {
  mode: EngineMode;
  idleExitMs?: number;
  signal?: AbortSignal;
  onReady?(engine: RunningEngine): void;
}

/** Own the physical Vault writer in this process until a local stop, host shutdown or process signal. */
export async function runEngine({
  mode,
  idleExitMs = 0,
  signal,
  onReady,
  ...options
}: RunEngineOptions): Promise<void> {
  if (!Number.isSafeInteger(idleExitMs) || idleExitMs < 0 || (mode === "resident" && idleExitMs > 0))
    throw new Error("Engine 模式与空闲退出设置冲突");
  const startup = new AbortController();
  let requestStop!: () => void;
  const stopped = new Promise<void>((resolve) => {
    requestStop = () => {
      startup.abort();
      resolve();
    };
  });
  process.on("SIGTERM", requestStop);
  process.on("SIGINT", requestStop);
  signal?.addEventListener("abort", requestStop, { once: true });
  let engine: RunningEngine | undefined;
  let idleTimer: ReturnType<typeof setInterval> | undefined;
  let unsubscribe: (() => void) | undefined;
  try {
    if (signal?.aborted) return;
    // Startup owns the SQLite handles and watcher until boot returns. Let
    // boot unwind them before acknowledging shutdown, even during indexing.
    try {
      engine = await boot({ ...options, signal: startup.signal, lifecycle: { mode, requestStop } });
    } catch (error) {
      if (startup.signal.aborted && error === startup.signal.reason) return;
      throw error;
    }
    if (startup.signal.aborted) return;
    const running = engine;
    if (idleExitMs > 0) {
      let lastEvent = Date.now();
      unsubscribe = running.events.subscribe(() => {
        lastEvent = Date.now();
      });
      idleTimer = setInterval(
        () => {
          const lastActivity = Math.max(lastEvent, running.server.lastActivity(), running.lastLongOperationActivity());
          if (running.server.activeConnections() === 0 && Date.now() - lastActivity > idleExitMs) requestStop();
        },
        Math.min(1000, idleExitMs),
      );
    }
    onReady?.(running);
    await stopped;
  } finally {
    clearInterval(idleTimer);
    unsubscribe?.();
    try {
      if (engine) {
        // A wedged native plugin must not leave the service manager waiting forever.
        const deadline = setTimeout(() => process.exit(1), 15_000).unref();
        try {
          await engine.shutdown();
        } finally {
          clearTimeout(deadline);
        }
      }
    } finally {
      signal?.removeEventListener("abort", requestStop);
      process.off("SIGINT", requestStop);
      process.off("SIGTERM", requestStop);
    }
  }
}
