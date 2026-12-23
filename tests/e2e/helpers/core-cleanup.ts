import { execFile } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

const exec = promisify(execFile);

export function coreSockets(endpoint: string): string[] {
  const directory = path.dirname(endpoint);
  if (!existsSync(directory)) return [];
  const base = path.basename(endpoint, ".sock");
  return readdirSync(directory)
    .filter(
      (name) =>
        name === path.basename(endpoint) ||
        name === `${base}.holder.sock` ||
        (name.startsWith(`${base}.holder.`) && name.endsWith(".sock")),
    )
    .map((name) => path.join(directory, name));
}

/** Stop an explicitly owned fixture endpoint and wait for its holders. CLI status can start a Core. */
export async function stopScopedCore(binary: string, env: NodeJS.ProcessEnv, endpoint: string): Promise<boolean> {
  const deadline = Date.now() + 10_000;
  const commandEnv: NodeJS.ProcessEnv = { ...env, HC_SOCKET: endpoint };
  for (const key of ["HC_TERMINAL_ID", "HC_TERMINAL_SOCKET", "HC_SCOPE"]) delete commandEnv[key];
  let acknowledged = false;
  while (Date.now() < deadline) {
    if (process.platform !== "win32") {
      const sockets = coreSockets(endpoint)
        .map((file) => lstatSync(file, { throwIfNoEntry: false }))
        .filter((socket) => socket !== undefined);
      if (!sockets.length) return acknowledged;
      if (sockets.some((socket) => !socket.isSocket() || socket.uid !== process.getuid?.()))
        throw new Error(`Core socket 不属于测试夹具：${endpoint}`);
    }
    if (!acknowledged) {
      const { stdout } = await exec(binary, ["server", "stop", "--json"], {
        env: commandEnv,
        timeout: Math.max(1, deadline - Date.now()),
        windowsHide: true,
      });
      acknowledged = (JSON.parse(stdout) as { stopped: boolean }).stopped;
      if (process.platform === "win32") return acknowledged;
    }
    // The holder may still be restoring a Core whose serve process exited.
    await delay(50);
  }
  throw new Error(`测试夹具的 Core 或 holder 未退出：${endpoint}`);
}

/** Collect launch environments from the actual Linux Core processes (including a holder between serve processes). */
export async function stopVaultProcesses(vault: string): Promise<void> {
  if (process.platform !== "linux") return;
  const canonicalVault = existsSync(vault) ? realpathSync(vault) : path.resolve(vault);
  const vaultRuntime = path.join(canonicalVault, ".huhu", "runtime");
  const scopes = new Map<string, { bin: string; env: NodeJS.ProcessEnv }>();
  const processes: { pid: number; environ: string; socket: string | undefined }[] = [];
  for (const pid of readdirSync("/proc")) {
    if (!/^\d+$/.test(pid) || Number(pid) === process.pid) continue;
    try {
      const environ = readFileSync(`/proc/${pid}/environ`, "utf8");
      const env = Object.fromEntries(
        environ
          .split("\0")
          .filter((entry) => entry.includes("="))
          .map((entry) => [entry.slice(0, entry.indexOf("=")), entry.slice(entry.indexOf("=") + 1)]),
      );
      const { HC_SOCKET: socket, HC_SESSION: session, XDG_STATE_HOME: state, XDG_CONFIG_HOME: config } = env;
      const runtime = state && path.dirname(state);
      const owned =
        runtime &&
        path.dirname(path.dirname(runtime)) === vaultRuntime &&
        path.basename(runtime) === "herdr" &&
        state === path.join(runtime, "state") &&
        config === path.join(runtime, "config");
      const marked = env.HUHU_VAULT === vault || env.HUHU_VAULT === canonicalVault;
      if (!owned && !marked) continue;
      const [, action] = readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0");
      if (action === "serve" || action === "hold") {
        if (
          owned &&
          session === "huhu" &&
          socket &&
          path.isAbsolute(socket) &&
          /^huhu-[a-z0-9]{8}-[a-z0-9]{4}(?:-r)?\.sock$/u.test(path.basename(socket))
        ) {
          scopes.set(socket, { bin: readlinkSync(`/proc/${pid}/exe`), env });
        }
        continue;
      }
      if (marked) processes.push({ pid: Number(pid), environ, socket });
    } catch {
      // The process has exited, or belongs to another user.
    }
  }
  const stopped = new Set<string>();
  const failures: unknown[] = [];
  for (const [endpoint, { bin, env }] of scopes) {
    try {
      await stopScopedCore(bin, env, endpoint);
      stopped.add(endpoint);
    } catch (error) {
      failures.push(error);
    }
  }
  // HC stops the serve and holder. Finish any detached fixture processes still carrying the exact Vault marker.
  for (const { pid, environ, socket } of processes) {
    if (socket && !stopped.has(socket)) continue;
    try {
      if (readFileSync(`/proc/${pid}/environ`, "utf8") === environ) process.kill(pid, "SIGTERM");
    } catch {
      // Gone already, or no longer owned by this user.
    }
  }
  if (failures.length) throw new AggregateError(failures, `Vault 的测试 Core 未全部停止：${vault}`);
}
