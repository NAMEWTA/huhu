// Node 24 on Windows: node tests/perf/process-tree-windows.ts --out DIR [--interval-ms 1000] [--root driver|product] -- pnpm.exe e2e ...
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { freemem, release, totalmem } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { WindowsTree, type WindowsBatch } from "./process-tree-windows-sample.ts";

type Status = { code: number | null; signal: NodeJS.Signals | null; launchFailed: boolean; exitedMs: number };

function host() {
  const totalBytes = totalmem();
  const availableBytes = freemem();
  return { totalBytes, availableBytes, unavailableBytes: totalBytes - availableBytes };
}

function openReader() {
  const script = readFileSync(new URL("./process-tree-windows.ps1", import.meta.url), "utf8");
  const encoded = Buffer.from(script + "\nStart-SampleReader\n", "utf16le").toString("base64");
  const exe = join(process.env["SystemRoot"]!, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const reader = spawn(exe, ["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], {
    windowsHide: true,
    shell: false,
    stdio: ["pipe", "pipe", "ignore"],
  });
  // Errors on either pipe are reported as failed samples. Never copy exception text or argv.
  const lines = createInterface({ input: reader.stdout, crlfDelay: Infinity });
  const end = () => lines.close();
  reader.on("error", end);
  reader.stdin.on("error", end);
  reader.stdout.on("error", end);
  const source = lines[Symbol.asyncIterator]();
  return {
    pid: reader.pid,
    async ready() {
      if ((await source.next()).value !== "ready") throw new Error();
    },
    async read(pid: number, running: boolean): Promise<WindowsBatch | null> {
      if (!reader.stdin.writable) return null;
      reader.stdin.write([pid, process.pid, running ? 1 : 0].join(" ") + "\n");
      const line = await source.next();
      return line.done ? null : JSON.parse(line.value);
    },
    close() {
      reader.stdin.end();
    },
  };
}

async function run() {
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
    process.platform !== "win32" ||
    i < 0 ||
    !command ||
    !values.out ||
    !Number.isSafeInteger(interval) ||
    interval < 100 ||
    interval > 60_000 ||
    (role !== "driver" && role !== "product") ||
    /\.(cmd|bat|ps1)$/i.test(command)
  )
    throw new Error();
  const dir = resolve(values.out);
  mkdirSync(dirname(dir), { recursive: true });
  mkdirSync(dir);
  const save = (name: string, data: unknown) =>
    writeFileSync(join(dir, name), JSON.stringify(data) + "\n", { flag: "wx" });
  const raw = join(dir, "samples.ndjson");
  writeFileSync(raw, "", { flag: "wx" });
  const reader = openReader();
  try {
    await reader.ready();
    const before = host();
    const start = performance.now();
    const elapsed = () => performance.now() - start;
    save("run.json", {
      platform: "win32",
      node: process.version,
      arch: process.arch,
      kernel: release(),
      epochMs: Date.now(),
      intervalMs: interval,
      rootRole: role,
      samplerPid: process.pid,
      readerPid: reader.pid,
      host: before,
      scope: [
        "CIM PID/creation FILETIME under the launched child. Retain observed descendants after parent exit.",
        "Short-lived processes, unseen intermediate parents, external services and work after the last observation may be missed.",
        "Per-role attribution is inferred from executable families and ancestry. Driver includes the launcher.",
        "Same-sweep Working Set can double count shared pages. Private bytes are a separate .NET reading. Neither is PSS.",
        "CPU in 100 ns ticks and logical I/O transfers use observed lifetime maxima per identity, including exited members.",
        "No physical disk attribution, network attribution, wakeups or Linux file descriptor counts. Sampler excluded.",
        "Host available bytes use Node os.freemem(). Sampler usage fields cover the Node wrapper only.",
      ],
    });
    const tree = new WindowsTree(role);
    const child = spawn(/^pnpm$/i.test(command) ? "pnpm.exe" : command, args.slice(i + 2), {
      shell: false,
      stdio: "inherit",
      windowsHide: true,
    });
    const pid = child.pid;
    let status: Status | undefined;
    const exited = new Promise<Status>((resolveExit) => {
      child.once("error", (error: NodeJS.ErrnoException) => {
        if (pid) return;
        resolveExit({
          code: error.code === "ENOENT" ? 127 : 126,
          signal: null,
          launchFailed: true,
          exitedMs: elapsed(),
        });
      });
      child.once("exit", (code, signal) => resolveExit({ code, signal, launchFailed: false, exitedMs: elapsed() }));
    });
    const finished = new AbortController();
    void exited.then(() => finished.abort());
    let due = 0;
    let skipped = 0;
    let failures = 0;
    let maxSweepMs = 0;
    let totalSweepMs = 0;
    let empty = 0;
    let minAvailableBytes = before.availableBytes;
    let peakUnavailableBytes = before.unavailableBytes;
    let survivors: string[] | null = null;
    try {
      while (pid) {
        const atMs = elapsed();
        const epochMs = Date.now();
        const batch = await reader.read(pid, !status).catch(() => null);
        const sample = tree.sample(batch);
        const system = host();
        minAvailableBytes = Math.min(minAvailableBytes, system.availableBytes);
        peakUnavailableBytes = Math.max(peakUnavailableBytes, system.unavailableBytes);
        survivors = sample.rows && batch?.root && !batch.unresolved ? sample.rows.map((row) => row.id) : null;
        appendFileSync(
          raw,
          JSON.stringify({
            atMs,
            epochMs,
            dueMs: due,
            endMs: elapsed(),
            rootPid: pid,
            root: batch?.root ?? null,
            rootRunning: !status,
            ...sample,
            host: system,
            sampler: { nodeCpuMicroseconds: process.cpuUsage(), nodeRssBytes: process.memoryUsage.rss() },
          }) + "\n",
        );
        const now = elapsed();
        totalSweepMs += now - atMs;
        maxSweepMs = Math.max(maxSweepMs, now - atMs);
        if (status) {
          empty = survivors?.length === 0 ? empty + 1 : 0;
          if (empty >= 2 || !batch?.root || now - status.exitedMs >= 5000) break;
          due = now + Math.min(interval, 250);
          await delay(due - now);
        } else {
          due += interval;
          while (due <= now) {
            due += interval;
            skipped++;
          }
          // Cancel the timer on exit without retaining a promise handler for every sweep.
          if (!finished.signal.aborted) {
            try {
              await delay(due - now, undefined, { signal: finished.signal });
            } catch (error) {
              if (!finished.signal.aborted) throw error;
            }
          }
          if (finished.signal.aborted) {
            status = await exited;
            due = status.exitedMs;
          }
        }
      }
    } catch {
      failures++;
    }
    status = await exited;
    process.exitCode = status.code ?? 1;
    const end = host();
    const summary = tree.summary();
    const missing = summary.processes.reduce((n, p) => n + p.missing, 0);
    const regressions = summary.processes.reduce((n, p) => n + p.regressions, 0);
    const incomplete = !!(
      failures ||
      summary.failedSweeps ||
      summary.unresolved ||
      !summary.root ||
      missing ||
      regressions ||
      survivors?.length ||
      skipped
    );
    try {
      save("summary.json", {
        ...summary,
        rootPid: pid ?? null,
        status,
        elapsedMs: elapsed(),
        survivors,
        incomplete,
        host: {
          end,
          minAvailableBytes: Math.min(minAvailableBytes, end.availableBytes),
          peakUnavailableBytes: Math.max(peakUnavailableBytes, end.unavailableBytes),
        },
        sampler: {
          skipped,
          failures,
          missing,
          regressions,
          maxSweepMs,
          totalSweepMs,
          nodeCpuMicroseconds: process.cpuUsage(),
        },
      });
      if (incomplete) console.error("process-tree-windows: incomplete observations, check summary.json");
    } catch {
      console.error("process-tree-windows: summary write failed, discard this run");
    }
  } finally {
    reader.close();
  }
}

run().catch(() => {
  console.error(
    "process-tree-windows: check Windows PowerShell/CIM, fresh --out DIR [--interval-ms N] [--root driver|product] -- COMMAND",
  );
  process.exitCode = 125;
});
