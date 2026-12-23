// Linux / Node 24. node tests/perf/process-tree.ts --out DIR [--interval-ms 1000] [--root driver|product] -- COMMAND [ARGS...]
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { constants, release } from "node:os";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { host, Tree } from "./process-tree-sample.ts";

type Status = { code: number | null; signal: NodeJS.Signals | null; launchFailed: boolean };

function run() {
  const args = process.argv.slice(2);
  const i = args.indexOf("--");
  const { values } = parseArgs({
    args: args.slice(0, i),
    options: {
      out: { type: "string" },
      "interval-ms": { type: "string", default: "1000" },
      root: { type: "string", default: "driver" },
    },
  });
  const interval = Number(values["interval-ms"]);
  const role = values.root;
  const command = args[i + 1];
  if (
    process.platform !== "linux" ||
    i < 0 ||
    !command ||
    !values.out ||
    !Number.isSafeInteger(interval) ||
    interval < 100 ||
    interval > 60_000 ||
    (role !== "driver" && role !== "product")
  )
    throw new Error();
  const hz = Number(execFileSync("getconf", ["CLK_TCK"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  if (!Number.isSafeInteger(hz) || hz < 1) throw new Error();
  const dir = resolve(values.out);
  mkdirSync(dirname(dir), { recursive: true });
  mkdirSync(dir, { mode: 0o700 });
  const save = (name: string, data: unknown) =>
    writeFileSync(dir + "/" + name, JSON.stringify(data) + "\n", { flag: "wx", mode: 0o600 });
  const before = host("/proc");
  const start = performance.now();
  const elapsed = () => performance.now() - start;
  save("run.json", {
    epochMs: Date.now(),
    node: process.version,
    arch: process.arch,
    kernel: release(),
    hz,
    intervalMs: interval,
    rootRole: role,
    samplerPid: process.pid,
    host: before,
    scope: [
      "Session + ancestry + retained PID/start ticks. Detached before discovery, external services and inter-sweep work can be missed.",
      "Sequential sweeps. Peaks require all selected members readable for that gauge. No lifetime peak addition.",
      "Roles inferred by executable family and ancestry. Lifetime totals use last role. Check roleChanged and unknown.",
      "CPU and task counters through last observations, including exited identities. Missing task fields omitted from sums.",
      "Per-thread storage counters include cancelled writes separately. Context switches are not wakeups.",
      "Network bytes cover the sampler network namespace, including unrelated activity. No process attribution.",
    ],
  });
  const raw = dir + "/samples.ndjson";
  writeFileSync(raw, "", { flag: "wx", mode: 0o600 });
  const child = spawn(command, args.slice(i + 2), { detached: true, shell: false, stdio: "inherit" });
  const pid = child.pid;
  const tree = pid ? new Tree("/proc", pid, hz, role) : null;
  const signals = ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"] as const;
  let status: Status | undefined;
  let exitedMs = 0;
  let timer: NodeJS.Timeout;
  let skipped = 0;
  let due = 0;
  let failures = 0;
  let maxSweepMs = 0;
  let totalSweepMs = 0;
  let empty = 0;
  let peakUnavailableKiB = before.unavailableKiB;
  let survivors: string[] | null = null;
  const forward = (signal: NodeJS.Signals) => {
    if (pid && !status) {
      try {
        process.kill(-pid, signal);
      } catch {
        /* leader already gone */
      }
    }
  };
  for (const signal of signals) process.on(signal, forward);

  function finish(result: Status) {
    for (const signal of signals) process.off(signal, forward);
    try {
      const end = host("/proc");
      const a = before.network;
      const b = end.network;
      const networkDeltaBytes =
        a && b
          ? Object.fromEntries(
              (Object.keys(a) as (keyof typeof a)[]).map((key) => [key, b[key] < a[key] ? null : b[key] - a[key]]),
            )
          : null;
      save("summary.json", {
        ...tree?.summary(),
        status: result,
        exitedMs,
        elapsedMs: elapsed(),
        survivors,
        host: { end, peakUnavailableKiB, networkDeltaBytes },
        sampler: {
          skipped,
          failures,
          maxSweepMs,
          totalSweepMs,
          cpuMicroseconds: process.cpuUsage(),
          maxRssKiB: process.resourceUsage().maxRSS,
        },
      });
    } catch {
      failures++;
    }
    if (failures) console.error("process-tree: sampling or output failed, discard this run");
    if (survivors?.length) console.error("process-tree: descendants still present, check summary.json");
    if (result.signal) {
      process.exitCode = 128 + constants.signals[result.signal];
      process.kill(process.pid, result.signal);
    } else process.exitCode = result.code ?? 1;
  }

  function tick() {
    const atMs = elapsed();
    const epochMs = Date.now();
    survivors = null;
    try {
      const batch = tree!.sample(!status);
      const system = host("/proc");
      if (system.unavailableKiB !== null) peakUnavailableKiB = Math.max(peakUnavailableKiB ?? 0, system.unavailableKiB);
      if (batch.unreadableStats === null) failures++;
      else survivors = batch.rows.filter((row) => !row.zombie).map((row) => row.id);
      appendFileSync(
        raw,
        JSON.stringify({
          atMs,
          epochMs,
          dueMs: due,
          endMs: elapsed(),
          ...batch,
          host: system,
          sampler: { rssBytes: process.memoryUsage.rss(), cpuMicroseconds: process.cpuUsage() },
        }) + "\n",
      );
    } catch {
      failures++;
    }
    const now = elapsed();
    totalSweepMs += now - atMs;
    maxSweepMs = Math.max(maxSweepMs, now - atMs);
    if (status) {
      // Two empty scans or a bounded post-exit observation. Never kill unrelated or delegated services.
      empty = survivors?.length === 0 ? empty + 1 : 0;
      if (empty >= 2 || now - exitedMs >= 5000) return finish(status);
      due = now + Math.min(interval, 250);
    } else {
      due += interval;
      while (due <= now) {
        due += interval;
        skipped++;
      }
    }
    timer = setTimeout(tick, Math.max(1, due - now));
  }

  child.once("error", (error: NodeJS.ErrnoException) => {
    if (status || pid) return;
    exitedMs = elapsed();
    status = { code: error.code === "ENOENT" ? 127 : 126, signal: null, launchFailed: true };
    finish(status);
  });
  child.once("exit", (code, signal) => {
    if (status) return;
    clearTimeout(timer);
    due = exitedMs = elapsed();
    status = { code, signal, launchFailed: false };
    tick();
  });
  if (tree) tick();
}

try {
  run();
} catch {
  console.error(
    "process-tree: check Linux, getconf, fresh output directory and --out DIR [--interval-ms N] [--root driver|product] -- COMMAND",
  );
  process.exitCode = 125;
}
