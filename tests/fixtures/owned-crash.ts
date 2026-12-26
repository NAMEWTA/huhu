// Shared fixture only. It never accepts a real user Vault or a foreign PID.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const deadlineMs = 15_000;
const outputLimit = 64 * 1024;
const syntheticName =
  /^(?:huhu-search-process-crash-|huhu-actual-receipt-crash-|huhu-plan-runtime-|huhu-ledger-process-crash-|huhu-mail-process-crash-)[A-Za-z0-9]{6}$/u;

export function assertSyntheticCrashRoot(root: string): void {
  const real = realpathSync.native(root);
  const temp = realpathSync.native(tmpdir());
  const relative = path.relative(temp, real);
  assert(
    syntheticName.test(relative) && lstatSync(real).isDirectory(),
    "not an owned synthetic crash fixture directory",
  );
}

/** Stay on this exact synchronous transaction/acknowledgement boundary.
 * The parent must actually terminate this process; a natural JS exit invokes
 * the legitimate Vault exit listener and is not evidence of a stale lease.
 */
export function holdCrashBoundary(root: string, marker: string): never {
  assertSyntheticCrashRoot(root);
  assert(marker.length > 0 && marker.length <= 4096 && !/[\r\n]/u.test(marker), "invalid actual crash boundary marker");
  const bytes = Buffer.from(marker + "\n");
  assert.equal(writeSync(1, bytes), bytes.length, "incomplete actual boundary receipt");
  // This is a bounded barrier, not a readiness sleep. The real operation
  // cannot return, commit or run JS cleanup while waiting for external kill.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20_000);
  throw new Error("owned child was not forcibly terminated at the actual boundary");
}

type Exit = { code: number | null; signal: NodeJS.Signals | null };
function bounded<T>(work: Promise<T>, until: number, explanation: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const time = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(explanation)), Math.max(0, until - performance.now()));
  });
  return Promise.race([work, time]).finally(() => clearTimeout(timer));
}

function lease(root: string, childPid: number) {
  const lock = path.join(root, ".huhu/writer.lock");
  const pid = path.join(root, ".huhu/writer.pid");
  const lockStat = lstatSync(lock, { bigint: true });
  const pidStat = lstatSync(pid, { bigint: true });
  assert(lockStat.isDirectory() && pidStat.isFile(), "actual lock/pid entries must be ordinary");
  const names = readdirSync(lock);
  assert(names.length === 1 && /^lease-[0-9a-f-]{36}$/u.test(names[0]!), "actual exclusive lease marker missing");
  const marker = path.join(lock, names[0]!);
  const markerStat = lstatSync(marker, { bigint: true });
  assert(markerStat.isFile(), "actual lease must be an ordinary file");
  const pidBytes = readFileSync(pid, "utf8");
  const markerBytes = readFileSync(marker, "utf8");
  const owner = JSON.parse(markerBytes) as { pid?: unknown; start?: unknown };
  assert.equal(pidBytes, String(childPid), "writer.pid is not this child");
  assert.equal(owner.pid, childPid, "exclusive lease is not this child");
  assert(typeof owner.start === "string" && owner.start.length > 0, "actual writer incarnation missing");
  const identity = (st: typeof lockStat) => [st.dev, st.ino, st.birthtimeNs].join(":");
  return {
    name: names[0],
    pidBytes,
    markerBytes,
    lockIdentity: identity(lockStat),
    pidIdentity: identity(pidStat),
    markerIdentity: identity(markerStat),
  };
}

/** Wait for the ordinary child to prove its actual selected boundary, validate
 * its just-acquired writer lease, terminate only that ChildProcess handle, and
 * read back the same on-disk lease. No PID signal, lock removal/backdating, or
 * test-side write of the lease or source file occurs.
 */
