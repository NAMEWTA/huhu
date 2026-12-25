import { lstatSync, realpathSync } from "node:fs";
import { constants as osConstants } from "node:os";
import path from "node:path";

/** Logical lifetime of one fixture. Only its already bound launch/stop and root
 * disposal callbacks may run. No process search or new root is performed here. */
export function createOwnedRestartLifecycle<T>(
  initial: T,
  launch: () => Promise<T>,
  stop: (session: T) => Promise<void>,
  dispose: () => void | Promise<void>,
) {
  let phase: "active" | "parked" | "transition" | "closed" | "failed" = "active";
  let current = initial;
  let failure: unknown;
  const requirePhase = (expected: "active" | "parked") => {
    if (phase === "failed") throw failure;
    if (phase !== expected) throw new Error("夹具的前一实际操作尚未完成或已关闭");
    phase = "transition";
  };
  const fail = (error: unknown): never => {
    phase = "failed";
    failure = error;
    throw error;
  };
  return {
    async park(): Promise<void> {
      requirePhase("active");
      try {
        await stop(current);
        phase = "parked";
      } catch (error) {
        fail(error);
      }
    },
    async reopen(): Promise<T> {
      requirePhase("parked");
      try {
        current = await launch();
        phase = "active";
        return current;
      } catch (error) {
        return fail(error);
      }
    },
    async close(): Promise<void> {
      if (phase === "closed") return;
      if (phase === "failed") throw failure;
      const wasActive = phase === "active";
      requirePhase(wasActive ? "active" : "parked");
      try {
        if (wasActive) await stop(current);
        await dispose();
        phase = "closed";
      } catch (error) {
        fail(error);
      }
    },
  };
}

/** A missing or contradictory terminal result never proves exit. */
export function hasOwnedTerminalExit(code: unknown, signal: unknown): boolean {
  return (
    (Number.isSafeInteger(code) && signal === null) ||
    (code === null && typeof signal === "string" && Object.hasOwn(osConstants.signals, signal))
  );
}

/** A real, already returned child handle is the authority. Never enumerate,
 * signal or reopen a process from its numeric PID. The hosted supervisor still
 * independently verifies the whole fixture execution's descendant drain. */
export async function waitForOwnedChildExit(child: import("node:child_process").ChildProcess, timeoutMs = 10_000) {
  if (child.pid === undefined || !Number.isSafeInteger(child.pid) || child.pid <= 0)
    throw new Error("本次夹具未取得实际进程句柄");
  const exited = () => hasOwnedTerminalExit(child.exitCode, child.signalCode);
  if (exited()) return;
  await new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      child.off("exit", onExit);
      if (error) reject(error);
      else resolve();
    };
    const onExit = () => finish(exited() ? undefined : new Error("本次夹具实际退出结果未核验"));
    const timer = setTimeout(() => finish(new Error("本次夹具实际进程未退出")), timeoutMs);
    child.once("exit", onExit);
    // The child can close between the first observation and the subscription.
    if (exited()) finish();
  });
}

// The selected Mail fixture does not enable HomeCLI. On hosts without the
// fixture-owned descendant proof we must not discover or stop a guessed Core
// service, even if an expected-looking runtime path exists. Absence only
// means no such owned-directory evidence was found, not a global process scan.
export function assertNoUnverifiedCoreDirectory(vault: string, machine: string): void {
  if (!/^[a-z0-9]{4,}$/u.test(machine)) throw new Error("本次夹具 Core 机器身份未核验");
  let directory = vault;
  for (const part of [".huhu", "runtime", machine, "herdr"]) {
    directory = path.join(directory, part);
    const info = lstatSync(directory, { throwIfNoEntry: false });
    if (!info) return;
    if (!info.isDirectory() || info.isSymbolicLink() || realpathSync.native(directory) !== directory)
      throw new Error("本次夹具 Core 运行路径未核验");
    if (part === "herdr") throw new Error("本次夹具发现未经归属证明的 Core 运行目录");
  }
}
