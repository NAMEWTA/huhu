import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

interface Identity {
  pid: number;
  start: string;
  parent: number;
  state: string;
}

const gone = (error: unknown) => ["ENOENT", "ESRCH"].includes((error as NodeJS.ErrnoException).code ?? "");
function processIdentity(pid: number): Identity | null {
  try {
    const raw = readFileSync(`/proc/${pid}/stat`, "utf8");
    const end = raw.lastIndexOf(")");
    const fields = raw
      .slice(end + 1)
      .trim()
      .split(/\s+/u);
    if (
      !raw.startsWith(pid + " (") ||
      end < 0 ||
      !fields[0] ||
      !/^\d+$/u.test(fields[1] ?? "") ||
      !/^\d+$/u.test(fields[19] ?? "")
    )
      throw new Error("夹具进程身份无法核验");
    return { pid, parent: Number(fields[1]), start: fields[19]!, state: fields[0] };
  } catch (error) {
    if (gone(error)) return null;
    throw error;
  }
}
const sameLive = (current: Identity | null, prior: Identity) =>
  current?.start === prior.start && !["Z", "X", "x"].includes(current.state);

/** For a thread obtained from an already verified fixture parent's task dir,
 * disappearance is normal only when that parent or exact thread is gone.
 * An unavailable children file on a still-existing thread is not an empty list. */
export function readOwnedChildLinks(
  read: () => string,
  parentStillLive: () => boolean,
  threadStillPresent: () => boolean,
): string | undefined {
  try {
    return read();
  } catch (error) {
    if (!gone(error)) throw error;
    if (!parentStillLive() || !threadStillPresent()) return undefined;
    throw new Error("本次夹具子链的观测未完整", { cause: error });
  }
}

/** Read only identities returned by our launch handle, its actual child links,
 * or its official app metrics. A detached process can escape observation;
 * the hosted owner must independently verify complete drainage. */
export class OwnedDesktopProcesses {
  readonly vault: string;
  private readonly root: Identity;
  private readonly known = new Map<number, Identity>();
  private readonly timer: ReturnType<typeof setInterval>;
  private failed = false;

  constructor(vault: string, pid: number) {
    if (process.platform !== "linux" || !Number.isSafeInteger(pid) || pid <= 0)
      throw new Error("未取得本次 Linux 夹具启动句柄");
    this.vault = realpathSync.native(vault);
    const root = processIdentity(pid);
    if (!root || !sameLive(root, root)) throw new Error("本次夹具启动身份未核验");
    this.root = root;
    this.known.set(root.pid, root);
    this.capture();
    this.timer = setInterval(() => {
      try {
        this.capture();
      } catch {
        this.failed = true;
      }
    }, 100);
  }

  get registeredCount() {
    return this.known.size;
  }

  owns(pid: number): boolean {
    const known = this.known.get(pid);
    // Do not inspect unknown PIDs.
    return !!known && sameLive(processIdentity(pid), known);
  }

  /** Called only with getAppMetrics() of the same actual Electron launch. */
  registerAppMetrics(pids: readonly number[]): void {
    if (!this.owns(this.root.pid)) throw new Error("原夹具启动句柄已失去身份");
    for (const pid of pids) {
      if (!Number.isSafeInteger(pid) || pid <= 0 || this.known.has(pid)) continue;
      const identity = processIdentity(pid);
      if (!this.owns(this.root.pid)) throw new Error("原夹具启动句柄已失去身份");
      if (!identity || !sameLive(identity, identity)) continue;
      // App metrics can lag process exit. A new numeric PID is admitted only
      // while its current parent is a proven, still live fixture identity.
      const parent = this.known.get(identity.parent);
      if (!parent || !this.owns(parent.pid)) continue;
      const confirmed = processIdentity(pid);
      if (sameLive(confirmed, identity) && confirmed?.parent === parent.pid && this.owns(parent.pid))
        this.known.set(pid, identity);
    }
  }

  capture(): void {
    if (this.failed) throw new Error("本次夹具子链的观测未完整");
    try {
      const pending = [...this.known.values()];
      const visited = new Set<number>();
      while (pending.length) {
        const parent = pending.pop()!;
        if (visited.has(parent.pid) || !this.owns(parent.pid)) continue;
        visited.add(parent.pid);
        const taskDir = `/proc/${parent.pid}/task`;
        let threads: string[];
        try {
          threads = readdirSync(taskDir);
        } catch (error) {
          if (gone(error) && !this.owns(parent.pid)) continue;
          throw error;
        }
        if (threads.length === 0 && this.owns(parent.pid)) throw new Error("本次夹具子链的观测未完整");
        for (const thread of threads) {
          if (!/^\d+$/u.test(thread) || !this.owns(parent.pid)) continue;
          const threadPath = path.join(taskDir, thread);
          const children = readOwnedChildLinks(
            () => readFileSync(path.join(threadPath, "children"), "utf8"),
            () => this.owns(parent.pid),
            () => lstatSync(threadPath, { throwIfNoEntry: false })?.isDirectory() === true,
          );
          if (children === undefined) continue;
          for (const raw of children.trim().split(/\s+/u)) {
            if (!raw) continue;
            if (!/^\d+$/u.test(raw)) throw new Error("本次夹具子链的观测未完整");
            if (!this.owns(parent.pid)) continue;
            const pid = Number(raw);
            if (pid <= 0 || !Number.isSafeInteger(pid)) throw new Error("本次夹具子链的观测未完整");
            if (this.known.has(pid)) continue;
            const child = processIdentity(pid);
            if (child?.parent !== parent.pid || !sameLive(child, child) || !this.owns(parent.pid)) continue;
            this.known.set(pid, child);
            pending.push(child);
          }
        }
      }
    } catch (error) {
      // A failed observation is permanent for this fixture. In particular no
      // later status/stop path may treat complete drainage as established.
      this.failed = true;
      throw error;
    }
  }

