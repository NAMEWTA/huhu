import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// Match the OS process incarnation, not just the recycled numeric PID. A
// failed probe is inconclusive and never authorizes stealing a live lease.
function windowsProcessStart() {
  const koffi = createRequire(import.meta.url)("koffi") as typeof import("koffi");
  const kernel = koffi.load("kernel32.dll");
  const open = kernel.func("void * __stdcall OpenProcess(uint32_t, int, uint32_t)");
  const times = kernel.func("int __stdcall GetProcessTimes(void *, void *, void *, void *, void *)");
  const close = kernel.func("int __stdcall CloseHandle(void *)");
  return (pid: number) => {
    const handle = open(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, 0, pid);
    if (!handle) throw new Error("无法查询写者进程");
    try {
      const created = Buffer.alloc(8);
      if (!times(handle, created, Buffer.alloc(8), Buffer.alloc(8), Buffer.alloc(8)))
        throw new Error("无法查询写者启动时间");
      return created.readBigUInt64LE().toString();
    } finally {
      close(handle);
    }
  };
}
let queryWindowsStart: ReturnType<typeof windowsProcessStart> | undefined;

export function processStart(pid: number) {
  if (process.platform === "win32") return (queryWindowsStart ??= windowsProcessStart())(pid);
  if (process.platform === "linux") {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    const ticks = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
    if (!ticks) throw new Error("无法查询写者启动时间");
    return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim() + ":" + ticks;
  }
  const started = execFileSync("/bin/ps", ["-p", String(pid), "-o", "lstart="], {
    encoding: "utf8",
    env: { LC_ALL: "C", TZ: "UTC" },
    timeout: 2000,
  }).trim();
  if (!started) throw new Error("无法查询写者启动时间");
  return started;
}

export function ownerState(marker: string): "alive" | "dead" | "unknown" {
  try {
    const { pid, start } = JSON.parse(readFileSync(marker, "utf8")) as { pid: number; start: string };
    if (!Number.isSafeInteger(pid) || pid <= 0 || !start || typeof start !== "string") return "unknown";
    try {
      process.kill(pid, 0);
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "ESRCH" ? "dead" : "unknown";
    }
    return processStart(pid) === start ? "alive" : "dead";
  } catch {
    return "unknown";
  }
}