export async function forceOwnedCrash(
  loader: string,
  script: string,
  root: string,
  args: readonly string[],
  expected: string | ((marker: string) => void),
): Promise<{ stdout: string }> {
  assertSyntheticCrashRoot(root);
  assert(
    !existsSync(path.join(root, ".huhu/writer.lock")) && !existsSync(path.join(root, ".huhu/writer.pid")),
    "synthetic fixture did not release its preceding writer",
  );
  const until = performance.now() + deadlineMs;
  const child = spawn(process.execPath, ["--import", loader, script, root, ...args], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  let streamProblem: unknown;
  let childError: unknown;
  let terminal: Exit | undefined;
  let line!: (value: string) => void;
  const ready = new Promise<string>((resolve) => {
    line = resolve;
  });
  const closed = new Promise<Exit>((resolve) => {
    child.once("close", (code, signal) => {
      terminal = { code, signal };
      resolve(terminal);
    });
  });
  child.once("error", (error) => {
    childError = error;
  });
  // Always drain stdout/stderr. Any bounded stderr retained as an error cause
  // belongs only to the private synthetic-test log. Extra output cannot qualify.
  const out = child.stdout!;
  const diagnostics = child.stderr!;
  out.setEncoding("utf8");
  diagnostics.setEncoding("utf8");
  out.on("data", (chunk: string) => {
    if (Buffer.byteLength(stdout) + Buffer.byteLength(chunk) > outputLimit) {
      streamProblem = new Error("owned crash stdout limit exceeded");
      line("");
      return;
    }
    stdout += chunk;
    if (stdout.includes("\n")) line(stdout.slice(0, stdout.indexOf("\n")));
  });
  diagnostics.on("data", (chunk: string) => {
    if (Buffer.byteLength(stderr) + Buffer.byteLength(chunk) > outputLimit) {
      streamProblem = new Error("owned crash stderr limit exceeded");
      return;
    }
    stderr += chunk;
  });
  out.on("error", (error) => {
    streamProblem = error;
  });
  diagnostics.on("error", (error) => {
    streamProblem = error;
  });

  let primary: { error: unknown } | undefined;
  let cleanupFailure: { error: unknown } | undefined;
  let success: { stdout: string } | undefined;
  try {
    const outcome = await bounded(
      Promise.race([
        ready.then((marker) => ({ marker, kind: "ready" as const })),
        closed.then((exit) => ({ exit, kind: "closed" as const })),
      ]),
      until,
      "did not reach the actual owned child boundary by its deadline",
    );
    if (outcome.kind !== "ready" || childError !== undefined || streamProblem !== undefined)
      throw new Error("owned child exited or failed before the actual selected boundary", {
        cause: childError ?? streamProblem ?? new Error(stderr || "owned child exited without a boundary receipt"),
      });
    const marker = outcome.marker;
    if (typeof expected === "string") assert.equal(marker, expected, "incorrect actual crash boundary");
    else expected(marker);
    const childPid = child.pid;
    assert(
      typeof childPid === "number" &&
        Number.isSafeInteger(childPid) &&
        childPid > 0 &&
        child.exitCode === null &&
        child.signalCode === null &&
        terminal === undefined,
      "owned child is not live at its actual selected boundary",
    );
    const before = lease(root, childPid);
    assert.equal(child.kill("SIGKILL"), true, "the owned child process termination was not accepted");
    const end = await bounded(closed, until, "owned child termination/stdio closure was not confirmed");
    assert(
      childError === undefined && streamProblem === undefined && child.killed,
      "owned child termination had an unverified error",
    );
    // The actual Node native process result is required on both Linux/POSIX
    // and Windows. A natural status 7, other exit code or signal is not enough.
    assert.deepEqual(
      end,
      { code: null, signal: "SIGKILL" },
      "child did not die from the requested native hard termination",
    );
    assert.equal(stdout, marker + "\n", "extra or incomplete ordinary boundary output");
    assert.deepEqual(lease(root, childPid), before, "actual stale writer lease did not survive interruption");
    success = { stdout };
  } catch (error) {
    primary = { error };
  } finally {
    if (!terminal) {
      try {
        if (child.pid !== undefined && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
        await bounded(closed, performance.now() + 5_000, "owned child cleanup was not confirmed");
      } catch (cleanup) {
        cleanupFailure = { error: cleanup };
      }
    }
  }
  if (primary && cleanupFailure)
    throw new AggregateError([primary.error, cleanupFailure.error], "owned crash test and child cleanup both failed", {
      cause: primary.error,
    });
  if (cleanupFailure) throw cleanupFailure.error;
  if (primary) throw primary.error;
  if (success) return success;
  throw new Error("owned crash result was not established");
}