  dispose(): void {
    clearInterval(this.timer);
  }

  async waitForExit(timeoutMs = 10_000): Promise<void> {
    const deadline = performance.now() + timeoutMs;
    for (;;) {
      this.capture();
      if (this.failed) throw new Error("本次夹具子链的观测未完整");
      if (![...this.known.keys()].some((pid) => this.owns(pid))) return;
      if (performance.now() >= deadline) throw new Error("夹具仍有已登记进程未退出");
      await delay(Math.min(50, Math.max(1, deadline - performance.now())));
    }
  }
}

/** Only this new launch's dedicated socket directory, never a global Core.
 * Normal product close comes first. A surviving Core must prove that its
 * actual server and holders belong to the registered launch before stop RPC. */
export async function finishOwnedFixtureCore(vault: string, runtime: string, registry: OwnedDesktopProcesses) {
  const canonical = realpathSync.native(vault);
  const info = lstatSync(runtime);
  if (
    canonical !== registry.vault ||
    path.dirname(canonical) !== path.dirname(runtime) ||
    realpathSync.native(runtime) !== runtime ||
    !info.isDirectory() ||
    info.uid !== process.getuid?.() ||
    (info.mode & 0o077) !== 0
  )
    throw new Error("本次夹具私有运行目录未核验");
  const descriptor = path.join(canonical, ".huhu", "vault.json");
  const meta = lstatSync(descriptor, { throwIfNoEntry: false });
  if (!meta) return; // no recorded fixture endpoint; no stop operation
  if (!meta.isFile() || meta.nlink !== 1 || realpathSync.native(descriptor) !== descriptor)
    throw new Error("本次夹具元数据未核验");
  const { id } = JSON.parse(readFileSync(descriptor, "utf8")) as { id?: unknown };
  // Playwright resolves the source workspace. The standalone smoke runner uses only the process registry.
  const { machineId } = await import("../../../packages/vault/src/vault-metadata.js");
  const { HerdrClient } = await import("../../../packages/herdr-client/src/client.js");
  const { coreSockets } = await import("./core-cleanup.js");
  const machine = machineId();
  if (typeof id !== "string" || !/^vault-[a-z0-9]{8,}$/u.test(id) || !/^[a-z0-9]{4,}$/u.test(machine))
    throw new Error("本次夹具 Core 身份未核验");
  const endpoint = path.join(runtime, `huhu-${id.slice(6, 14)}-${machine.slice(0, 4)}.sock`);
  const deadline = AbortSignal.timeout(8_000);
  const socket = lstatSync(endpoint, { throwIfNoEntry: false });
  if (socket) {
    if (!socket.isSocket() || socket.uid !== process.getuid?.()) throw new Error("本次夹具 socket 未核验");
    const client = new HerdrClient({ endpoint });
    try {
      await client.connect(deadline);
      registry.capture();
      const identity = await client.call<{ pid: number; holders: { pid: number }[] }>("server.status", {}, deadline);
      if (
        !registry.owns(identity.pid) ||
        !Array.isArray(identity.holders) ||
        identity.holders.some(({ pid }) => !registry.owns(pid))
      )
        throw new Error("本次夹具 Core 未经启动子链证明");
      const stopped = await client.call<{ stopped: boolean }>("server.stop", {}, deadline);
      if (stopped.stopped !== true) throw new Error("本次夹具 Core 未确认关闭");
    } finally {
      client.close();
    }
  }
  // Holder sockets alone do not authorize a new stop call or a new launch.
  while (coreSockets(endpoint).length) await delay(50, undefined, { signal: deadline });
}

/** Before deleting our temporary runtime, independently refuse any still
 * present socket, including an unknown endpoint. Never follow a link or stop it. */
export function assertOwnedRuntimeDrained(runtime: string): void {
  const pending = [runtime];
  let inspected = 0;
  while (pending.length) {
    const directory = pending.pop()!;
    if (realpathSync.native(directory) !== directory) throw new Error("本次夹具运行路径未核验");
    for (const name of readdirSync(directory)) {
      if (++inspected > 256) throw new Error("本次夹具运行路径未完整核验");
      const file = path.join(directory, name);
      const entry = lstatSync(file, { throwIfNoEntry: false });
      if (!entry) continue;
      if (entry.isSocket()) throw new Error("本次夹具仍有运行套接字");
      if (entry.isDirectory()) pending.push(file);
    }
  }
}
